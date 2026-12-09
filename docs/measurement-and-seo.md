# Measurement & rich results

Operational guide for the analytics/SEO layer added in this phase.

## 1. Cloudflare Web Analytics (cookie-less)

1. Cloudflare dashboard → **Analytics & Logs → Web Analytics → Add a site**.
2. Enter `voltedge-dy4.pages.dev`.
3. Copy the **site token** (the `token` value in the beacon snippet).
4. Cloudflare → Workers & Pages → **voltedge** → Settings → Environment variables →
   Production: add `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` with that token.
5. Trigger a new deployment (environment variables are read at build time).

The beacon is rendered by `src/components/analytics/CloudflareAnalytics.tsx`
and only when the token exists. Local dev and previews stay clean.

> If you enable "Web Analytics" directly on the Pages project instead, do not
> also set the token — pick one mechanism to avoid double counting.

Allowed by CSP: `static.cloudflareinsights.com` is whitelisted in the
report-only CSP (`src/middleware.ts` and `public/_headers`).

## 2. JSON-LD coverage

| Page | Schemas |
| --- | --- |
| All pages (root layout) | `Organization`, `WebSite` (+ `SearchAction`) |
| `/catalog/[slug]` | `Product` (offers, `aggregateRating`, `additionalProperty`) + `BreadcrumbList` |
| `/guides/[slug]` | `Article` + `BreadcrumbList` |
| `/catalog`, `/guides` | `BreadcrumbList` |

Validate with:

- <https://search.google.com/test/rich-results>
- <https://validator.schema.org/>

Paste a live URL (e.g. `https://voltedge-dy4.pages.dev/catalog/<slug>`). Expected:
**Product snippets** + **Breadcrumbs** eligible. Article pages should report
**Article**.

The builders live in `src/lib/structured-data.ts` and are unit-tested in
`src/lib/structured-data.test.ts`.

## 3. Awin click attribution

Every offer link now carries a `clickref` shaped like:

```
ve_<product-slug>_<store>_<placement>
```

Placements: `card`, `guide`, `product-main`, `product-offer`, `schema`.

In the Awin dashboard, open **Reports → Clicks** and group by `clickref` to see
which product and which surface earned the click. When a sale is attributed, the
same clickref ties the conversion back to that product/placement.

Implementation: `resolveOfferTrackingUrl()` in `src/lib/affiliate.ts`. Existing
Awin URLs get their `clickref` replaced; direct merchant links are untouched.

## 4. Search Console

1. Add the property `https://voltedge-dy4.pages.dev` (URL-prefix) in
   [Google Search Console](https://search.google.com/search-console).
2. Verify via the HTML tag/DNS (Pages supports both).
3. **Sitemaps → Add new sitemap** → `sitemap.xml`.
4. Use **URL Inspection** on 2–3 product and guide URLs → *Request indexing*.
5. Watch **Pages → Indexed** and **Enhancements** (Product/Article/Breadcrumbs)
   over the following days.

Note: Google retired the sitemap ping endpoint, so submission is manual.
