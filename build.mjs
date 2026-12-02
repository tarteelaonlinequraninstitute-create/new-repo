#!/usr/bin/env node
/**
 * Tarteela Online Quran Institute - static site generator (zero dependencies).
 *
 *   node build.mjs            -> builds ./dist
 *   SITE_URL=https://example.com node build.mjs
 *
 * Content lives in:
 *   data/*.json            site settings, pricing, courses, countries, FAQs, teachers, testimonials
 *   content/posts/*.md     blog articles (front matter + markdown)
 *   content/pages/*.md     about, privacy policy, terms
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, process.env.OUT_DIR || 'dist');
const readJSON = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));

/* ------------------------------------------------------------------ data */
const site = readJSON('site.json');
if (process.env.SITE_URL) site.url = process.env.SITE_URL;
site.url = String(site.url || '').replace(/\/+$/, '');
const pricing = readJSON('pricing.json');
const courses = readJSON('courses.json');
const countries = readJSON('countries.json');
const faqs = readJSON('faqs.json');
const teachers = (readJSON('teachers.json').items || []);
const testimonials = (readJSON('testimonials.json').items || []);
const byCourse = Object.fromEntries(courses.map((c) => [c.slug, c]));
const WA = site.whatsapp;
const BUILD_DATE = new Date().toISOString().slice(0, 10);
const placeholderDomain = /YOUR-DOMAIN/i.test(site.url);

/* --------------------------------------------------------------- helpers */
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const abs = (p) => site.url + p;
const slugify = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const waLink = (msg) => `https://wa.me/${WA}?text=${encodeURIComponent(msg || site.default_wa_message)}`;
const waMsgCourse = (c) => `Assalamu Alaikum, I am interested in ${c} at ${site.name}. Please share details about timings, fees and enrollment.`;
const waMsgCountry = (n) => `Assalamu Alaikum, I am from ${n} and I am interested in online Quran classes at ${site.name}. Please share details about timings, fees and enrollment.`;
const fmtDate = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const ICON = {
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  family: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20c0-3.5 3-5.5 6-5.5s6 2 6 5.5M15 15c3-.5 7 1 7 5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16v-5M13 16V8M18 16v-9"/>',
  home: '<path d="M3 11l9-7 9 7v9H3z"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
};
const icon = (n) => `<span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg></span>`;
const WA_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor"><path d="M16.04 3C8.86 3 3.03 8.82 3.03 16c0 2.29.6 4.52 1.74 6.49L3 29l6.68-1.75A12.97 12.97 0 0 0 16.04 29C23.2 29 29 23.18 29 16S23.2 3 16.04 3zm0 23.7c-1.95 0-3.86-.53-5.53-1.52l-.4-.23-3.96 1.04 1.06-3.86-.26-.4A10.67 10.67 0 0 1 5.33 16c0-5.9 4.8-10.7 10.7-10.7S26.7 10.1 26.7 16s-4.8 10.7-10.66 10.7zm5.86-8c-.32-.16-1.9-.94-2.2-1.04-.3-.1-.5-.16-.72.16s-.83 1.04-1.02 1.26c-.18.2-.37.23-.7.08-.32-.16-1.36-.5-2.58-1.6-.95-.85-1.6-1.9-1.78-2.22-.19-.32 0-.5.14-.66.14-.14.32-.37.48-.56.16-.19.2-.32.32-.54.1-.21.05-.4-.03-.56-.08-.16-.72-1.74-.99-2.38-.26-.62-.52-.54-.72-.55h-.62c-.2 0-.56.08-.85.4s-1.12 1.1-1.12 2.68 1.15 3.1 1.3 3.32c.16.2 2.26 3.45 5.47 4.84.77.33 1.36.52 1.82.67.77.24 1.46.2 2.01.12.61-.09 1.9-.78 2.16-1.53.27-.75.27-1.4.19-1.53-.08-.13-.3-.21-.62-.37z"/></svg>';

/* ------------------------------------------------------------- markdown */
function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => `<a href="${u}">${t}</a>`);
}
function md(src) {
  const lines = src.replace(/\r/g, '').split('\n');
  const out = [], toc = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^(#{2,3})\s+(.*)$/))) {
      const lvl = m[1].length, text = m[2].trim(), id = slugify(text);
      if (lvl === 2) toc.push({ id, text });
      out.push(`<h${lvl} id="${id}">${inline(text)}</h${lvl}>`); i++;
    } else if (/^[-*]\s+/.test(l)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) { items.push(`<li>${inline(lines[i].replace(/^[-*]\s+/, ''))}</li>`); i++; }
      out.push(`<ul>${items.join('')}</ul>`);
    } else if (/^\d+\.\s+/.test(l)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) { items.push(`<li>${inline(lines[i].replace(/^\d+\.\s+/, ''))}</li>`); i++; }
      out.push(`<ol>${items.join('')}</ol>`);
    } else if (/^>\s?/.test(l)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, '')); i++; }
      out.push(`<blockquote><p>${inline(buf.join(' '))}</p></blockquote>`);
    } else if (/^---+$/.test(l.trim())) { out.push('<hr>'); i++; }
    else {
      const buf = [];
      while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|[-*]\s|\d+\.\s|>)/.test(lines[i])) { buf.push(lines[i]); i++; }
      out.push(`<p>${inline(buf.join(' '))}</p>`);
    }
  }
  return { html: out.join('\n'), toc };
}
function frontMatter(raw) {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: raw };
  const meta = {};
  for (const line of m[1].split('\n')) {
    const k = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (k) meta[k[1]] = k[2].trim().replace(/^["']|["']$/g, '');
  }
  return { meta, body: m[2] };
}

/* ----------------------------------------------------------- site chrome */
const pages = []; // for sitemap
const warnings = [];
const cssHash = crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, 'assets/style.css'))).digest('hex').slice(0, 8);
const jsHash = crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, 'assets/main.js'))).digest('hex').slice(0, 8);

const NAV = [['/', 'Home'], ['/courses/', 'Courses'], ['/pricing/', 'Pricing'], ['/about/', 'About'], ['/contact/', 'Contact']];

function header(cur) {
  const nav = NAV.map((n) => {
    if (Array.isArray(n)) return `<a href="${n[0]}"${cur === n[0] ? ' aria-current="page"' : ''}>${n[1]}</a>`;
    return `<details class="dd"><summary>${n.label}</summary><div class="menu"><a href="${n.href}">All ${n.label.toLowerCase()}</a>${n.items.map((i) => `<a href="${i[0]}"${cur === i[0] ? ' aria-current="page"' : ''}>${esc(i[1])}</a>`).join('')}</div></details>`;
  }).join('');
  return `<a class="skip" href="#main">Skip to main content</a>
<header class="hdr"><div class="wrap">
<a class="brand" href="/" aria-label="${esc(site.name)} - home"><img src="/assets/img/logo-256.webp" width="64" height="64" alt="${esc(site.name)} logo" decoding="async"></a>
<button class="menu-btn" type="button" aria-expanded="false" aria-controls="nav">Menu</button>
<nav class="nav" id="nav" aria-label="Main navigation">${nav}<a class="btn btn-p btn-sm" href="/enroll/" data-cta="header_enroll">Enroll Now</a></nav>
</div></header>`;
}

