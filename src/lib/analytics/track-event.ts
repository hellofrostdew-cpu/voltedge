import { getAnalyticsProvider } from './provider';
import {
  ANALYTICS_SCHEMA_VERSION,
  type AffiliateClickPayload,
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
    .replace(ADDRESS_RE, '[redacted-address]');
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

function sanitizePayload<N extends AnalyticsEventName>(eventName: N, payload: AnalyticsEventPayloadMap[N]): AnalyticsEventPayloadMap[N] {
  // Shallow-copy. Only fields already in event-specific payload types can be sent.
  const copy = { ...payload } as AnalyticsEventPayloadMap[N];

  if (eventName === 'search_query') {
    const search = copy as AnalyticsEventPayloadMap['search_query'];
    search.querySanitized = sanitizeSearchQuery(search.querySanitized);
  }
  if (eventName === 'search_no_results') {
    const search = copy as AnalyticsEventPayloadMap['search_no_results'];
    search.querySanitized = sanitizeSearchQuery(search.querySanitized);
  }
  if (eventName === 'faq_open') {
    const faq = copy as AnalyticsEventPayloadMap['faq_open'];
    faq.questionText = safeOptionalString(faq.questionText);
  }
  if (eventName === 'cta_click') {
    const cta = copy as AnalyticsEventPayloadMap['cta_click'];
    cta.destinationPath = sanitizeDestinationPath(cta.destinationPath);
  }

  return copy;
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

/** Runtime guard for all rendered + test events. Returns false; never throws. */
export function validateAnalyticsEvent(event: AnalyticsEvent): boolean {
  try {
    if (event.schemaVersion !== ANALYTICS_SCHEMA_VERSION) return false;
    if (!isNonEmptyString(event.eventId) || !isNonEmptyString(event.eventName)) return false;
    if (!isNonEmptyString(event.eventTime) || Number.isNaN(Date.parse(event.eventTime))) return false;
    if (!event.page || !isNonEmptyString(event.page.path)) return false;
    if (!isNonEmptyString(event.page.locale) || event.page.currency !== 'USD') return false;
    if (containsPiiKeys(event)) return false;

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

export function createAnalyticsEvent<N extends AnalyticsEventName>(
  eventName: N,
  payload: AnalyticsEventPayloadMap[N],
  source?: AnalyticsSourceContext
): AnalyticsEvent {
  return {
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    eventId: eventId(),
    eventName,
    eventTime: new Date().toISOString(),
    page: currentPage(),
    source: safeSource(source),
    payload: sanitizePayload(eventName, payload),
  } as unknown as AnalyticsEvent;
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

/** Fire-and-forget. No analytics/provider/rendering error can propagate to the user. */
export function trackEvent<N extends AnalyticsEventName>(
  eventName: N,
  payload: AnalyticsEventPayloadMap[N],
  source?: AnalyticsSourceContext
): void {
  try {
    if (typeof window === 'undefined') return;

    const event = createAnalyticsEvent(eventName, payload, inferSource(payload as AnalyticsEventPayloadMap[AnalyticsEventName], source));
    if (!validateAnalyticsEvent(event)) return;

    const result = getAnalyticsProvider().send(event);
    if (result && typeof (result as Promise<void>).catch === 'function') {
      void (result as Promise<void>).catch(() => undefined);
    }
  } catch {
    // Tracking is never allowed to affect rendering, navigation, or clicks.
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

    trackEvent(eventName, payload, source);
    emittedOnce.add(key);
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
