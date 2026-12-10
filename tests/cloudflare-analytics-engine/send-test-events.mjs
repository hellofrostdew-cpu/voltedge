/**
 * TEST DATASET ONLY. Sends one synthetic, non-PII event per approved type
 * (`faq_open` only when an actual test accordion is explicitly confirmed).
 * Requires an explicitly confirmed isolated test app + `voltedge_test` dataset.
 * No production inference; no rendered output; no extras; no retries.
 *
 * Usage:
 *   ANALYTICS_TEST_URL=https://voltedge-analytics-engine-test.pages.dev \
 *   ANALYTICS_TEST_CONFIRM=voltedge_test \
 *   node tests/cloudflare-analytics-engine/send-test-events.mjs
 */

const PRODUCTION_URLS = new Set(['https://voltedge-dy4.pages.dev']);
const APPROVED_EVENTS = [
  'affiliate_click',
  'product_view',
  'guide_view',
  'search_query',
  'search_no_results',
  'faq_open', // included only when `ANALYTICS_TEST_FAQ_ACCORDION=1`
  'cta_click',
];

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function testOrigin(raw) {
  const url = new URL(required(raw));
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error('ANALYTICS_TEST_URL must be HTTPS or local test');
  }
  if (url.search || url.hash) throw new Error('ANALYTICS_TEST_URL must not contain query/fragment');
  if (PRODUCTION_URLS.has(url.origin)) throw new Error('Production URL rejected');
  if (/production|prod/i.test(url.hostname) && !/test|staging/i.test(url.hostname)) {
    throw new Error('Possible production URL rejected');
  }
  if (process.env.NEXT_PUBLIC_SITE_URL && url.origin === new URL(process.env.NEXT_PUBLIC_SITE_URL).origin) {
    throw new Error('Configured production URL rejected');
  }
  return url.origin;
}

if (process.env.ANALYTICS_TEST_CONFIRM !== 'voltedge_test') {
  throw new Error('ANALYTICS_TEST_CONFIRM=voltedge_test is required');
}
const origin = testOrigin('ANALYTICS_TEST_URL');
const source = {
  sourcePageType: 'other',
  sourceProductSlug: 'test-product',
  sourceGuideSlug: 'test-guide',
  sourcePlacement: 'test',
};

function event(eventName, payload) {
  return {
    schemaVersion: 1,
    eventId: crypto.randomUUID(),
    eventName,
    eventTime: new Date().toISOString(),
    page: {
      path: '/catalog',
      canonicalPath: '/catalog',
      locale: 'en',
      currency: 'USD',
      viewport: 'desktop',
    },
    source,
    payload,
  };
}

const events = [
  event('affiliate_click', {
    productSlug: 'test-product',
    productName: 'Test Product',
    category: 'desk-setup',
    offerStoreName: 'test-merchant',
    network: 'direct',
    inStock: false,
    placement: 'test',
    clickref: 'test_clickref',
    currency: 'USD',
  }),
  event('product_view', {
    productSlug: 'test-product',
    productName: 'Test Product',
    category: 'desk-setup',
    source: 'test',
    placement: 'test',
    offerCount: 0,
    hasInStockOffer: false,
  }),
  event('guide_view', { guideSlug: 'test-guide', source: 'test' }),
  event('search_query', {
    querySanitized: 'GaN charger',
    resultCount: 1,
    selectedCategory: 'power-charging',
    sort: 'featured',
    sourcePage: '/catalog',
    locale: 'en',
  }),
  event('search_no_results', {
    querySanitized: 'zzzz test query',
    selectedCategory: 'power-charging',
    sourcePage: '/catalog',
    locale: 'en',
  }),
  event('faq_open', { guideSlug: 'test-guide', questionIdOrIndex: 0, faqSource: 'test' }),
  event('cta_click', {
    ctaName: 'test-cta',
    ctaLocation: 'test-location',
    destinationPath: '/catalog',
    sourceProductSlug: 'test-product',
    sourceGuideSlug: 'test-guide',
  }),
];

// Current VoltEdge has no rendered FAQ accordion. Only send `faq_open`
// in test when the operator confirms an actual accordion exists.
const includeFaqOpen = process.env.ANALYTICS_TEST_FAQ_ACCORDION === '1';
const eventsToSend = events.filter((item) => item.eventName !== 'faq_open' || includeFaqOpen);
const expectedEvents = includeFaqOpen
  ? APPROVED_EVENTS
  : APPROVED_EVENTS.filter((eventName) => eventName !== 'faq_open');
if (eventsToSend.map((item) => item.eventName).sort().join(',') !== [...expectedEvents].sort().join(',')) {
  throw new Error('Approved event list mismatch');
}

for (const analyticsEvent of eventsToSend) {
  let response;
  try {
    response = await fetch(`${origin}/api/analytics`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VoltEdge-Analytics-Consent': 'granted',
        Origin: origin,
        'Sec-Fetch-Site': 'same-origin',
      },
      body: JSON.stringify(analyticsEvent),
      // No retries: duplicate sends would confound `eventId` + count checks.
    });
  } catch {
    throw new Error(`${analyticsEvent.eventName}: test event request failed; no retry`);
  }

  // Print only safe status; never echo provider response, payload, PII, or secrets.
  console.log(`${analyticsEvent.eventName}: ${response.status}`);
  if (response.status !== 204) throw new Error(`${analyticsEvent.eventName}: not accepted; inspect safe diagnostics`);
}
