import { StoreOffer } from '@/types/product';

export function buildAwinLink(
  destinationUrl: string,
  advertiserId?: string,
  clickRef: string = 'voltedge'
): string {
  const publisherId = process.env.NEXT_PUBLIC_AWIN_PUBLISHER_ID || '3117636';
  const mid = advertiserId || process.env.NEXT_PUBLIC_AWIN_ALIEXPRESS_MID || '6378';
  return `https://www.awin1.com/cread.php?awinmid=${mid}&awinaffid=${publisherId}&clickref=${encodeURIComponent(
    clickRef
  )}&ued=${encodeURIComponent(destinationUrl)}`;
}

/** Offers imported from Awin already carry tracking; wrapping them again adds a hop. */
function isAwinUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    return host === 'awin1.com' || host === 'awin.com';
  } catch {
    return false;
  }
}

/**
 * Builds a per-product, per-store, per-placement `clickref` so Awin reports show
 * exactly which surface earned a click (`card`, `guide`, `product-main`,
 * `product-offer`, `schema`).
 */
export function buildClickRef(
  productSlug: string,
  storeName: string,
  placement: string
): string {
  const store = storeName.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const surface = placement.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return `ve_${productSlug}_${store}_${surface}`;
}

export function resolveOfferTrackingUrl(
  offer: StoreOffer,
  productSlug: string,
  placement: string = 'card'
): string {
  const clickRef = buildClickRef(productSlug, offer.storeName, placement);

  // Awin destinations already carry campaign tracking. Keep the existing URL
  // parameters but replace `clickref` with ours so attribution is per surface.
  if (isAwinUrl(offer.url)) {
    try {
      const url = new URL(offer.url);
      url.searchParams.set('clickref', clickRef);
      return url.toString();
    } catch {
      return offer.url;
    }
  }

  if (offer.network === 'awin' || offer.network === 'aliexpress') {
    return buildAwinLink(offer.url, offer.advertiserId, clickRef);
  }

  // Direct merchant links are not Awin destinations; forcing a merchant ID
  // would send the click to the wrong advertiser.
  return offer.url;
}
