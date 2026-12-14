-- READ-ONLY verification for isolated `voltedge_test`. Run each query separately.
-- Dataset is never production. Do not use DROP/DELETE/TRUNCATE.
-- Filter to a known test-run window; don’t clear previously accepted test data.
-- `_sample_interval` accounting is included; low-volume test runs aren’t a guarantee.

/* 1. Approved event counts + unique event IDs. Expect one of each controlled test event. */
SELECT
  blob1 AS eventName,
  SUM(_sample_interval) AS events,
  COUNT(DISTINCT blob2) AS uniqueEventIds
FROM voltedge_test
WHERE timestamp >= NOW() - INTERVAL '1' HOUR
GROUP BY eventName
ORDER BY eventName;

/* 2. Unknown eventName rejection. Expect zero rows. */
SELECT blob1 AS eventName, blob2 AS eventId
FROM voltedge_test
WHERE timestamp >= NOW() - INTERVAL '1' HOUR
  AND blob1 NOT IN (
    'affiliate_click', 'product_view', 'guide_view', 'search_query',
    'search_no_results', 'faq_open', 'cta_click'
  );

/* 3. Duplicate eventId. Expect zero rows. */
SELECT blob2 AS eventId, blob1 AS eventName, COUNT() AS n
FROM voltedge_test
WHERE timestamp >= NOW() - INTERVAL '1' HOUR
GROUP BY eventId, eventName
HAVING COUNT() > 1;

/* 4. Envelope schema checks (schema v2). Expect all invalid counts = 0. */
SELECT
  SUM(_sample_interval) AS total,
  countIf(blob1 = '') AS missingEventName,
  countIf(blob2 = '') AS missingEventId,
  countIf(blob3 = '') AS missingTrafficSource,
  countIf(double1 != 2) AS wrongSchemaVersion,
  countIf(blob4 = '') AS missingPagePath,
  countIf(blob5 != 'en') AS nonTestLocale,
  countIf(blob6 = '') AS missingCountry,
  countIf(blob19 = '' OR blob19 = '{}') AS emptyPayloadJson
FROM voltedge_test
WHERE timestamp >= NOW() - INTERVAL '1' HOUR
  AND double1 = 2;

/* 5. Event id + attribution sample + safe rendered inspection. No PII. */
SELECT
  blob1 AS eventName,
  blob2 AS eventId,
  blob3 AS trafficSource,
  blob6 AS country,
  timestamp AS providerTimestamp,
  blob4 AS pagePath,
  blob20 AS canonicalPath,
  blob19 AS payloadJson
FROM voltedge_test
WHERE timestamp >= NOW() - INTERVAL '1' HOUR
  AND double1 = 2
ORDER BY timestamp DESC
LIMIT 20;

/* 6. Affiliate click source + `clickref` + placement + commercial presence. */
SELECT
  blob12 AS productSlug,
  blob13 AS productCategory,
  blob14 AS placement,
  blob15 AS clickref,
  blob16 AS network,
  blob17 AS offerStoreName,
  blob8 AS sourcePageType,
  blob9 AS sourceProductSlug,
  blob10 AS sourceGuideSlug,
  blob11 AS sourcePlacement,
  double2 AS price,
  double3 AS pricePresent,
  double4 AS originalPrice,
  double5 AS originalPricePresent,
  double6 AS inStock,
  double7 AS inStockPresent,
  SUM(_sample_interval) AS clicks
FROM voltedge_test
WHERE blob1 = 'affiliate_click'
  AND timestamp >= NOW() - INTERVAL '1' HOUR
GROUP BY
  productSlug, productCategory, placement, clickref, network, offerStoreName,
  sourcePageType, sourceProductSlug, sourceGuideSlug, sourcePlacement,
  price, pricePresent, originalPrice, originalPricePresent, inStock, inStockPresent
ORDER BY clicks DESC;

/* 7. Invalid affiliate fields. Expect zero rows. */
SELECT blob2 AS eventId
FROM voltedge_test
WHERE blob1 = 'affiliate_click'
  AND timestamp >= NOW() - INTERVAL '1' HOUR
  AND (
    blob12 = '' OR blob14 = '' OR blob15 = '' OR blob17 = ''
    OR blob16 NOT IN ('awin', 'aliexpress', 'direct')
    OR double7 != 1 OR double6 NOT IN (0, 1)
    OR double2 < 0 OR double4 < 0
  );

/* 8. Original price isn’t invented + discount consistency. Expect zero rows. */
SELECT blob2 AS eventId, double2 AS price, double4 AS originalPrice
FROM voltedge_test
WHERE blob1 = 'affiliate_click'
  AND timestamp >= NOW() - INTERVAL '1' HOUR
  AND double5 = 1
  AND (
    double3 != 1 OR double2 <= 0 OR double4 <= double2
    OR double6 != 1 OR double7 != 1
  );

