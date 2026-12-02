#!/usr/bin/env node
/**
 * Tarteela Online Quran Institute - production server (zero dependencies).
 *
 *  - serves the generated static site from ./dist with security headers
 *  - POST /api/enquiry   -> validates, spam-checks and stores enquiries (JSONL, outside the web root)
 *  - /admin/             -> password-protected dashboard: enquiries, pricing, site settings, content editor
 *
 * Configuration is by environment variables only (see .env.example). No secrets live in the code.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const STORAGE = path.resolve(process.env.STORAGE_DIR || path.join(ROOT, 'storage'));
const PORT = Number(process.env.PORT || 3000);
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const FORCE_HTTPS = process.env.FORCE_HTTPS === '1';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || ''; // scrypt$<saltHex>$<hashHex>
const WEBHOOK = process.env.ENQUIRY_WEBHOOK_URL || '';
fs.mkdirSync(path.join(STORAGE, 'backups'), { recursive: true, mode: 0o700 });
const ENQ_FILE = path.join(STORAGE, 'enquiries.jsonl');

/* --------------------------------------------------------------- helpers */
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const safeEq = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const clientIP = (req) => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
const isHttps = (req) => req.socket.encrypted || (TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https');

const SECRET = (() => {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const f = path.join(STORAGE, '.session-secret');
  try { return fs.readFileSync(f, 'utf8'); } catch {}
  const s = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
})();
const hmac = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');

/* simple in-memory rate limiter */
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const b = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (b.length >= max) { buckets.set(key, b); return true; }
  b.push(now); buckets.set(key, b); return false;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of buckets) if (!v.some((t) => now - t < 3600e3)) buckets.delete(k); }, 600e3).unref();

