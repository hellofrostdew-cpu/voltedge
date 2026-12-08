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

/** Offers imported from Awin already carry tracking; wrapping them again adds a hop and loses the clickref. */
function isAwinUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    return host === 'awin1.com' || host === 'awin.com';
  } catch {
    return false;
  }
}

export function resolveOfferTrackingUrl(offer: StoreOffer, productSlug: string): string {
  const clickRef = `ve_${productSlug}_${offer.storeName.toLowerCase().replace(/\s+/g, '')}`;
  if (isAwinUrl(offer.url)) return offer.url;
  if (offer.network === 'awin' || offer.network === 'aliexpress') {
    return buildAwinLink(offer.url, offer.advertiserId, clickRef);
  }
  // Direct merchant links are not Awin destinations; forcing a merchant ID
  // would send the click to the wrong advertiser.
  return offer.url;
}
