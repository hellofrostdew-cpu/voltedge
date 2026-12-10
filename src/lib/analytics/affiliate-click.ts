import type { Product, StoreOffer } from '@/types/product';
import { buildClickRef } from '@/lib/affiliate';
import { hasDisplayableDiscount } from '@/lib/pricing';
import type { AffiliateClickPayload, AnalyticsSourcePageType } from './types';

function merchantHost(url: string): string | undefined {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return undefined;
  }
}

export function buildAffiliateClickPayload(
  product: Product,
  offer: StoreOffer,
  placement: string,
  source: {
    sourceGuideSlug?: string;
    sourceProductSlug?: string;
    sourcePageType?: AnalyticsSourcePageType;
    intent?: AffiliateClickPayload['intent'];
  } = {}
): AffiliateClickPayload {
  return {
    productSlug: product.slug,
    productName: product.name,
    category: product.category,
    brand: product.brand,
    offerStoreName: offer.storeName,
    network: offer.network,
    merchantHost: merchantHost(offer.url),
    price: Number.isFinite(offer.price) ? offer.price : undefined,
    currency: 'USD',
    originalPrice: hasDisplayableDiscount(offer) ? offer.originalPrice : undefined,
    inStock: offer.inStock,
    placement,
    clickref: buildClickRef(product.slug, offer.storeName, placement),
    sourceGuideSlug: source.sourceGuideSlug,
    sourceProductSlug: source.sourceProductSlug,
    sourcePageType: source.sourcePageType,
    intent: source.intent ?? (offer.inStock ? 'view_deal' : 'check_availability'),
    // Locale/region are inferred by `trackEvent`; no user PII.
  };
}