/* 9. Product view. `0` + `*Present=1` means real zero, not invented data. */
SELECT
  blob12 AS productSlug,
  double10 AS offerCount,
  double11 AS offerCountPresent,
  double12 AS hasInStockOffer,
  double13 AS lowestInStockPrice,
  double14 AS lowestInStockPricePresent,
  SUM(_sample_interval) AS views
FROM voltedge_test
WHERE blob1 = 'product_view'
  AND timestamp >= NOW() - INTERVAL '1' HOUR
GROUP BY
  productSlug, offerCount, offerCountPresent,
  hasInStockOffer, lowestInStockPrice, lowestInStockPricePresent;

/* 10. Invalid product-view consistency. Expect zero rows. */
SELECT blob2 AS eventId
FROM voltedge_test
WHERE blob1 = 'product_view'
  AND timestamp >= NOW() - INTERVAL '1' HOUR
  AND (
    blob12 = '' OR double10 < 0 OR double11 != 1 OR double12 NOT IN (0, 1)
    OR (double12 = 1 AND (double10 <= 0 OR double14 != 1 OR double13 <= 0))
    OR (double12 = 0 AND double14 = 1)
  );

/* 11. Search query + no-results. `querySanitized`, never raw query. */
SELECT
  blob1 AS eventName,
  blob18 AS querySanitized,
  double8 AS resultCount,
  double9 AS resultCountPresent,
  blob8 AS sourcePageType,
  blob9 AS sourceProductSlug,
  blob10 AS sourceGuideSlug,
  blob11 AS sourcePlacement,
  blob19 AS payloadJson,
  SUM(_sample_interval) AS n
FROM voltedge_test
WHERE blob1 IN ('search_query', 'search_no_results')
  AND timestamp >= NOW() - INTERVAL '1' HOUR
GROUP BY
  eventName, querySanitized, resultCount, resultCountPresent,
  sourcePageType, sourceProductSlug, sourceGuideSlug, sourcePlacement, payloadJson
ORDER BY n DESC;

/* 12. Search result count + no invented fields. Expect invalid resultCount=0. */
SELECT blob2 AS eventId
FROM voltedge_test
WHERE blob1 = 'search_query'
  AND timestamp >= NOW() - INTERVAL '1' HOUR
  AND (blob18 = '' OR double8 < 0 OR double9 != 1);

/* 13. FAQ + CTA + guide event payloads for inspection (only emitted types count). */
SELECT blob1 AS eventName, blob19 AS payloadJson
FROM voltedge_test
WHERE blob1 IN ('faq_open', 'cta_click', 'guide_view')
  AND timestamp >= NOW() - INTERVAL '1' HOUR
ORDER BY timestamp DESC
LIMIT 50;

/* 14. Basic PII / secret / rendered / query-fragment leakage scan. Expect zero rows.
   Follow with local full output scan + controlled PII injection; SQL matching isn’t exhaustive. */
SELECT blob2 AS eventId, blob1 AS eventName
FROM voltedge_test
WHERE timestamp >= NOW() - INTERVAL '1' HOUR
  AND (
    blob1 ILIKE '%@%' OR blob2 ILIKE '%@%' OR blob3 ILIKE '%@%' OR blob4 ILIKE '%@%'
    OR blob5 ILIKE '%@%' OR blob6 ILIKE '%@%' OR blob7 ILIKE '%@%' OR blob8 ILIKE '%@%'
    OR blob9 ILIKE '%@%' OR blob10 ILIKE '%@%' OR blob11 ILIKE '%@%' OR blob12 ILIKE '%@%'
    OR blob13 ILIKE '%@%' OR blob14 ILIKE '%@%' OR blob15 ILIKE '%@%' OR blob16 ILIKE '%@%'
    OR blob17 ILIKE '%@%' OR blob18 ILIKE '%@%' OR blob19 ILIKE '%@%' OR blob20 ILIKE '%@%'
    OR blob1 ILIKE '%renderedContent%' OR blob19 ILIKE '%renderedContent%'
    OR blob19 ILIKE '%sessionReplay%' OR blob19 ILIKE '%rawQuery%'
    OR blob19 ILIKE '%password%' OR blob19 ILIKE '%secret%' OR blob19 ILIKE '%token%'
    OR blob4 LIKE '%?%' OR blob4 LIKE '%#%' OR blob20 LIKE '%?%' OR blob20 LIKE '%#%'
    OR blob18 ILIKE 'http%?%' OR blob18 ILIKE 'http%#%'
    OR blob19 ILIKE '%destinationPath":"/%?%' OR blob19 ILIKE '%destinationPath":"/%#%'
    OR blob19 ILIKE '%sourcePage":"/%?%' OR blob19 ILIKE '%sourcePage":"/%#%'
  );
