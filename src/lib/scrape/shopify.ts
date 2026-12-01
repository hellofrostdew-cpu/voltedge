import type { FetchedPage } from './guard';
import { fetchResource } from './guard';

/**
 * Shopify exposes every product as `/products/<handle>.json`, even when the
 * HTML storefront returns 429/403 to bots. The JSON is turned into a minimal
 * HTML document (JSON-LD + body_html) and fed through the normal extractor,
 * so images, category inference and spec parsing stay in one place.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Shopify amounts are integer cents, but accept an already-decimal value. */
function centsToAmount(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) / 100 : null;
  }
  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  if (!trimmed) return null;

  const numeric = Number(trimmed.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return null;

  // "29995" → 299.95, but "299.95" (already dollars) stays as-is.
  const amount = trimmed.includes('.') ? numeric : numeric / 100;
  return Math.round(amount * 100) / 100;
}

/** Returns the `/products/<handle>.json` URL for a product page, if any. */
export function shopifyJsonUrl(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  const match = url.pathname.match(/\/products\/([a-z0-9][a-z0-9-]*)\/?$/i);
  if (!match?.[1]) return null;

  return `${url.origin}/products/${match[1]}.json`;
}

function syntheticProductPage(
  product: Record<string, unknown>,
  finalUrl: string
): FetchedPage | null {
  const title = typeof product['title'] === 'string' ? product['title'].trim() : '';
  if (!title) return null;

  const variants = Array.isArray(product['variants']) ? product['variants'] : [];
  const variant = variants.find(isRecord);
  if (!variant) return null;

  const price = centsToAmount(variant['price']);
  if (price === null) return null;

  const compareAt = centsToAmount(variant['compare_at_price']);
  const listPrice = compareAt !== null && compareAt > price ? compareAt : null;

  const vendor = typeof product['vendor'] === 'string' ? product['vendor'].trim() : '';
  const bodyHtml = typeof product['body_html'] === 'string' ? product['body_html'] : '';

  const images = (Array.isArray(product['images']) ? product['images'] : [])
    .filter(isRecord)
    .map((image) => (typeof image['src'] === 'string' ? image['src'] : null))
    .filter((src): src is string => Boolean(src));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: title,
    brand: vendor ? { '@type': 'Brand', name: vendor } : undefined,
    description: bodyHtml.slice(0, 5_000),
    image: images,
    offers: {
      '@type': 'Offer',
      price,
      priceCurrency: 'USD',
      ...(listPrice !== null ? { listPrice } : {}),
    },
  };

  const html = `<!doctype html><html><head><title>${escapeHtml(title)}</title><script type="application/ld+json">${JSON.stringify(
    jsonLd
  ).replace(/</g, '\\u003c')}</script></head><body>${bodyHtml}</body></html>`;

  return {
    html,
    body: html,
    finalUrl,
    status: 200,
    truncated: false,
  };
}

/**
 * Fetches Shopify product JSON for a product page. Returns null on any failure
 * (not a Shopify URL, 404/403, invalid JSON) so the caller can fall back to the
 * normal HTML fetch.
 */
export async function fetchShopifyProduct(pageUrl: string): Promise<FetchedPage | null> {
  const jsonUrl = shopifyJsonUrl(pageUrl);
  if (!jsonUrl) return null;

  let response: FetchedPage;
  try {
    response = await fetchResource(jsonUrl, 'json');
  } catch {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(response.body);
  } catch {
    return null;
  }

  if (!isRecord(parsed) || !isRecord(parsed['product'])) return null;

  // The canonical product page is the JSON URL minus `.json`.
  let productUrl: string;
  try {
    const url = new URL(response.finalUrl);
    url.pathname = url.pathname.replace(/\.json$/i, '');
    url.search = '';
    productUrl = url.toString();
  } catch {
    productUrl = pageUrl;
  }

  return syntheticProductPage(parsed['product'], productUrl);
}
