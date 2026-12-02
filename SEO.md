# SEO, GEO and analytics implementation

## Technical SEO
- Static, server-rendered HTML for every page; clean URLs (`/courses/quran-with-tajweed/`, `/online-quran-classes/kuwait/`, `/blog/<slug>/`).
- Unique title and meta description on all pages; canonical, Open Graph, Twitter card; `noindex` on the 404 page only.
- `sitemap.xml` (49 URLs, lastmod) and `robots.txt` generated on every build; admin and API are disallowed.
- One H1 per page, ordered headings, breadcrumbs (visible + BreadcrumbList), heavy internal linking (courses <-> countries <-> articles <-> pricing).
- Performance: one small CSS file, one small deferred JS file, no frameworks, no web fonts, lazy-loaded images with dimensions, long-term caching of assets, gzip. Reduced-motion supported.
- Accessibility: skip link, labelled form fields, keyboard-operable menu and accordions (native `<details>`), focus styles, aria on breadcrumbs, alt text on images.
- Security headers: CSP, HSTS (over HTTPS), X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy.

## Keyword strategy (natural use)
Home: online Quran classes / qualified teachers. Course pages target their own phrase (Noorani Qaida online, Quran with Tajweed online, online Hifz classes, female Quran teacher online, Quran classes for kids/adults). Country pages: "Online Quran classes in Kuwait / Oman / Saudi Arabia / UAE / UK / USA / Canada / Australia", each with its own time-zone, timing, needs, fees and FAQs (not templated copies). Articles cover the 15 requested topics.

## GEO (AI search)
Answer-first "Quick answer" boxes on course, article and country pages; Q&A sections and a full FAQ page; consistent institute name, services and WhatsApp contact; crawlable HTML; named editorial author and a visible honesty statement (no invented reviews, ratings or student numbers). `robots.txt` explicitly allows OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Claude-SearchBot, Googlebot and Bingbot. Training crawlers (GPTBot, Google-Extended, CCBot, ClaudeBot) are allowed by default and can be blocked with one checkbox in Site settings without affecting search visibility. `llms.txt` is included as an optional plain-language site guide (not a ranking factor). **Check your host/CDN** (Cloudflare "Bot Fight Mode", "Block AI bots", WAF rules) is not blocking OAI-SearchBot or Bingbot, since robots.txt cannot override those. No ranking in any AI product can be promised.

## Structured data (JSON-LD, mirrors visible content)
EducationalOrganization + Organization (logo, WhatsApp contact point, areaServed), WebSite, WebPage (AboutPage/ContactPage/CollectionPage variants), BreadcrumbList, Course (9 course pages), Service (country pages), BlogPosting (articles), ItemList (home). `Person` is not output until real teacher profiles exist. `FAQPage` is off by default because Google limits FAQ rich results to a small set of sites; enable in Site settings if you want it for other engines (it matches the visible FAQs). Validate after deploying with Google's Rich Results Test and the Schema.org validator (these need internet access; the build's audit already verifies that all blocks parse and carry the required types).

## Analytics and tracking
Set IDs in Site settings: GA4, GTM (use one of the two), Meta Pixel, Search Console and Bing verification codes. Scripts load only after the visitor accepts the cookie banner. Events pushed to `dataLayer` / gtag: `whatsapp_click`, `cta_click` (header, mobile bar, plans, trial), `generate_lead` (form submit, with course and country). In GA4 mark `generate_lead` as a key event; filter Reports > Acquisition by "Organic Search" for organic traffic.

## First 30 days
1. Set the domain, submit the sitemap to Search Console and Bing.
2. Add teacher profiles, a real hero photo and genuine testimonials.
3. Create and verify a Google Business Profile / social pages and add their URLs (sameAs).
4. Publish one useful article per week; update dates when revised.
5. Review Search Console queries monthly and refine titles and FAQs.

## Extra SEO / AEO / GEO tags (added)

Already in every page, no ID needed:
- hreflang (en + x-default), canonical, meta author, format-detection
- Open Graph + Twitter cards with image width/height/alt
- Blog posts: article:published_time / modified_time / section / author, BlogPosting schema
- WebPage `dateModified`, Organization `knowsAbout`
- Pricing page: Service + OfferCatalog (USD per month) schema
- FAQPage schema (site.json `faq_schema: true`)
- RSS feed `/feed.xml` (linked in head)
- robots.txt allows OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot, Googlebot, Bingbot; llms.txt; sitemap.xml
- IndexNow: put any 8-64 char key in Admin > Site settings; `<key>.txt` is generated automatically

You still need to provide (cannot be invented):
- Real domain (Admin > Site settings or SITE_URL)
- GA4 ID (G-...) or add GA4 inside GTM
- Google Search Console verification content + Bing Webmaster verification
- Google Ads ID (AW-...) if you run ads
- Social profile URLs (sameAs) once you have real pages
- Submit sitemap in Search Console and Bing Webmaster Tools
