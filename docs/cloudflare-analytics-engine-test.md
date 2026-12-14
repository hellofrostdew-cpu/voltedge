# Cloudflare Analytics Engine — isolated `voltedge_test`

**Status:** the test environment is live: `voltedge-analytics-ingest-test` writes to `voltedge_test`, and the `voltedge-analytics-test` Pages project forwards to it. Production is separate — see `docs/cloudflare-analytics-engine-production.md`.

**Historical note:** the text below predates the live test run. Any instruction to bind Analytics Engine directly on a Pages project is superseded: the binding now lives only on the ingest Worker, and Pages forwards over HTTP.

---

## 1. Prepare an isolated test environment

Use a **separate Cloudflare test project/account**, never production.

```text
Provider: Cloudflare Analytics Engine
Binding: ANALYTICS
Dataset test: voltedge_test
Production dataset (later, separate): voltedge_prod
Production site NOT to receive test events: https://voltedge-dy4.pages.dev
```

Add binding `ANALYTICS` → `voltedge_test`.
Set `ANALYTICS_ENGINE_BINDING=ANALYTICS`.
Set `ANALYTICS_ENGINE_BINDING` only in test.
**Unset** `ANALYTICS_UPSTREAM_URL`, `ANALYTICS_UPSTREAM_TOKEN`.
**Do not** share test + production credentials, dataset, secrets, or bindings.
**Do not** configure `voltedge_prod`.
No rendered output change.

For Wrangler test projects, adapt `tests/cloudflare-analytics-engine/binding.snippet.toml`.
For Cloudflare Pages test projects, add `[[analytics_engine_datasets]]` equivalent in Dashboard **Bindings → Analytics Engine**.
Cloudflare Analytics Engine creates a dataset on first `writeDataPoint`.
Deploy test app branch + test project.
**Don’t** run test events against production.
No extra event. No provider `rendered`. No session replay. No PII.

---

## 2. Consent + privacy test prerequisites

Provider receives events only when **`setAnalyticsConsent('granted')`**.
Provider registration itself sends nothing.
No replay/backfill. No persistence except `ve_analytics_consent`.
No session id, anonymous user id, rendered output, raw query, PII, secret.
No rendered consent banner was added; test consent must come from a verified test-only choice.
Rendered activation would require verified consent + privacy + legal before production.
**Consent withdrawal:** `setAnalyticsConsent('denied'); resetAnalyticsProvider();`.
**Rollback:** disable provider + remove `ANALYTICS` + redeploy. Stop future events. Follow retention + deletion + backup policy for accepted data. No silent deletion.

---

## 3. Send one synthetic event per approved eventName — test dataset only

```bash
ANALYTICS_TEST_URL=https://voltedge-analytics-test.pages.dev \
ANALYTICS_TEST_CONFIRM=voltedge_test \
node tests/cloudflare-analytics-engine/send-test-events.mjs
```

A `204` only means the Pages function accepted the event. It does **not** prove a
write: the route also returns `204` when no provider is configured
(`droppedNoProvider`). Confirm the row in `voltedge_test` before calling the run
successful:

```bash
# Stream the test Worker while the script runs; no request = not forwarded.
npx wrangler tail voltedge-analytics-ingest-test
```

Pages environment variables are applied **per deployment**: after changing
`ANALYTICS_UPSTREAM_URL` / `ANALYTICS_UPSTREAM_TOKEN` on
`voltedge-analytics-test`, trigger a new deployment, otherwise the live
deployment keeps returning `204` and drops the events.

The runner rejects production + known production URL; requires `ANALYTICS_TEST_CONFIRM=voltedge_test`.
It sends **no retry**. Events are synthetic + non-PII + test-only.
`faq_open` is sent only when `ANALYTICS_TEST_FAQ_ACCORDION=1`, confirming a real rendered FAQ accordion in test; currently VoltEdge has none.
It sends no raw query, query/fragment URL, rendered content, conversion, revenue, shipping, returns, fabricated `originalPrice`, rating, review, `GTIN`, `MPN`, `priceValidUntil`, or invented availability.
`inStock=false`, `offerCount=0`, `hasInStockOffer=false`, no `price`, no `originalPrice`.
`sourcePlacement=test`; test product/guide names are synthetic.
**No test event in production.**

Approved only:

```text
affiliate_click
product_view
guide_view             // existing type; no rendered duplicate test in production
search_query
search_no_results
faq_open               // provider-boundary synthetic test; rendered emission requires actual accordion
cta_click
```

Current app has **no rendered FAQ accordion**. `FAQPage` JSON-LD isn’t `faq_open`.
Don’t emit `faq_open` rendered until an actual accordion + separate review.
`guide_view` remains existing `GuideViewTracker`; don’t duplicate.
Catalog + product + guide rendered smoke checks must show **no test event** on production.

---

## 4. Local verification already run

```bash
npm run check
npm run build
npx @cloudflare/next-on-pages@1.13.16
git diff --check
```

Current provider slice includes tests for:

```text
all 7 approved event types, rendered → /api/analytics → Cloudflare writeDataPoint
20 blobs + 14 doubles + one index1
schemaVersion (2) + eventName + eventId + page + source + attribution + payload
event-specific payload + no unknown fields + no PII + no query/fragment
no rendered output + no rendered leakage + no session replay + no conversion
eventId no duplicate + no retry + no double counting
affiliate price + originalPrice presence + inStock + `clickref` + placement + network + merchant + source
product offerCount + hasInStockOffer + lowestInStockPrice presence + no invented `originalPrice`
guide_view no duplicate type + faq_open schema-only if accordion absent
search querySanitized + resultCount + no result + source + no raw query + no PII
SSR no-op + provider noop + consent + rate + dedup + payload + origin + PII + provider failure
rendered + CSP + console + rendered output + performance + no rendered + no provider impact
```

