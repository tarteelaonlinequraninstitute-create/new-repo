# Admin guide

Open `https://your-domain/admin/` and sign in with the password set in the server environment (`ADMIN_PASSWORD` or `ADMIN_PASSWORD_HASH`). No password is stored in the code. If neither variable is set, the admin is disabled.

Security: signed HttpOnly SameSite=Strict session cookie (8 hours), CSRF token on every change, login rate limit (6 tries / 15 min), constant-time password check, no-index headers, edits restricted to a fixed list of files, a backup of every file before it is overwritten (`storage/backups/`).

| Menu | What you can do |
|---|---|
| Dashboard | Counts; rebuild the site manually |
| Enquiries | See form submissions, open the sender on WhatsApp, set status (new / contacted / enrolled / closed), delete, download CSV |
| Pricing | Edit plan names, prices, period, classes, class duration, discounts, badge, features, regional fee guide |
| Site settings | WhatsApp number and default message, email, address, time zone label, analytics IDs, verification codes, social links, hero image, FAQ schema, AI-training crawler policy |
| Content & SEO | Raw editor for courses, countries, FAQs, teachers, testimonials, pages and blog articles; create or delete articles |

Every save rebuilds the site (a second or two) and refuses invalid JSON or malformed article front matter.

## Blog articles
New article: Content & SEO > "+ New blog article". Front matter fields: `title`, `category` (one of the six existing categories or a new one), `description` (120-160 characters, used as the meta description), `summary` (answer-first box), `published`, `updated`, `courses` (comma-separated course slugs to link), `related` (comma-separated article slugs). Body supports `##`/`###` headings, lists, `**bold**`, `*italic*`, `[links](/path/)`, `> quotes`. Update the `updated` date when you revise an article.

## SEO metadata
Course and country pages: `meta_title` and `meta_desc` in `data/courses.json` / `data/countries.json`. Articles and pages: `title` and `description` in the front matter. Keep titles under about 60 characters and descriptions 120-160.

## Testimonials and teachers
Add only real, permitted entries (format shown in the `_help` field of each file). Empty lists show an honest placeholder instead of fake reviews.

## Where data lives
Enquiries: `storage/enquiries.jsonl` (private, outside the web root). Back it up. Delete an enquiry from the admin on request (privacy).
