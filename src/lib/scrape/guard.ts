/**
 * SSRF-safe HTTP fetcher for the admin product importer.
 *
 * The admin can submit any URL, so this module is deliberately paranoid:
 *  - http/https only, no credentials, no non-standard ports
 *  - no IP literals, no localhost / .local / .internal hosts
 *  - every hostname is resolved and every answer must be a public address
 *  - redirects are followed manually (max 10) and re-validated at each hop,
 *    so a public page cannot bounce us onto an internal host
 *  - hard 15s deadline and a 5 MB response cap
 *
 * AliExpress gets two special treatments because its affiliate shortlinks
 * (`s.click.aliexpress.com` → `star.aliexpress.com` → `aliexpress.com` →
 * `aliexpress.us`) need many hops and a US/USD locale before they resolve to a
 * real item page instead of a localised 404.
 *
 * DNS answers are checked before the request is made; a hostile DNS server
 * could still rebind between the check and the request. That residual risk is
 * acceptable for an authenticated, admin-only tool on a self-hosted instance.
 */

export const MAX_BYTES = 5_000_000;
const MAX_REDIRECTS = 10;
const TIMEOUT_MS = 15_000;

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const ALIEXPRESS_COOKIE =
  'aep_usuc_f=site=usa&c_tp=USD&region=US&b_locale=en_US; intl_locale=en_US; xman_us_f=x_locale=en_US&x_l=0';

const ALIEXPRESS_ITEM_PATH = /\/(?:item|i)\/(\d+)\.html/i;

const ALIEXPRESS_US_ITEM_ID = /^32568\d{11}$/;
const ALIEXPRESS_US_ITEM_SHIFT = 2251800000000000n;
const ALIEXPRESS_GATEWAY_ADAPT = '4itemAdapt';

export const SOCIAL_PREVIEW_USER_AGENTS = ['facebookexternalhit/1.1', 'WhatsApp/2.23'] as const;

const JUNK_IMAGE_FILES = new Set([
  'htb18ecbqxxxxxxfxxxx760xfxxxa.png', // AliExpress generic orange logo
  's19538f0e235f47a48da5d2a00d03045dn.png', // AliExpress 404 mascot
]);

/** Reject non-product assets on any image source. */
export function isJunkImageUrl(url: URL): boolean {
  const path = url.pathname.toLowerCase();
  const file = path.slice(path.lastIndexOf('/') + 1);

  if (path.includes('/404')) return true;
  if (/(?:logo|favicon|sprite|icon)/i.test(path)) return true;
  if (/\/(?:20x20|1x1|blank|spacer|pixel)(?:\.|\/|$)/i.test(path)) return true;
  if (JUNK_IMAGE_FILES.has(file)) return true;

  // AliExpress license/badge PNGs and tiny UI assets are not product photography.
  const aliExpressMediaCdn =
    url.hostname.toLowerCase().includes('aliexpress-media.com') ||
    url.hostname.toLowerCase().endsWith('.alicdn.com') ||
    url.hostname.toLowerCase().includes('aliexpress.com');
  if (aliExpressMediaCdn) {
    // Only the exact AliExpress badge/license asset is rejected. Real `/kf/S*.jpg`
    // (and other non-badge `/kf/S*.png`) gallery thumbnails are kept.
    if (/^sa\d+[0-9a-f]{20,}\.(png|jpg)$/i.test(file)) return true;
  }

  const querySize = (keys: string[]): number | null => {
    for (const key of keys) {
      const raw = url.searchParams.get(key);
      if (!raw) continue;
      const match = raw.match(/(\d+(?:\.\d+)?)/);
      if (match?.[1]) return Number(match[1]);
    }
    return null;
  };

  const width = querySize(['w', 'width', 'iw', 'imwidth', 'sw']);
  const height = querySize(['h', 'height', 'ih', 'sh']);
  const imageSize = url.searchParams.get('size') ?? url.searchParams.get('dimensions');
  const explicitSize = imageSize?.match(/(\d+)(?:x(\d+))?/i);
  const pathSize = path.match(/[_\-](\d+)x(\d+)(?:\.|$)/i);

  const dims = [
    width,
    height,
    explicitSize?.[1] ? Number(explicitSize[1]) : null,
    explicitSize?.[2] ? Number(explicitSize[2]) : null,
    pathSize?.[1] ? Number(pathSize[1]) : null,
    pathSize?.[2] ? Number(pathSize[2]) : null,
  ].filter((value): value is number => value !== null && Number.isFinite(value));

  if (dims.some((value) => value > 0 && value < 200)) return true;
  if (/\/(?:20x20|1x1|blank|spacer|pixel)(?:\.|\/|$)/i.test(path)) return true;

  return false;
}

