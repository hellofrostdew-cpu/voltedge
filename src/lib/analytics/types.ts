import type { AnalyticsTrafficSource } from './attribution';

export const ANALYTICS_SCHEMA_VERSION = 2 as const;

export type AnalyticsEventName =
  | 'affiliate_click'
  | 'product_view'
  | 'guide_view'
  | 'search_query'
  | 'search_no_results'
  | 'faq_open'
  | 'cta_click';

export type AffiliateNetwork = 'awin' | 'aliexpress' | 'direct';

export type AnalyticsSourcePageType = 'home' | 'catalog' | 'product' | 'guide' | 'other';

export interface AnalyticsPageContext {
  path: string;
  title?: string;
  referrerHost?: string;
  canonicalPath?: string;
  locale: string;
  region?: string;
  currency: 'USD';
  viewport?: 'mobile' | 'tablet' | 'desktop';
}

export interface AnalyticsSourceContext {
  sourcePageType?: AnalyticsSourcePageType;
  sourceProductSlug?: string;
  sourceGuideSlug?: string;
  sourcePlacement?: string;
  referralCampaign?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

export interface AffiliateClickPayload {
  productSlug: string;
  productName: string;
  category: string;
  brand?: string;
  offerStoreName: string;
  network: AffiliateNetwork;
  merchantHost?: string;
  price?: number;
  currency: 'USD';
  originalPrice?: number;
  inStock: boolean;
  placement: string;
  clickref: string;
  sourceGuideSlug?: string;
  sourceProductSlug?: string;
  sourcePageType?: AnalyticsSourcePageType;
  intent?: 'purchase_check' | 'check_availability' | 'view_deal';
  region?: string;
  locale?: string;
}

export interface ProductViewPayload {
  productSlug: string;
  productName: string;
  category: string;
  brand?: string;
  source?: string;
  placement?: string;
  offerCount: number;
  hasInStockOffer: boolean;
  lowestInStockPrice?: number;
  priceCheckedAt?: string;
}

export interface SearchQueryPayload {
  querySanitized: string;
  resultCount: number;
  selectedCategory: string;
  sort: string;
  sourcePage: string;
  locale: string;
}

export interface SearchNoResultsPayload {
  querySanitized: string;
  selectedCategory: string;
  sourcePage: string;
  locale: string;
}

export interface FaqOpenPayload {
  guideSlug: string;
  questionIdOrIndex: string | number;
  questionText?: string;
  faqSource: string;
}

export interface CtaClickPayload {
  ctaName: string;
  ctaLocation: string;
  destinationPath: string;
  sourceProductSlug?: string;
  sourceGuideSlug?: string;
}

export type AnalyticsEventPayloadMap = {
  affiliate_click: AffiliateClickPayload;
  product_view: ProductViewPayload;
  guide_view: { guideSlug: string; source?: string };
  search_query: SearchQueryPayload;
  search_no_results: SearchNoResultsPayload;
  faq_open: FaqOpenPayload;
  cta_click: CtaClickPayload;
};

export type AnalyticsEventPayload<N extends AnalyticsEventName> = AnalyticsEventPayloadMap[N];

export interface AnalyticsAttribution {
  /** Coarse ISO-3166 alpha-2 (server-derived) or `unknown`; never city/region. */
  country?: string;
  /** Closed traffic-source category; the raw referrer domain is never stored. */
  trafficSource?: AnalyticsTrafficSource;
}

export interface AnalyticsEventEnvelope<N extends AnalyticsEventName, P extends AnalyticsEventPayloadMap[N]> {
  schemaVersion: typeof ANALYTICS_SCHEMA_VERSION;
  eventId: string;
  eventName: N;
  eventTime: string;
  page: AnalyticsPageContext;
  source?: AnalyticsSourceContext;
  /** Server-only enrichment. Client-supplied values are replaced in /api/analytics. */
  attribution?: AnalyticsAttribution;
  payload: P;
}

export type AnalyticsEvent = {
  [N in AnalyticsEventName]: AnalyticsEventEnvelope<N, AnalyticsEventPayloadMap[N]>;
}[AnalyticsEventName];

export type AnalyticsEventPayloadInput<N extends AnalyticsEventName> = AnalyticsEventPayloadMap[N];
