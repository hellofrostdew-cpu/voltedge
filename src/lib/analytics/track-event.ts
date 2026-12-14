import { getAnalyticsProvider } from './provider';
import { isAnalyticsConsentGranted } from './consent';
import { isAnalyticsTrafficSource, normalizeCountry } from './attribution';
import {
  ANALYTICS_SCHEMA_VERSION,
  type AffiliateClickPayload,
  type AnalyticsAttribution,
  type AnalyticsEvent,
  type AnalyticsEventName,
  type AnalyticsEventPayloadMap,
  type AnalyticsSourceContext,
  type CtaClickPayload,
} from './types';

const MAX_QUERY_LENGTH = 200;
const MAX_STRING_LENGTH = 300;

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_RE = /(?:\+?\d[\s().-]*){7,}\d/;
const ADDRESS_RE =
  /\b\d{1,5}\s+[A-Za-z]+(?:\s+[A-Za-z]+)?\s+(?:street|st|road|rd|avenue|ave|lane|ln|drive|dr|boulevard|blvd)\b/i;

const PII_KEY_NAMES = new Set([
  'email',
  'emailaddress',
  'phone',
  'phonenumber',
  'address',
  'streetaddress',
  'name',
  'firstname',
  'lastname',
  'fullname',
  'username',
  'userid',
  'ip',
  'ipaddress',
  'fingerprint',
  'sessionid',
  'anonymoussessionid',
  'password',
  'secret',
  'token',
  'apikey',
]);

function truncate(value: string, max = MAX_STRING_LENGTH): string {
  return value.trim().slice(0, max);
}

/** Conservative query sanitizer. It removes obvious PII rather than sending raw search text. */
export function sanitizeSearchQuery(raw: string): string {
  let value = truncate(raw, MAX_QUERY_LENGTH);
  if (!value) return '';
  if (EMAIL_RE.test(value) || PHONE_RE.test(value) || ADDRESS_RE.test(value)) return '[redacted]';

  value = value
    .replace(EMAIL_RE, '[redacted-email]')
    .replace(PHONE_RE, '[redacted-phone]')
    .replace(ADDRESS_RE, '[redacted-address]')
    // Don’t retain query strings or fragments embedded in URLs.
    .replace(/(^|\s)((?:https?:\/\/|\/)[^\s?#]+)[?#][^\s]*/gi, '$1$2');
  return truncate(value, MAX_QUERY_LENGTH);
}

function sanitizeDestinationPath(raw: string): string {
  const value = truncate(raw);
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) {
    try {
      return truncate(new URL(value).pathname);
    } catch {
      return '';
    }
  }
  return value.split('?')[0]?.split('#')[0] ?? '';
}

function safeOptionalString(value: unknown, max = MAX_STRING_LENGTH): string | undefined {
  return typeof value === 'string' && value.trim() ? truncate(value, max) : undefined;
}

function safeSource(source: AnalyticsSourceContext | undefined): AnalyticsSourceContext | undefined {
  if (!source) return undefined;
  const cleaned: AnalyticsSourceContext = {
    sourcePageType: source.sourcePageType,
    sourceProductSlug: safeOptionalString(source.sourceProductSlug),
    sourceGuideSlug: safeOptionalString(source.sourceGuideSlug),
    sourcePlacement: safeOptionalString(source.sourcePlacement),
    referralCampaign: safeOptionalString(source.referralCampaign),
    utmSource: safeOptionalString(source.utmSource),
    utmMedium: safeOptionalString(source.utmMedium),
    utmCampaign: safeOptionalString(source.utmCampaign),
  };
  return Object.values(cleaned).some(Boolean) ? cleaned : undefined;
}

/** Coarse attribution only: ISO-2 country + closed source category. Never city/region or a raw domain. */
function safeAttribution(attribution: AnalyticsAttribution | undefined): AnalyticsAttribution | undefined {
  if (!attribution) return undefined;
  const country = attribution.country === undefined ? undefined : normalizeCountry(attribution.country);
  const trafficSource = isAnalyticsTrafficSource(attribution.trafficSource)
    ? attribution.trafficSource
    : undefined;
  if (country === undefined && trafficSource === undefined) return undefined;
  return { country, trafficSource };
}

function eventId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function currentPage(): AnalyticsEvent['page'] {
  let path = '/';
  let title: string | undefined;
  let referrerHost: string | undefined;
  let canonicalPath: string | undefined;

  if (typeof window !== 'undefined') {
    path = window.location.pathname || '/';
    try {
      referrerHost = document.referrer ? new URL(document.referrer).hostname : undefined;
    } catch {
      referrerHost = undefined;
    }
    try {
      title = document.title || undefined;
    } catch {
      title = undefined;
    }
    try {
      const canonicalHref = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
      canonicalPath = canonicalHref ? sanitizeDestinationPath(new URL(canonicalHref, window.location.href).toString()) : undefined;
    } catch {
      canonicalPath = undefined;
    }
  }

  let locale = 'en';
  let viewport: 'mobile' | 'tablet' | 'desktop' | undefined;
  if (typeof document !== 'undefined') {
    locale = document.documentElement.lang || 'en';
  }
  if (typeof window !== 'undefined') {
    const width = window.innerWidth;
    viewport = width < 768 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
  }

  return {
    path: truncate(path),
    title: safeOptionalString(title),
    referrerHost: safeOptionalString(referrerHost),
    canonicalPath,
    locale: truncate(locale || 'en'),
    currency: 'USD',
    viewport,
  };
}

function pickKnownFields(source: unknown, keys: readonly string[]): Record<string, unknown> {
  const input = source && typeof source === 'object' ? (source as Record<string, unknown>) : {};
  const output: Record<string, unknown> = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(input, key)) output[key] = input[key];
  }
  return output;
}