export class ScrapeError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = 'invalid_url') {
    super(message);
    this.name = 'ScrapeError';
    this.status = status;
    this.code = code;
  }
}

export type ResourceKind = 'html' | 'json';

export interface FetchedPage {
  /** Response body (HTML for `html`, JSON text for `json`). */
  html: string;
  body: string;
  finalUrl: string;
  status: number;
  truncated: boolean;
}

export interface FetchResourceOptions {
  /** Override User-Agent (e.g. a social-preview bot for AliExpress fallbacks). */
  userAgent?: string;
}

/* ------------------------ IP literal detection --------------------------- */

/**
 * Replaces `node:net`'s `isIP`. Returns 0 for a hostname, 4 for an IPv4
 * literal and 6 for an IPv6 literal.
 *
 * IPv6 is validated by the WHATWG URL parser, which is present on every
 * runtime the app targets (Node, Edge, Workers).
 */
function ipVersion(value: string): 0 | 4 | 6 {
  const match = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (match && match.slice(1).every((part) => Number(part) <= 255)) return 4;
  if (!value.includes(':')) return 0;

  try {
    const probe = new URL(`http://[${value}]/`);
    return probe.hostname.startsWith('[') ? 6 : 0;
  } catch {
    return 0;
  }
}

/** Expands an IPv6 literal into its eight 16-bit groups. */
function ipv6Groups(value: string): number[] | null {
  if (value.split('::').length > 2) return null;

  const [headPart, tailPart] = value.split('::');
  const head = headPart ? headPart.split(':') : [];
  const tail = tailPart === undefined ? [] : tailPart ? tailPart.split(':') : [];

  if (tailPart === undefined) {
    if (head.length !== 8) return null;
  } else if (head.length + tail.length >= 8) {
    return null;
  }

  const padding = tailPart === undefined ? 0 : 8 - head.length - tail.length;
  const groups = [...head, ...Array<string>(padding).fill('0'), ...tail];
  if (groups.length !== 8) return null;
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return null;

  return groups.map((group) => Number.parseInt(group, 16));
}

function ipv4FromGroups(high: number, low: number): string {
  return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
}

