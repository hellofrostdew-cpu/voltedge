import type { AffiliateNetwork } from '@/types/product';
import { extractPage } from './extract';
import type { ExtractedPage } from './extract';
import type { FetchedPage } from './guard';
import {
  MAX_BYTES,
  ScrapeError,
  aliExpressFetchCandidates,
  aliExpressUrlHints,
  fetchProductHtml,
  isAliExpressItemUrl,
  unwrapAliExpressDeepLink,
  type PdpNpiPrice,
} from './guard';
import { fetchShopifyProduct } from './shopify';
import type { ExtractionTraceEntry, ScrapedOffer, ScrapeResult, ScrapeSource } from './types';
import { canonicalSourceUrl } from '@/lib/source-url';

/**
 * Orchestrates a single import: normalise the input, resolve Awin wrappers,
 * fetch safely, extract everything that is really on the page, and shape the
 * result the admin form consumes. Results are cached briefly so retrying a
 * failed import does not hammer the merchant.
 */

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 20;

const cache = new Map<string, { at: number; result: ScrapeResult }>();

const BLOCKED_WARNING = 'AliExpress blocked the server request. Fill the price and gallery manually.';
const CHALLENGE_MARKERS = [
  /cf-chl/i,
  /captcha/i,
  /slide to verify/i,
  /are you a robot/i,
  /access denied/i,
  /unusual traffic/i,
  /punish/i,
  /x5sec/i,
  /verify you/i,
];

export function normaliseInputUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ScrapeError('Paste a product URL or Awin link first.');
  }
  if (trimmed.length > 2000) {
    throw new ScrapeError('That URL is too long.');
  }
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

interface AwinLink {
  destination: string;
  advertiserId?: string;
}

