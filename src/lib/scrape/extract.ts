import type { ProductCategory } from '@/types/product';
import { parseVideoUrl } from '@/lib/video';
import { isJunkImageUrl } from './guard';

/**
 * Dependency-free product-page extractor.
 *
 * Everything here is pure (html + base URL in, data out) so it can be unit
 * checked without the network. The order of every extractor is deliberate:
 * structured data (JSON-LD) first, then OpenGraph/Twitter meta, then the DOM.
 * Nothing is invented — a missing field stays null and produces a warning.
 */

export interface ExtractedSpec {
  label: string;
  value: string;
}

export interface ExtractedPage {
  title: string | null;
  brand: string | null;
  category: ProductCategory | null;
  price: number | null;
  originalPrice: number | null;
  currency: string | null;
  rating: number | null;
  reviewCount: number | null;
  soldCount: number | null;
  description: string | null;
  shortDescription: string | null;
  images: string[];
  videoUrl: string | null;
  specs: ExtractedSpec[];
  /** Per-source fallback diagnostics; safe to expose to admins, not shoppers. */
  extractionTrace: Array<{ field: string; source: string; result: 'hit' | 'miss' }>;
  /** True when the fetched page is a 404 / item-unavailable template. */
  errorPage: boolean;
  warnings: string[];
}

/* ------------------------------- primitives ------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  apos: "'",
  quot: '"',
  lt: '<',
  gt: '>',
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  trade: '™',
  reg: '®',
  copy: '©',
  times: '×',
  deg: '°',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, code: string) => {
    if (code.startsWith('#')) {
      const hex = code[1]?.toLowerCase() === 'x';
      const parsed = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 0x10ffff) return whole;
      try {
        return String.fromCodePoint(parsed);
      } catch {
        return whole;
      }
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? whole;
  });
}

function stripTags(value: string): string {
  return decodeEntities(
    value
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function collapse(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Conservative DOM description fallback: first substantial paragraph. */
function firstLongParagraph(html: string): string | null {
  const re = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    const candidate = collapse(stripTags(match[1] ?? ''));
    if (candidate.length < 80) continue;
    if (/cookie|copyright|all rights reserved|privacy policy|subscribe to|newsletter/i.test(candidate)) {
      continue;
    }
    return candidate;
  }
  return null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseAttrs(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const body = tag.replace(/^<\s*\/?\s*[a-zA-Z0-9:-]+/, '').replace(/\/?>\s*$/, '');
  const re = /([:@a-zA-Z_][-.:\w]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body))) {
    const name = (match[1] ?? '').toLowerCase();
    if (!name || name in attrs) continue;
    attrs[name] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function readString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (isRecord(value)) {
    return readString(value['name']) ?? readString(value['value']) ?? readString(value['url']);
  }
  return null;
}

/* ---------------------------------- meta ---------------------------------- */

export function extractMetaMap(html: string): Map<string, string> {
  const meta = new Map<string, string>();
  const re = /<meta\b[^>]*>/gi;
  let match: RegExpExecArray | null;

  while ((match = re.exec(html))) {
    const attrs = parseAttrs(match[0]);
    const content = attrs.content;
    if (!content) continue;

    const keys = [attrs.property, attrs.name, attrs.itemprop].filter(
      (key): key is string => Boolean(key)
    );
    for (const raw of keys) {
      const key = raw.toLowerCase();
      if (!meta.has(key)) meta.set(key, content);
      if (attrs.itemprop && !meta.has(`itemprop:${key}`)) meta.set(`itemprop:${key}`, content);
    }
  }

  return meta;
}

export function extractJsonLd(html: string): Record<string, unknown>[] {
  const nodes: Record<string, unknown>[] = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = re.exec(html))) {
    const raw = (match[1] ?? '')
      .trim()
      .replace(/^<!--/, '')
      .replace(/-->$/, '')
      .trim();
    if (!raw) continue;

    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const start = raw.indexOf('{');
      const end = raw.lastIndexOf('}');
      if (start >= 0 && end > start) {
        try {
          parsed = JSON.parse(raw.slice(start, end + 1));
        } catch {
          parsed = null;
        }
      }
    }
    if (parsed) walkJson(parsed, nodes);
  }

  return nodes;
}

function walkJson(value: unknown, out: Record<string, unknown>[], depth = 0): void {
  if (depth > 6) return;
  if (Array.isArray(value)) {
    for (const item of value) walkJson(item, out, depth + 1);
    return;
  }
  if (!isRecord(value)) return;

  out.push(value);
  for (const key of ['@graph', 'mainEntity', 'itemListElement', 'hasVariant', 'isVariantOf']) {
    if (key in value) walkJson(value[key], out, depth + 1);
  }
}

function jsonTypes(node: Record<string, unknown>): string[] {
  const type = node['@type'];
  if (typeof type === 'string') return [type.toLowerCase()];
  if (Array.isArray(type)) {
    return type
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => entry.toLowerCase());
  }
  return [];
}

function pickProduct(nodes: Record<string, unknown>[]): Record<string, unknown> | undefined {
  return (
    nodes.find((node) => jsonTypes(node).includes('product')) ??
    nodes.find((node) => 'offers' in node && ('name' in node || 'image' in node))
  );
}

/* --------------------------------- prices --------------------------------- */

function toAmount(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? round2(value) : null;
  }
  if (typeof value !== 'string') return null;

  const match = normaliseDecimalString(value).match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed > 0 ? round2(parsed) : null;
}

/** Accept both `1.09` and locale decimal `1,09`; remove thousands separators. */
export function normaliseDecimalString(raw: string): string {
  let value = raw.replace(/\s+/g, '').replace(/[^0-9.,-]/g, '');
  const lastComma = value.lastIndexOf(',');
  const lastDot = value.lastIndexOf('.');

  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) {
      value = value.replace(/\./g, '').replace(/,/g, '.');
    } else {
      value = value.replace(/,/g, '');
    }
  } else if (lastComma >= 0) {
    if (/,\d{1,2}$/.test(value)) {
      value = value.replace(/\./g, '').replace(/,/g, '.');
    } else {
      value = value.replace(/,/g, '');
    }
  }

  return value;
}

function normaliseCurrency(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim().toUpperCase();
  if (!value) return null;
  if (['USD', '$', 'US$', 'DOLLAR', 'DOLLARS', 'US DOLLAR'].includes(value)) return 'USD';
  if (['EUR', '€'].includes(value)) return 'EUR';
  if (['GBP', '£'].includes(value)) return 'GBP';
  return value;
}

function isUsd(currency: string | null): boolean {
  return currency === null || currency === 'USD';
}