/** IPv6 ranges that must never be fetched by the importer. */
function isPrivateIpv6(value: string): boolean {
  const groups = ipv6Groups(value);
  // Unparseable answers are treated as unsafe rather than trusted.
  if (!groups) return true;

  const zero = (start: number, end: number): boolean =>
    groups.slice(start, end).every((group) => group === 0);

  if (zero(0, 8)) return true; // ::
  if (zero(0, 7) && groups[7] === 1) return true; // ::1
  if ((groups[0]! & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((groups[0]! & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
  if ((groups[0]! & 0xff00) === 0xff00) return true; // ff00::/8 multicast

  // ::ffff:0:0/96 IPv4-mapped
  if (zero(0, 5) && groups[5] === 0xffff) {
    return isPrivateIpv4(ipv4FromGroups(groups[6]!, groups[7]!));
  }
  // ::/96 IPv4-compatible (deprecated, still routable on some stacks)
  if (zero(0, 6)) return isPrivateIpv4(ipv4FromGroups(groups[6]!, groups[7]!));
  // 64:ff9b::/96 NAT64
  if (groups[0] === 0x0064 && groups[1] === 0xff9b && zero(2, 6)) {
    return isPrivateIpv4(ipv4FromGroups(groups[6]!, groups[7]!));
  }
  // 2002::/16 6to4 embeds an IPv4 address in groups 1 and 2
  if (groups[0] === 0x2002) return isPrivateIpv4(ipv4FromGroups(groups[1]!, groups[2]!));

  return false;
}

/* --------------------------- DNS-over-HTTPS ------------------------------ */

/**
 * `node:dns` is unavailable on the Edge runtime, so hostnames are resolved
 * through a public DNS-over-HTTPS JSON API. Two independent providers are
 * tried so a single outage does not break imports.
 *
 * The resolver runs inside the same SSRF boundary as the fetch: only the
 * caller-supplied hostname is queried, and every answer is re-validated as a
 * public address before any request is made.
 */
const DOH_ENDPOINTS = ['https://cloudflare-dns.com/dns-query', 'https://dns.google/resolve'] as const;
const DOH_TIMEOUT_MS = 5_000;
const DNS_TYPE_A = 1;
const DNS_TYPE_CNAME = 5;
const DNS_TYPE_AAAA = 28;

interface DohAnswer {
  type: number;
  data: string;
}

interface DohResponse {
  Status: number;
  Answer?: DohAnswer[];
}

async function queryDoh(endpoint: string, name: string, type: number): Promise<DohResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOH_TIMEOUT_MS);

  try {
    const response = await fetch(`${endpoint}?name=${encodeURIComponent(name)}&type=${type}`, {
      headers: { accept: 'application/dns-json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`DoH HTTP ${response.status}`);
    return (await response.json()) as DohResponse;
  } finally {
    clearTimeout(timer);
  }
}

async function queryDohWithFallback(name: string, type: number): Promise<DohResponse | null> {
  for (const endpoint of DOH_ENDPOINTS) {
    try {
      return await queryDoh(endpoint, name, type);
    } catch {
      // Provider unreachable; try the next one.
    }
  }
  return null;
}

/**
 * Resolves A or AAAA records, following CNAME chains. Returns [] when the name
 * has no record of that type; throws when every provider is unreachable.
 */
async function resolveDns(name: string, type: number): Promise<string[]> {
  let current = name;
  const seen = new Set<string>();

  for (let depth = 0; depth < 6; depth += 1) {
    if (seen.has(current)) break;
    seen.add(current);

    const response = await queryDohWithFallback(current, type);
    if (!response) throw new Error('Every DNS-over-HTTPS provider is unreachable');
    if (response.Status !== 0) break; // NXDOMAIN / SERVFAIL

    const answers = response.Answer ?? [];
    const records = answers
      .filter((answer) => answer.type === type)
      .map((answer) => answer.data.trim())
      .filter(Boolean);
    if (records.length > 0) return records;

    const cname = answers
      .find((answer) => answer.type === DNS_TYPE_CNAME)
      ?.data.trim()
      .replace(/\.$/, '');
    if (!cname || cname === current) break;
    current = cname;
  }

  return [];
}

/** Every A and AAAA record for a host, across both address families. */
async function lookupPublicAddresses(host: string): Promise<string[]> {
  const [ipv4, ipv6] = await Promise.all([
    resolveDns(host, DNS_TYPE_A),
    resolveDns(host, DNS_TYPE_AAAA),
  ]);
  return [...ipv4, ...ipv6];
}

function isPrivateIpv4(address: string): boolean {
  const parts = address.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true;
  }
  const [a, b] = parts as [number, number, number, number];

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateIp(address: string): boolean {
  const value = address.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0] ?? '';

  const version = ipVersion(value);
  if (version === 4) return isPrivateIpv4(value);
  if (version !== 6) return true;

  // `::ffff:1.2.3.4` arrives in dotted form from some resolvers.
  const mapped = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIpv4(mapped[1]!);

  return isPrivateIpv6(value);
}

/** Validates a URL and its DNS answers. Throws ScrapeError when unsafe. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ScrapeError('That does not look like a valid URL.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ScrapeError('Only http:// and https:// links can be imported.');
  }
  if (url.username || url.password) {
    throw new ScrapeError('Links containing credentials are not allowed.');
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    throw new ScrapeError('Only standard web ports are allowed.');
  }

  const host = url.hostname.toLowerCase();
  const bareHost = host.replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    host.endsWith('.lan')
  ) {
    throw new ScrapeError('That host is not allowed.');
  }
  if (ipVersion(bareHost) !== 0) {
    throw new ScrapeError('Paste the product page URL instead of a raw IP address.');
  }
  if (!bareHost.includes('.')) {
    throw new ScrapeError('That host is not a public website.');
  }

  let addresses: string[];
  try {
    addresses = await lookupPublicAddresses(bareHost);
  } catch {
    throw new ScrapeError('Could not resolve that host. Check the link and try again.');
  }

  if (addresses.length === 0) {
    throw new ScrapeError('Could not resolve that host. Check the link and try again.');
  }
  for (const address of addresses) {
    if (isPrivateIp(address)) {
      throw new ScrapeError('That host resolves to a private network address.', 400, 'blocked_host');
    }
  }

  return url;
}

export function isAliExpressHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'aliexpress.com' ||
    host.endsWith('.aliexpress.com') ||
    host === 'aliexpress.us' ||
    host.endsWith('.aliexpress.us')
  );
}

/** Extracts the numeric item id from any AliExpress /item/ or /i/ URL. */
export function aliExpressItemId(url: string | URL): string | null {
  let parsed: URL;
  try {
    parsed = typeof url === 'string' ? new URL(url) : url;
  } catch {
    return null;
  }
  if (!isAliExpressHost(parsed.hostname)) return null;
  return parsed.pathname.match(ALIEXPRESS_ITEM_PATH)?.[1] ?? null;
}

/** True when the URL is an AliExpress product page (`/item/<id>.html`). */
export function isAliExpressItemUrl(url: string | URL): boolean {
  let parsed: URL;
  try {
    parsed = typeof url === 'string' ? new URL(url) : url;
  } catch {
    return false;
  }
  return isAliExpressHost(parsed.hostname) && ALIEXPRESS_ITEM_PATH.test(parsed.pathname);
}

/**
 * Canonical US item URL, with all tracking query params removed. AliExpress
 * 404s when shortlink query noise is carried into the item fetch.
 */
export function canonicalAliExpressUrl(url: string | URL): string | null {
  const id = aliExpressItemId(url);
  return id ? `https://www.aliexpress.us/item/${id}.html` : null;
}

/**
 * Percent-decode a value repeatedly. Awin `ued` + AliExpress `dl_target_url`
 * can wrap an already-encoded URL, so `https%253A%252F%252F...` needs more
 * than one pass. Malformed input is left as-is.
 */
export function safeDecodeRepeatedly(raw: string | null | undefined, maxPasses = 4): string {
  if (raw === null || raw === undefined) return '';
  let value = raw;
  for (let pass = 0; pass < maxPasses; pass += 1) {
    try {
      const next = decodeURIComponent(value);
      if (next === value) return value;
      value = next;
    } catch {
      return value;
    }
  }
  return value;
}

function isAliExpressUsHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'aliexpress.us' || host.endsWith('.aliexpress.us');
}

/** AliExpress US-only item IDs are offset from the global numeric item id. */
export function isAliExpressUsItemId(id: string): boolean {
  return ALIEXPRESS_US_ITEM_ID.test(id);
}

export function aliExpressGlobalItemId(id: string): string | null {
  if (!/^\d+$/.test(id)) return null;
  try {
    const value = BigInt(id);
    if (!isAliExpressUsItemId(id) || value <= ALIEXPRESS_US_ITEM_SHIFT) return null;
    return (value - ALIEXPRESS_US_ITEM_SHIFT).toString();
  } catch {
    return null;
  }
}

function gatewayAdaptUrl(raw: string, keepGatewayAdapt: boolean): string {
  const url = new URL(raw);
  if (keepGatewayAdapt) url.searchParams.set('gatewayAdapt', ALIEXPRESS_GATEWAY_ADAPT);
  return url.toString();
}

/**
 * AliExpress affiliate shortlinks (`s.click.aliexpress.com/deep_link.htm`) are
 * not product pages. Extract the real target from `dl_target_url` (or `target`
 * / `url`), URL-decoding single or double encoding, instead of fetching `s.click`
 * with unexpanded Awin macros like `af=!!!id!!!`.
 */
export function unwrapAliExpressDeepLink(raw: string, maxDepth = 5): string {
  let current = raw.trim();
  // Only decode when the value itself is an encoded URL, never blanket-decode a
  // full query string (that would turn nested `&` in `dl_target_url` top-level).
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(current)) current = safeDecodeRepeatedly(current).trim();

  for (let depth = 0; depth < maxDepth; depth += 1) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return current;
    }
    if (!isAliExpressHost(parsed.hostname)) return current;

    const nestedRaw =
      parsed.searchParams.get('dl_target_url') ??
      parsed.searchParams.get('target') ??
      parsed.searchParams.get('url');
    if (!nestedRaw) return current;

    const nested = safeDecodeRepeatedly(nestedRaw).trim();
    if (!nested || nested === current) return current;

    let nestedUrl: URL;
    try {
      nestedUrl = new URL(nested, parsed);
    } catch {
      return current;
    }
    if (nestedUrl.protocol !== 'http:' && nestedUrl.protocol !== 'https:') return current;

    current = nestedUrl.toString();
  }

  return current;
}