function sanitizePayload<N extends AnalyticsEventName>(eventName: N, payload: AnalyticsEventPayloadMap[N]): AnalyticsEventPayloadMap[N] {
  // Construct event-specific payloads; no arbitrary rendered/extra fields are forwarded.
  if (eventName === 'affiliate_click') {
    return pickKnownFields(payload, [
      'productSlug', 'productName', 'category', 'brand', 'offerStoreName', 'network', 'merchantHost',
      'price', 'currency', 'originalPrice', 'inStock', 'placement', 'clickref', 'sourceGuideSlug',
      'sourceProductSlug', 'sourcePageType', 'intent', 'region', 'locale',
    ]) as unknown as AnalyticsEventPayloadMap[N];
  }
  if (eventName === 'product_view') {
    return pickKnownFields(payload, [
      'productSlug', 'productName', 'category', 'brand', 'source', 'placement', 'offerCount',
      'hasInStockOffer', 'lowestInStockPrice', 'priceCheckedAt',
    ]) as unknown as AnalyticsEventPayloadMap[N];
  }
  if (eventName === 'guide_view') {
    return pickKnownFields(payload, ['guideSlug', 'source']) as unknown as AnalyticsEventPayloadMap[N];
  }
  if (eventName === 'search_query') {
    const search = pickKnownFields(payload, [
      'querySanitized', 'resultCount', 'selectedCategory', 'sort', 'sourcePage', 'locale',
    ]) as unknown as AnalyticsEventPayloadMap['search_query'];
    search.querySanitized = sanitizeSearchQuery(search.querySanitized);
    search.sourcePage = sanitizeDestinationPath(search.sourcePage);
    return search as unknown as AnalyticsEventPayloadMap[N];
  }
  if (eventName === 'search_no_results') {
    const search = pickKnownFields(payload, [
      'querySanitized', 'selectedCategory', 'sourcePage', 'locale',
    ]) as unknown as AnalyticsEventPayloadMap['search_no_results'];
    search.querySanitized = sanitizeSearchQuery(search.querySanitized);
    search.sourcePage = sanitizeDestinationPath(search.sourcePage);
    return search as unknown as AnalyticsEventPayloadMap[N];
  }
  if (eventName === 'faq_open') {
    const faq = pickKnownFields(payload, [
      'guideSlug', 'questionIdOrIndex', 'questionText', 'faqSource',
    ]) as unknown as AnalyticsEventPayloadMap['faq_open'];
    faq.questionText = safeOptionalString(faq.questionText);
    return faq as unknown as AnalyticsEventPayloadMap[N];
  }
  if (eventName === 'cta_click') {
    const cta = pickKnownFields(payload, [
      'ctaName', 'ctaLocation', 'destinationPath', 'sourceProductSlug', 'sourceGuideSlug',
    ]) as unknown as AnalyticsEventPayloadMap['cta_click'];
    cta.destinationPath = sanitizeDestinationPath(cta.destinationPath);
    return cta as unknown as AnalyticsEventPayloadMap[N];
  }
  return pickKnownFields(payload, []) as unknown as AnalyticsEventPayloadMap[N];
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isValidPrice(value: unknown): boolean {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
}

function containsPiiValue(value: string): boolean {
  return EMAIL_RE.test(value) || PHONE_RE.test(value) || ADDRESS_RE.test(value);
}

function containsPiiValues(value: unknown, seen = new WeakSet<object>()): boolean {
  if (typeof value === 'string') return containsPiiValue(value);
  if (!value || typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  seen.add(value);
  for (const child of Object.values(value)) {
    if (containsPiiValues(child, seen)) return true;
  }
  return false;
}

function containsPiiKeys(value: unknown, seen = new WeakSet<object>()): boolean {
  if (!value || typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  seen.add(value);
  for (const [key, child] of Object.entries(value)) {
    if (PII_KEY_NAMES.has(key.toLowerCase())) return true;
    if (containsPiiKeys(child, seen)) return true;
  }
  return false;
}

export interface ValidateAnalyticsEventOptions {
  /**
   * Temporary ingestion-transition switch. When true, schema v1 events are
   * accepted so the Ingest Worker can keep writing them while Pages is still
   * on v1 or building. Pages `/api/analytics` keeps the default (strict v2).
   */
  allowLegacySchema?: boolean;
}

/** Runtime guard for all rendered + test events. Returns false; never throws. */
export function validateAnalyticsEvent(
  event: AnalyticsEvent,
  checkPiiValues = true,
  options: ValidateAnalyticsEventOptions = {}
): boolean {
  try {
    const legacyAllowed =
      options.allowLegacySchema === true && (event.schemaVersion as number) === 1;
    if (event.schemaVersion !== ANALYTICS_SCHEMA_VERSION && !legacyAllowed) return false;
    if (!isNonEmptyString(event.eventName)) return false;
    if (typeof event.eventId !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(event.eventId)) return false;
    if (!isNonEmptyString(event.eventTime) || Number.isNaN(Date.parse(event.eventTime))) return false;
    if (!event.page || !isNonEmptyString(event.page.path)) return false;
    if (!isNonEmptyString(event.page.locale) || event.page.currency !== 'USD') return false;
    if (event.attribution) {
      const { country, trafficSource } = event.attribution;
      if (country !== undefined && !/^([A-Z]{2}|unknown)$/.test(country)) return false;
      if (trafficSource !== undefined && !isAnalyticsTrafficSource(trafficSource)) return false;
    }
    if (containsPiiKeys(event)) return false;
    if (
      checkPiiValues &&
      (containsPiiValues(event.payload) ||
        containsPiiValues(event.page) ||
        containsPiiValues(event.source ?? {}))
    ) return false;

    switch (event.eventName) {
      case 'affiliate_click': {
        const p = event.payload;
        return (
          isNonEmptyString(p.productSlug) &&
          isNonEmptyString(p.productName) &&
          isNonEmptyString(p.category) &&
          isNonEmptyString(p.offerStoreName) &&
          (p.network === 'awin' || p.network === 'aliexpress' || p.network === 'direct') &&
          p.currency === 'USD' &&
          typeof p.inStock === 'boolean' &&
          isNonEmptyString(p.placement) &&
          isNonEmptyString(p.clickref) &&
          isValidPrice(p.price) &&
          isValidPrice(p.originalPrice)
        );
      }
      case 'product_view': {
        const p = event.payload;
        return (
          isNonEmptyString(p.productSlug) &&
          isNonEmptyString(p.productName) &&
          isNonEmptyString(p.category) &&
          isValidCount(p.offerCount) &&
          typeof p.hasInStockOffer === 'boolean' &&
          isValidPrice(p.lowestInStockPrice)
        );
      }
      case 'guide_view':
        return isNonEmptyString(event.payload.guideSlug);
      case 'search_query': {
        const p = event.payload;
        return (
          isNonEmptyString(p.querySanitized) &&
          isValidCount(p.resultCount) &&
          isNonEmptyString(p.selectedCategory) &&
          isNonEmptyString(p.sort) &&
          isNonEmptyString(p.sourcePage) &&
          isNonEmptyString(p.locale)
        );
      }
      case 'search_no_results': {
        const p = event.payload;
        return (
          isNonEmptyString(p.querySanitized) &&
          isNonEmptyString(p.selectedCategory) &&
          isNonEmptyString(p.sourcePage) &&
          isNonEmptyString(p.locale)
        );
      }
      case 'faq_open': {
        const p = event.payload;
        return (
          isNonEmptyString(p.guideSlug) &&
          (isNonEmptyString(p.questionIdOrIndex) || typeof p.questionIdOrIndex === 'number') &&
          isNonEmptyString(p.faqSource)
        );
      }
      case 'cta_click': {
        const p = event.payload;
        return isNonEmptyString(p.ctaName) && isNonEmptyString(p.ctaLocation) && isNonEmptyString(p.destinationPath);
      }
      default:
        return false;
    }
  } catch {
    return false;
  }
}

function readUrlUtmSource(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const search = window.location?.search ?? '';
    return safeOptionalString(new URLSearchParams(search).get('utm_source') ?? undefined);
  } catch {
    return undefined;
  }
}

export function createAnalyticsEvent<N extends AnalyticsEventName>(
  eventName: N,
  payload: AnalyticsEventPayloadMap[N],
  source?: AnalyticsSourceContext
): AnalyticsEvent {
  const utmSource = safeOptionalString(source?.utmSource) ?? readUrlUtmSource();
  return {
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    eventId: eventId(),
    eventName,
    eventTime: new Date().toISOString(),
    page: currentPage(),
    source: safeSource({ ...(source ?? {}), utmSource }),
    payload: sanitizePayload(eventName, payload),
  } as unknown as AnalyticsEvent;
}

/** Server-side re-sanitization. Renders nothing; invalid events are separately rejected. */
export function sanitizeAnalyticsEvent(event: AnalyticsEvent): AnalyticsEvent {
  return {
    schemaVersion: event.schemaVersion,
    eventId: event.eventId,
    eventName: event.eventName,
    eventTime: event.eventTime,
    page: {
      path: sanitizeDestinationPath(event.page.path) || '/',
      title: safeOptionalString(event.page.title),
      referrerHost: safeOptionalString(event.page.referrerHost)?.split('?')[0]?.split('#')[0],
      canonicalPath: event.page.canonicalPath ? sanitizeDestinationPath(event.page.canonicalPath) : undefined,
      locale: truncate(event.page.locale || 'en'),
      region: safeOptionalString(event.page.region),
      currency: 'USD',
      viewport: event.page.viewport,
    },
    source: safeSource(event.source),
    attribution: safeAttribution(event.attribution),
    payload: sanitizePayload(event.eventName, event.payload),
  } as AnalyticsEvent;
}

function inferSource(payload: AnalyticsEventPayloadMap[AnalyticsEventName], source?: AnalyticsSourceContext): AnalyticsSourceContext | undefined {
  const candidate = payload as Partial<AnalyticsSourceContext & AffiliateClickPayload & CtaClickPayload>;
  return safeSource({
    ...source,
    sourceGuideSlug: source?.sourceGuideSlug ?? candidate.sourceGuideSlug,
    sourceProductSlug: source?.sourceProductSlug ?? candidate.sourceProductSlug ?? candidate.productSlug,
    sourcePlacement: source?.sourcePlacement ?? candidate.placement,
    sourcePageType: source?.sourcePageType ?? candidate.sourcePageType,
  });
}

export interface AnalyticsDiagnosticSnapshot {
  attempts: number;
  ssrNoop: number;
  invalidPayload: number;
  droppedConsent: number;
  droppedDisabled: number;
  handedToProvider: number;
  providerErrors: number;
}

let diagnosticCounts: AnalyticsDiagnosticSnapshot = {
  attempts: 0,
  ssrNoop: 0,
  invalidPayload: 0,
  droppedConsent: 0,
  droppedDisabled: 0,
  handedToProvider: 0,
  providerErrors: 0,
};

export function getAnalyticsDiagnostics(): Readonly<AnalyticsDiagnosticSnapshot> {
  return { ...diagnosticCounts };
}

export function resetAnalyticsDiagnostics(): void {
  diagnosticCounts = {
    attempts: 0,
    ssrNoop: 0,
    invalidPayload: 0,
    droppedConsent: 0,
    droppedDisabled: 0,
    handedToProvider: 0,
    providerErrors: 0,
  };
}

export function canTrackAnalytics(): boolean {
  return typeof window !== 'undefined' && isAnalyticsConsentGranted() && getAnalyticsProvider().name !== 'noop';
}

interface TrackEventResult {
  handedToProvider: boolean;
  providerResult?: Promise<void>;
}

function providerFailure(): void {
  diagnosticCounts.providerErrors += 1;
}

function trackEventInternal<N extends AnalyticsEventName>(
  eventName: N,
  payload: AnalyticsEventPayloadMap[N],
  source?: AnalyticsSourceContext
): TrackEventResult {
  diagnosticCounts.attempts += 1;
  try {
    if (typeof window === 'undefined') {
      diagnosticCounts.ssrNoop += 1;
      return { handedToProvider: false };
    }

    const event = createAnalyticsEvent(eventName, payload, inferSource(payload as AnalyticsEventPayloadMap[AnalyticsEventName], source));
    if (!validateAnalyticsEvent(event)) {
      diagnosticCounts.invalidPayload += 1;
      return { handedToProvider: false };
    }

    if (!isAnalyticsConsentGranted()) {
      diagnosticCounts.droppedConsent += 1;
      return { handedToProvider: false };
    }

    const provider = getAnalyticsProvider();
    if (provider.name === 'noop') {
      diagnosticCounts.droppedDisabled += 1;
      return { handedToProvider: false };
    }

    const result = provider.send(event);
    diagnosticCounts.handedToProvider += 1;
    if (result && typeof (result as Promise<void>).catch === 'function') {
      return { handedToProvider: true, providerResult: result as Promise<void> };
    }
    return { handedToProvider: true };
  } catch {
    providerFailure();
    // Tracking is never allowed to affect rendering, navigation, or clicks.
    return { handedToProvider: false };
  }
}

/** Fire-and-forget. No analytics/provider/rendering error can propagate to the user. */
export function trackEvent<N extends AnalyticsEventName>(
  eventName: N,
  payload: AnalyticsEventPayloadMap[N],
  source?: AnalyticsSourceContext
): void {
  const result = trackEventInternal(eventName, payload, source);
  if (result.providerResult) {
    try {
      void Promise.resolve(result.providerResult).catch(providerFailure);
    } catch {
      providerFailure(); // provider promise chaining can never affect rendered output
    }
  }
}

/** One-shot per browser session + in-memory fallback. Tracking failures don’t mark provider delivery. */
const emittedOnce = new Set<string>();

export function trackEventOnce<N extends AnalyticsEventName>(
  key: string,
  eventName: N,
  payload: AnalyticsEventPayloadMap[N],
  source?: AnalyticsSourceContext
): void {
  try {
    if (typeof window === 'undefined') return;
    if (!canTrackAnalytics()) return; // don’t mark unsent events; no replay/backfill
    const storageKey = `ve_analytics_once_${key}`;
    if (emittedOnce.has(key)) return;

    let alreadyEmitted = false;
    try {
      alreadyEmitted = window.sessionStorage.getItem(storageKey) === '1';
    } catch {
      alreadyEmitted = false;
    }
    if (alreadyEmitted) {
      emittedOnce.add(key);
      return;
    }

    const result = trackEventInternal(eventName, payload, source);
    if (!result.handedToProvider) return;

    // Hold in-flight dedup to prevent duplicates; persist session dedup only
    // after provider success. Failed events aren’t marked; no automatic retry.
    emittedOnce.add(key);
    if (result.providerResult) {
      try {
        void Promise.resolve(result.providerResult)
          .then(() => {
            try {
              window.sessionStorage.setItem(storageKey, '1');
            } catch {
              /* memory dedup still applies */
            }
          })
          .catch(() => {
            emittedOnce.delete(key);
            providerFailure();
            // No automatic retry; no rendered output/provider error propagation.
          });
      } catch {
        emittedOnce.delete(key);
        providerFailure();
      }
      return;
    }

    try {
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      /* memory dedup still applies */
    }
  } catch {
    // no-op
  }
}

export function _resetAnalyticsOnceForTests(): void {
  emittedOnce.clear();
}
