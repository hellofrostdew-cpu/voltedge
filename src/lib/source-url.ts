/**
 * Canonicalise merchant / merchandising URLs for duplicate detection.
 *
 * We intentionally keep meaningful query parameters, but strip tracking noise,
 * fragments, common affiliate wrappers and AliExpress session junk. AliExpress
 * product pages collapse to one canonical item URL by numeric item id.
 */

const TRACKING_PARAMS = new Set([
  'gclid',
  'fbclid',
  'msclkid',
  'clickref',
  'clickref2',
  'pdp_npi',
  'spm',
  'scm',
  'scm_id',
  'scm-url',
  'scm_url',
  'scm-id',
  'pvid',
  'algo_pvid',
  'algo_exp_id',
  'aem_p4p_detail',
  'search_p4p_id',
  'curpageloguid',
  'utparam-url',
  'utparam_url',
  'pdp_ext_f',
  'pdp_ext_f2',
  '_t',
  '_ga',
  '_gl',
]);

function isAwinHost(hostname: string): boolean {
  const host = hostname.replace(/^www\./, '').toLowerCase();
  return host === 'awin1.com' || host === 'awin.com';
}

function isAliExpressHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'aliexpress.com' ||
    host.endsWith('.aliexpress.com') ||
    host === 'aliexpress.us' ||
    host.endsWith('.aliexpress.us') ||
    host === 's.click.aliexpress.com'
  );
}

function aliExpressItemId(url: URL): string | null {
  if (!isAliExpressHost(url.hostname)) return null;
  return url.pathname.match(/\/(?:item|i)\/(\d+)(?:\.html)?(?:\/|$)/i)?.[1] ?? null;
}

function safeDecode(value: string): string {
  let current = value;
  for (let i = 0; i < 3; i += 1) {
    try {
      const next = decodeURIComponent(current);
      if (next === current) break;
      current = next;
    } catch {
      break;
    }
  }
  return current;
}

function stripTracking(url: URL): void {
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
}

function cleanGeneric(url: URL): string {
  url.protocol = url.protocol === 'http:' ? 'https:' : url.protocol;
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.replace(/\/+$/, '') || '/';
  }
  stripTracking(url);
  return url.toString();
}

function unwrapAwin(url: URL): string | null {
  if (!isAwinHost(url.hostname)) return null;
  const raw =
    url.searchParams.get('ued') ?? url.searchParams.get('desturl') ?? url.searchParams.get('p');
  if (!raw) return null;
  const decoded = safeDecode(raw).trim();
  return decoded || null;
}

function unwrapAliExpress(url: URL): string | null {
  if (!isAliExpressHost(url.hostname)) return null;
  const nestedRaw =
    url.searchParams.get('dl_target_url') ?? url.searchParams.get('target') ?? url.searchParams.get('url');
  if (!nestedRaw) return null;
  const nested = safeDecode(nestedRaw).trim();
  return nested || null;
}

export function canonicalSourceUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let current = raw.trim();
  if (!current) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(current)) current = `https://${current}`;

  // Affiliate wrappers can nest an encoded destination; unwrapping repeatedly
  // makes `?ued=...`, Awin short links and AliExpress deep links share one key.
  for (let depth = 0; depth < 5; depth += 1) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

    const aliItemId = aliExpressItemId(parsed);
    if (aliItemId) return `https://www.aliexpress.us/item/${aliItemId}.html`;

    const unwrapped = unwrapAwin(parsed) ?? unwrapAliExpress(parsed);
    if (!unwrapped) return cleanGeneric(parsed);
    current = unwrapped;
  }

  try {
    return cleanGeneric(new URL(current));
  } catch {
    return null;
  }
}

export function sourceUrlsMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = canonicalSourceUrl(a);
  const right = canonicalSourceUrl(b);
  return Boolean(left && right && left === right);
}