export interface PdpNpiPrice {
  currency: string;
  originalPrice: number;
  price: number;
}

export interface AliExpressUrlHints {
  /** Raw `pdp_npi` after URL-decoding (`6@dis!USD!16.26!1.09!...`). */
  pdpNpi: string | null;
  /** Parsed `pdp_ext_f` JSON object when present (e.g. order/fromPage). */
  pdpExtF: Record<string, unknown> | null;
  /** Verified pricing embedded in `pdp_npi`, if it carries `dis!CCY!orig!sale`. */
  pdpNpiPrice: PdpNpiPrice | null;
}

const PDP_NPI_PRICE = /\bdis!([A-Z]{3})!(\d+(?:\.\d+)?)!(\d+(?:\.\d+)?)\b/i;

/** Parse `pdp_npi=6@dis!USD!16.26!1.09!...` before query params are stripped. */
export function parsePdpNpi(raw: string | null | undefined): PdpNpiPrice | null {
  const value = safeDecodeRepeatedly(raw);
  const match = value.match(PDP_NPI_PRICE);
  if (!match?.[1] || !match[2] || !match[3]) return null;

  const originalPrice = Number(match[2]);
  const price = Number(match[3]);
  if (!Number.isFinite(originalPrice) || !Number.isFinite(price) || price <= 0) return null;

  return { currency: match[1].toUpperCase(), originalPrice, price };
}