**`faq_open` rendered accordion not present.**
**No real provider event delivery in test dataset verified.**
**No real conversion.**
**No production pilot.**

---

## 5. Run read-only SQL verification

Source: `tests/cloudflare-analytics-engine/sql/verify-voltedge-test.sql`.
Run **each query separately**. **Read-only. No production. No `DROP`, `DELETE`, `TRUNCATE`.**
Use Cloudflare **Account Analytics Read** token + test `CLOUDFLARE_ACCOUNT_ID`, never production dataset.
Token stays in environment / secret manager, never rendered / logs / commits.
Filter `timestamp` + known `eventId`s for your test run + separate `voltedge_test`.
Do not clear previously accepted test data.

Example request shape (query pasted separately, not whole multi-query file):

```bash
curl "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/analytics_engine/sql" \
  -H "Authorization: Bearer $CLOUDFLARE_ACCOUNT_ANALYTICS_READ_TOKEN" \
  --data-binary "$SQL_QUERY"
```

**Do not print secrets.** Response output must be scanned for PII + query + secret + rendered + test data in production.

### SQL schema reference

```text
blob1  eventName
blob2  eventId
blob3  trafficSource
blob4  pagePath
blob5  pageLocale
blob6  country
blob7  pageViewport
blob8  sourcePageType
blob9  sourceProductSlug
blob10 sourceGuideSlug
blob11 sourcePlacement
blob12 productSlug       // affiliate_click + product_view only
blob13 productCategory  // affiliate_click
blob14 placement        // affiliate_click
blob15 clickref         // affiliate_click
blob16 network          // affiliate_click
blob17 offerStoreName   // affiliate_click
blob18 querySanitized   // search_query + search_no_results
blob19 payloadJson      // event-specific validated payload
blob20 canonicalPath
```

Schema v2 note: `blob3` holds the closed traffic-source category and `blob6` the
coarse ISO-2 country. Rows written before v2 stored `eventTime` in `blob3` and
`pageCurrency` (`USD`) in `blob6`; the dashboard guards reads with
`if(double1 = 2, blob3/blob6, 'unknown')`.

```text
double1  schemaVersion
double2  price
double3  pricePresent
double4  originalPrice
double5  originalPricePresent
double6  inStock
double7  inStockPresent
double8  resultCount
double9  resultCountPresent
double10 offerCount
double11 offerCountPresent
double12 hasInStockOffer
double13 lowestInStockPrice
double14 lowestInStockPricePresent
```

Absent numeric value uses `0`, never invented data; `*Present=1` distinguishes real `0`.
`originalPrice` is sent only when rendered + `hasDisplayableDiscount`.
Conditional SQL checks can’t replace rendered + schema + event accuracy verification.
**`sourcePage` + `destinationPath` + `querySanitized` + `canonicalPath` + `pagePath` query/fragment checks + output scan required.**

---

## 6. Data Quality Gate

```text
cloud voltedge_test created
ANALYTICS binding verified + production NOT bound to test dataset
consent granted in test + denied + withdrawn + unknown tested
all approved test events received + validated + forwarded + provider accepted
no test event in production
no unknown event + unknown field + invalid schemaVersion + invalid eventId + invalid eventTime + invalid payload
no PII + no query + no query/fragment + no secret + no rendered + no session replay
no SSR + admin + preview + rendered event + rendered output change + rendered CSP + console error
no duplicate eventId + no accidental rendered + session duplicate + no `guide_view` duplicate + no retry + no trackEventOnce issue
sourcePageType + sourceProductSlug + sourceGuideSlug + sourcePlacement + `clickref` + placement correct
price + originalPrice + inStock + rendered + schema + availability match; originalPrice only when rendered + hasDisplayableDiscount
product_view price + availability + offerCount + hasInStockOffer + lowestInStockPrice accurate; no `priceCheckedAt` invented
`faq_open` only with actual accordion
search querySanitized + resultCount + no result + selectedCategory + sort + sourcePage + locale correct
CTA `destinationPath` + `ctaName` + `ctaLocation` + source correct
diagnostic received + validated + forwarded + rejected* + droppedNoProvider + providerErrors + rejectedDuplicate + rejectedRateLimited match controlled test
rendered attempts + invalidPayload + droppedConsent + droppedDisabled + handedToProvider + providerErrors match
rendered + Lighthouse LCP + INP + CLS + JS + network + Supabase + event volume checks
privacy + retention + region + access + deletion + backup + rollback verified
production event volume + no PII + no test + no provider error + no rendered regression
```

**Cloudflare Analytics Engine retention:** verify current plan; Cloudflare docs currently list **3 months**. No custom retention claimed.
**Multi-instance production:** current `/api/analytics` rate + `eventId` dedup are per-process. Cloudflare multi-isolate deployments need **shared atomic rate limiting + atomic `eventId` claiming**, e.g. verified Durable Object / Redis / shared store, or verified provider idempotency. **Not implemented here; test cannot prove distributed correctness.** No DB changes.
**`forwarded` means `writeDataPoint` returned + no synchronous throw, not conversion; provider accepted must be verified in `voltedge_test`.**
Cloudflare `writeDataPoint` ingestion isn’t confirmed solely by `forwarded`; query `voltedge_test`.
No conversion inference. Conversion requires verified Awin sales + `clickref` + revenue + commission + sale status + attribution + currency + region + source matching + approval.