function footer() {
  const email = site.email ? `<li><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>` : '';
  return `<footer class="ftr"><div class="wrap">
<div class="grid">
<div><h2>${esc(site.name)}</h2><p>${esc(site.tagline)} One-to-one live online Quran classes for children and adults worldwide.</p>
<p><a class="btn btn-wa btn-sm" href="${waLink()}" rel="noopener" target="_blank">WhatsApp ${esc(site.whatsapp_display)}</a></p></div>
<div><h2>Courses</h2><ul>${courses.map((c) => `<li><a href="/courses/${c.slug}/">${esc(c.nav)}</a></li>`).join('')}</ul></div>
<div><h2>Online Quran classes in</h2><ul>${countries.map((c) => `<li><a href="/online-quran-classes/${c.slug}/">${esc(c.name)}</a></li>`).join('')}</ul></div>
<div><h2>Institute</h2><ul><li><a href="/about/">About Us</a></li><li><a href="/pricing/">Pricing &amp; Packages</a></li><li><a href="/blog/">Blog</a></li><li><a href="/faqs/">FAQs</a></li><li><a href="/contact/">Contact Us</a></li><li><a href="/enroll/">Enroll Now</a></li><li><a href="/privacy-policy/">Privacy Policy</a></li><li><a href="/terms-and-conditions/">Terms &amp; Conditions</a></li>${email}</ul></div>
</div>
<p class="fine">&copy; ${new Date().getFullYear()} ${esc(site.name)}. All rights reserved. Lessons are taught live online; fees and schedules are confirmed with each family before classes begin.</p>
</div></footer>
<a class="wa-fab" href="${waLink()}" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp">${WA_SVG}</a>
<div class="mbar"><a class="btn btn-p" href="/enroll/" data-cta="mobile_enroll">Enroll Now</a><a class="btn btn-wa" href="${waLink()}" target="_blank" rel="noopener">WhatsApp</a></div>
<div class="consent" id="consent" role="dialog" aria-label="Cookie preferences"><p><strong>Cookies &amp; analytics.</strong> With your permission we use analytics to understand how visitors find and use this site. No analytics cookies are set unless you accept. <a href="/privacy-policy/">Privacy Policy</a></p><div class="cta-row"><button class="btn btn-p btn-sm" type="button" data-consent="yes">Accept</button><button class="btn btn-o btn-sm" type="button" data-consent="no">Decline</button></div></div>`;
}

function crumbsHtml(trail) {
  // trail: [[label, href?], ...] (Home is added automatically)
  const all = [['Home', '/'], ...trail];
  return `<nav class="crumbs" aria-label="Breadcrumb"><div class="wrap"><ol>${all.map((c, i) => i === all.length - 1 ? `<li aria-current="page">${esc(c[0])}</li>` : `<li><a href="${c[1]}">${esc(c[0])}</a></li>`).join('')}</ol></div></nav>`;
}

const orgNode = () => {
  const n = {
    '@type': ['EducationalOrganization', 'Organization'], '@id': abs('/#organization'),
    name: site.name, alternateName: site.short_name, url: abs('/'), slogan: site.tagline,
    logo: { '@type': 'ImageObject', url: abs('/assets/img/logo.png'), width: 510, height: 510 },
    image: abs('/assets/img/og-default.png'),
    description: 'Online Quran learning institute offering one-to-one live Quran classes for children and adults worldwide: Noorani Qaida, Quran reading, Tajweed, Hifz, Islamic studies and daily duas.',
    contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer support', telephone: '+' + WA, availableLanguage: ['English', 'Urdu', 'Arabic'], url: `https://wa.me/${WA}` }],
    telephone: '+' + WA,
    knowsAbout: ['Quran recitation', 'Tajweed', 'Noorani Qaida', 'Hifz-ul-Quran (Quran memorisation)', 'Islamic studies', 'Daily duas', 'Online Quran classes'],
    areaServed: countries.map((c) => c.name).map((n) => ({ '@type': 'Country', name: n })),
  };
  if (site.email) n.email = site.email;
  const sameAs = Object.values(site.social || {}).filter(Boolean);
  if (sameAs.length) n.sameAs = sameAs;
  return n;
};

function layout({ title, desc, path: p, body, crumbs = [], schema = [], type = 'WebPage', ogImage, noindex = false, ogType = 'website', cur, extraMeta = '', modified = '' }) {
  if (title.length > 66) warnings.push(`Title too long (${title.length}): ${p} -> ${title}`);
  if (desc.length > 170 || desc.length < 70) warnings.push(`Description length ${desc.length}: ${p}`);
  const url = abs(p);
  const img = abs(ogImage || '/assets/img/og-default.png');
  const trail = crumbs.length ? [{ '@type': 'ListItem', position: 1, name: 'Home', item: abs('/') }, ...crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 2, name: c[0], item: abs(c[1] || p) }))] : null;
  const graph = [
    orgNode(),
    { '@type': 'WebSite', '@id': abs('/#website'), url: abs('/'), name: site.name, publisher: { '@id': abs('/#organization') }, inLanguage: 'en' },
    { '@type': type, '@id': url + '#webpage', url, name: title, description: desc, isPartOf: { '@id': abs('/#website') }, about: { '@id': abs('/#organization') }, inLanguage: 'en', ...(modified ? { dateModified: modified } : {}), ...(trail ? { breadcrumb: { '@id': url + '#breadcrumb' } } : {}) },
    ...(trail ? [{ '@type': 'BreadcrumbList', '@id': url + '#breadcrumb', itemListElement: trail }] : []),
    ...schema,
  ];
  const a = site.analytics || {};
  const cfg = { whatsapp: WA, formEndpoint: site.form_endpoint || '', ga4: a.ga4 || '', gtm: a.gtm || '', metaPixel: a.meta_pixel || '' };
  const verify = (a.google_site_verification ? `<meta name="google-site-verification" content="${esc(a.google_site_verification)}">` : '') + (a.bing_site_verification ? `<meta name="msvalidate.01" content="${esc(a.bing_site_verification)}">` : '');
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '' : `<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en" href="${url}"><link rel="alternate" hreflang="x-default" href="${url}">`}
<link rel="alternate" type="application/rss+xml" title="${esc(site.name)} Blog" href="${abs('/feed.xml')}">
<meta name="author" content="${esc(site.name)}"><meta name="format-detection" content="telephone=no">
<meta name="robots" content="${noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large,max-snippet:-1'}">
<meta name="theme-color" content="#0b6b4d">
<meta property="og:type" content="${ogType}"><meta property="og:site_name" content="${esc(site.name)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(site.name)}"><meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${img}"><meta name="twitter:image:alt" content="${esc(site.name)}">
${extraMeta}${verify}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400&family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@600;700&display=swap">
<link rel="icon" type="image/png" sizes="48x48" href="/assets/img/favicon-48.png"><link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<link rel="stylesheet" href="/assets/style.css?v=${cssHash}">
${jsonLd({ '@context': 'https://schema.org', '@graph': graph })}
</head><body>
${header(cur || p)}
<main id="main">
${body}
</main>
${footer()}
<script type="application/json" id="tq-config">${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>
<script src="/assets/main.js?v=${jsHash}" defer></script>
</body></html>`;
  return html;
}

function emit(p, html, opts = {}) {
  const file = p === '/404.html' ? path.join(DIST, '404.html') : path.join(DIST, p, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  if (!opts.noSitemap) pages.push({ p, lastmod: opts.lastmod || BUILD_DATE, pri: opts.pri ?? 0.6, freq: opts.freq || 'monthly' });
}

/* ------------------------------------------------------------ components */
const ctaRow = (waMsg, label = 'Contact Us on WhatsApp', primary = ['Book Your Trial Class', '/enroll/?trial=1']) =>
  `<div class="cta-row"><a class="btn btn-p" href="${primary[1]}" data-cta="trial">${primary[0]}</a><a class="btn btn-wa" href="${waLink(waMsg)}" target="_blank" rel="noopener">${label}</a></div>`;

const faqItems = (items) => items.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><div class="ans"><p>${esc(f.a)}</p></div></details>`).join('\n');

