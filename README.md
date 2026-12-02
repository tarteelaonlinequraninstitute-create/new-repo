# Tarteela Online Quran Institute - Website

Fast, server-free-by-default site: a zero-dependency static generator (`build.mjs`) plus a small secure Node server (`server.mjs`) for the enquiry form and the admin dashboard. Needs only **Node 20+**; there is nothing to `npm install`.

## What is included
- 50 pages: Home, About, Courses hub + 9 course pages, 8 country pages + hub, Pricing, FAQs, Blog (15 articles, 6 category pages, search), Contact, Enroll, Privacy, Terms, 404.
- WhatsApp everywhere (floating button, mobile bottom bar, per-course and per-country pre-filled messages, form hand-off). Number: +923376058504.
- Enquiry form: client + server validation, honeypot, minimum-fill-time, rate limit, origin check, private storage, WhatsApp fallback.
- SEO/GEO: titles/descriptions, canonicals, Open Graph, sitemap.xml, robots.txt (allows OAI-SearchBot and other search crawlers), llms.txt, JSON-LD.
- Analytics hooks (GA4/GTM/Meta Pixel) loaded only after cookie consent.

## Run locally (easiest: double-click START-WINDOWS.bat, or run ./start-mac-linux.sh)
Do NOT open dist/index.html directly; pages need the server. Change the default admin password before going live.
```
node build.mjs                      # generates ./dist
ADMIN_PASSWORD='choose-a-long-password' node server.mjs   # http://localhost:3000
node scripts/audit.mjs              # technical audit
```

## Deploy (recommended: any Node host, e.g. Render, Railway, Fly.io, a VPS)
1. Upload this folder (or push to Git). Start command: `node server.mjs`. Build command (optional): `node build.mjs`.
2. Set environment variables from `.env.example`: `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH` from `npm run hash-password -- "pw"`), `SITE_URL=https://your-domain`, `TRUST_PROXY=1`, `FORCE_HTTPS=1`, `STORAGE_DIR` pointing at a **persistent disk** (enquiries and backups live there; content edits made in the admin are written to `data/` and `content/`, so also keep those on persistent storage, or edit locally and redeploy).
3. Point your domain at the host; HTTPS is provided by the host/CDN.
4. Set the real domain: Admin > Site settings > Website URL (or `SITE_URL`). Rebuild. The sitemap and canonicals use it.
5. Submit `https://your-domain/sitemap.xml` in Google Search Console and Bing Webmaster Tools.

### Static-only hosting (Netlify, Cloudflare Pages, GitHub Pages)
Run `node build.mjs` and publish `dist/`. The admin and `/api/enquiry` will not exist, so the form falls back to WhatsApp only (still works). To also store enquiries, set `form_endpoint` in `data/site.json` to a form service URL that accepts JSON, or use `ENQUIRY_WEBHOOK_URL` with the Node server. `dist/_headers` carries security headers for Netlify/Cloudflare.

## Things you must fill in (nothing invented)
| Item | Where |
|---|---|
| Real domain | Admin > Site settings |
| Plan details (classes per week, class length, offers) | Admin > Pricing (plans currently show only your prices) |
| Real teacher profiles (with consent) | `data/teachers.json` |
| Real testimonials (with permission) | `data/testimonials.json` |
| Real hero photo | put in `assets/img/`, set "Hero image path" in Site settings |
| Email / address (optional) | Site settings |
| GA4 / GTM / Meta Pixel IDs, Search Console and Bing codes | Site settings |
| Social profile URLs | Site settings |

Also review the About, Privacy and Terms text (`content/pages/`) so they match your real practices (refunds, rescheduling, recordings). They are sensible general drafts, not legal advice.

Files: `ADMIN.md` (using the dashboard), `SEO.md` (SEO/GEO/schema/analytics documentation), `AUDIT.md` (audit results).
