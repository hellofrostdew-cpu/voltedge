# Safe local content refresh

`scripts/content-refresh.ts` updates **guides** and, optionally, re-fetches **products**. It is local-first, idempotent, and never deletes. It can improve the three existing guides in `content/guides/` and pick up additional `.md` guides; new guides require `--add-guides`.

## Required environment

Run locally with:

```bash
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="..."   # server-only; never print or commit
```

The script can read `.env` / `.env.local`, but existing shell variables take precedence. The service-role key must not be exposed in a browser, logs, commits, or shared terminal output. The script refuses to run if either required value is missing. It also refuses a non-HTTPS Supabase URL.

## Required database migration

Before `--apply`, run `supabase/patches/002-smart-fetching-uniqueness.sql` in Supabase SQL Editor (or against the database with `psql`). It safely adds:

- `products.review_status`: `draft`, `needs_review`, `published`; existing rows default to `published`.
- `products.source_url`, `products.last_fetched_at`, `products.fetch_warnings`.
- unique partial index `products_source_url_key` on non-null `source_url`.
- uniqueness verification for `products.slug`.
- uniqueness verification for `guides.slug`.
- public-read policy restricted to `visible = true and review_status = 'published'`.

`products.slug` and `guides.slug` are already unique in `supabase/schema.sql`; fresh installs include everything. If the uniqueness check finds legacy duplicates, inspect and resolve them manually; the migration does not delete or merge data.

`source_url` is a canonical merchant URL. The app removes `utm_*`, `gclid`, `fbclid`, `clickref`, `pdp_npi`, `spm`, `scm`, `pdp_ext_f`, `pvid`, `algo_pvid`, `algo_exp_id`, `aem_p4p_detail`, `search_p4p_id`, `curPageLogUid`, `utparam-url`, `_t`, `_ga`, `_gl`, fragments, tracking hops and common affiliate wrappers; host casing, `www`, trailing slash and defaults are normalised. Awin `ued` / `desturl` / `p` destinations are unwrapped. AliExpress item URLs collapse to `https://www.aliexpress.us/item/<id>.html`. Legacy rows can keep `source_url = null`.

## Dry run

```bash
npx tsx scripts/content-refresh.ts
# or
npm run content-refresh
```

Defaults:

- `--apply` absent → **dry-run; no writes**.
- `--guides=all` → all local guides; use `--guides=slug-1,slug-2` to select.
- only guides already in Supabase are included unless `--add-guides` is passed.
- `--force` absent → **fill blanks only; never clear or replace non-empty fields**.
- `--force` present → replace non-empty fields only with other non-empty incoming values.
- `--refresh-products` absent → products are not re-fetched.
- `--limit=1000`, `--delay=1500` (milliseconds between product fetches).

Current three guides are expanded in `content/guides`; content replacements need `--force`. Example:

```bash
npx tsx scripts/content-refresh.ts --guides=best-gan-chargers-2026,monitor-light-bar-guide,ultimate-magsafe-desk-setup
```

Add a reviewed `.md` file under `content/guides`, then:

```bash
npx tsx scripts/content-refresh.ts --add-guides --guides=your-new-guide-slug
```

The Markdown frontmatter shape matches `guideInputSchema`: `title`, `excerpt`, `publishedAt`, `updatedAt`, `author`, `authorRole`, `category`, `coverImage`, `readingTime`, `featuredProducts`, plus body content. `slug` comes from the filename. `category` is one of `power-charging`, `desk-setup`, `audio-edc`, `travel-car`. `featuredProducts` lists product slugs. Cover images must satisfy `imageUrlSchema`. No external research or fabricated testing claims are added by this script.

## Apply

After reviewing dry-run output:

```bash
npx tsx scripts/content-refresh.ts --apply
```

To apply only improved current guides, replacing non-empty fields with incoming non-empty fields:

```bash
npx tsx scripts/content-refresh.ts \
  --apply --force \
  --guides=best-gan-chargers-2026,monitor-light-bar-guide,ultimate-magsafe-desk-setup
```

To include reviewed new guides:

```bash
npx tsx scripts/content-refresh.ts --apply --add-guides
```

Before any `--apply`, the script reads currently readable products + guides and writes:

```text
backups/content-<ISO-timestamp>.json
```

`backups/` is git-ignored. Keep it outside shared logs if it contains internal data. Re-running after a partial failure is safe; existing guides are upserted by `slug`, products are matched by `id` first then canonical `source_url`, and no deletion occurs.

## Re-fetch current products / populate source tracking

```bash
npx tsx scripts/content-refresh.ts --apply --refresh-products
```

For every existing product (or `--products=id-or-slug,...`, `--limit=12`):

1. Preserve an existing canonical `source_url`.
2. Otherwise derive it from the first usable affiliate/merchant `offers[].url`. Awin wrappers and nested AliExpress destinations are unwrapped. AliExpress numeric item ids are canonicalised.
3. Skip with a reason when no source URL can be derived.
4. Call the hardened `scrapeProduct()`.
5. Set `source_url` when found, `last_fetched_at`, and `fetch_warnings`.
6. **Fill only missing** product fields by default. Scraped empty values never clear current values.
7. With `--force`, replace non-empty fields only when incoming scrape data is non-empty.
8. Record failed fetches without clearing product content; source/last-fetch/fetch-warnings can still be updated.

Run with `--refresh-products` **without** `--apply` first. Review `would-update`, `skipped`, `failed`, and warnings. A blocked store may need source URLs entered manually in admin; no product data is invented.

Re-fetch **current 12 only**:

```bash
npx tsx scripts/content-refresh.ts --apply --refresh-products --products=all --limit=12
```

You can combine guide and product refresh, but run them separately for easier review.

## Admin-created products

The scrape form records `sourceUrl`, `lastFetchedAt`, `fetchWarnings`, and canonical source tracking when available. Incomplete scrape results are not rejected at the scraper layer. Before saving in admin:

- fill required product title / slug;
- choose a category;
- provide at least one real image;
- provide a real merchant/affiliate offer and valid price;
- provide a short description;
- verify everything before choosing **Create product** / **Save changes**.

**Save as draft** creates/updates a `needs_review` product instead; incomplete images, offers, descriptions, ratings, specs are allowed, but any fields already present must still validate. Drafts remain hidden from public catalogue, search and sitemap reads until marked `published` and completed. Published products always require `images`, `offers`, `shortDescription`, and other strict `productSchema` fields. Missing full description, brand, specs, original price, rating and review count alone do not block publishing. No placeholder product data or unverified claims are created.

`fetch_warnings` preserves automated-import notes; `review_status` controls editorial readiness; `visible` independently controls public hiding.