interface Priced {
  price: number | null;
  originalPrice: number | null;
  currency: string | null;
}

function collectOffers(node: Record<string, unknown>): Record<string, unknown>[] {
  const list: Record<string, unknown>[] = [];

  const visit = (value: unknown, depth: number): void => {
    if (depth > 4) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (!isRecord(value)) return;

    const types = jsonTypes(value);
    if (
      types.some((type) => type.includes('offer')) ||
      'price' in value ||
      'lowPrice' in value
    ) {
      list.push(value);
    }
    if ('offers' in value) visit(value['offers'], depth + 1);
    if ('priceSpecification' in value) visit(value['priceSpecification'], depth + 1);
  };

  visit(node['offers'], 0);
  return list;
}

function priceFromProduct(product: Record<string, unknown> | undefined): Priced {
  if (!product) return { price: null, originalPrice: null, currency: null };

  let price: number | null = null;
  let originalPrice: number | null = null;
  let currency: string | null = null;

  for (const offer of collectOffers(product)) {
    const amount = toAmount(offer['price']) ?? toAmount(offer['lowPrice']);
    if (amount !== null && (price === null || amount < price)) {
      price = amount;
      currency = normaliseCurrency(readString(offer['priceCurrency'])) ?? currency;
    }

    const listish = [
      offer['listPrice'],
      offer['msrp'],
      offer['originalPrice'],
      offer['compareAtPrice'],
    ];
    for (const candidate of listish) {
      const value = toAmount(candidate);
      if (value !== null) originalPrice = value;
    }

    // Only an explicit list/strike-through price is a real "was" price.
    // AggregateOffer.highPrice is a variant ceiling, not a list price.
    if (isRecord(offer['priceSpecification'])) {
      const spec = offer['priceSpecification'];
      const type = (readString(spec['priceType']) ?? '').toLowerCase();
      const value = toAmount(spec['price']);
      if (value !== null && /list|msrp|regular|strike|compare|was/.test(type)) {
        originalPrice = value;
      }
      currency = normaliseCurrency(readString(spec['priceCurrency'])) ?? currency;
    }
  }

  for (const key of ['listPrice', 'msrp', 'originalPrice']) {
    const value = toAmount(product[key]);
    if (value !== null) originalPrice = value;
  }

  currency = normaliseCurrency(readString(product['priceCurrency'])) ?? currency;

  return { price, originalPrice, currency };
}

