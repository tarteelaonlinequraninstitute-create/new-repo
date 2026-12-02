# Technical audit (run 2026-11-28)

Command: `node build.mjs && node scripts/audit.mjs` (repeatable any time).

| Area | Result |
|---|---|
| Pages built | 50 (49 indexable + 404); sitemap lists all 49 |
| Broken links / anchors / assets | 4,219 checked, 0 broken |
| Metadata | Title, description, canonical, Open Graph, Twitter on every page; no duplicates; lengths within range |
| Headings | One H1 per page, no skipped levels |
| Structured data | 50 JSON-LD blocks parse; required types present (Organization, WebSite, WebPage, Breadcrumb, Course, BlogPosting) |
| Robots / indexing | Sitemap line present, OAI-SearchBot and other search bots allowed, admin/API disallowed |
| Accessibility | All images have alt, all form controls labelled, external links use rel=noopener |
| WhatsApp | Every wa.me link uses 923376058504 |
| Responsive | Desktop (1280) and phone (390) checked in Chromium: no horizontal overflow, no console errors |
| Form | Valid, invalid, honeypot, too-fast, rate-limit, bad-origin, wrong content-type cases tested; WhatsApp hand-off opens; storage file is mode 600 |
| Admin / security | Unauthenticated redirect, wrong password, CSRF rejection, invalid JSON rejected, path traversal blocked (static and editor), CSV formula injection neutralised, CSP/HSTS/frame headers present |

## Not verifiable offline (do after deployment)
- Google Rich Results Test / Schema validator, PageSpeed Insights / Core Web Vitals on the live URL.
- Host/CDN bot settings (Cloudflare etc.) not blocking OAI-SearchBot or Bingbot.
- Real domain in `site.url`; HTTPS certificate.
- Hero visual is the logo plus the Arabic ayah; no stock photo was added (none available offline, and a real photo of your classes is preferable).
