#!/usr/bin/env node
/**
 * Technical audit of the built site (./dist). Zero dependencies.
 *   node build.mjs && node scripts/audit.mjs
 * Exits with code 1 if any check fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const fails = [], warns = [];
const fail = (m) => fails.push(m), warn = (m) => warns.push(m);

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(DIST);
const htmlFiles = files.filter((f) => f.endsWith('.html'));
const urlOf = (f) => '/' + path.relative(DIST, f).replace(/index\.html$/, '').replace(/\\/g, '/');
const exists = (u) => {
  const clean = u.split('#')[0].split('?')[0];
  const f = path.join(DIST, clean);
  if (!f.startsWith(DIST)) return false;
  return fs.existsSync(f) && (fs.statSync(f).isFile() || fs.existsSync(path.join(f, 'index.html')));
};

const titles = new Map(), descs = new Map(), ids = new Map();
let placeholder = 0, pageCount = 0, schemaCount = 0, linkCount = 0;

for (const f of htmlFiles) {
  const html = fs.readFileSync(f, 'utf8'), u = urlOf(f), name = u === '/404.html' ? '/404.html' : u;
  pageCount++;
  const g = (re) => (html.match(re) || [])[1];
  const dec = (x) => x && x.replace(/&amp;/g, '&').replace(/&quot;/g, '"'); const title = dec(g(/<title>([^<]*)<\/title>/)), desc = dec(g(/<meta name="description" content="([^"]*)"/)), canon = g(/<link rel="canonical" href="([^"]*)"/);
  if (!title) fail(`${name}: missing <title>`); else { if (title.length > 66) warn(`${name}: title ${title.length} chars`); (titles.get(title) || titles.set(title, []).get(title)).push(name); }
  if (!desc) fail(`${name}: missing meta description`); else { if (desc.length < 70 || desc.length > 170) warn(`${name}: description ${desc.length} chars`); (descs.get(desc) || descs.set(desc, []).get(desc)).push(name); }
  if (!canon && u === '/404.html') { /* noindex error page: no canonical by design */ }
  else if (!canon) fail(`${name}: missing canonical`);
  else if (u !== '/404.html' && !canon.endsWith(u === '/' ? '/' : u)) fail(`${name}: canonical mismatch ${canon}`);
  if (!/<html lang="en"/.test(html)) fail(`${name}: missing lang`);
  if (!/name="viewport"/.test(html)) fail(`${name}: missing viewport`);
  if (!/property="og:title"/.test(html) || !/property="og:image"/.test(html) || !/name="twitter:card"/.test(html)) fail(`${name}: missing Open Graph / Twitter tags`);
  const h1 = (html.match(/<h1[ >]/g) || []).length;
  if (h1 !== 1) fail(`${name}: ${h1} <h1> tags`);
  // heading order
  let last = 0; for (const m of html.matchAll(/<h([1-6])[ >]/g)) { const l = +m[1]; if (last && l > last + 1) warn(`${name}: heading jump h${last} -> h${l}`); last = l; }
  // images
  for (const m of html.matchAll(/<img\b[^>]*>/g)) { if (!/\balt=/.test(m[0])) fail(`${name}: <img> without alt`); if (!/\bwidth=/.test(m[0]) || !/\bheight=/.test(m[0])) warn(`${name}: <img> without width/height`); }
  // target blank
  for (const m of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) if (!/rel="[^"]*noopener/.test(m[0])) fail(`${name}: target=_blank without noopener`);
  // JSON-LD
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1]); schemaCount++;
      const types = (j['@graph'] || [j]).flatMap((n) => [].concat(n['@type']));
      if (!types.includes('EducationalOrganization') || !types.includes('WebSite') || !types.some((t) => /Page$/.test(t))) fail(`${name}: JSON-LD missing core types`);
      if (u !== '/' && u !== '/404.html' && !types.includes('BreadcrumbList')) fail(`${name}: no BreadcrumbList`);
      if (u.startsWith('/blog/') && u.split('/').filter(Boolean).length === 2 && !types.includes('BlogPosting')) fail(`${name}: no BlogPosting`);
      if (/^\/courses\/[^/]+\/$/.test(u) && !types.includes('Course')) fail(`${name}: no Course schema`);
      if (types.includes('FAQPage')) { const q = (j['@graph'].find((n) => n['@type'] === 'FAQPage').mainEntity || []).length; if (!q) fail(`${name}: empty FAQPage`); }
    } catch (e) { fail(`${name}: invalid JSON-LD (${e.message})`); }
  }
  // ids + form labels
  const pageIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])); ids.set(u, pageIds);
  for (const m of html.matchAll(/<(?:input|select|textarea)\b[^>]*\bid="([^"]+)"[^>]*>/g)) if (!/type="(hidden)"/.test(m[0]) && !html.includes(`for="${m[1]}"`)) fail(`${name}: form control #${m[1]} has no <label for>`);
  // word count (indexable content pages)
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<header[\s\S]*?<\/header>|<footer[\s\S]*?<\/footer>|<[^>]+>/g, ' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  if (/^\/(blog\/[^/]+|courses\/[^/]+|online-quran-classes\/[^/]+)\/$/.test(u) && !/category/.test(u) && words < 450) warn(`${name}: thin content (${words} words)`);
  if (/YOUR-DOMAIN/.test(html)) placeholder++;
}
for (const [t, p] of titles) if (p.length > 1) fail(`Duplicate title "${t}" on ${p.join(', ')}`);
for (const [d, p] of descs) if (p.length > 1) fail(`Duplicate description on ${p.join(', ')}`);