const CSP = [
  "default-src 'self'", "script-src 'self' https://www.googletagmanager.com https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data: https://www.google-analytics.com https://www.googletagmanager.com https://www.facebook.com",
  "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com https://www.facebook.com https://connect.facebook.net",
  "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
].join('; ');
function secHeaders(req, extra = {}) {
  const h = {
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Content-Security-Policy': CSP, ...extra,
  };
  if (isHttps(req)) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  return h;
}
function send(req, res, code, body, headers = {}) {
  const h = secHeaders(req, headers);
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const type = String(h['Content-Type'] || '');
  if (buf.length > 1024 && /text|json|xml|svg|javascript/.test(type) && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
    h['Content-Encoding'] = 'gzip'; h['Vary'] = 'Accept-Encoding';
    return res.writeHead(code, h).end(zlib.gzipSync(buf));
  }
  res.writeHead(code, h).end(buf);
}
const json = (req, res, code, obj) => send(req, res, code, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
function readBody(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/* ------------------------------------------------------------- enquiries */
const COUNTRIES_OK = () => new Set([...readJSON('data/countries.json').map((c) => c.name), 'Other']);
const COURSES_OK = () => new Set([...readJSON('data/courses.json').map((c) => c.title), 'Not sure - need guidance']);
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

function validateEnquiry(d) {
  const e = {
    name: clean(d.name, 80), whatsapp: clean(d.whatsapp, 24), email: clean(d.email, 120), country: clean(d.country, 60),
    age: Number(d.age), students: Number(d.students), course: clean(d.course, 80), gender: clean(d.gender, 30),
    timing: clean(d.timing, 120), message: clean(d.message, 800),
  };
  const errors = [];
  if (!e.name) errors.push('name');
  if (!/^\+?[0-9 ()\-]{7,18}$/.test(e.whatsapp) || e.whatsapp.replace(/\D/g, '').length < 7) errors.push('whatsapp');
  if (e.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.email)) errors.push('email');
  if (e.country && !COUNTRIES_OK().has(e.country)) errors.push('country');
  if (!Number.isFinite(e.students) || e.students === 0) e.students = 1;
  if (Number.isFinite(e.age) && e.age !== 0 && !(e.age >= 3 && e.age <= 100)) errors.push('age');
  if (!(e.students >= 1 && e.students <= 10)) errors.push('students');
  if (!Number.isFinite(e.age) || e.age === 0) e.age = '';
  if (!COURSES_OK().has(e.course)) errors.push('course');
  if (!['', 'Female teacher', 'Male teacher'].includes(e.gender)) errors.push('gender');
  return { e, errors };
}

async function handleEnquiry(req, res) {
  if (req.method !== 'POST') return json(req, res, 405, { ok: false });
  const origin = req.headers.origin;
  if (origin) { try { if (new URL(origin).host !== req.headers.host) return json(req, res, 403, { ok: false, error: 'origin' }); } catch { return json(req, res, 403, { ok: false }); } }
  if (!/application\/json/.test(req.headers['content-type'] || '')) return json(req, res, 415, { ok: false });
  const ip = clientIP(req);
  if (limited('enq:' + ip, 5, 3600e3)) return json(req, res, 429, { ok: false, error: 'rate_limited' });
  let data;
  try { data = JSON.parse(await readBody(req, 16e3)); } catch (err) { return json(req, res, err.code === 413 ? 413 : 400, { ok: false }); }
  if (data.website) return json(req, res, 200, { ok: true }); // honeypot: pretend success
  if (!(Number(data._t) >= 3000)) return json(req, res, 200, { ok: true }); // submitted too fast: bot
  const { e, errors } = validateEnquiry(data);
  if (errors.length) return json(req, res, 422, { ok: false, errors });
  const rec = { id: crypto.randomUUID(), at: new Date().toISOString(), status: 'new', ...e, ipHash: crypto.createHash('sha256').update(ip + SECRET).digest('hex').slice(0, 16) };
  fs.appendFileSync(ENQ_FILE, JSON.stringify(rec) + '\n', { mode: 0o600 });
  if (WEBHOOK) { try { fetch(WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'enquiry', ...rec }), signal: AbortSignal.timeout(5000) }).catch(() => {}); } catch {} }
  return json(req, res, 200, { ok: true });
}
const loadEnquiries = () => { try { return fs.readFileSync(ENQ_FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const saveEnquiries = (list) => fs.writeFileSync(ENQ_FILE, list.map((x) => JSON.stringify(x)).join('\n') + (list.length ? '\n' : ''), { mode: 0o600 });

/* ----------------------------------------------------------------- admin */
function parseCookies(req) { return Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split(/=(.*)/s).slice(0, 2)).filter((x) => x[0])); }
function sessionFrom(req) {
  const t = parseCookies(req).tq_admin; if (!t) return null;
  const [id, exp, sig] = t.split('.');
  if (!id || !exp || !sig || Number(exp) < Date.now() || !safeEq(sig, hmac(id + '.' + exp))) return null;
  return { id, exp: Number(exp), csrf: hmac('csrf.' + id) };
}
function verifyPassword(pw) {
  if (ADMIN_PASSWORD_HASH.startsWith('scrypt$')) {
    const [, salt, hash] = ADMIN_PASSWORD_HASH.split('$');
    try { return crypto.timingSafeEqual(crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64), Buffer.from(hash, 'hex')); } catch { return false; }
  }
  return !!ADMIN_PASSWORD && safeEq(pw, ADMIN_PASSWORD);
}
const adminEnabled = !!(ADMIN_PASSWORD || ADMIN_PASSWORD_HASH);

