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

export function resolveOfferTrackingUrl(offer: StoreOffer, productSlug: string): string {
  const clickRef = `ve_${productSlug}_${offer.storeName.toLowerCase().replace(/\s+/g, '')}`;
  if (offer.network === 'awin' || offer.network === 'aliexpress') {
    return buildAwinLink(offer.url, offer.advertiserId, clickRef);
  }
  return buildAwinLink(offer.url, '6378', clickRef);
}