const courseImg = (c) => c.image || `/assets/img/courses/${c.slug}.svg`;
function courseCard(c) {
  if (!c.photo) { const f = ['jpg','jpeg','webp','png'].map((e) => `${c.slug}.${e}`).find((n) => fs.existsSync(path.join(ROOT, 'assets/img/students', n))); if (f) c = { ...c, photo: '/assets/img/students/' + f }; }
  const ph = c.photo ? `<a class="thumb" href="/courses/${c.slug}/" tabindex="-1"><img src="${esc(c.photo)}" width="640" height="360" loading="lazy" alt="${esc(c.photo_alt || c.title)}"></a>` : '';
  return `<article class="card${ph ? ' course-card' : ''}">${ph}<h3><a href="/courses/${c.slug}/">${esc(c.title)}</a></h3><p>${esc(c.short)}</p><ul class="ticks">${c.outcomes.slice(0, 2).map((o) => `<li>${esc(o)}</li>`).join('')}</ul><div class="more"><a class="link" href="/courses/${c.slug}/">Learn more &rarr;</a><a class="btn btn-wa btn-sm" href="${waLink(waMsgCourse(c.title))}" target="_blank" rel="noopener">WhatsApp</a></div></article>`;
}

function priceCards(withCta = true) {
  const plans = pricing.plans.map((p) => {
    const rows = [p.classes && `<li><strong>Classes:</strong> ${esc(p.classes)}</li>`, p.duration && `<li><strong>Class length:</strong> ${esc(p.duration)}</li>`, p.discount && `<li><strong>Offer:</strong> ${esc(p.discount)}</li>`].filter(Boolean).join('');
    return `<article class="card price${p.badge ? ' pop' : ''}">${p.badge ? `<span class="tag">${esc(p.badge)}</span>` : ''}<h3>${esc(p.name)}</h3><p class="amt">${esc(p.price)} <small>${esc(p.period)}</small></p><ul class="ticks">${rows}${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>${withCta ? `<div class="more"><a class="btn btn-p btn-sm" href="/enroll/?plan=${encodeURIComponent(p.name)}" data-cta="plan_${esc(p.name)}">Enquire Now</a><a class="btn btn-wa btn-sm" href="${waLink(`Assalamu Alaikum, I am interested in the ${p.name} plan (${p.price} ${p.period}) at ${site.name}. Please share details.`)}" target="_blank" rel="noopener">WhatsApp</a></div>` : ''}</article>`;
  }).join('');
  const reg = pricing.regional.length ? `<div class="note"><strong>Regional guide:</strong> ${pricing.regional.map((r) => `${esc(r.country)}: ${esc(r.range)} ${esc(r.period)}`).join(' &nbsp;|&nbsp; ')}</div>` : '';
  return { plans: `<div class="grid g3">${plans}</div>`, note: `<p class="help center">${esc(pricing.currency_note)}</p>${reg}` };
}

const testimonialBlock = () => testimonials.length
  ? `<div class="grid g3">${testimonials.map((t) => `<figure class="card"><blockquote><p>&ldquo;${esc(t.text)}&rdquo;</p></blockquote><figcaption><strong>${esc(t.name)}</strong>${t.country ? `, ${esc(t.country)}` : ''}</figcaption></figure>`).join('')}</div>`
  : `<div class="empty"><p><strong>Parent and student reviews will appear here.</strong></p><p>We publish only genuine feedback that families have given us permission to share. We do not display invented reviews, ratings or student numbers.</p><p><a class="btn btn-o btn-sm" href="${waLink()}" target="_blank" rel="noopener">Ask us anything on WhatsApp</a></p></div>`;

const finalCta = (msg) => `<section class="cta dark pat-dark"><div class="wrap"><h2>Start Your Quran Learning Journey Today</h2><p>Tell us about the student, the level and the best time of day, and we will suggest a suitable teacher and schedule. No pressure and no obligation to enrol.</p><div class="cta-row"><a class="btn btn-g" href="/enroll/" data-cta="final_enquire">Enquire Now</a><a class="btn btn-wa" href="${waLink(msg)}" target="_blank" rel="noopener">WhatsApp Us</a></div></div></section>`;

/* ---------------------------------------------------------------- pages */
const SEARCH_ORG = { '@id': abs('/#organization') };

function buildHome() {
  const pr = priceCards();
  const main6 = ['online-quran-reading-classes', 'noorani-qaida-classes', 'quran-with-tajweed', 'hifz-ul-quran-program', 'quran-classes-for-kids', 'quran-classes-for-adults'].map((s) => byCourse[s]).filter(Boolean);
  const body = `
<section class="hero pat"><div class="wrap">
<div>
<span class="eyebrow">Online Quran Institute</span>
<h1>Learn the Holy Quran Online with Qualified Teachers</h1>
<p class="lead">Personalized Quran learning for children and adults with qualified teachers, flexible schedules and one-to-one live classes from anywhere in the world.</p>
${ctaRow(site.default_wa_message)}
</div>
<div class="hero-card">
${site.hero_image ? `<img src="${esc(site.hero_image)}" width="560" height="420" alt="A student learning Quran online with a teacher" fetchpriority="high">` : `<img src="/assets/img/logo-256.webp" width="150" height="150" alt="${esc(site.name)} logo" fetchpriority="high">`}
<p class="ar" lang="ar">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p>
<small>&ldquo;&hellip;and recite the Quran with measured recitation.&rdquo; (Quran 73:4)</small>
</div>
</div></section>

<section><div class="wrap"><div class="sec-h"><h2>Why learn with Tarteela</h2><p>${esc(site.name)} teaches Noorani Qaida, Quran reading, Tajweed, Hifz and Islamic studies through live one-to-one video classes, for students worldwide.</p></div>
<div class="grid g3">
<div class="card">${icon('user')}<h3>Qualified teachers</h3><p>Matched to the student's level and age.</p></div>
<div class="card">${icon('video')}<h3>One-to-one live classes</h3><p>The teacher listens and corrects every recitation.</p></div>
<div class="card">${icon('clock')}<h3>Flexible timings</h3><p>Lessons arranged in your local time.</p></div>
<div class="card">${icon('family')}<h3>Children and adults</h3><p>Programmes for every age and level.</p></div>
<div class="card">${icon('chart')}<h3>Progress updates</h3><p>Parents stay informed about what was learned.</p></div>
<div class="card">${icon('chat')}<h3>Easy to reach</h3><p>Talk to us directly on WhatsApp.</p></div>
</div></div></section>

<section class="alt"><div class="wrap"><div class="sec-h"><h2>Popular courses</h2></div>
<div class="grid g3">${main6.map(courseCard).join('')}</div>
<p class="center"><a class="btn btn-o" href="/courses/">See all 9 courses</a></p></div></section>

<section><div class="wrap"><div class="sec-h"><h2>How it works</h2></div>
<ol class="steps"><li><b>Send an enquiry</b>Form or WhatsApp.</li><li><b>Tell us your needs</b>Age, level and goals.</li><li><b>Pick teacher and time</b>We suggest a schedule.</li><li><b>Start learning</b>Live one-to-one lessons.</li><li><b>Get updates</b>Regular progress news.</li></ol></div></section>

${testimonials.length ? `<section class="alt"><div class="wrap"><div class="sec-h"><h2>What families say</h2></div>${testimonialBlock()}</div></section>` : ''}

<section class="${testimonials.length ? '' : 'alt'}"><div class="wrap"><div class="sec-h"><h2>Simple monthly plans</h2></div>${pr.plans}${pr.note}</div></section>

<section class="${testimonials.length ? 'alt' : ''}"><div class="wrap narrow"><div class="sec-h"><h2>Common questions</h2></div>${faqItems(faqs.slice(0, 4))}<p class="center"><a href="/faqs/">More questions &rarr;</a></p></div></section>

${finalCta(site.default_wa_message)}`;
  emit('/', layout({
    title: 'Online Quran Classes with Qualified Teachers | Tarteela',
    desc: 'Learn the Quran online with one-to-one live classes for kids and adults. Noorani Qaida, Tajweed, Hifz and more at flexible times. Book your trial class today.',
    path: '/', body,
    schema: [{ '@type': 'ItemList', name: 'Courses', itemListElement: courses.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`/courses/${c.slug}/`), name: c.title })) }],
  }), { pri: 1.0, freq: 'weekly' });
}

