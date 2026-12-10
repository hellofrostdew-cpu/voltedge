# Content Depth — complete; final expert audit patches local

## Baseline verified (2026-12-10)

- 12 products are `published` and `visible`.
- `source_url`, `last_fetched_at`, and `fetch_warnings` are populated for all 12.
- No duplicate `slug` or `source_url`.
- Original three guides are synchronized; `featuredProducts` checks passed.
- SQL, frontend rendering, images, `Product`, `Offer`, `Article`, `BreadcrumbList`, and JSON-LD checks passed.
- Original sitemap contained 21 URLs; new local guides are not live until applied.

## Implemented locally

1. Expanded current guides with comparison tables, practical evaluation, compatibility checks, FAQs, checklists, alternatives, “who it is for”, and verified internal links.
2. Corrected stale `featuredProducts` references; all checked-in product slugs match currently published products.
3. Added `qi2-vs-magsafe`.
4. Added `best-100w-macbook-charger`.
5. Added `thunderbolt-4-vs-usb4`.
6. Added `extractFaqItems`, `buildFaqSchema`, and `FAQPage` JSON-LD emission.
7. Added `getGuidesForProduct`.
8. Added Product → relevant guides rendering; Guide → products already uses `featuredProducts`.
9. Updated `updatedAt`, `readingTime`, content accuracy cautions; no invented testing, prices, product data, ratings, reviews.
10. Re-ran `npm run check`, `npm run build`, Cloudflare Next-on-Pages; **44 tests passed**.
11. Validated local frontmatter, dates, reading-time format, FAQs, links, featured products, canonical schema construction.
12. Expert audit: confirmed Guides Admin `Published` + `Updated`; corrected content-refresh `updatedAt`-only diffing; added calendar + chronology validation; validate merged output.

## Production sync — requires explicit review + `--apply`

Dry-run first. Then apply only after review:

```bash
npx tsx scripts/content-refresh.ts --force --add-guides --guides=all
npx tsx scripts/content-refresh.ts --apply --force --add-guides --guides=all
```

No scrape overwriting verified products. No production `--apply` was run.