const A_CSS = `body{margin:0;font:16px/1.5 system-ui,Arial,sans-serif;background:#f5f7f6;color:#16241f}header{background:#064e3b;color:#fff;padding:12px 20px;display:flex;gap:18px;align-items:center;flex-wrap:wrap}header a{color:#fff;text-decoration:none;font-weight:600}header a:hover{text-decoration:underline}header .sp{flex:1}main{max-width:1100px;margin:22px auto;padding:0 16px}h1{font-size:1.5rem;margin:0 0 14px;color:#064e3b}.card{background:#fff;border:1px solid #dfe6e2;border-radius:12px;padding:18px;margin-bottom:16px;overflow:auto}table{border-collapse:collapse;width:100%;font-size:.92rem}th,td{border-bottom:1px solid #e6ece8;padding:8px;text-align:left;vertical-align:top}th{background:#eef5f1}input,select,textarea{font:inherit;padding:8px 10px;border:1px solid #aebdb5;border-radius:8px;width:100%;box-sizing:border-box}textarea{min-height:420px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.88rem}.btn{display:inline-block;background:#0b6b4d;color:#fff;border:0;border-radius:8px;padding:9px 16px;font:inherit;font-weight:600;cursor:pointer;text-decoration:none}.btn.o{background:#fff;color:#064e3b;border:1px solid #0b6b4d}.btn.d{background:#b42318}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}label{display:block;font-weight:600;font-size:.85rem;margin:8px 0 4px}.ok{background:#e8f4ee;border:1px solid #b6dccb;padding:10px 14px;border-radius:8px;margin-bottom:14px}.err{background:#fdecea;border:1px solid #f3b6b0;padding:10px 14px;border-radius:8px;margin-bottom:14px}.help{color:#4b5d55;font-size:.88rem}code{background:#eef2ef;padding:1px 5px;border-radius:4px}`;
function page(req, s, title, inner, flash = '') {
  const nav = s ? `<a href="/admin/">Dashboard</a><a href="/admin/enquiries">Enquiries</a><a href="/admin/pricing">Pricing</a><a href="/admin/settings">Site settings</a><a href="/admin/content">Content &amp; SEO</a><span class="sp"></span><a href="/" target="_blank" rel="noopener">View site</a><form method="post" action="/admin/logout" style="margin:0"><input type="hidden" name="csrf" value="${s.csrf}"><button class="btn o" style="padding:5px 12px">Log out</button></form>` : '<span>Tarteela admin</span>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} | Tarteela Admin</title><style>${A_CSS}</style></head><body><header>${nav}</header><main>${flash}<h1>${esc(title)}</h1>${inner}</main></body></html>`;
}
const html = (req, res, code, body, extra = {}) => send(req, res, code, body, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', ...extra });
const redirect = (req, res, to, extra = {}) => res.writeHead(303, secHeaders(req, { Location: to, ...extra })).end();
const form = (s, action, inner, method = 'post') => `<form method="${method}" action="${action}"><input type="hidden" name="csrf" value="${s.csrf}">${inner}</form>`;

/* rebuild */
let building = null;
function rebuild() {
  if (building) return building;
  building = new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'build.mjs')], { cwd: ROOT, env: process.env });
    let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => { building = null; resolve({ ok: code === 0, out }); });
  });
  return building;
}

/* editable file registry (whitelist: no path traversal possible) */
function editableFiles() {
  const list = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'data'))) if (f.endsWith('.json')) list.push({ key: 'data/' + f, group: 'Data (JSON)' });
  for (const d of ['content/posts', 'content/pages']) for (const f of fs.readdirSync(path.join(ROOT, d))) if (f.endsWith('.md')) list.push({ key: `${d}/${f}`, group: d === 'content/posts' ? 'Blog articles' : 'Pages' });
  return list;
}
const FILE_HELP = {
  'data/courses.json': 'Course pages: titles, SEO title/description, outcomes, sections, FAQs.',
  'data/countries.json': 'Country landing pages: localized copy, timings, fees, FAQs, SEO title/description.',
  'data/faqs.json': 'FAQ page and home FAQ (first 6 shown on home).',
  'data/testimonials.json': 'Add REAL testimonials only, with permission.',
  'data/teachers.json': 'Add REAL teacher profiles only, with consent.',
};
const backup = (key) => { try { fs.copyFileSync(path.join(ROOT, key), path.join(STORAGE, 'backups', `${new Date().toISOString().replace(/[:.]/g, '-')}__${key.replace(/\//g, '_')}`)); } catch {} };

function validateContent(key, text) {
  if (key.endsWith('.json')) { try { JSON.parse(text); } catch (e) { return 'Invalid JSON: ' + e.message; } }
  if (key.startsWith('content/posts/')) {
    const m = text.match(/^---\n([\s\S]*?)\n---/);
    if (!m) return 'Articles must start with a front-matter block between --- lines.';
    for (const k of ['title', 'description', 'category', 'published']) if (!new RegExp('^' + k + ':\\s*\\S', 'm').test(m[1])) return `Front matter is missing "${k}".`;
  }
  return '';
}