function priceFromMeta(meta: Map<string, string>, html: string): Priced {
  const amount = meta.get('product:price:amount') ?? meta.get('og:price:amount');
  const currency = normaliseCurrency(
    meta.get('product:price:currency') ??
      meta.get('og:price:currency') ??
      meta.get('itemprop:pricecurrency')
  );

  if (amount) {
    const parsed = toAmount(amount);
    if (parsed !== null) {
      const original =
        toAmount(meta.get('product:original_price:amount')) ??
        toAmount(meta.get('og:original_price:amount'));
      return { price: parsed, originalPrice: original, currency };
    }
  }

  // Microdata: <meta itemprop="price" content="29.99"> in either attribute order.
  const microdata =
    html.match(/<[^>]*itemprop=["']price["'][^>]*content=["']([^"']+)["'][^>]*>/i)?.[1] ??
    html.match(/<[^>]*content=["']([^"']+)["'][^>]*itemprop=["']price["'][^>]*>/i)?.[1];

  if (microdata) {
    const parsed = toAmount(microdata);
    if (parsed !== null) return { price: parsed, originalPrice: null, currency };
  }

  // Conservative last-resort extraction for embedded verified price fields.
  // These patterns require an explicit numeric value; no symbol/format guessing.
  const regexPatterns = [
    /(?:"|')(?:price|salePrice|currentPrice|finalPrice|priceAmount)(?:"|')\s*:\s*(?:"|')?([\d.,]+)(?:"|')?/i,
    /(?:data-price|data-price-amount|data-current-price)\s*=\s*(?:"|')([\d.,]+)(?:"|')/i,
    /(?:"|')(?:price|salePrice)(?:"|')\s*:\s*(?:"|')?[$€£]?\s*([\d.,]+)(?:"|')?/i,
  ];
  for (const pattern of regexPatterns) {
    const match = html.match(pattern);
    const parsed = match?.[1] ? toAmount(match[1]) : null;
    if (parsed !== null) return { price: parsed, originalPrice: null, currency };
  }

  return { price: null, originalPrice: null, currency };
}

/* -------------------------------- ratings --------------------------------- */

function ratingFrom(
  product: Record<string, unknown> | undefined,
  html: string
): { rating: number | null; reviewCount: number | null; soldCount: number | null } {
  const aggregate = product && isRecord(product['aggregateRating']) ? product['aggregateRating'] : null;

  const rawRating = aggregate
    ? (toAmount(aggregate['ratingValue']) ?? toAmount(readString(aggregate['ratingValue'])))
    : null;
  const rawCount = aggregate
    ? (toCount(aggregate['reviewCount']) ?? toCount(aggregate['ratingCount']))
    : null;

  let rating = rawRating !== null && rawRating > 0 && rawRating <= 5 ? round2(rawRating) : null;
  let reviewCount = rawCount;
  let soldCount: number | null = null;

  const productDetail = product && isRecord(product['productDetailComponent']) ? product['productDetailComponent'] : null;
  const feedback = product && isRecord(product['feedbackModule']) ? product['feedbackModule'] : null;
  if (productDetail && reviewCount === null) reviewCount = toCount(productDetail['reviewCount']);
  if (feedback && reviewCount === null) {
    reviewCount =
      toCount(feedback['reviewCount']) ??
      toCount(feedback['totalNum']) ??
      toCount(feedback['totalValidNum']);
  }

  if (rating === null) {
    const fallback = html.match(/"ratingValue"\s*:\s*"?(\d(?:[.,]\d+)?)"?/i)?.[1];
    if (fallback) {
      const parsed = toAmount(fallback);
      if (parsed !== null && parsed > 0 && parsed <= 5) rating = round2(parsed);
    }
  }
  if (rating === null) {
    const star = html.match(/\b([0-5](?:[.,]\d+)?)\s*★/i)?.[1];
    const parsed = star ? toAmount(star) : null;
    if (parsed !== null && parsed > 0 && parsed <= 5) rating = round2(parsed);
  }
  if (reviewCount === null) {
    const fallback = html.match(/"reviewCount"\s*:\s*"?([\d,]+)"?/i)?.[1];
    if (fallback) reviewCount = toCount(fallback);
  }
  if (reviewCount === null) {
    const reviews = html.match(/(\d[\d,]*)\s*Reviews?/i)?.[1];
    if (reviews) reviewCount = toCount(reviews);
  }

  const sold = html.match(/(\d[\d,]*)\s*sold/i)?.[1];
  if (sold) soldCount = toCount(sold);

  return {
    rating,
    reviewCount: reviewCount !== null && reviewCount >= 0 ? reviewCount : null,
    soldCount: soldCount !== null && soldCount >= 0 ? soldCount : null,
  };
}

function toCount(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  }
  if (typeof value !== 'string') return null;
  const match = value.replace(/,/g, '').match(/\d+/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/* --------------------------------- images --------------------------------- */

function stripResizeParams(url: URL): void {
  url.pathname = url.pathname
    // AliExpress: image.jpg_640x640.jpg or image.jpg_640x640q75.jpg → image.jpg
    .replace(/(\.(?:jpe?g|png|webp|avif))_\d+x\d+(?:q\d+)?\.(?:jpe?g|png|webp|avif)$/i, '$1')
    // image.jpg_.webp → image.jpg
    .replace(/(\.(?:jpe?g|png|webp|avif))_\.webp$/i, '$1')
    // image_640x640.jpg → image.jpg
    .replace(/_\d+x\d+(?:q\d+)?(\.(?:jpe?g|png|webp|avif))$/i, '$1')
    .replace(/_\.webp$/i, '');

  const drop = new Set([
    'w',
    'width',
    'h',
    'height',
    'q',
    'quality',
    'resize',
    'fit',
    'crop',
    'format',
    'auto',
    'thumb',
    'thumbnail',
    'size',
    'imwidth',
    'sw',
    'sh',
  ]);
  for (const key of [...url.searchParams.keys()]) {
    if (drop.has(key.toLowerCase())) url.searchParams.delete(key);
  }
}

/** Template assets are rejected in `guard.ts` at the image-filter chokepoint. */

function normaliseImage(raw: string | null | undefined, baseUrl: string): string | null {
  if (!raw) return null;
  let value = decodeEntities(raw.trim());
  if (!value || value.startsWith('data:') || value.startsWith('blob:')) return null;
  if (value.startsWith('//')) value = `https:${value}`;

  let url: URL;
  try {
    url = new URL(value, baseUrl);
  } catch {
    return null;
  }

  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:') return null;
  if (/\.svg$/i.test(url.pathname)) return null;
  if (isJunkImageUrl(url)) return null;

  url.hash = '';
  stripResizeParams(url);
  return url.toString();
}

function largestFromSrcset(srcset: string): string | null {
  let best: { url: string; width: number } | null = null;
  for (const entry of srcset.split(',')) {
    const parts = entry.trim().split(/\s+/);
    const url = parts[0];
    if (!url) continue;
    const width = Number((parts[1] ?? '').replace(/\D/g, '')) || 1;
    if (!best || width > best.width) best = { url, width };
  }
  return best?.url ?? null;
}

function imagesFromNode(node: Record<string, unknown> | undefined): string[] {
  if (!node) return [];
  const out: string[] = [];

  const push = (value: unknown): void => {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) {
      for (const item of value) push(item);
    } else if (isRecord(value) && typeof value['url'] === 'string') {
      out.push(value['url']);
    }
  };

  push(node['image']);
  push(node['thumbnailUrl']);
  return out;
}

function imagesFromHtml(html: string): string[] {
  const out: string[] = [];
  const re = /<img\b[^>]*>/gi;
  let match: RegExpExecArray | null;

  while ((match = re.exec(html))) {
    const attrs = parseAttrs(match[0]);

    const declaredWidth = Number(attrs.width ?? 0);
    const declaredHeight = Number(attrs.height ?? 0);
    if ((declaredWidth > 0 && declaredWidth < 200) || (declaredHeight > 0 && declaredHeight < 200)) {
      continue;
    }

    const srcset = attrs.srcset ? largestFromSrcset(attrs.srcset) : null;
    const candidate =
      attrs['data-zoom-image'] ??
      attrs['data-large'] ??
      attrs['data-old-hires'] ??
      attrs['data-image'] ??
      attrs['data-image-url'] ??
      attrs['data-src'] ??
      attrs['data-lazy-src'] ??
      srcset ??
      attrs.src;

    if (!candidate) continue;
    if (/(sprite|icon|logo|avatar|flag|badge|pixel|spacer|transparent|placeholder)/i.test(candidate)) {
      continue;
    }
    out.push(candidate);
  }

  return out;
}

function uniqueByPath(images: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const image of images) {
    try {
      const url = new URL(image);
      const key = `${url.hostname.toLowerCase()}${url.pathname}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(url.toString());
    } catch {
      // skip malformed
    }
    if (out.length >= 8) break;
  }

  return out;
}

/* ---------------------------------- video --------------------------------- */

function resolveHttpsUrl(raw: string, baseUrl: string): string | null {
  let value = decodeEntities(raw.trim());
  if (!value) return null;
  if (value.startsWith('//')) value = `https:${value}`;

  try {
    const url = new URL(value, baseUrl);
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function videoCandidates(
  nodes: Record<string, unknown>[],
  product: Record<string, unknown> | undefined,
  meta: Map<string, string>,
  html: string,
  baseUrl: string
): string[] {
  const raw: Array<string | null | undefined> = [];

  const pushVideoValue = (value: unknown): void => {
    if (typeof value === 'string') {
      raw.push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) pushVideoValue(item);
      return;
    }
    if (isRecord(value)) {
      raw.push(
        readString(value['contentUrl']),
        readString(value['embedUrl']),
        readString(value['url']),
        readString(value['videoPath']),
        readString(value['src'])
      );
      // AliExpress nests gallery videos inside `video.galleryVideoList`.
      pushVideoValue(value['galleryVideoList']);
    }
  };

  // Many stores nest the VideoObject inside the Product node.
  pushVideoValue(product?.['video']);
  pushVideoValue(product?.['mediaModule']);

  for (const node of nodes) {
    if (!jsonTypes(node).includes('videoobject')) continue;
    raw.push(readString(node['contentUrl']), readString(node['embedUrl']), readString(node['url']));
  }

  raw.push(
    meta.get('og:video:secure_url'),
    meta.get('og:video:url'),
    meta.get('og:video'),
    meta.get('twitter:player')
  );

  const videoTag = html.match(/<video\b[^>]*>/i)?.[0];
  if (videoTag) raw.push(parseAttrs(videoTag)['src']);

  const sourceRe = /<source\b[^>]*>/gi;
  let sourceMatch: RegExpExecArray | null;
  while ((sourceMatch = sourceRe.exec(html))) {
    const attrs = parseAttrs(sourceMatch[0]);
    if (!attrs.src) continue;
    if (attrs.type && !/video\/(mp4|webm)/i.test(attrs.type)) continue;
    raw.push(attrs.src);
  }

  const iframeRe = /<iframe\b[^>]*>/gi;
  let iframeMatch: RegExpExecArray | null;
  while ((iframeMatch = iframeRe.exec(html))) {
    const src = parseAttrs(iframeMatch[0])['src'];
    if (src && /(youtube|youtu\.be|vimeo)/i.test(src)) raw.push(src);
  }

  return raw
    .map((candidate) => (candidate ? resolveHttpsUrl(candidate, baseUrl) : null))
    .filter((candidate): candidate is string => Boolean(candidate));
}

/* ---------------------------------- specs --------------------------------- */

const NOISE_LABEL =
  /shipping|delivery|returns?|refund|warranty|payment|seller|customs|tracking|coupon|discount|price|stock|sold|review|rating|multi-language|browse by category|aliexpress/i;

function cleanSpec(label: string, value: string): ExtractedSpec | null {
  const cleanLabel = collapse(stripTags(label)).replace(/[:：.\s]+$/, '');
  const cleanValue = collapse(stripTags(value));

  if (cleanLabel.length < 2 || cleanLabel.length > 48) return null;
  if (cleanValue.length < 1 || cleanValue.length > 140) return null;
  if (NOISE_LABEL.test(cleanLabel)) return null;
  // Table/detail headers, not specs.
  if (/^(specifications?|parameters?|features?|details|technical details|value|description|overview)$/i.test(cleanLabel)) {
    return null;
  }
  if (/https?:|javascript:/i.test(cleanValue)) return null;
  if (/[?]$/.test(cleanLabel)) return null;

  return { label: cleanLabel, value: cleanValue };
}

function specsFromProduct(product: Record<string, unknown> | undefined): ExtractedSpec[] {
  if (!product) return [];
  const out: ExtractedSpec[] = [];

  const push = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) push(item);
      return;
    }
    if (!isRecord(value)) return;

    const label = readString(value['name']) ?? readString(value['propertyID']);
    const rawValue = value['value'];
    const specValue =
      typeof rawValue === 'string' || typeof rawValue === 'number'
        ? String(rawValue)
        : readString(rawValue);

    if (!label || !specValue) return;
    const cleaned = cleanSpec(label, specValue);
    if (cleaned) out.push(cleaned);
  };

  push(product['additionalProperty']);
  return out;
}

function specsFromHtml(html: string): ExtractedSpec[] {
  const out: ExtractedSpec[] = [];

  const dlRe = /<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi;
  let match: RegExpExecArray | null;
  while ((match = dlRe.exec(html))) {
    const spec = cleanSpec(match[1] ?? '', match[2] ?? '');
    if (spec) out.push(spec);
  }

  const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  while ((match = rowRe.exec(html))) {
    const cells = [...(match[1] ?? '').matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)];
    if (cells.length < 2) continue;
    const spec = cleanSpec(cells[0]?.[1] ?? '', cells[1]?.[1] ?? '');
    if (spec) out.push(spec);
  }

  const lineRe = /<(?:li|p)\b[^>]*>([^<]{2,48}?)\s*[:：]\s*([^<]{1,120}?)<\/(?:li|p)>/gi;
  while ((match = lineRe.exec(html))) {
    const spec = cleanSpec(match[1] ?? '', match[2] ?? '');
    if (spec) out.push(spec);
  }

  return out;
}

function dedupeSpecs(specs: ExtractedSpec[]): ExtractedSpec[] {
  const seen = new Set<string>();
  const out: ExtractedSpec[] = [];

  for (const spec of specs) {
    const key = spec.label.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(spec);
    if (out.length >= 16) break;
  }

  return out;
}

/* ---------------------------------- brand --------------------------------- */

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Brand only from verified structured sources — never guessed from host,
 * storefront site name, known-brand tables, or title text. Shopify vendor is
 * emitted as JSON-LD brand in `shopify.ts`; AliExpress brandName is merged in
 * `extractPage`.
 */
function brandFrom(product: Record<string, unknown> | undefined): string | null {
  const structured = product ? readString(product['brand']) : null;
  return structured ? collapse(structured) : null;
}

/* -------------------------------- category -------------------------------- */

const CATEGORY_KEYWORDS: Record<ProductCategory, Array<[string, number]>> = {
  'power-charging': [
    ['charger', 3],
    ['charging', 1],
    ['gan', 3],
    ['power bank', 3],
    ['powerbank', 3],
    ['magsafe', 2],
    ['qi2', 2],
    ['usb-c cable', 3],
    ['cable', 3],
    ['wireless charger', 3],
    ['watt', 1],
    ['nexode', 2],
  ],
  'desk-setup': [
    ['keyboard', 3],
    ['monitor', 2],
    ['dock', 2],
    ['docking', 2],
    ['desk', 3],
    ['mouse', 2],
    ['hub', 2],
    ['light bar', 3],
    ['organizer', 2],
    ['thunderbolt', 2],
    ['valet', 2],
  ],
  'audio-edc': [
    ['earbud', 3],
    ['earbuds', 3],
    ['headphone', 3],
    ['dac', 3],
    ['iem', 3],
    ['audio', 2],
    ['speaker', 2],
    ['anc', 2],
    ['ldac', 2],
    ['hifi', 2],
    ['planar', 2],
  ],
  'travel-car': [
    ['car mount', 3],
    ['car charger', 3],
    ['travel adapter', 3],
    ['travel', 3],
    ['universal', 2],
    ['car', 2],
    ['adapter', 2],
    ['airline', 2],
    ['peltier', 2],
    ['road trip', 2],
  ],
};

function hasKeyword(text: string, keyword: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(keyword)}([^a-z0-9]|$)`, 'i').test(text);
}

function inferCategory(title: string | null, hints: string): ProductCategory | null {
  const titleText = (title ?? '').toLowerCase();
  const hintText = hints.toLowerCase();
  let best: { category: ProductCategory; score: number } | null = null;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS) as Array<
    [ProductCategory, Array<[string, number]>]
  >) {
    let score = 0;
    for (const [keyword, weight] of keywords) {
      // Whole words only ("car" must not match "carry", "gan" not "organizer").
      // Title matches count double; breadcrumbs/category metadata count once.
      if (hasKeyword(titleText, keyword)) score += weight * 2;
      else if (hasKeyword(hintText, keyword)) score += weight;
    }
    if (score > 0 && (!best || score > best.score)) best = { category, score };
  }

  return best && best.score >= 3 ? best.category : null;
}

/* ---------------------------------- text ---------------------------------- */

/** Titles used by bot-protection / rate-limit interstitials — never products. */
const BLOCKED_TITLE =
  /^(?:too many requests|access denied|just a moment|attention required|are you a robot|robot check|captcha|forbidden|403 forbidden|404(?:\s+(?:page|error))?(?:\s+not\s+found)?|page not found|404 not found|(?:this\s+)?item is no longer available|security check|request blocked|blocked|service unavailable)[!.]*(?:\s*[|–—·-]\s*.*)?$/i;

/** Titles that mean the product itself is gone (not just rate-limited). */
const NOT_FOUND_TITLE =
  /^(?:404(?:\s+(?:page|error))?(?:\s+not\s+found)?|page\s+not\s+found|404\s+not\s+found|(?:this\s+)?item\s+is\s+no\s+longer\s+available|the\s+page\s+you\s+requested\s+(?:cannot|can\s+not|can't)\s+be\s+found)(?:[!.]*(?:\s*[|–—·-]\s*.*)?)?$/i;

function isErrorTitle(value: string | null): boolean {
  return value !== null && NOT_FOUND_TITLE.test(value);
}

function cleanTitle(raw: string | null | undefined): string | null {
  if (!raw) return null;

  let value = stripTags(raw).replace(/^[\s|·•\-–—]+|[\s|·•\-–—]+$/g, '');
  const parts = value.split(/\s+[|–—]\s+|\s+-\s+/);

  if (parts.length > 1) {
    const last = (parts[parts.length - 1] ?? '').trim();
    const isSiteSuffix =
      last.length <= 30 &&
      /aliexpress|amazon|ebay|temu|walmart|official|store|shop|ugreen|anker|soundcore|baseus/i.test(last);
    if (isSiteSuffix) value = parts.slice(0, -1).join(' - ');
  }

  value = collapse(value);
  if (value.length > 140) {
    value = value.slice(0, 140).replace(/\s+\S*$/, '');
  }

  return value || null;
}

function toShortDescription(description: string | null): string | null {
  if (!description) return null;

  const sentences = description.split(/(?<=[.!?])\s+/);
  let out = '';
  for (const sentence of sentences) {
    const candidate = out ? `${out} ${sentence}` : sentence;
    if (candidate.length > 190 && out) break;
    out = candidate;
    if (out.length >= 110) break;
  }

  out = collapse(out || description);
  if (out.length > 200) out = `${out.slice(0, 197).trimEnd()}…`;
  return out || null;
}

const ALIEXPRESS_SLOGANS = [
  /smarter shopping, better living!?\s*aliexpress\.com/i,
  /smarter shopping/i,
];

function isAliExpressSlogan(value: string): boolean {
  return ALIEXPRESS_SLOGANS.some((pattern) => pattern.test(value));
}

/** AliExpress' storefront slogan is not product copy; treat it as empty. */
function cleanDescription(raw: string | null): string | null {
  if (!raw) return null;
  const value = collapse(stripTags(raw)).slice(0, 1500);
  return value && !isAliExpressSlogan(value) ? value : null;
}

function cleanTitleForShortDescription(title: string): string {
  let value = collapse(title)
    .replace(/\s*[-–—|]\s*AliExpress(?:\s+\d+)?\s*$/i, '')
    .replace(/\bCord\b\s+for\b/i, 'for') // normalize before removing "Cord"
    .replace(/\s+\bCord\b(?=\s+for\b)/i, '')
    .replace(/\s+\bCord\b\s+for\b/i, ' ');

  // Remove device-compatibility suffixes, not core product words.
  value = value.replace(
    /\s+\bfor\s+(iPhone|Samsung|Galaxy|Apple|Android|iPad|MacBook|Xiaomi|Pixel|Google|OnePlus|Motorola|Huawei|OPPO|vivo|Nokia|Sony|Lenovo|Dell|HP|Surface|AirPods|Watch|Tablet|iOS)\b.*$/i,
    ''
  );

  // "Fast Charging Cord for ..." -> "Fast Charging"; comma spacing; "Cable,Dual".
  value = value.replace(/\bCord\b\s*$/i, '').replace(/\s+Cord\s+for\b/i, ' ');
  value = value.replace(/,(?=\S)/g, ', ').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ');

  return value.trim();
}

function shortDescriptionFromTitle(title: string | null): string | null {
  if (!title) return null;
  return cleanTitleForShortDescription(title) || null;
}

/** Conservative specs only when a verified title explicitly states them. */
function specsFromTitle(title: string | null): ExtractedSpec[] {
  if (!title) return [];
  const text = title;
  const out: ExtractedSpec[] = [];

  // Safe, verified title tokens only. Never invent numbers or accessories.
  if (/\bTWS\b/i.test(text)) out.push({ label: 'Type', value: 'True Wireless' });
  if (/\bBluetooth\b/i.test(text)) out.push({ label: 'Connectivity', value: 'Bluetooth' });
  if (/\bIn-Ear\b/i.test(text)) out.push({ label: 'Fit', value: 'In-Ear' });

  const colors = text.match(/\b(\d+)\s+Colou?rs?\b/i);
  if (colors?.[1]) out.push({ label: 'Colors', value: colors[1] });

  return out;
}

/* ------------------------------- aliexpress ------------------------------- */

interface AliExpressData {
  title: string | null;
  brand: string | null;
  images: string[];
  price: number | null;
  originalPrice: number | null;
  currency: string | null;
  rating: number | null;
  reviewCount: number | null;
  soldCount: number | null;
  specs: ExtractedSpec[];
  videoUrl: string | null;
}

const EMPTY_ALI: AliExpressData = {
  title: null,
  brand: null,
  images: [],
  price: null,
  originalPrice: null,
  currency: null,
  rating: null,
  reviewCount: null,
  soldCount: null,
  specs: [],
  videoUrl: null,
};

/** Reads a `{...}` object literal starting at `openIndex`, respecting strings. */
function findBalancedJson(html: string, openIndex: number): string | null {
  let depth = 0;
  let inString = false;
  let quote = '';
  let escaped = false;

  for (let i = openIndex; i < html.length; i += 1) {
    const char = html[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === quote) {
        inString = false;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      inString = true;
      quote = char;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) return html.slice(openIndex, i + 1);
    }
  }
  return null;
}

function parseLooseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(raw.replace(/[\u2028\u2029]/g, ' '));
    } catch {
      return null;
    }
  }
}

function unescapeJsonString(raw: string): string {
  return raw
    .replace(/\\u([0-9a-f]{4})/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\\n/g, ' ')
    .replace(/\\t/g, ' ')
    .replace(/\\\//g, '/')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

/** Inline AliExpress state blobs: `window.runParams` and `window._init_data_`. */
function embeddedAliExpressObjects(html: string): Record<string, unknown>[] {
  const roots: Record<string, unknown>[] = [];
  for (const re of [/window\.runParams\s*=\s*\{/g, /window\._init_data_\s*=\s*\{/g]) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(html))) {
      const open = match.index + match[0].length - 1;
      const raw = findBalancedJson(html, open);
      if (!raw) continue;
      const parsed = parseLooseJson(raw);
      if (isRecord(parsed)) roots.push(parsed);
    }
  }
  return roots;
}

const ALI_KEYS = new Set([
  'subject',
  'imagePathList',
  'titleModule',
  'productDetailComponent',
  'brandName',
  'priceModule',
  'skuModule',
  'specsModule',
  'evaluationModule',
  'averageStar',
  'currencyCode',
  'totalNum',
  'totalValidNum',
  'feedbackModule',
  'reviewCount',
  'soldCount',
  'tradeCount',
  'video',
  'galleryVideoList',
  'videoPath',
  'mediaModule',
  'contentUrl',
]);

/** One pass over the state blob collecting only the keys we need. */
function collectAliKeys(
  value: unknown,
  found: Map<string, unknown[]>,
  depth = 0
): void {
  if (depth > 14 || value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) collectAliKeys(item, found, depth + 1);
    return;
  }
  const record = value as Record<string, unknown>;
  for (const [key, child] of Object.entries(record)) {
    if (ALI_KEYS.has(key)) {
      const list = found.get(key) ?? [];
      list.push(child);
      found.set(key, list);
    }
    if (child && typeof child === 'object') collectAliKeys(child, found, depth + 1);
  }
}

function firstRecord(values: unknown[] | undefined): Record<string, unknown> | null {
  for (const value of values ?? []) {
    if (isRecord(value)) return value;
  }
  return null;
}

/** AliExpress prices are amounts or `{ value, currency, formatedAmount }`. */
function amountValue(value: unknown): number | null {
  if (isRecord(value)) {
    return (
      toAmount(value['value']) ??
      toAmount(value['amount']) ??
      toAmount(value['price']) ??
      toAmount(value['formatedAmount']) ??
      toAmount(value['formattedAmount'])
    );
  }
  return toAmount(value);
}

function amountCurrency(value: unknown): string | null {
  if (!isRecord(value)) return null;
  return (
    normaliseCurrency(readString(value['currency'])) ??
    normaliseCurrency(readString(value['currencyCode']))
  );
}

function aliExpressImage(raw: string): string {
  if (/^https?:\/\//i.test(raw) || raw.startsWith('//')) return raw;
  // Bare filenames such as `Se1234.jpg` live under /kf/ on the image CDN.
  if (!raw.includes('/')) return `https://ae01.alicdn.com/kf/${raw}`;
  return raw;
}

function aliExpressSpecs(specsModule: Record<string, unknown> | null): ExtractedSpec[] {
  const props = specsModule?.['props'];
  if (!Array.isArray(props)) return [];

  const out: ExtractedSpec[] = [];
  for (const prop of props) {
    if (!isRecord(prop)) continue;

    const label =
      readString(prop['name']) ??
      readString(prop['attrName']) ??
      readString(prop['propName']);
    const rawValue = prop['value'] ?? prop['attrValue'] ?? prop['propValue'];
    let specValue = typeof rawValue === 'string' || typeof rawValue === 'number'
      ? String(rawValue)
      : readString(rawValue);

    if (!specValue && Array.isArray(rawValue)) {
      specValue = rawValue
        .map((entry) => (typeof entry === 'string' ? entry : readString(entry)))
        .filter((entry): entry is string => Boolean(entry))
        .join(', ');
    }

    if (!label || !specValue) continue;
    const cleaned = cleanSpec(label, specValue);
    if (cleaned) out.push(cleaned);
  }
  return out;
}

/**
 * Pulls product data out of the AliExpress state blob. AliExpress serves the
 * item as a client-rendered shell with no JSON-LD, so without this an import
 * would only ever see the 404/logo template assets.
 */
function aliExpressData(html: string): AliExpressData {
  if (!/window\.runParams|window\._init_data_/.test(html)) return EMPTY_ALI;

  const roots = embeddedAliExpressObjects(html);

  if (roots.length === 0) {
    // Blob was not strict JSON — recover the important fields by regex.
    const subject = html.match(/"subject"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1];
    const rating = html.match(/"averageStar"\s*:\s*"?([\d.]+)"?/)?.[1];
    const listBlock = html.match(/"imagePathList"\s*:\s*(\[[\s\S]*?\])/)?.[1];
    let images: string[] = [];
    if (listBlock) {
      try {
        const parsed = JSON.parse(listBlock);
        if (Array.isArray(parsed)) {
          images = parsed.filter((entry): entry is string => typeof entry === 'string');
        }
      } catch {
        images = [...listBlock.matchAll(/"([^"]+\.(?:jpe?g|png|webp|avif)[^"]*)"/gi)].map(
          (entry) => entry[1] ?? ''
        );
      }
    }
    const sale = html.match(
      /"minActivityAmount"\s*:\s*\{[^}]*"value"\s*:\s*([\d.]+)/
    )?.[1];
    const regular = html.match(/"minAmount"\s*:\s*\{[^}]*"value"\s*:\s*([\d.]+)/)?.[1];

    return {
      title: subject ? collapse(unescapeJsonString(subject)) : null,
      brand: null,
      images,
      price: sale ? toAmount(sale) : null,
      originalPrice: regular ? toAmount(regular) : null,
      currency: null,
      rating: rating ? toAmount(rating) : null,
      reviewCount: null,
      soldCount: null,
      specs: [],
      videoUrl: null,
    };
  }

  const found = new Map<string, unknown[]>();
  for (const root of roots) collectAliKeys(root, found);
  const values = (key: string): unknown[] => found.get(key) ?? [];

  const titleModule = firstRecord(values('titleModule'));
  const productDetailComponent = firstRecord(values('productDetailComponent'));
  const priceModule = firstRecord(values('priceModule'));
  const skuModule = firstRecord(values('skuModule'));
  const specsModule = firstRecord(values('specsModule'));
  const evaluationModule = firstRecord(values('evaluationModule'));

  const title =
    readString(titleModule?.['subject']) ??
    readString(values('subject').find((entry) => typeof entry === 'string'));

  const rawImages = values('imagePathList').find((entry) => Array.isArray(entry));
  const images = Array.isArray(rawImages)
    ? rawImages
        .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
        .map((entry) => aliExpressImage(entry.trim()))
    : [];

  let price =
    amountValue(priceModule?.['minActivityAmount']) ??
    amountValue(priceModule?.['salePrice']) ??
    amountValue(priceModule?.['discountPrice']) ??
    amountValue(priceModule?.['minAmount']) ??
    amountValue(priceModule?.['formatedActivityPrice']) ??
    amountValue(priceModule?.['formatedPrice']);

  let originalPrice =
    amountValue(priceModule?.['minAmount']) ??
    amountValue(priceModule?.['originalPrice']) ??
    amountValue(priceModule?.['formatedPrice']);

  let currency =
    normaliseCurrency(readString(priceModule?.['currencyCode'])) ??
    normaliseCurrency(readString(priceModule?.['currency'])) ??
    amountCurrency(priceModule?.['minActivityAmount']) ??
    amountCurrency(priceModule?.['minAmount']) ??
    normaliseCurrency(readString(values('currencyCode')[0]));

  // SKU-level fallback: take the cheapest variant and its regular price.
  if (price === null && skuModule && Array.isArray(skuModule['skuPriceList'])) {
    for (const entry of skuModule['skuPriceList']) {
      if (!isRecord(entry)) continue;
      const skuVal = isRecord(entry['skuVal']) ? entry['skuVal'] : entry;
      const sale =
        amountValue(skuVal['skuActivityAmount']) ??
        amountValue(skuVal['skuAmount']) ??
        amountValue(skuVal['skuCalPrice']);
      if (sale === null) continue;
      if (price === null || sale < price) {
        price = sale;
        originalPrice = amountValue(skuVal['skuAmount']) ?? originalPrice;
        currency =
          amountCurrency(skuVal['skuActivityAmount']) ??
          amountCurrency(skuVal['skuAmount']) ??
          currency;
      }
    }
  }

  const video = firstRecord(values('video'));
  const mediaModule = firstRecord(values('mediaModule'));
  const galleryVideoList = values('galleryVideoList').find((entry): entry is unknown[] => Array.isArray(entry));
  const firstGalleryVideo = galleryVideoList?.[0];
  const galleryVideo = isRecord(firstGalleryVideo) ? firstGalleryVideo : null;

  const videoUrl =
    readString(galleryVideo?.['url']) ??
    readString(galleryVideo?.['videoPath']) ??
    readString(galleryVideo?.['contentUrl']) ??
    readString(video?.['galleryVideoList']) ??
    readString(video?.['videoPath']) ??
    readString(video?.['url']) ??
    readString(video?.['contentUrl']) ??
    readString(mediaModule?.['videoPath']) ??
    readString(values('videoPath')[0]) ??
    readString(values('contentUrl')[0]);

  const ratingRaw = toAmount(values('averageStar')[0]);
  const rating =
    ratingRaw !== null && ratingRaw > 0 && ratingRaw <= 5 ? round2(ratingRaw) : null;

  const feedbackModule = firstRecord(values('feedbackModule'));
  const reviewCount =
    toCount(productDetailComponent?.['reviewCount']) ??
    toCount(feedbackModule?.['reviewCount']) ??
    toCount(feedbackModule?.['totalNum']) ??
    toCount(feedbackModule?.['totalValidNum']) ??
    toCount(evaluationModule?.['totalNum']) ??
    toCount(evaluationModule?.['totalValidNum']) ??
    toCount(values('reviewCount')[0]) ??
    toCount(values('totalNum')[0]) ??
    toCount(values('totalValidNum')[0]);

  const soldCount =
    toCount(productDetailComponent?.['soldCount']) ??
    toCount(feedbackModule?.['soldCount']) ??
    toCount(values('soldCount')[0]) ??
    toCount(values('tradeCount')[0]);

  return {
    title,
    brand: readString(productDetailComponent?.['brandName']),
    images,
    price,
    originalPrice,
    currency,
    rating,
    reviewCount,
    soldCount,
    specs: aliExpressSpecs(specsModule),
    videoUrl,
  };
}

/* ---------------------------------- entry --------------------------------- */

export function extractPage(html: string, finalUrl: string): ExtractedPage {
  const meta = extractMetaMap(html);
  const nodes = extractJsonLd(html);
  const product = pickProduct(nodes);

  let host = '';
  let pagePath = '';
  try {
    const parsed = new URL(finalUrl);
    host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    pagePath = parsed.pathname;
  } catch {
    host = '';
  }

  const warnings: string[] = [];

  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? null;
  const firstH1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? null;

  const ali =
    host.includes('aliexpress') || /window\.runParams|window\._init_data_/.test(html)
      ? aliExpressData(html)
      : EMPTY_ALI;

  const productName = product ? readString(product['name']) : null;

  const extractionTrace: Array<{ field: string; source: string; result: 'hit' | 'miss' }> = [];

  const titleCandidatesRaw = [
    { source: 'json-ld name', value: productName },
    { source: 'AliExpress titleModule', value: ali.title },
    { source: 'og:title', value: meta.get('og:title') ?? null },
    { source: 'twitter:title', value: meta.get('twitter:title') ?? null },
    { source: 'h1', value: firstH1 },
    { source: 'title tag', value: titleTag },
  ];
  const titleCandidates = titleCandidatesRaw
    .map((candidate) => ({ ...candidate, value: cleanTitle(candidate.value) }))
    .filter((candidate): candidate is { source: string; value: string } =>
      Boolean(candidate.value)
    );
  const titleSources = titleCandidates.map((candidate) => candidate.value);
  const titlePick = titleCandidates.find((candidate) => !BLOCKED_TITLE.test(candidate.value));
  const hasRealTitle = Boolean(titlePick);

  // Title/path checks always apply. The AliExpress "not found" copy also lives
  // in a shared i18n blob, so only trust it when no real product title was found.
  const errorPage =
    titleSources.some(isErrorTitle) ||
    /\/(?:404|not-found|error)(?:\/|$)/i.test(pagePath) ||
    (!hasRealTitle &&
      ali.title === null &&
      productName === null &&
      /PAGE_NOT_FOUND_RCMD_TITLE|item is no longer available/i.test(html.slice(0, 30_000)));

  if (errorPage) {
    return {
      title: null,
      brand: null,
      category: null,
      price: null,
      originalPrice: null,
      currency: null,
      rating: null,
      reviewCount: null,
      soldCount: null,
      description: null,
      shortDescription: null,
      images: [],
      videoUrl: null,
      specs: [],
      extractionTrace: [],
      errorPage: true,
      warnings: [
        'That link opened a 404 / “item no longer available” page — nothing was imported.',
      ],
    };
  }

  const title = titlePick?.value ?? null;

  for (const candidate of titleCandidatesRaw) {
    const source = candidate.source;
    extractionTrace.push({
      field: 'title',
      source,
      result: titlePick?.source === source ? 'hit' : 'miss',
    });
  }

  const descriptionSources = [
    { source: 'json-ld', value: product ? readString(product['description']) : null },
    { source: 'og:description', value: meta.get('og:description') ?? null },
    { source: 'meta[name=description]', value: meta.get('description') ?? null },
    { source: 'twitter:description', value: meta.get('twitter:description') ?? null },
    { source: 'microdata', value: meta.get('itemprop:description') ?? null },
    { source: 'first-long-paragraph', value: firstLongParagraph(html) },
  ];
  const descriptionPick = descriptionSources.find((candidate) => candidate.value?.trim());

  for (const candidate of descriptionSources) {
    extractionTrace.push({
      field: 'description',
      source: candidate.source,
      result: descriptionPick?.source === candidate.source ? 'hit' : 'miss',
    });
  }

  const description = cleanDescription(descriptionPick?.value ?? null);
  const shortDescription = toShortDescription(description) ?? shortDescriptionFromTitle(title);

  let brand = brandFrom(product);
  if (!brand) brand = ali.brand;
  if (!brand) {
    brand =
      meta.get('og:brand') ??
      meta.get('product:brand') ??
      meta.get('itemprop:brand') ??
      meta.get('twitter:brand') ??
      null;
  }
  if (brand) brand = collapse(brand);

  const category = inferCategory(
    title,
    [
      meta.get('product:category') ?? '',
      html.match(/"(?:category|breadcrumb)"\s*:\s*"([^"]{2,80})"/i)?.[1] ?? '',
    ]
      .filter(Boolean)
      .join(' ')
  );

  // ---- price
  const structuredPrice = priceFromProduct(product);
  const metaPrice = priceFromMeta(meta, html);

  let price = structuredPrice.price ?? metaPrice.price ?? ali.price;
  let originalPrice =
    structuredPrice.originalPrice ?? metaPrice.originalPrice ?? ali.originalPrice;
  let currency = structuredPrice.currency ?? metaPrice.currency ?? ali.currency;
  if (price !== null && currency === null) currency = metaPrice.currency;

  let mismatchedCurrency = false;
  if (price !== null && !isUsd(currency)) {
    warnings.push(
      `Price is listed in ${currency}, not USD — left blank so you can enter the real USD price.`
    );
    price = null;
    originalPrice = null;
    mismatchedCurrency = true;
  }

  if (price === null && !mismatchedCurrency) {
    warnings.push('No USD price found — set the store price manually.');
  }
  if (originalPrice !== null && (price === null || originalPrice <= price)) {
    originalPrice = null;
  }

  // ---- rating
  const structuredRating = ratingFrom(product, html);
  const rating = structuredRating.rating ?? ali.rating;
  const reviewCount = structuredRating.reviewCount ?? ali.reviewCount;
  const soldCount = structuredRating.soldCount ?? ali.soldCount;
  if (rating === null) {
    warnings.push(
      'No rating found — nothing was imported for rating. Check the value in the form before saving (no fake defaults).'
    );
  }
  if (rating !== null && reviewCount === null) {
    warnings.push('Rating found but no review count — enter it manually if you have it.');
  }

  // ---- images
  const jsonLdImages = imagesFromNode(product);
  const metaImages = [
    meta.get('og:image:secure_url') ?? '',
    meta.get('og:image') ?? '',
    meta.get('twitter:image') ?? '',
    meta.get('twitter:image:src') ?? '',
    meta.get('itemprop:image') ?? '',
  ];
  const runParamsImages = ali.images;
  const domImages = imagesFromHtml(html);
  const rawImages = [
    ...runParamsImages, // runParams imageModule.imagePathList first
    ...jsonLdImages,
    ...metaImages,
    ...domImages,
  ];

  const normalisedImages = rawImages
    .map((candidate) => normaliseImage(candidate, finalUrl))
    .filter((candidate): candidate is string => Boolean(candidate));
  const images = uniqueByPath(normalisedImages);

  const imageCandidateCounts = {
    jsonLd: jsonLdImages.length,
    ogImage: metaImages.filter(Boolean).length,
    runParamsImagePathList: runParamsImages.length,
    domImg: domImages.length,
    thumbnailList: domImages.filter((candidate) => /thumbnail|data-src|data-old-hires|data-large/i.test(candidate)).length,
  };
  warnings.push(
    `Image candidates per source: JSON-LD=${imageCandidateCounts.jsonLd}, og:image=${imageCandidateCounts.ogImage}, runParams imageModule.imagePathList=${imageCandidateCounts.runParamsImagePathList}, DOM img=${imageCandidateCounts.domImg}, thumbnails=${imageCandidateCounts.thumbnailList}; imported=${images.length}.`
  );

  if (images.length === 0) {
    warnings.push('No product images found — add at least one manually.');
  } else if (images.length < 3) {
    warnings.push('Only a few images were detected — add gallery shots manually.');
  }

  // ---- video
  let videoUrl: string | null = null;
  const candidates = videoCandidates(nodes, product, meta, html, finalUrl);
  if (ali.videoUrl) candidates.unshift(ali.videoUrl);
  for (const candidate of candidates) {
    const parsed = parseVideoUrl(candidate);
    if (parsed) {
      videoUrl = parsed.watchUrl;
      break;
    }
  }
  if (!videoUrl && candidates.length > 0) {
    warnings.push('A video was found but its format is not supported — left blank.');
  }

  // ---- specs
  const specs = dedupeSpecs([
    ...specsFromProduct(product),
    ...ali.specs,
    ...specsFromHtml(html),
  ]);
  if (specs.length === 0) specs.push(...specsFromTitle(title));
  if (specs.length === 0) {
    warnings.push('No hardware specifications detected — add the key specs manually.');
  }

  if (category === null) {
    warnings.push('Category could not be inferred — choose one before saving.');
  }

  return {
    title,
    brand,
    category,
    price,
    originalPrice,
    currency,
    rating,
    reviewCount,
    soldCount,
    description,
    shortDescription,
    images,
    videoUrl,
    specs,
    extractionTrace,
    errorPage: false,
    warnings,
  };
}
