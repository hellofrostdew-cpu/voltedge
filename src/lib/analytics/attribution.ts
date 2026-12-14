/**
 * Server-safe, client-safe attribution helpers.
 *
 * Country is a coarse ISO-3166 alpha-2 code (never city/region), and traffic
 * source is a closed category derived from UTM parameters or the referrer host.
 * The raw referrer domain is never stored.
 */

export const ANALYTICS_TRAFFIC_SOURCES = ['google', 'pinterest', 'direct', 'other'] as const;

export type AnalyticsTrafficSource = (typeof ANALYTICS_TRAFFIC_SOURCES)[number];

export function isAnalyticsTrafficSource(value: unknown): value is AnalyticsTrafficSource {
  return (
    typeof value === 'string' &&
    (ANALYTICS_TRAFFIC_SOURCES as readonly string[]).includes(value)
  );
}

/** Uppercase ISO-3166 alpha-2 or `unknown`; rejects city/region-shaped input. */
export function normalizeCountry(value: unknown): string {
  if (typeof value !== 'string') return 'unknown';
  const normalized = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(normalized) ? normalized : 'unknown';
}

function normalizeHost(value: string | undefined): string {
  const raw = (value ?? '').trim().toLowerCase();
  if (!raw) return '';

  let host = raw;
  try {
    host = new URL(raw.includes('://') ? raw : `https://${raw}`).hostname;
  } catch {
    host = raw.split('/')[0] ?? raw;
  }

  return host.replace(/^www\./, '').replace(/:\d+$/, '').replace(/\.$/, '');
}

function normalizeUtm(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function matchesBrand(host: string, brand: string): boolean {
  // google.com, google.co.uk, www.google.com, news.google.com
  return host === brand || host.startsWith(`${brand}.`) || host.includes(`.${brand}.`);
}

function utmCategory(value: string): AnalyticsTrafficSource {
  if (value === 'google' || value.startsWith('google_') || value.startsWith('google-')) {
    return 'google';
  }
  if (
    value === 'pinterest' ||
    value.startsWith('pinterest_') ||
    value.startsWith('pinterest-')
  ) {
    return 'pinterest';
  }
  if (value === 'direct') return 'direct';
  return 'other';
}

export interface ClassifyTrafficSourceInput {
  referrerHost?: string;
  utmSource?: string;
  /** Host serving the site, used to treat internal navigation as direct. */
  siteHost?: string;
}

/**
 * Priority: `utm_source` > referrer domain map > direct (no/same-origin
 * referrer) > other. An unrecognised `utm_source` is `other`, never a fallback
 * to the referrer.
 */
export function classifyTrafficSource(
  input: ClassifyTrafficSourceInput
): AnalyticsTrafficSource {
  const utm = normalizeUtm(input.utmSource);
  if (utm) return utmCategory(utm);

  const host = normalizeHost(input.referrerHost);
  if (!host) return 'direct';

  const siteHost = normalizeHost(input.siteHost);
  if (siteHost && host === siteHost) return 'direct';

  if (matchesBrand(host, 'google')) return 'google';
  if (matchesBrand(host, 'pinterest')) return 'pinterest';
  return 'other';
}