async function handleAdmin(req, res, url) {
  const p = url.pathname.replace(/\/+$/, '') || '/admin';
  if (!adminEnabled) return html(req, res, 503, page(req, null, 'Admin disabled', '<div class="card"><p>The admin dashboard is disabled because no <code>ADMIN_PASSWORD</code> (or <code>ADMIN_PASSWORD_HASH</code>) environment variable is set on the server.</p></div>'));
  const s = sessionFrom(req);

  if (p === '/admin/login') {
    if (req.method === 'POST') {
      const ip = clientIP(req);
      if (limited('login:' + ip, 6, 15 * 60e3)) return html(req, res, 429, page(req, null, 'Too many attempts', '<div class="card"><p>Please wait 15 minutes and try again.</p></div>'));
      const f = new URLSearchParams(await readBody(req, 4e3));
      if (verifyPassword(f.get('password') || '')) {
        const id = crypto.randomBytes(16).toString('hex'), exp = Date.now() + 8 * 3600e3;
        const cookie = `tq_admin=${id}.${exp}.${hmac(id + '.' + exp)}; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=28800${isHttps(req) ? '; Secure' : ''}`;
        return redirect(req, res, '/admin/', { 'Set-Cookie': cookie });
      }
      await new Promise((r) => setTimeout(r, 700));
      return html(req, res, 401, page(req, null, 'Admin login', `<div class="err">Incorrect password.</div><div class="card">${loginForm()}</div>`));
    }
    return html(req, res, 200, page(req, null, 'Admin login', `<div class="card">${loginForm()}</div>`));
  }
  if (!s) return redirect(req, res, '/admin/login');

  let body = new URLSearchParams();
  if (req.method === 'POST') {
    body = new URLSearchParams(await readBody(req, 1.5e6));
    if (!safeEq(body.get('csrf') || '', s.csrf)) return html(req, res, 403, page(req, s, 'Forbidden', '<div class="err">Security token missing or expired. Go back, reload the page and try again.</div>'));
  }
  const flash = (u) => (u.searchParams.get('ok') ? `<div class="ok">${esc(u.searchParams.get('ok'))}</div>` : u.searchParams.get('err') ? `<div class="err">${esc(u.searchParams.get('err'))}</div>` : '');
  const back = (to, kind, msg) => redirect(req, res, `${to}${to.includes('?') ? '&' : '?'}${kind}=${encodeURIComponent(msg)}`);

  if (p === '/admin/logout' && req.method === 'POST') return redirect(req, res, '/admin/login', { 'Set-Cookie': 'tq_admin=; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=0' });

  if (p === '/admin') {
    const enq = loadEnquiries();
    const news = enq.filter((x) => x.status === 'new').length;
    return html(req, res, 200, page(req, s, 'Dashboard', `<div class="row"><div class="card"><b>${enq.length}</b><br>total enquiries</div><div class="card"><b>${news}</b><br>new enquiries</div><div class="card"><b>${fs.readdirSync(path.join(ROOT, 'content/posts')).filter((f) => f.endsWith('.md')).length}</b><br>blog articles</div></div>
<div class="card"><h3>Quick actions</h3><p><a class="btn" href="/admin/enquiries">View enquiries</a> <a class="btn o" href="/admin/pricing">Edit pricing</a> <a class="btn o" href="/admin/content/new-post">New blog article</a> <a class="btn o" href="/admin/content">Edit content &amp; SEO</a></p>
${form(s, '/admin/rebuild', '<button class="btn o">Rebuild website now</button>')}<p class="help">Saving content rebuilds the site automatically. See ADMIN.md for details.</p></div>`, flash(url)));
  }

  if (p === '/admin/rebuild' && req.method === 'POST') { const r = await rebuild(); return back('/admin', r.ok ? 'ok' : 'err', r.ok ? 'Website rebuilt.' : 'Build failed: ' + r.out.slice(-300)); }

  if (p === '/admin/enquiries') {
    if (req.method === 'POST') {
      const list = loadEnquiries(); const id = body.get('id'); const i = list.findIndex((x) => x.id === id);
      if (i > -1) { if (body.get('action') === 'delete') list.splice(i, 1); else if (['new', 'contacted', 'enrolled', 'closed'].includes(body.get('status'))) list[i].status = body.get('status'); saveEnquiries(list); }
      return back('/admin/enquiries', 'ok', 'Updated.');
    }
    const list = loadEnquiries().reverse();
    const rows = list.map((x) => `<tr><td>${esc(x.at.slice(0, 16).replace('T', ' '))}</td><td><b>${esc(x.name)}</b><br><a href="https://wa.me/${esc(x.whatsapp.replace(/\D/g, ''))}" target="_blank" rel="noopener">${esc(x.whatsapp)}</a>${x.email ? `<br>${esc(x.email)}` : ''}</td><td>${esc(x.country)}<br>Age ${esc(x.age)}, ${esc(x.students)} student(s)</td><td>${esc(x.course)}<br>${esc(x.gender || 'No preference')}<br>${esc(x.timing)}</td><td>${esc(x.message)}</td><td>${form(s, '/admin/enquiries', `<input type="hidden" name="id" value="${esc(x.id)}"><select name="status" onchange="this.form.submit()">${['new', 'contacted', 'enrolled', 'closed'].map((st) => `<option${x.status === st ? ' selected' : ''}>${st}</option>`).join('')}</select>`)}${form(s, '/admin/enquiries', `<input type="hidden" name="id" value="${esc(x.id)}"><input type="hidden" name="action" value="delete"><button class="btn d" style="margin-top:6px;padding:4px 10px" onclick="return confirm('Delete this enquiry permanently?')">Delete</button>`)}</td></tr>`).join('');
    return html(req, res, 200, page(req, s, 'Enquiries', `<p><a class="btn o" href="/admin/enquiries.csv">Download CSV</a></p><div class="card">${list.length ? `<table><tr><th>Received (UTC)</th><th>Contact</th><th>Student</th><th>Course &amp; preferences</th><th>Message</th><th>Status</th></tr>${rows}</table>` : '<p>No enquiries yet. Submissions from the website form appear here.</p>'}</div>`, flash(url)));
  }
  if (p === '/admin/enquiries.csv') {
    const cols = ['at', 'status', 'name', 'whatsapp', 'email', 'country', 'age', 'students', 'course', 'gender', 'timing', 'message'];
    const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; }; // neutralise CSV formula injection
    const csv = [cols.join(','), ...loadEnquiries().map((x) => cols.map((c) => cell(x[c])).join(','))].join('\r\n');
    return send(req, res, 200, csv, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="tarteela-enquiries.csv"', 'Cache-Control': 'no-store' });
  }

  if (p === '/admin/pricing') {
    const pr = readJSON('data/pricing.json');
    if (req.method === 'POST') {
      const plans = pr.plans.map((_, i) => ({
        name: clean(body.get(`name${i}`), 40), price: clean(body.get(`price${i}`), 30), period: clean(body.get(`period${i}`), 30), classes: clean(body.get(`classes${i}`), 80),
        duration: clean(body.get(`duration${i}`), 60), discount: clean(body.get(`discount${i}`), 100), badge: clean(body.get(`badge${i}`), 30),
        features: String(body.get(`features${i}`) || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12),
      }));
      const regional = pr.regional.map((_, i) => ({ country: clean(body.get(`rc${i}`), 40), range: clean(body.get(`rr${i}`), 40), period: clean(body.get(`rp${i}`), 30) }));
      backup('data/pricing.json');
      fs.writeFileSync(path.join(ROOT, 'data/pricing.json'), JSON.stringify({ currency_note: clean(body.get('note'), 400), plans, regional }, null, 2) + '\n');
      const r = await rebuild();
      return back('/admin/pricing', r.ok ? 'ok' : 'err', r.ok ? 'Pricing saved and website rebuilt.' : 'Saved, but build failed: ' + r.out.slice(-300));
    }
    const planF = pr.plans.map((x, i) => `<div class="card"><h3>Plan ${i + 1}</h3><div class="row"><div><label>Name</label><input name="name${i}" value="${esc(x.name)}"></div><div><label>Price (e.g. $30)</label><input name="price${i}" value="${esc(x.price)}"></div><div><label>Period</label><input name="period${i}" value="${esc(x.period)}"></div></div><div class="row"><div><label>Classes (e.g. 3 per week)</label><input name="classes${i}" value="${esc(x.classes)}"></div><div><label>Class duration (e.g. 30 minutes)</label><input name="duration${i}" value="${esc(x.duration)}"></div><div><label>Discount / offer text</label><input name="discount${i}" value="${esc(x.discount)}"></div><div><label>Badge (optional)</label><input name="badge${i}" value="${esc(x.badge)}"></div></div><label>Features (one per line)</label><textarea name="features${i}" style="min-height:110px;font-family:inherit">${esc(x.features.join('\n'))}</textarea></div>`).join('');
    const regF = pr.regional.map((x, i) => `<div class="row"><div><label>Country</label><input name="rc${i}" value="${esc(x.country)}"></div><div><label>Range</label><input name="rr${i}" value="${esc(x.range)}"></div><div><label>Period</label><input name="rp${i}" value="${esc(x.period)}"></div></div>`).join('');
    return html(req, res, 200, page(req, s, 'Pricing & packages', form(s, '/admin/pricing', `<div class="card"><label>Note shown under prices</label><textarea name="note" style="min-height:70px;font-family:inherit">${esc(pr.currency_note)}</textarea></div>${planF}<div class="card"><h3>Regional fee guide</h3>${regF}</div><button class="btn">Save and rebuild website</button>`), flash(url)));
  }

  if (p === '/admin/settings') {
    const st = readJSON('data/site.json');
    if (req.method === 'POST') {
      const n = { ...st };
      n.url = clean(body.get('url'), 200).replace(/\/+$/, '');
      n.whatsapp = clean(body.get('whatsapp'), 20).replace(/\D/g, '') || st.whatsapp;
      n.whatsapp_display = clean(body.get('whatsapp_display'), 30);
      n.email = clean(body.get('email'), 120); n.address = clean(body.get('address'), 200);
      n.base_timezone_label = clean(body.get('tz'), 80); n.default_wa_message = clean(body.get('wa_msg'), 400);
      n.form_endpoint = clean(body.get('form_endpoint'), 200); n.hero_image = clean(body.get('hero_image'), 200);
      n.editorial_reviewer = clean(body.get('reviewer'), 100); n.indexnow_key = clean(body.get('indexnow'), 64).replace(/[^A-Za-z0-9-]/g, ''); n.faq_schema = body.get('faq_schema') === 'on'; n.block_ai_training = body.get('block_ai_training') === 'on';
      n.analytics = { ga4: clean(body.get('ga4'), 30), gtm: clean(body.get('gtm'), 30), meta_pixel: clean(body.get('meta_pixel'), 30), google_site_verification: clean(body.get('gsv'), 100), bing_site_verification: clean(body.get('bsv'), 100) };
      n.social = { facebook: clean(body.get('facebook'), 200), instagram: clean(body.get('instagram'), 200), youtube: clean(body.get('youtube'), 200) };
      if (n.url && !/^https?:\/\//.test(n.url)) return back('/admin/settings', 'err', 'Website URL must start with https://');
      backup('data/site.json'); fs.writeFileSync(path.join(ROOT, 'data/site.json'), JSON.stringify(n, null, 2) + '\n');
      const r = await rebuild();
      return back('/admin/settings', r.ok ? 'ok' : 'err', r.ok ? 'Settings saved and website rebuilt.' : 'Saved, but build failed: ' + r.out.slice(-300));
    }
    const a = st.analytics || {}, so = st.social || {};
    const f = (label, name, val, help = '') => `<div><label>${label}</label><input name="${name}" value="${esc(val)}">${help ? `<span class="help">${help}</span>` : ''}</div>`;
    return html(req, res, 200, page(req, s, 'Site settings', form(s, '/admin/settings', `<div class="card"><h3>Contact &amp; identity</h3><div class="row">${f('Website URL (live domain)', 'url', st.url, 'e.g. https://www.yourdomain.com')}${f('WhatsApp number (digits only)', 'whatsapp', st.whatsapp)}${f('WhatsApp number (display)', 'whatsapp_display', st.whatsapp_display)}${f('Email (optional)', 'email', st.email)}${f('Address (optional)', 'address', st.address)}${f('Base time zone label', 'tz', st.base_timezone_label)}</div><label>Default WhatsApp message</label><textarea name="wa_msg" style="min-height:70px;font-family:inherit">${esc(st.default_wa_message)}</textarea></div>
<div class="card"><h3>Analytics &amp; verification (leave blank to disable)</h3><div class="row">${f('Google Analytics 4 ID', 'ga4', a.ga4, 'G-XXXXXXXXXX')}${f('Google Tag Manager ID', 'gtm', a.gtm, 'GTM-XXXXXXX (use GTM or GA4, not both)')}${f('Meta Pixel ID', 'meta_pixel', a.meta_pixel)}${f('Google Search Console verification code', 'gsv', a.google_site_verification)}${f('Bing Webmaster verification code', 'bsv', a.bing_site_verification)}</div><p class="help">Analytics load only after a visitor accepts the cookie notice.</p></div>
<div class="card"><h3>Social profiles (used in structured data)</h3><div class="row">${f('Facebook URL', 'facebook', so.facebook)}${f('Instagram URL', 'instagram', so.instagram)}${f('YouTube URL', 'youtube', so.youtube)}</div></div>
<div class="card"><h3>Advanced</h3><div class="row">${f('Form endpoint', 'form_endpoint', st.form_endpoint, '/api/enquiry when using this server; blank = WhatsApp only')}${f('Hero image path (optional)', 'hero_image', st.hero_image || '', 'e.g. /assets/img/hero.webp (a real photo, 560x420)')}${f('Editorial reviewer name (optional)', 'reviewer', st.editorial_reviewer)}${f('IndexNow key (optional)', 'indexnow', st.indexnow_key || '', 'Any 8-64 letters/numbers; lets Bing (and ChatGPT search) learn about new pages faster')}</div>
<label><input type="checkbox" name="faq_schema" style="width:auto"${st.faq_schema ? ' checked' : ''}> Output FAQPage structured data (Google shows FAQ rich results only for some sites)</label>
<label><input type="checkbox" name="block_ai_training" style="width:auto"${st.block_ai_training ? ' checked' : ''}> Block AI <em>training</em> crawlers (GPTBot, Google-Extended, CCBot, ClaudeBot) in robots.txt. Search crawlers stay allowed.</label></div><button class="btn">Save and rebuild website</button>`), flash(url)));
  }

  if (p === '/admin/content') {
    const groups = {};
    for (const f of editableFiles()) (groups[f.group] ||= []).push(f);
    return html(req, res, 200, page(req, s, 'Content & SEO metadata', `<p class="help">Page titles and meta descriptions live in each file: <code>meta_title</code> / <code>meta_desc</code> for courses and countries, <code>title</code> / <code>description</code> in article and page front matter. Every save makes a backup and rebuilds the site.</p><p><a class="btn" href="/admin/content/new-post">+ New blog article</a></p>${Object.entries(groups).map(([g, fs_]) => `<div class="card"><h3>${esc(g)}</h3><ul>${fs_.map((f) => `<li><a href="/admin/content/edit?file=${encodeURIComponent(f.key)}">${esc(f.key)}</a>${FILE_HELP[f.key] ? ` <span class="help">- ${esc(FILE_HELP[f.key])}</span>` : ''}</li>`).join('')}</ul></div>`).join('')}`, flash(url)));
  }
  if (p === '/admin/content/edit') {
    const key = req.method === 'POST' ? body.get('file') : url.searchParams.get('file');
    const ok = editableFiles().find((f) => f.key === key);
    if (!ok) return html(req, res, 404, page(req, s, 'Not found', '<div class="err">Unknown file.</div>'));
    if (req.method === 'POST') {
      const text = String(body.get('content') || '').replace(/\r\n/g, '\n');
      if (body.get('action') === 'delete' && key.startsWith('content/posts/')) { backup(key); fs.unlinkSync(path.join(ROOT, key)); const r = await rebuild(); return back('/admin/content', r.ok ? 'ok' : 'err', r.ok ? 'Article deleted (backup kept).' : 'Build failed'); }
      const bad = validateContent(key, text);
      if (bad) return html(req, res, 422, page(req, s, 'Edit ' + key, `<div class="err">${esc(bad)} Nothing was saved.</div>${form(s, '/admin/content/edit', `<input type="hidden" name="file" value="${esc(key)}"><textarea name="content">${esc(text)}</textarea><p><button class="btn">Save and rebuild</button></p>`)}`));
      backup(key); fs.writeFileSync(path.join(ROOT, key), text.endsWith('\n') ? text : text + '\n');
      const r = await rebuild();
      return back(`/admin/content/edit?file=${encodeURIComponent(key)}`, r.ok ? 'ok' : 'err', r.ok ? 'Saved and website rebuilt.' : 'Saved, but build failed: ' + r.out.slice(-300));
    }
    const text = fs.readFileSync(path.join(ROOT, key), 'utf8');
    return html(req, res, 200, page(req, s, 'Edit ' + key, `<p><a href="/admin/content">&larr; All content</a></p>${form(s, '/admin/content/edit', `<input type="hidden" name="file" value="${esc(key)}"><textarea name="content" spellcheck="false">${esc(text)}</textarea><p><button class="btn">Save and rebuild</button> ${key.startsWith('content/posts/') ? `<button class="btn d" name="action" value="delete" onclick="return confirm('Delete this article?')">Delete article</button>` : ''}</p>`)}`, flash(url)));
  }
  if (p === '/admin/content/new-post') {
    if (req.method === 'POST') {
      const slug = clean(body.get('slug'), 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const title = clean(body.get('title'), 120);
      if (!slug || !title) return back('/admin/content/new-post', 'err', 'Title and slug are required.');
      const file = path.join(ROOT, 'content/posts', slug + '.md');
      if (fs.existsSync(file)) return back('/admin/content/new-post', 'err', 'An article with this slug already exists.');
      const today = new Date().toISOString().slice(0, 10);
      fs.writeFileSync(file, `---\ntitle: ${title}\ncategory: ${clean(body.get('category'), 60)}\ndescription: Write a 120-160 character summary for search results.\nsummary: One or two sentences that answer the main question directly.\npublished: ${today}\nupdated: ${today}\ncourses: quran-classes-for-kids\n---\n\nStart with a direct answer, then explain.\n\n## First heading\n\nWrite genuinely useful, original, accurate content here.\n`);
      return redirect(req, res, `/admin/content/edit?file=${encodeURIComponent('content/posts/' + slug + '.md')}&ok=${encodeURIComponent('Draft created. Edit it, then save to publish.')}`);
    }
    const cats = ['Choosing a Quran Academy', 'Tajweed & Recitation', 'Hifz', 'Parents & Routine', 'Beginners & Adults', 'Families by Country'];
    return html(req, res, 200, page(req, s, 'New blog article', form(s, '/admin/content/new-post', `<div class="card"><label>Title</label><input name="title" required><label>URL slug (lowercase-with-dashes)</label><input name="slug" required pattern="[a-z0-9-]+"><label>Category</label><select name="category">${cats.map((c) => `<option>${esc(c)}</option>`).join('')}</select><p><button class="btn">Create draft</button></p><p class="help">Articles are published as soon as you save, so write them fully before saving. Avoid thin or copied content.</p></div>`), flash(url)));
  }
  return html(req, res, 404, page(req, s, 'Not found', '<div class="err">Page not found.</div>'));
}
const loginForm = () => '<form method="post" action="/admin/login"><label for="pw">Admin password</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus><p><button class="btn">Log in</button></p></form>';

/* ---------------------------------------------------------- static files */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serveStatic(req, res, url) {
  if (!['GET', 'HEAD'].includes(req.method)) return send(req, res, 405, 'Method not allowed', { 'Content-Type': 'text/plain', Allow: 'GET, HEAD' });
  let rel; try { rel = decodeURIComponent(url.pathname); } catch { return send(req, res, 400, 'Bad request'); }
  if (rel.includes('\0') || rel.startsWith('/_headers')) return notFound(req, res);
  let file = path.join(DIST, rel);
  if (!file.startsWith(DIST + path.sep) && file !== DIST) return notFound(req, res);
  try {
    let st = fs.statSync(file);
    if (st.isDirectory()) { if (!rel.endsWith('/')) return res.writeHead(301, secHeaders(req, { Location: rel + '/' + url.search })).end(); file = path.join(file, 'index.html'); st = fs.statSync(file); }
    const ext = path.extname(file);
    const cache = /^\/assets\//.test(rel) ? 'public, max-age=31536000, immutable' : 'public, max-age=300';
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : cache, 'Last-Modified': st.mtime.toUTCString() };
    if (req.method === 'HEAD') return res.writeHead(200, secHeaders(req, headers)).end();
    return send(req, res, 200, fs.readFileSync(file), headers);
  } catch { return notFound(req, res); }
}
function notFound(req, res) {
  let body = 'Not found';
  try { body = fs.readFileSync(path.join(DIST, '404.html')); } catch {}
  send(req, res, 404, body, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
}

/* ------------------------------------------------------------------ main */
const server = http.createServer(async (req, res) => {
  try {
    if (FORCE_HTTPS && !isHttps(req)) return res.writeHead(301, { Location: `https://${req.headers.host}${req.url}` }).end();
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/healthz') return json(req, res, 200, { ok: true });
    if (url.pathname === '/api/enquiry') return await handleEnquiry(req, res);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return await handleAdmin(req, res, url);
    return serveStatic(req, res, url);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(req, res, err.code === 413 ? 413 : 500, { ok: false });
  }
});
if (process.argv[2] === 'hash-password') {
  const pw = process.argv[3]; if (!pw) { console.error('Usage: node server.mjs hash-password "your password"'); process.exit(1); }
  const salt = crypto.randomBytes(16);
  console.log(`ADMIN_PASSWORD_HASH=scrypt$${salt.toString('hex')}$${crypto.scryptSync(pw, salt, 64).toString('hex')}`);
} else {
  if (!fs.existsSync(DIST)) { console.log('dist/ missing - building...'); await rebuild(); }
  server.listen(PORT, () => console.log(`Tarteela server on http://localhost:${PORT}  (admin ${adminEnabled ? 'enabled' : 'DISABLED: set ADMIN_PASSWORD'})`));
}