function parseAwinLink(url: URL): AwinLink | null {
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  if (host !== 'awin1.com' && host !== 'awin.com') return null;

  const rawDestination =
    url.searchParams.get('ued') ??
    url.searchParams.get('desturl') ??
    url.searchParams.get('p');
  if (!rawDestination) return null;

  const destination = unwrapAliExpressDeepLink(rawDestination);

  let target: URL;
  try {
    target = new URL(destination);
  } catch {
    return null;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;

  const advertiserId =
    url.searchParams.get('awinmid') ?? url.searchParams.get('mid') ?? undefined;

  return { destination: target.toString(), advertiserId: advertiserId || undefined };
}

function offerTagForScrape(host: string, network: AffiliateNetwork): string {
  if (host.includes('aliexpress') || network === 'aliexpress') return 'aliexpress';
  if (network === 'awin') return 'awin';
  return 'direct';
}

function labelFromHost(host: string): string {
  const label = host.replace(/^www\./, '').split('.')[0] ?? '';
  if (!label) return 'Store';
  return label
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function merchantFor(
  host: string,
  brand: string | null,
  awinAdvertiserId: string | undefined
): { storeName: string; network: AffiliateNetwork; advertiserId?: string } {
  if (host.includes('aliexpress')) {
    return { storeName: 'AliExpress US Direct', network: 'aliexpress', advertiserId: '6378' };
  }
  if (host.includes('ugreen')) {
    return { storeName: 'UGREEN Official (Awin)', network: 'awin', advertiserId: '30112' };
  }
  if (host.includes('anker') || host.includes('soundcore')) {
    return { storeName: 'Anker Direct (Awin)', network: 'awin', advertiserId: '25419' };
  }
  if (awinAdvertiserId) {
    return {
      storeName: brand ? `${brand} (Awin)` : labelFromHost(host),
      network: 'awin',
      advertiserId: awinAdvertiserId,
    };
  }
  return { storeName: brand || labelFromHost(host), network: 'direct' };
}

function sourceFor(host: string, wasAwin: boolean): ScrapeSource {
  if (host.includes('aliexpress')) return 'aliexpress';
  if (host.includes('ugreen')) return 'ugreen';
  if (host.includes('anker') || host.includes('soundcore')) return 'anker';
  return wasAwin ? 'awin' : 'generic';
}

function hasProductSignal(extracted: ExtractedPage): boolean {
  return (
    !extracted.errorPage &&
    (extracted.title !== null ||
      extracted.price !== null ||
      extracted.images.length > 0 ||
      Boolean(extracted.description) ||
      Boolean(extracted.shortDescription) ||
      extracted.specs.length > 0)
  );
}

interface ScrapeAnalysis {
  missingFields: string[];
  quality: 'ready' | 'needs_review';
  reviewStatus: 'draft' | 'needs_review' | 'published';
  extractionTrace: ExtractionTraceEntry[];
}

function analyseExtraction(extracted: ExtractedPage): ScrapeAnalysis {
  const missingFields: string[] = [];
  const markMissing = (condition: boolean, field: string): void => {
    if (condition) missingFields.push(field);
  };

  markMissing(!extracted.title, 'title');
  markMissing(!extracted.shortDescription, 'shortDescription');
  markMissing(!extracted.description, 'description');
  markMissing(extracted.price === null, 'price');
  markMissing(extracted.originalPrice === null, 'originalPrice');
  markMissing(extracted.images.length === 0, 'images');
  markMissing(!extracted.brand, 'brand');
  markMissing(!extracted.category, 'category');
  markMissing(extracted.specs.length === 0, 'specs');
  markMissing(extracted.rating === null, 'rating');
  markMissing(extracted.reviewCount === null, 'reviewCount');

  // Hard requirements for a `published` product; all other gaps leave a review draft.
  const requiredMissing = [
    !extracted.title && 'title',
    !extracted.shortDescription && 'shortDescription',
    extracted.price === null && 'price',
    extracted.images.length === 0 && 'images',
    !extracted.category && 'category',
  ].filter(Boolean);
  const ready = requiredMissing.length === 0;

  return {
    missingFields,
    quality: ready ? 'ready' : 'needs_review',
    reviewStatus: ready ? 'published' : 'needs_review',
    extractionTrace: extracted.extractionTrace,
  };
}

function emptyAnalysis(): ScrapeAnalysis {
  return {
    missingFields: ['title', 'shortDescription', 'price', 'images', 'category', 'offers'],
    quality: 'needs_review',
    reviewStatus: 'needs_review',
    extractionTrace: [],
  };
}

function hasChallengeMarkers(html: string): boolean {
  return CHALLENGE_MARKERS.some((marker) => marker.test(html.slice(0, 20_000)));
}

/** Try AliExpress canonical/.com/social-preview variants before giving up. */
async function fetchProductPageWithFallbacks(productUrl: string): Promise<FetchedPage> {
  let aliExpress = false;
  try {
    const host = new URL(productUrl).hostname.toLowerCase();
    aliExpress = host.includes('aliexpress') || host.endsWith('.s.click.aliexpress.com');
  } catch {
    aliExpress = false;
  }

  if (!aliExpress) {
    return fetchProductHtml(productUrl);
  }

  let lastPage: FetchedPage | null = null;
  let lastError: unknown = null;

  for (const attempt of aliExpressFetchCandidates(productUrl)) {
    try {
      const page = await fetchProductHtml(attempt.url, { userAgent: attempt.userAgent });
      lastPage = page;
      const extracted = extractPage(page.html, page.finalUrl);
      if (
        page.status !== 404 &&
        !extracted.errorPage &&
        !hasChallengeMarkers(page.html) &&
        hasProductSignal(extracted) &&
        isAliExpressItemUrl(page.finalUrl)
      ) {
        return page;
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (lastPage) return lastPage;
  if (lastError instanceof ScrapeError) throw lastError;
  throw new ScrapeError('Could not reach that page. Check the link and try again.', 502, 'fetch_failed');
}

/** `pdp_npi` has verified USD pricing; use it only when HTML has no USD price. */
function applyAliExpressPriceHints(extracted: ExtractedPage, hint: PdpNpiPrice | null): void {
  if (!hint || hint.currency !== 'USD') return;

  const price = Math.round(hint.price * 100) / 100;
  const originalPrice = Math.round(hint.originalPrice * 100) / 100;

  if (extracted.price === null) {
    extracted.price = price;
    extracted.currency = 'USD';
    if (extracted.originalPrice === null && originalPrice > price) {
      extracted.originalPrice = originalPrice;
    }
    extracted.warnings = extracted.warnings.filter(
      (warning) =>
        !warning.includes('No USD price found') && !warning.startsWith('Price is listed in')
    );
  } else if (extracted.originalPrice === null && originalPrice > extracted.price) {
    extracted.originalPrice = originalPrice;
  }

  if (extracted.originalPrice !== null && extracted.originalPrice <= extracted.price) {
    extracted.originalPrice = null;
  }
}

function blockedResult(input: string, page: FetchedPage, host: string, awin: AwinLink | null): ScrapeResult {
  const warnings = [BLOCKED_WARNING];
  const analysis = emptyAnalysis();
  const sourceUrl =
    canonicalSourceUrl(page.finalUrl) ?? canonicalSourceUrl(awin?.destination ?? input) ?? null;

  return {
    url: input,
    resolvedUrl: page.finalUrl,
    status: 'blocked',
    source: sourceFor(host, Boolean(awin)),
    title: null,
    brand: null,
    category: null,
    price: null,
    originalPrice: null,
    discount: null,
    rating: null,
    reviewCount: null,
    soldCount: null,
    description: null,
    shortDescription: null,
    images: [],
    videoUrl: null,
    sourceVideoUrl: null,
    specs: [],
    offer: {
      storeName: 'AliExpress US Direct',
      network: host.includes('aliexpress') ? 'aliexpress' : awin ? 'awin' : 'direct',
      url: awin ? input : page.finalUrl,
      inStock: true,
      tags: host.includes('aliexpress') ? ['aliexpress'] : [],
    },
    warnings,
    partial: true,
    sourceUrl,
    lastFetchedAt: new Date().toISOString(),
    fetchWarnings: warnings,
    missingFields: analysis.missingFields,
    quality: 'needs_review',
    reviewStatus: 'needs_review',
    extractionTrace: [],
  };
}

export async function scrapeProduct(rawInput: string): Promise<ScrapeResult> {
  const input = normaliseInputUrl(rawInput);

  const cached = cache.get(input);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.result;
  }

  const awin = parseAwinLink(new URL(input));
  const productUrl = unwrapAliExpressDeepLink(awin?.destination ?? input);
  const aliExpressHints = aliExpressUrlHints(productUrl);

  let page: FetchedPage | null = null;
  let extracted: ExtractedPage | null = null;

  // Shopify exposes product JSON at /products/<handle>.json even when the
  // storefront serves a rate-limit page. Try it first, fall back to HTML.
  try {
    const shopify = await fetchShopifyProduct(productUrl);
    if (shopify) {
      const candidate = extractPage(shopify.html, shopify.finalUrl);
      if (candidate.title && !candidate.errorPage) {
        page = shopify;
        extracted = candidate;
      }
    }
  } catch {
    // Any JSON problem simply means the HTML path runs instead.
  }

  if (!page || !extracted) {
    page = await fetchProductPageWithFallbacks(productUrl);
    extracted = extractPage(page.html, page.finalUrl);
  }

  let host = '';
  try {
    host = new URL(page.finalUrl).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    host = '';
  }

  const challengePage =
    /captcha|punish|x5sec|verify you/i.test(page.html) || hasChallengeMarkers(page.html);
  const blocked = challengePage && !hasProductSignal(extracted);

  if (blocked) {
    const blockedPage = blockedResult(input, page, host, awin);
    cache.set(input, { at: Date.now(), result: blockedPage });
    return blockedPage;
  }

  // `pdp_npi` / `pdp_ext_f` are parsed before guard strips tracking params.
  // `aliExpressUrlHints` reads both; `pdp_npi` pricing is applied below.
  applyAliExpressPriceHints(extracted, aliExpressHints.pdpNpiPrice);

  // A 404 / item-unavailable template must never leak its title or logo into
  // the form, even when it carries OpenGraph tags.
  if (extracted.errorPage) {
    throw new ScrapeError(
      'That link opened a 404 / “item no longer available” page, not a product. Check the item link and try again.',
      404,
      'not_found'
    );
  }

  const warnings: string[] = [];

  if (!awin && host.includes('aliexpress')) {
    warnings.push('No Awin tracking detected — commission will not be tracked.');
  }

  if (page.status !== 200) {
    warnings.push(
      `The store blocked the full read (HTTP ${page.status}) — filled whatever public metadata was available.`
    );
  } else {
    warnings.push(...extracted.warnings);
  }
  if (page.truncated) {
    warnings.push(
      `The page was very large — only the first ${Math.round(MAX_BYTES / 1_000_000)} MB was read.`
    );
  }
  if (
    page.status === 200 &&
    CHALLENGE_MARKERS.some((marker) => marker.test(page.html.slice(0, 20_000)))
  ) {
    warnings.push('The page looks like a bot-check screen — only header metadata could be read.');
  }

  if (!hasProductSignal(extracted)) {
    throw new ScrapeError(
      page.status !== 200
        ? `The store blocked the request (HTTP ${page.status}). Paste the details manually, or try the merchant page directly.`
        : 'That page did not expose any product data (it may require JavaScript or block bots). Paste the details manually, or try the merchant page directly.',
      422,
      page.status !== 200 ? 'blocked' : 'no_data'
    );
  }

  const discount =
    extracted.price !== null &&
    extracted.originalPrice !== null &&
    extracted.originalPrice > extracted.price
      ? Math.round(((extracted.originalPrice - extracted.price) / extracted.originalPrice) * 100)
      : null;

  const merchant = merchantFor(host, extracted.brand, awin?.advertiserId);

  // The scraper decodes Awin internally, but the saved offer keeps the ORIGINAL
  // Awin deep link so awinmid=6378 / awinaffid=3117636 tracking is preserved.
  const offerUrl = awin ? input : page.finalUrl;

  const offer: ScrapedOffer = {
    ...merchant,
    // Keep the destination clean: the public link builder wraps it in Awin later.
    url: offerUrl,
    inStock: true,
    tags: [offerTagForScrape(host, merchant.network)],
  };

  const analysis = analyseExtraction(extracted);
  const partial = analysis.missingFields.length > 0;
  const sourceUrl =
    canonicalSourceUrl(page.finalUrl) ??
    canonicalSourceUrl(productUrl) ??
    canonicalSourceUrl(input) ??
    null;
  const lastFetchedAt = new Date().toISOString();

  const result: ScrapeResult = {
    url: input,
    resolvedUrl: page.finalUrl,
    status: 'ok',
    source: sourceFor(host, Boolean(awin)),
    title: extracted.title,
    brand: extracted.brand,
    category: extracted.category,
    price: extracted.price,
    originalPrice: extracted.originalPrice,
    discount,
    rating: extracted.rating,
    reviewCount: extracted.reviewCount,
    soldCount: extracted.soldCount,
    description: extracted.description,
    shortDescription: extracted.shortDescription,
    images: extracted.images,
    videoUrl: extracted.videoUrl,
    sourceVideoUrl: extracted.videoUrl,
    specs: extracted.specs,
    offer,
    warnings,
    partial,
    sourceUrl,
    lastFetchedAt,
    fetchWarnings: warnings,
    missingFields: analysis.missingFields,
    quality: analysis.quality,
    reviewStatus: analysis.reviewStatus,
    extractionTrace: analysis.extractionTrace,

  };

  cache.set(input, { at: Date.now(), result });
  if (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }

  return result;
}