function parsePdpExtF(raw: string | null): Record<string, unknown> | null {
  const value = safeDecodeRepeatedly(raw).trim();
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Read `pdp_npi` / `pdp_ext_f` before canonicalisation strips tracking params. */
export function aliExpressUrlHints(rawUrl: string | URL): AliExpressUrlHints {
  let parsed: URL;
  try {
    parsed = typeof rawUrl === 'string' ? new URL(unwrapAliExpressDeepLink(rawUrl)) : rawUrl;
  } catch {
    return { pdpNpi: null, pdpExtF: null, pdpNpiPrice: null };
  }
  if (!isAliExpressHost(parsed.hostname)) {
    return { pdpNpi: null, pdpExtF: null, pdpNpiPrice: null };
  }

  const pdpNpiRaw = safeDecodeRepeatedly(parsed.searchParams.get('pdp_npi'));
  return {
    pdpNpi: pdpNpiRaw || null,
    pdpExtF: parsePdpExtF(parsed.searchParams.get('pdp_ext_f')),
    pdpNpiPrice: parsePdpNpi(parsed.searchParams.get('pdp_npi')),
  };
}

export interface AliExpressFetchAttempt {
  url: string;
  userAgent?: string;
}

/**
 * Ordered fetch attempts for AliExpress:
 *  - canonical `.us` item page;
 *  - `?gatewayAdapt=4itemAdapt` on `.us` `32568...` US item ids;
 *  - on regional 404, retry converted global id on `.com` with `gatewayAdapt`;
 *  - finally retry with social-preview User-Agents.
 */
export function aliExpressFetchCandidates(productUrl: string): AliExpressFetchAttempt[] {
  const unwrapped = unwrapAliExpressDeepLink(productUrl);
  let parsed: URL;
  try {
    parsed = new URL(unwrapped);
  } catch {
    return [{ url: unwrapped }];
  }

  const id = aliExpressItemId(parsed);
  if (!id) return [{ url: unwrapped }];

  const canonicalUs = canonicalAliExpressUrl(parsed) ?? unwrapped;
  const usItem = isAliExpressUsItemId(id);

  const baseUrls: string[] = [gatewayAdaptUrl(canonicalUs, usItem)];

  const globalId = aliExpressGlobalItemId(id);
  if (usItem && globalId) {
    baseUrls.push(gatewayAdaptUrl(`https://www.aliexpress.com/item/${globalId}.html`, true));
  }

  const attempts: AliExpressFetchAttempt[] = [];
  for (const url of baseUrls) attempts.push({ url });

  // If a normal browser UA hits a 404/challenge, social-preview bots often get
  // clean OpenGraph title/image HTML from AliExpress.
  for (const userAgent of SOCIAL_PREVIEW_USER_AGENTS) {
    for (const url of baseUrls) attempts.push({ url, userAgent });
  }

  return attempts;
}

/** Canonical fetch URL for an AliExpress item, preserving `gatewayAdapt`. */
function canonicalAliExpressFetchUrl(url: URL): URL {
  const id = aliExpressItemId(url);
  if (!id) return url;

  const cleaned = new URL(url.toString());
  cleaned.pathname = `/item/${id}.html`;
  cleaned.search = '';
  cleaned.hash = '';

  const keepGatewayAdapt =
    url.searchParams.get('gatewayAdapt') === ALIEXPRESS_GATEWAY_ADAPT ||
    (isAliExpressUsItemId(id) && isAliExpressUsHost(cleaned.hostname));

  if (keepGatewayAdapt) cleaned.searchParams.set('gatewayAdapt', ALIEXPRESS_GATEWAY_ADAPT);
  return cleaned;
}

function requestHeaders(
  url: URL,
  kind: ResourceKind,
  cookieJar?: Map<string, CookieEntry>,
  userAgent: string = USER_AGENT
): Record<string, string> {
  const headers: Record<string, string> = {
    'user-agent': userAgent,
    accept:
      kind === 'json'
        ? 'application/json, text/plain, */*'
        : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'accept-language': 'en-US,en;q=0.9',
  };

  // Locale cookies make AliExpress serve the US/USD item page instead of a
  // regional redirect (or a 404). Never sent to any other merchant.
  if (isAliExpressHost(url.hostname)) {
    headers.cookie = aliExpressCookieHeader(url.hostname, cookieJar);
  }

  return headers;
}

interface CookieEntry {
  name: string;
  value: string;
  domain: string;
}

const BASE_ALIEXPRESS_COOKIES: Array<[string, string]> = ALIEXPRESS_COOKIE.split(';').map(
  (pair): [string, string] => {
    const index = pair.indexOf('=');
    return [pair.slice(0, index).trim(), pair.slice(index + 1).trim()];
  }
);

function cookieMatchesDomain(domain: string, host: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function aliExpressCookieHeader(host: string, jar?: Map<string, CookieEntry>): string {
  const merged = new Map<string, string>(BASE_ALIEXPRESS_COOKIES);
  if (jar) {
    for (const entry of jar.values()) {
      if (cookieMatchesDomain(entry.domain, host)) merged.set(entry.name, entry.value);
    }
  }
  return [...merged.entries()].map(([name, value]) => `${name}=${value}`).join('; ');
}

/**
 * AliExpress sends a `login.aliexpress.com/sync_cookie_read.htm` hop that sets
 * `xman_f`/`xman_t`; without keeping those cookies the browserless fetch loops
 * between the item page and the cookie-sync page forever.
 */
function absorbCookies(headers: Headers, host: string, jar: Map<string, CookieEntry>): void {
  const bag = headers as Headers & { getSetCookie?: () => string[] };
  const list = typeof bag.getSetCookie === 'function' ? bag.getSetCookie() : [];

  for (const raw of list) {
    const pair = raw.split(';', 1)[0] ?? '';
    const index = pair.indexOf('=');
    if (index <= 0) continue;

    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    if (!name || name.length > 64) continue;

    const domain =
      raw.match(/;\s*domain=([^;]+)/i)?.[1]?.trim().replace(/^\./, '').toLowerCase() ?? host;

    jar.set(`${domain}|${name}`, { name, value, domain });
    if (jar.size > 80) {
      const oldest = jar.keys().next().value;
      if (oldest) jar.delete(oldest);
    }
  }
}

async function readCapped(response: Response): Promise<{ body: string; truncated: boolean }> {
  if (!response.body) {
    const text = await response.text();
    return {
      body: text.slice(0, MAX_BYTES),
      truncated: text.length > MAX_BYTES,
    };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value || value.byteLength === 0) continue;

    if (total + value.byteLength > MAX_BYTES) {
      chunks.push(value.subarray(0, MAX_BYTES - total));
      truncated = true;
      await reader.cancel().catch(() => undefined);
      break;
    }
    chunks.push(value);
    total += value.byteLength;
  }

  return {
    body: new TextDecoder('utf-8').decode(concatChunks(chunks)),
    truncated,
  };
}

/** Edge has no `Buffer`; concatenate the capped chunks manually. */
function concatChunks(chunks: Uint8Array[]): Uint8Array {
  const merged = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

/**
 * Fetches a page or Shopify JSON document with manual, re-validated redirects.
 * Throws ScrapeError on unsafe URLs, timeouts and unusable responses.
 */
export async function fetchResource(
  rawUrl: string,
  kind: ResourceKind = 'html',
  options: FetchResourceOptions = {}
): Promise<FetchedPage> {
  const deadline = Date.now() + TIMEOUT_MS;
  let current = await assertPublicUrl(unwrapAliExpressDeepLink(rawUrl));
  const cookieJar = new Map<string, CookieEntry>();

  // Strip AliExpress tracking noise, preserve `gatewayAdapt=4itemAdapt`, and
  // keep the host the caller explicitly chose (`.us` vs converted `.com`).
  const canonicalise = async (url: URL): Promise<URL> => {
    if (!aliExpressItemId(url)) return url;
    return assertPublicUrl(canonicalAliExpressFetchUrl(url).toString());
  };

  current = await canonicalise(current);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      throw new ScrapeError('The store took too long to respond. Try again.', 504, 'timeout');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);

    let response: Response;
    try {
      response = await fetch(current.toString(), {
        redirect: 'manual',
        cache: 'no-store',
        signal: controller.signal,
        headers: requestHeaders(current, kind, cookieJar, options.userAgent),
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ScrapeError('The store took too long to respond. Try again.', 504, 'timeout');
      }
      throw new ScrapeError('Could not reach that page. Check the link and try again.', 502, 'fetch_failed');
    } finally {
      clearTimeout(timer);
    }

    // Keep AliExpress's session cookies across the redirect chain.
    if (isAliExpressHost(current.hostname)) {
      absorbCookies(response.headers, current.hostname, cookieJar);
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) {
        throw new ScrapeError('The link redirected without a destination.', 502, 'bad_redirect');
      }
      current = await assertPublicUrl(new URL(location, current).toString());
      current = await canonicalise(current);
      continue;
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    const looksWanted =
      kind === 'json'
        ? !contentType || contentType.includes('json') || contentType.includes('text/plain')
        : !contentType ||
          contentType.includes('text/html') ||
          contentType.includes('application/xhtml') ||
          contentType.includes('text/plain');

    const ok = response.status >= 200 && response.status < 300;

    // Shopify JSON is a fast-path: a 404/403 just means fall back to HTML.
    if (!ok && kind === 'json') {
      throw new ScrapeError(
        response.status === 404
          ? 'No Shopify product JSON at that URL.'
          : `Shopify JSON responded with HTTP ${response.status}.`,
        response.status === 404 ? 404 : 502,
        response.status === 404 ? 'not_found' : 'upstream_status'
      );
    }

    if (!ok) {
      // Blocked / missing pages (401/403/404/429/503) often still carry
      // OpenGraph metadata, so read them and let the extractor decide.
      const readable = [401, 403, 404, 429, 503].includes(response.status);
      if (!readable || !looksWanted) {
        throw new ScrapeError(
          response.status === 404
            ? 'The page returned HTTP 404 (not found).'
            : `The store responded with HTTP ${response.status}.`,
          response.status === 404 ? 404 : 502,
          response.status === 404 ? 'not_found' : 'upstream_status'
        );
      }
    }

    if (!looksWanted) {
      throw new ScrapeError(
        kind === 'json'
          ? 'That URL did not return JSON.'
          : 'That link is not a product page (no HTML returned).',
        422,
        kind === 'json' ? 'not_json' : 'not_html'
      );
    }

    const body = await readCapped(response);
    return {
      html: body.body,
      body: body.body,
      finalUrl: current.toString(),
      status: response.status,
      truncated: body.truncated,
    };
  }

  throw new ScrapeError('That link redirected too many times.', 422, 'too_many_redirects');
}

/** Fetches HTML with manual, re-validated redirects. Throws ScrapeError. */
export function fetchProductHtml(rawUrl: string, options: FetchResourceOptions = {}): Promise<FetchedPage> {
  return fetchResource(rawUrl, 'html', options);
}