// internal links & anchors
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, 'utf8'), u = urlOf(f);
  for (const m of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    let h = m[1].replace(/&amp;/g, '&');
    if (/^(https?:|mailto:|tel:|data:|javascript:)/.test(h)) {
      if (/^https:\/\/www\.YOUR-DOMAIN/i.test(h)) continue;
      continue;
    }
    linkCount++;
    if (h.startsWith('#')) { if (h.length > 1 && !ids.get(u).has(h.slice(1))) fail(`${u}: broken anchor ${h}`); continue; }
    if (!h.startsWith('/')) { fail(`${u}: relative link ${h}`); continue; }
    if (!exists(h)) { fail(`${u}: broken link ${h}`); continue; }
    const hash = h.split('#')[1];
    if (hash) { const t = urlOf(path.join(DIST, h.split('#')[0].split('?')[0], 'index.html')); if (ids.get(t) && !ids.get(t).has(hash)) fail(`${u}: broken anchor ${h}`); }
  }
  // WhatsApp links must carry the right number
  for (const m of html.matchAll(/https:\/\/wa\.me\/(\d+)/g)) if (m[1] !== '923376058504') fail(`${u}: unexpected WhatsApp number ${m[1]}`);
}

// sitemap / robots
const sm = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
for (const l of locs) { const p = l.replace(/^https?:\/\/[^/]+/, ''); if (!exists(p)) fail(`sitemap lists missing page ${p}`); }
const indexable = htmlFiles.filter((f) => !/404\.html$/.test(f) && !/noindex/.test(fs.readFileSync(f, 'utf8')));
if (locs.length !== indexable.length) fail(`sitemap has ${locs.length} URLs but ${indexable.length} indexable pages`);
const robots = fs.readFileSync(path.join(DIST, 'robots.txt'), 'utf8');
if (!/Sitemap:/.test(robots)) fail('robots.txt has no Sitemap line');
if (!/OAI-SearchBot[\s\S]*?Allow: \//.test(robots)) fail('robots.txt does not explicitly allow OAI-SearchBot');
if (/User-agent: \*\s*\n(?:Allow: \/\n)?Disallow: \/\s*\n/.test(robots)) fail('robots.txt blocks everything');
for (const bot of ['PerplexityBot', 'Googlebot', 'Bingbot']) if (!robots.includes(bot)) warn(`robots.txt does not mention ${bot}`);
if (!fs.existsSync(path.join(DIST, '404.html'))) fail('no 404.html');

// secrets sweep in public files
for (const f of files.filter((x) => /\.(html|js|json|txt|xml|css)$/.test(x))) {
  const t = fs.readFileSync(f, 'utf8');
  if (/(api[_-]?key|secret|password|BEGIN (RSA|PRIVATE))/i.test(t.replace(/ADMIN_PASSWORD/g, '')) && !/\.html$/.test(f)) warn(`possible secret keyword in ${path.relative(DIST, f)}`);
}

if (placeholder) warn(`${placeholder} pages still use the placeholder domain: set "url" in Admin > Site settings or SITE_URL before launch`);
console.log(`Pages: ${pageCount}  |  JSON-LD blocks: ${schemaCount}  |  internal links/assets checked: ${linkCount}  |  sitemap URLs: ${locs.length}`);
if (warns.length) { console.log(`\nWarnings (${warns.length}):`); warns.slice(0, 40).forEach((w) => console.log('  ! ' + w)); }
if (fails.length) { console.log(`\nFAILURES (${fails.length}):`); fails.slice(0, 60).forEach((w) => console.log('  x ' + w)); process.exit(1); }
console.log('\nAll checks passed.');