function buildCourses() {
  const body = `${crumbsHtml([['Courses']])}
<section class="page-h"><div class="wrap"><h1>Our Quran Courses</h1><p class="lead">Live, one-to-one online Quran programmes for children and adults. Pick a course to see who it suits, how lessons work and common questions.</p></div></section>
<section class="alt"><div class="wrap"><h2 class="sr">All courses</h2><div class="grid g3">${courses.map(courseCard).join('')}</div></div></section>
<section><div class="wrap narrow"><div class="chips"><a class="chip" href="/online-quran-classes/">Classes by country</a><a class="chip" href="/faqs/">FAQs</a><a class="chip" href="/blog/">Blog</a></div><h2>Not sure where to start?</h2><p>Most beginners start with Noorani Qaida or Quran reading, then add Tajweed. Students who already read fluently can move to Tajweed or Hifz. Send us a message with the student's age and current level and we will recommend a starting point.</p>${ctaRow(site.default_wa_message)}</div></section>
${finalCta(site.default_wa_message)}`;
  emit('/courses/', layout({
    title: 'Online Quran Courses for Kids & Adults | Tarteela',
    desc: 'Explore Tarteela courses: Noorani Qaida, Quran reading, Tajweed, Hifz, Islamic studies and duas. Live one-to-one online classes for every level.',
    path: '/courses/', body, crumbs: [['Courses', '/courses/']],
    schema: [{ '@type': 'CollectionPage', '@id': abs('/courses/#collection') }],
  }), { pri: 0.9 });

  for (const c of courses) {
    const rel = (c.related || []).map((s) => byCourse[s]).filter(Boolean);
    const sections = c.sections.map((s) => `<h2>${esc(s.h)}</h2>${(s.p || []).map((t) => `<p>${esc(t)}</p>`).join('')}${s.ul ? `<ul>${s.ul.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`).join('');
    const msg = waMsgCourse(c.title);
    const body2 = `${crumbsHtml([['Courses', '/courses/'], [c.title]])}
<section class="page-h pat"><div class="wrap"><span class="eyebrow">Course</span><h1>${esc(c.title)}</h1><p class="lead">${esc(c.short)}</p>
<div class="cta-row"><a class="btn btn-p" href="/enroll/?course=${encodeURIComponent(c.title)}" data-cta="course_enroll">Enquire about this course</a><a class="btn btn-wa" href="${waLink(msg)}" target="_blank" rel="noopener">WhatsApp about ${esc(c.nav)}</a></div></div></section>
<section><div class="wrap split"><div class="prose">
<div class="note"><strong>Quick answer:</strong> ${esc(c.answer)}</div>
<h2>What you will learn</h2><ul class="ticks">${c.outcomes.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
${sections}
<h2>Who this course is for</h2><ul>${c.who.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
<h2>Frequently asked questions</h2>${faqItems(c.faq)}
<h2>Class times and fees</h2><p>Class times are arranged in your local time. Typical monthly packages start from ${esc(pricing.plans[0].price)} per month; exact fees are confirmed on WhatsApp. See <a href="/pricing/">Pricing &amp; Packages</a>.</p>
<p>Available for families in ${countries.map((k) => `<a href="/online-quran-classes/${k.slug}/">${esc(k.name)}</a>`).join(', ')}.</p>
</div>
<aside class="side"><div class="card"><h3>Ask about ${esc(c.nav)}</h3><p>Tell us the student's age and level. We will suggest a teacher and schedule.</p><a class="btn btn-wa" href="${waLink(msg)}" target="_blank" rel="noopener">Chat on WhatsApp</a><a class="btn btn-o" href="/enroll/?course=${encodeURIComponent(c.title)}">Fill the enquiry form</a></div>
<div class="card"><h3>Other courses</h3><ul class="plain">${courses.filter((x) => x.slug !== c.slug).map((x) => `<li><a href="/courses/${x.slug}/">${esc(x.nav)}</a></li>`).join('')}</ul></div></div>
</aside></div></section>
${rel.length ? `<section class="alt"><div class="wrap"><div class="sec-h"><h2>Related courses</h2></div><div class="grid g3">${rel.map(courseCard).join('')}</div></div></section>` : ''}
${finalCta(msg)}`;
    const schema = [{
      '@type': 'Course', '@id': abs(`/courses/${c.slug}/#course`), name: c.title, description: c.answer,
      provider: SEARCH_ORG, educationalLevel: 'All levels', inLanguage: 'en', teaches: c.outcomes,
      url: abs(`/courses/${c.slug}/`),
      hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: 'Flexible: schedule agreed with each student' },
    }];
    if (site.faq_schema) schema.push({ '@type': 'FAQPage', mainEntity: c.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
    emit(`/courses/${c.slug}/`, layout({ title: c.meta_title, desc: c.meta_desc, path: `/courses/${c.slug}/`, body: body2, crumbs: [['Courses', '/courses/'], [c.title, `/courses/${c.slug}/`]], schema, cur: `/courses/${c.slug}/` }), { pri: 0.85 });
  }
}

function buildCountries() {
  const hubBody = `${crumbsHtml([['Online Quran Classes by Country']])}
<section class="page-h"><div class="wrap"><h1>Online Quran Classes by Country</h1><p class="lead">Live one-to-one Quran classes scheduled in your local time zone. Choose your country for local timing and fee guidance.</p></div></section>
<section class="alt"><div class="wrap"><h2 class="sr">Countries we serve</h2><div class="grid g4">${countries.map((c) => `<article class="card"><h3><a href="/online-quran-classes/${c.slug}/">${esc(c.name)}</a></h3><p>${esc(c.timezone.split('. ')[0])}.</p><div class="more"><a class="link" href="/online-quran-classes/${c.slug}/">Online Quran classes in ${esc(c.name)} &rarr;</a></div></article>`).join('')}</div></div></section>
${finalCta(site.default_wa_message)}`;
  emit('/online-quran-classes/', layout({
    title: 'Online Quran Classes Worldwide by Country | Tarteela',
    desc: 'Online Quran classes for families in Kuwait, Oman, Saudi Arabia, UAE, UK, USA, Canada, Australia, Pakistan, Germany and Norway, scheduled in your local time zone.',
    path: '/online-quran-classes/', body: hubBody, crumbs: [['Online Quran Classes by Country', '/online-quran-classes/']],
  }), { pri: 0.8 });

  for (const k of countries) {
    const p = `/online-quran-classes/${k.slug}/`;
    const msg = waMsgCountry(k.name);
    const others = countries.filter((x) => x.slug !== k.slug);
    const body = `${crumbsHtml([['Online Quran Classes by Country', '/online-quran-classes/'], [k.name]])}
<section class="page-h pat"><div class="wrap"><span class="eyebrow">${esc(k.name)}</span><h1>Online Quran Classes in ${esc(k.name)}</h1><p class="lead">${esc(k.answer)}</p>
<div class="cta-row"><a class="btn btn-p" href="/enroll/?country=${encodeURIComponent(k.name)}" data-cta="country_enroll">Book Your Trial Class</a><a class="btn btn-wa" href="${waLink(msg)}" target="_blank" rel="noopener">WhatsApp from ${esc(k.name)}</a></div></div></section>
<section><div class="wrap split"><div class="prose">
<h2>Quran learning for families in ${esc(k.name)}</h2><p>${esc(k.intro)}</p>
<h2>Who our ${esc(k.name)} classes help</h2><ul>${k.needs.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
<h2>Class timings and time zone</h2><p>${esc(k.timezone)}</p><ul>${k.timings.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
<h2>Courses popular with families in ${esc(k.name)}</h2><div class="grid g2">${k.courses.map((s) => byCourse[s]).filter(Boolean).map(courseCard).join('')}</div>
<h2>Fees</h2><p>${esc(k.fee)} <a href="/pricing/">See Pricing &amp; Packages</a>.</p>
<h2>Frequently asked questions: Quran classes in ${esc(k.name)}</h2>${faqItems(k.faq)}
<h2>Classes in other countries</h2><p>${others.map((x) => `<a href="/online-quran-classes/${x.slug}/">${esc(x.name)}</a>`).join(' &middot; ')}</p>
</div>
<aside class="side"><div class="card"><h3>Start from ${esc(k.name)}</h3><p>Share the student's age, level and your preferred time. We reply on WhatsApp.</p><a class="btn btn-wa" href="${waLink(msg)}" target="_blank" rel="noopener">Chat on WhatsApp</a><a class="btn btn-o" href="/enroll/?country=${encodeURIComponent(k.name)}">Enrollment form</a></div>
<div class="card"><h3>Explore</h3><ul class="plain"><li><a href="/courses/">All courses</a></li><li><a href="/pricing/">Pricing</a></li><li><a href="/faqs/">FAQs</a></li><li><a href="/blog/">Blog</a></li></ul></div></aside></div></section>
${finalCta(msg)}`;
    const schema = [{ '@type': 'Service', '@id': abs(p) + '#service', name: `Online Quran Classes in ${k.name}`, serviceType: 'Online Quran education', provider: SEARCH_ORG, areaServed: { '@type': 'Country', name: k.name }, description: k.answer }];
    if (site.faq_schema) schema.push({ '@type': 'FAQPage', mainEntity: k.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
    emit(p, layout({ title: k.meta_title, desc: k.meta_desc, path: p, body, crumbs: [['Online Quran Classes by Country', '/online-quran-classes/'], [k.name, p]], schema }), { pri: 0.8 });
  }
}

function buildPricing() {
  const pr = priceCards();
  const feeFaqs = faqs.filter((f) => f.cat === 'Schedule & fees');
  const body = `${crumbsHtml([['Pricing & Packages']])}
<section class="page-h pat"><div class="wrap"><h1>Pricing &amp; Packages</h1><p class="lead">Clear monthly plans for one-to-one live Quran classes. We confirm the exact fee, classes per week and class length with you before you begin.</p></div></section>
<section><div class="wrap"><h2 class="sr">Monthly plans</h2>${pr.plans}${pr.note}</div></section>
<section class="alt"><div class="wrap narrow prose"><h2>What affects the monthly fee</h2><ul><li>The programme (for example Noorani Qaida, Tajweed or Hifz).</li><li>The number of classes per week and the length of each class.</li><li>Your country and the time of day you prefer.</li></ul>
<h2>Regional fee guide</h2><ul>${pricing.regional.map((r) => `<li><strong>${esc(r.country)}:</strong> ${esc(r.range)} ${esc(r.period)}</li>`).join('')}<li>Other countries: the plans above in USD, confirmed on WhatsApp.</li></ul>
<p>Payment methods and any current offers are shared on WhatsApp so you always receive up-to-date information.</p>
${ctaRow(site.default_wa_message, 'Ask about fees on WhatsApp', ['Enquire Now', '/enroll/'])}
<h2>Fee questions</h2>${faqItems(feeFaqs)}</div></section>
${finalCta(site.default_wa_message)}`;
  emit('/pricing/', layout({
    title: 'Online Quran Class Fees & Packages | Tarteela',
    desc: 'Simple monthly Quran class plans from $30, with regional guides for Kuwait and Oman. One-to-one live lessons; exact fees confirmed on WhatsApp.',
    path: '/pricing/', body, crumbs: [['Pricing & Packages', '/pricing/']],
    schema: [{ '@type': 'Service', '@id': abs('/pricing/') + '#service', name: 'Online Quran classes', provider: SEARCH_ORG, serviceType: 'Online Quran education', areaServed: countries.map((c) => ({ '@type': 'Country', name: c.name })), hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Monthly plans', itemListElement: pricing.plans.filter((p) => /\d/.test(p.price)).map((p) => ({ '@type': 'Offer', name: p.name + ' plan', description: [p.classes, p.duration].filter(Boolean).join(', ') || undefined, priceSpecification: { '@type': 'UnitPriceSpecification', price: p.price.replace(/[^0-9.]/g, ''), priceCurrency: /\$/.test(p.price) ? 'USD' : undefined, unitText: 'MONTH' } })) } }],
  }), { pri: 0.8 });
}

function buildFaqs() {
  const cats = [...new Set(faqs.map((f) => f.cat))];
  const body = `${crumbsHtml([['FAQs']])}
<section class="page-h"><div class="wrap"><h1>Frequently Asked Questions</h1><p class="lead">Straight answers to the questions parents and students ask when choosing online Quran classes.</p>
<div class="chips">${cats.map((c) => `<a class="chip" href="#${slugify(c)}">${esc(c)}</a>`).join('')}</div></div></section>
<section class="alt"><div class="wrap narrow">${cats.map((c) => `<h2 id="${slugify(c)}">${esc(c)}</h2>${faqItems(faqs.filter((f) => f.cat === c))}`).join('')}
<div class="note">Did not find your answer? <a href="${waLink()}" target="_blank" rel="noopener">Message us on WhatsApp</a> or <a href="/contact/">contact us</a>.</div></div></section>
${finalCta(site.default_wa_message)}`;
  const schema = site.faq_schema ? [{ '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }] : [];
  emit('/faqs/', layout({
    title: 'Online Quran Classes FAQs for Parents | Tarteela',
    desc: 'Answers to common questions about online Quran classes: trial classes, teachers, timings, fees, progress updates, child privacy and how to enrol.',
    path: '/faqs/', body, crumbs: [['FAQs', '/faqs/']], schema,
  }), { pri: 0.7 });
}

function enrollForm() {
  return `<form id="enquiry-form" class="form" novalidate>
<div class="fld"><label for="f-name">Your name *</label><input id="f-name" name="name" type="text" autocomplete="name" required maxlength="80"><span class="err">Please enter your name.</span></div>
<div class="fld"><label for="f-wa">WhatsApp number (with country code) *</label><input id="f-wa" name="whatsapp" type="tel" inputmode="tel" autocomplete="tel" placeholder="+965 1234 5678" required maxlength="24"><span class="err">Enter a valid number with country code.</span></div>
<div class="fld"><label for="f-course">Course *</label><select id="f-course" name="course" required><option value="">Choose a course</option>${courses.map((c) => `<option>${esc(c.title)}</option>`).join('')}<option>Not sure - need guidance</option></select><span class="err">Please choose a course.</span></div>
<details class="more-details"><summary>Add more details (optional)</summary>
<div class="row"><div class="fld"><label for="f-country">Country</label><select id="f-country" name="country" autocomplete="country-name"><option value="">Select country</option>${[...countries.map((c) => c.name), 'Other'].map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
<div class="fld"><label for="f-age">Student age</label><input id="f-age" name="age" type="number" min="3" max="100" inputmode="numeric"><span class="err">Enter an age between 3 and 100.</span></div></div>
<div class="row"><div class="fld"><label for="f-students">Number of students</label><input id="f-students" name="students" type="number" min="1" max="10" value="1" inputmode="numeric"><span class="err">Enter 1 to 10.</span></div>
<div class="fld"><label for="f-gender">Preferred teacher</label><select id="f-gender" name="gender"><option value="">No preference</option><option>Female teacher</option><option>Male teacher</option></select></div></div>
<div class="fld"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" maxlength="120"><span class="err">Please enter a valid email.</span></div>
<div class="fld"><label for="f-timing">Preferred class time</label><input id="f-timing" name="timing" type="text" placeholder="e.g. weekdays 5-7 pm" maxlength="120"></div>
<div class="fld"><label for="f-msg">Message</label><textarea id="f-msg" name="message" maxlength="800"></textarea></div>
</details>
<div class="hp" aria-hidden="true"><label>Leave this field empty<input name="website" type="text" tabindex="-1" autocomplete="off"></label></div>
<button class="btn btn-p" type="submit">Send Enquiry</button>
<p class="help">We use your details only to reply. <a href="/privacy-policy/">Privacy Policy</a></p>
</form>
<div class="ok" id="form-ok" tabindex="-1" role="status" aria-live="polite">
<h2>Thank you. Jazakum Allahu khayran.</h2>
<p id="ok-saved" hidden>Your enquiry has been received. We will contact you on WhatsApp.</p>
<p id="ok-wa" hidden>Your enquiry is ready. Tap the button below and press Send in WhatsApp so that it reaches us.</p>
<p><a class="btn btn-wa" id="form-wa" href="${waLink()}" target="_blank" rel="noopener">Send details on WhatsApp</a></p></div>
<noscript><p class="note">JavaScript is off. <a href="${waLink()}">Message us directly on WhatsApp</a> instead.</p></noscript>`;
}

function buildEnroll() {
  const body = `${crumbsHtml([['Enroll Now']])}
<section class="page-h pat"><div class="wrap"><h1>Enroll Now: Book Your Trial Class</h1><p class="lead">Tell us about the student and we will reply on WhatsApp with a suggested teacher and schedule.</p></div></section>
<section><div class="wrap split"><div><h2 class="sr">Enrollment form</h2>${enrollForm()}</div>
<aside class="side"><div class="card"><h3>Prefer WhatsApp?</h3><p>Message us directly and we will guide you.</p><a class="btn btn-wa" href="${waLink()}" target="_blank" rel="noopener">WhatsApp ${esc(site.whatsapp_display)}</a></div>
<div class="card"><h3>What happens next</h3><ol class="plain"><li>We read your enquiry.</li><li>We confirm level, teacher and timings with you.</li><li>You begin lessons when you are ready.</li></ol></div></aside></div></section>`;
  emit('/enroll/', layout({
    title: 'Enroll in Online Quran Classes | Book a Trial Class',
    desc: 'Send your enquiry for online Quran classes: choose the course, teacher preference and timings, and we will reply on WhatsApp.',
    path: '/enroll/', body, crumbs: [['Enroll Now', '/enroll/']], type: 'ContactPage',
  }), { pri: 0.8 });
}

function buildContact() {
  const body = `${crumbsHtml([['Contact Us']])}
<section class="page-h pat"><div class="wrap"><h1>Contact ${esc(site.name)}</h1><p class="lead">The fastest way to reach us is WhatsApp. You can also send an enrollment enquiry and we will reply to you.</p></div></section>
<section><div class="wrap split"><div class="prose"><h2>Get in touch</h2>
<ul><li><strong>WhatsApp:</strong> <a href="${waLink()}" target="_blank" rel="noopener">${esc(site.whatsapp_display)}</a></li>${site.email ? `<li><strong>Email:</strong> <a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>` : ''}<li><strong>Classes:</strong> Live online, worldwide</li><li><strong>Our base time zone:</strong> ${esc(site.base_timezone_label)}. We schedule classes in your local time.</li></ul>
${site.address ? `<p><strong>Address:</strong> ${esc(site.address)}</p>` : ''}
<h2>What to include in your message</h2><ul><li>The student's age and current Quran level.</li><li>The course you are interested in.</li><li>Your country and the times that suit you.</li><li>Whether you would like a female or male teacher.</li></ul>
${ctaRow(site.default_wa_message, 'Message on WhatsApp', ['Enroll Now', '/enroll/'])}
<h2>Learn more before you write</h2><p>See our <a href="/faqs/">FAQs</a>, <a href="/pricing/">pricing</a> and <a href="/courses/">courses</a>.</p></div>
<aside class="side"><div class="card"><h3>Send an enquiry</h3><p>Prefer a form? It takes a minute.</p><a class="btn btn-p" href="/enroll/">Open enrollment form</a></div></aside></div></section>`;
  emit('/contact/', layout({
    title: 'Contact Tarteela Online Quran Institute | WhatsApp',
    desc: 'Contact Tarteela Online Quran Institute on WhatsApp or send an enrollment enquiry for one-to-one online Quran classes for kids and adults.',
    path: '/contact/', body, crumbs: [['Contact Us', '/contact/']], type: 'ContactPage',
  }), { pri: 0.7 });
}

function mdPage({ file, p, title, desc, crumbLabel, extraAfter = '', pri = 0.5, lead = '', h1 = '' }) {
  const raw = fs.readFileSync(path.join(ROOT, 'content/pages', file), 'utf8');
  const { meta, body } = frontMatter(raw);
  const { html } = md(body);
  const updated = meta.updated || site.published;
  const out = `${crumbsHtml([[crumbLabel]])}
<section class="page-h pat"><div class="wrap"><h1>${esc(h1 || meta.h1 || title)}</h1>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}</div></section>
<section><div class="wrap narrow prose">${html}<p class="help">Last updated: ${fmtDate(updated)}</p></div></section>${extraAfter}`;
  emit(p, layout({ title: meta.title || title, desc: meta.description || desc, path: p, body: out, crumbs: [[crumbLabel, p]], type: p === '/about/' ? 'AboutPage' : 'WebPage', modified: updated }), { pri, lastmod: updated });
}

function teacherBlock() {
  if (!teachers.length) return `<section class="alt"><div class="wrap narrow"><h2>Our teachers</h2><div class="empty"><p><strong>Teacher profiles are shared during enquiry.</strong></p><p>Ask us about a teacher's qualifications and experience before you begin. Individual profiles will be published here once each teacher has given consent.</p><p><a class="btn btn-wa btn-sm" href="${waLink('Assalamu Alaikum, I would like to know about the teachers and their qualifications at ' + site.name + '.')}" target="_blank" rel="noopener">Ask about teachers</a></p></div></div></section>`;
  return `<section class="alt"><div class="wrap"><div class="sec-h"><h2>Our teachers</h2></div><div class="grid g3">${teachers.map((t) => `<article class="card"><h3>${esc(t.name)}</h3><p class="meta">${esc(t.experience || '')}</p><ul class="ticks">${(t.qualifications || []).map((q) => `<li>${esc(q)}</li>`).join('')}</ul><p>${esc(t.bio || '')}</p><p class="meta">Teaches: ${esc((t.teaches || []).join(', '))}</p></article>`).join('')}</div></div></section>`;
}

/* ------------------------------------------------------------------ blog */
const CATS = {
  'Choosing a Quran Academy': { glyph: 'ق', hue: '#0b6b4d' },
  'Tajweed & Recitation': { glyph: 'ت', hue: '#0a5c64' },
  'Hifz': { glyph: 'ح', hue: '#14583a' },
  'Parents & Routine': { glyph: 'م', hue: '#2f6b3a' },
  'Beginners & Adults': { glyph: 'أ', hue: '#0b5a4a' },
  'Families by Country': { glyph: 'ع', hue: '#18624f' },
};
const COVER_IMG = { 'Choosing a Quran Academy': 'online-quran-reading-classes', 'Tajweed & Recitation': 'quran-with-tajweed', 'Hifz': 'hifz-ul-quran-program', 'Parents & Routine': 'quran-classes-for-kids', 'Beginners & Adults': 'noorani-qaida-classes', 'Families by Country': 'world' };
const coverSrc = (cat) => `/assets/img/courses/${COVER_IMG[cat] || 'online-quran-reading-classes'}.svg`;
function coverSVG(cat) {
  const c = CATS[cat] || CATS['Choosing a Quran Academy'];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640" width="1280" height="640"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.hue}"/><stop offset="1" stop-color="#064e3b"/></linearGradient><pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M40 6l9.6 14.4L66 16l-4.4 16.4L74 40 61.6 47.6 66 64l-16.4-4.4L40 74l-9.6-14.4L14 64l4.4-16.4L6 40l12.4-7.6L14 16l16.4 4.4z" fill="none" stroke="#c9a24a" stroke-opacity=".22" stroke-width="1.4"/></pattern></defs><rect width="1280" height="640" fill="url(#g)"/><rect width="1280" height="640" fill="url(#p)"/><text x="640" y="400" text-anchor="middle" font-family="Amiri,'Noto Naskh Arabic','Traditional Arabic',serif" font-size="320" fill="#fff" fill-opacity=".92">${c.glyph}</text><rect x="560" y="470" width="160" height="6" rx="3" fill="#c9a24a"/></svg>`;
}

function loadPosts() {
  const dir = path.join(ROOT, 'content/posts');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
    const { meta, body } = frontMatter(fs.readFileSync(path.join(dir, f), 'utf8'));
    const slug = meta.slug || f.replace(/\.md$/, '');
    const { html, toc } = md(body);
    const words = body.split(/\s+/).length;
    return { ...meta, slug, html, toc, words, minutes: Math.max(1, Math.round(words / 200)), category: meta.category || 'Choosing a Quran Academy', author: meta.author || `${site.short_name} Editorial Team`, published: meta.published || site.published, updated: meta.updated || meta.published || site.published };
  }).sort((a, b) => (b.published + b.slug).localeCompare(a.published + a.slug));
}

function postCard(p) {
  return `<article class="card post-card" data-post data-cat-of="${esc(p.category)}" data-text="${esc((p.title + ' ' + p.description + ' ' + p.category).toLowerCase())}"><a href="/blog/${p.slug}/" tabindex="-1" aria-hidden="true"><img src="${coverSrc(p.category)}" width="800" height="450" alt="" loading="lazy" decoding="async"></a><div class="in"><span class="meta">${esc(p.category)} &middot; ${p.minutes} min read</span><h3><a href="/blog/${p.slug}/">${esc(p.title)}</a></h3><p>${esc(p.description)}</p><div class="more"><a class="link" href="/blog/${p.slug}/">Read article &rarr;</a></div></div></article>`;
}

function buildBlog() {
  const posts = loadPosts();

  const usedCats = Object.keys(CATS).filter((c) => posts.some((p) => p.category === c));
  const chips = `<div class="chips" role="group" aria-label="Filter by category"><button class="chip" type="button" data-cat="all" aria-pressed="true">All</button>${usedCats.map((c) => `<button class="chip" type="button" data-cat="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}</div>`;
  const body = `${crumbsHtml([['Blog']])}
<section class="page-h"><div class="wrap"><h1>Quran Learning Blog</h1><p class="lead">Practical guides for parents and students on choosing Quran classes, Tajweed, Hifz and building a daily routine.</p>
<label class="sr" for="blog-search">Search articles</label><input class="search" id="blog-search" type="search" placeholder="Search articles..." autocomplete="off">${chips}<p id="blog-count" class="help" role="status"></p></div></section>
<section class="alt"><div class="wrap"><h2 class="sr">Articles</h2><div class="grid g3">${posts.map(postCard).join('')}</div></div></section>
${finalCta(site.default_wa_message)}`;
  emit('/blog/', layout({
    title: 'Quran Learning Blog for Parents & Students | Tarteela',
    desc: 'Helpful guides on online Quran classes, Tajweed, Hifz, Noorani Qaida and daily Quran routines for children, adults and busy families.',
    path: '/blog/', body, crumbs: [['Blog', '/blog/']], type: 'CollectionPage',
  }), { pri: 0.8, freq: 'weekly' });

  for (const cat of usedCats) {
    const p = `/blog/category/${slugify(cat)}/`, list = posts.filter((x) => x.category === cat);
    const b = `${crumbsHtml([['Blog', '/blog/'], [cat]])}<section class="page-h"><div class="wrap"><h1>${esc(cat)}</h1><p class="lead">Articles in this category.</p></div></section><section class="alt"><div class="wrap"><h2 class="sr">Articles</h2><div class="grid g3">${list.map(postCard).join('')}</div><p class="center"><a href="/blog/">&larr; All articles</a></p></div></section>`;
    emit(p, layout({ title: `${cat} Articles | Tarteela Blog`, desc: `Read Tarteela's guides on ${cat.toLowerCase()}: practical, parent-friendly advice about learning the Quran online.`, path: p, body: b, crumbs: [['Blog', '/blog/'], [cat, p]], type: 'CollectionPage' }), { pri: 0.5 });
  }

  const titleBySlug = Object.fromEntries(posts.map((p) => [p.slug, p]));
  for (const post of posts) {
    const p = `/blog/${post.slug}/`;
    let related = (post.related ? post.related.split(',').map((s) => s.trim()) : []).map((s) => titleBySlug[s]).filter(Boolean);
    if (related.length < 3) related = [...related, ...posts.filter((x) => x.slug !== post.slug && !related.includes(x)).sort((a, b) => (b.category === post.category) - (a.category === post.category))].slice(0, 3);
    const coursesLinked = (post.courses ? post.courses.split(',').map((s) => s.trim()) : []).map((s) => byCourse[s]).filter(Boolean);
    const toc = post.toc.length >= 4 ? `<nav class="toc" aria-label="In this article"><strong>In this article</strong><ol>${post.toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></nav>` : '';
    const reviewer = site.editorial_reviewer ? ` Reviewed by ${esc(site.editorial_reviewer)}.` : '';
    const body = `${crumbsHtml([['Blog', '/blog/'], [post.title]])}
<article><section class="page-h"><div class="wrap narrow"><a class="chip" href="/blog/category/${slugify(post.category)}/">${esc(post.category)}</a><h1>${esc(post.title)}</h1>
<p class="meta">By ${esc(post.author)} &middot; Published <time datetime="${post.published}">${fmtDate(post.published)}</time>${post.updated !== post.published ? ` &middot; Updated <time datetime="${post.updated}">${fmtDate(post.updated)}</time>` : ''} &middot; ${post.minutes} min read</p></div></section>
<section><div class="wrap narrow prose">
<img class="article-hero" src="${coverSrc(post.category)}" width="800" height="450" alt="" decoding="async">
${post.summary ? `<div class="note"><strong>Quick answer:</strong> ${esc(post.summary)}</div>` : ''}
${toc}
${post.html}
${coursesLinked.length ? `<h2>Related courses</h2><ul>${coursesLinked.map((c) => `<li><a href="/courses/${c.slug}/">${esc(c.title)}</a>: ${esc(c.short)}</li>`).join('')}</ul>` : ''}
<div class="card author"><p><strong>About this article.</strong> Written by the ${esc(site.name)} editorial team to help parents and students make informed decisions about Quran learning.${reviewer} We aim to keep guidance accurate and practical; for matters of religious ruling, please consult a qualified scholar.</p></div>
<div class="cta-row"><a class="btn btn-p" href="/enroll/" data-cta="article_enroll">Book Your Trial Class</a><a class="btn btn-wa" href="${waLink(`Assalamu Alaikum, I read "${post.title}" on your website and would like to know more about Quran classes at ${site.name}.`)}" target="_blank" rel="noopener">Ask on WhatsApp</a></div>
</div></section></article>
<section class="alt"><div class="wrap"><div class="sec-h"><h2>Related articles</h2></div><div class="grid g3">${related.slice(0, 3).map(postCard).join('')}</div></div></section>`;
    const schema = [{
      '@type': 'BlogPosting', '@id': abs(p) + '#article', headline: post.title, description: post.description,
      image: [abs('/assets/img/og-default.png')], datePublished: post.published, dateModified: post.updated,
      author: { '@type': 'Organization', name: post.author, url: abs('/about/') }, publisher: SEARCH_ORG,
      mainEntityOfPage: { '@id': abs(p) + '#webpage' }, articleSection: post.category, wordCount: post.words, inLanguage: 'en',
    }];
    emit(p, layout({ title: post.title.length > 52 ? post.title : `${post.title} | Tarteela`, desc: post.description, path: p, body, crumbs: [['Blog', '/blog/'], [post.title, p]], schema, type: 'WebPage', ogType: 'article', cur: '/blog/', modified: post.updated, extraMeta: `<meta property="article:published_time" content="${post.published}"><meta property="article:modified_time" content="${post.updated}"><meta property="article:section" content="${esc(post.category)}"><meta property="article:author" content="${esc(post.author)}">\n` }), { pri: 0.7, lastmod: post.updated });
  }
  return posts;
}

function build404() {
  const body = `<section class="page-h pat"><div class="wrap narrow center"><h1>Page not found</h1><p class="lead">Sorry, we could not find that page. It may have moved.</p><div class="cta-row"><a class="btn btn-p" href="/">Go to home</a><a class="btn btn-o" href="/courses/">Browse courses</a><a class="btn btn-wa" href="${waLink()}" target="_blank" rel="noopener">WhatsApp us</a></div></div></section>`;
  emit('/404.html', layout({ title: 'Page Not Found | Tarteela Online Quran Institute', desc: 'The page you are looking for could not be found. Browse our online Quran courses or contact Tarteela on WhatsApp for help.', path: '/404/', body, noindex: true }), { noSitemap: true });
}

function buildFiles(posts) {
  const urls = pages.map((u) => `<url><loc>${abs(u.p)}</loc><lastmod>${u.lastmod}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.pri.toFixed(1)}</priority></url>`).join('\n');
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  const ai = ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Perplexity-User', 'Claude-SearchBot', 'Claude-User', 'Googlebot', 'Bingbot'];
  const train = site.block_ai_training ? ['GPTBot', 'Google-Extended', 'CCBot', 'ClaudeBot'] : [];
  fs.writeFileSync(path.join(DIST, 'robots.txt'), `# ${site.name}\n# Search and AI-search crawlers are explicitly welcome on public pages.\n${ai.map((a) => `User-agent: ${a}\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n`).join('\n')}\n${train.map((a) => `User-agent: ${a}\nDisallow: /\n`).join('\n')}${train.length ? '\n' : ''}User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${abs('/sitemap.xml')}\n`);
  // (blog feed is written below)
  fs.writeFileSync(path.join(DIST, 'site.webmanifest'), JSON.stringify({ name: site.name, short_name: site.short_name, start_url: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#0b6b4d', icons: [{ src: '/assets/img/icon-192.png', sizes: '192x192', type: 'image/png' }] }));
  const xe = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  fs.writeFileSync(path.join(DIST, 'feed.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${xe(site.name)} Blog</title><link>${abs('/blog/')}</link><atom:link href="${abs('/feed.xml')}" rel="self" type="application/rss+xml"/><description>Guides for parents and students on learning the Quran online.</description><language>en</language>\n${posts.map((p) => `<item><title>${xe(p.title)}</title><link>${abs('/blog/' + p.slug + '/')}</link><guid isPermaLink="true">${abs('/blog/' + p.slug + '/')}</guid><pubDate>${new Date(p.updated + 'T00:00:00Z').toUTCString()}</pubDate><category>${xe(p.category)}</category><description>${xe(p.description)}</description></item>`).join('\n')}\n</channel></rss>\n`);
  if (!/YOUR-DOMAIN/.test(site.url)) fs.writeFileSync(path.join(DIST, 'CNAME'), new URL(site.url).hostname + '\n');
  fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
  if (/^[A-Za-z0-9-]{8,64}$/.test(site.indexnow_key || '')) fs.writeFileSync(path.join(DIST, site.indexnow_key + '.txt'), site.indexnow_key);
  // llms.txt: optional plain-language site guide for AI tools (not a ranking factor)
  fs.writeFileSync(path.join(DIST, 'llms.txt'), `# ${site.name}\n\n> ${site.tagline} One-to-one live online Quran classes for children and adults worldwide.\n\nContact: WhatsApp ${site.whatsapp_display} (${waLink().split('?')[0]})\n\n## Courses\n${courses.map((c) => `- [${c.title}](${abs(`/courses/${c.slug}/`)}): ${c.short}`).join('\n')}\n\n## Countries\n${countries.map((c) => `- [Online Quran classes in ${c.name}](${abs(`/online-quran-classes/${c.slug}/`)})`).join('\n')}\n\n## Key pages\n- [About](${abs('/about/')})\n- [Pricing](${abs('/pricing/')})\n- [FAQs](${abs('/faqs/')})\n- [Blog](${abs('/blog/')})\n- [Contact](${abs('/contact/')})\n`);
  fs.writeFileSync(path.join(DIST, '_headers'), `/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Strict-Transport-Security: max-age=31536000; includeSubDomains\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`);
}

/* ------------------------------------------------------------------ main */
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.cpSync(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true });

buildHome();
buildCourses();
buildCountries();
buildPricing();
buildFaqs();
buildEnroll();
buildContact();
mdPage({ file: 'about.md', p: '/about/', title: 'About Tarteela Online Quran Institute', desc: 'Learn about Tarteela Online Quran Institute: how we teach Quran online, how teachers are matched, parent communication, progress updates and child privacy.', crumbLabel: 'About Us', pri: 0.8, lead: 'A caring online Quran learning institute for children, adults and families worldwide.', extraAfter: teacherBlock() });
mdPage({ file: 'privacy-policy.md', p: '/privacy-policy/', title: 'Privacy Policy | Tarteela Online Quran Institute', desc: 'How Tarteela Online Quran Institute collects, uses and protects personal information, including children\'s data, enquiry forms, WhatsApp and analytics cookies.', crumbLabel: 'Privacy Policy', h1: 'Privacy Policy' });
mdPage({ file: 'terms-and-conditions.md', p: '/terms-and-conditions/', title: 'Terms and Conditions | Tarteela Online Quran Institute', desc: 'Terms and conditions for online Quran classes at Tarteela Online Quran Institute, covering enrollment, fees, scheduling, conduct and use of this website.', crumbLabel: 'Terms & Conditions', h1: 'Terms and Conditions' });
const posts = buildBlog();
build404();
buildFiles(posts);

console.log(`Built ${pages.length} indexable pages -> ${path.relative(ROOT, DIST)}/`);
if (placeholderDomain) console.log('NOTE: site.url is still the placeholder. Set "url" in data/site.json (or SITE_URL) before deploying.');
if (warnings.length) { console.log('Warnings:'); warnings.forEach((w) => console.log(' - ' + w)); }
