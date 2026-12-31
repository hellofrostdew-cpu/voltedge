import type { Product, StoreOffer } from '@/types/product';
import { parseDecimal } from '@/lib/utils';

/** Never let a malformed product crash a page or a client render. */
const FALLBACK_OFFER: StoreOffer = {
  storeName: 'Check Availability',
  network: 'direct',
  price: 0,
  url: 'https://www.awin1.com/',
  inStock: false,
};

export function getLowestPriceOffer(product: Product): StoreOffer {
  const offers = Array.isArray(product.offers) ? product.offers : [];
  if (offers.length === 0) return FALLBACK_OFFER;
  return [...offers].sort((a, b) => a.price - b.price)[0];
}

/**
 * Cheapest currently purchasable listed offer. Unlike `getLowestPriceOffer`
 * (kept for admin/diagnostic compatibility), this never returns an
 * `OutOfStock`, zero-price, malformed, or synthetic fallback offer.
 */
export function getLowestInStockOffer(product: Product): StoreOffer | null {
  const offers = Array.isArray(product.offers) ? product.offers : [];
  let best: StoreOffer | null = null;

  for (const offer of offers) {
    if (!offer || !offer.inStock) continue;
    if (!Number.isFinite(offer.price) || offer.price <= 0) continue;
    if (best === null || offer.price < best.price) best = offer;
  }

  return best;
}

/**
 * The explicit admin compare-at discount. Unlike `originalPrice`, this field is
 * entered deliberately for public display and never affects offer selection.
 */
export function getCompareAtDiscount(
  offer: Pick<StoreOffer, 'price' | 'compareAtPrice'> | null | undefined
): { compareAtPrice: number; percent: number } | null {
  if (!offer) return null;
  if (!Number.isFinite(offer.price) || offer.price <= 0) return null;
  if (
    typeof offer.compareAtPrice !== 'number' ||
    !Number.isFinite(offer.compareAtPrice) ||
    offer.compareAtPrice <= offer.price
  ) {
    return null;
  }

  return {
    compareAtPrice: offer.compareAtPrice,
    percent: Math.round(((offer.compareAtPrice - offer.price) / offer.compareAtPrice) * 100),
  };
}

/** Client-side compare-at check; returns null when the pair is valid. */
export function validateCompareAtPrice(price: string, compareAtPrice: string): string | null {
  if (!compareAtPrice.trim()) return null;

  const listed = parseDecimal(price);
  if (listed === null || !Number.isFinite(listed) || listed <= 0) {
    return 'Add a listed price before adding a compare-at price.';
  }

  const compareAt = parseDecimal(compareAtPrice);
  if (compareAt === null || !Number.isFinite(compareAt) || compareAt <= 0) {
    return 'Enter a valid compare-at price or leave it blank.';
  }

  if (compareAt <= listed) {
    return 'Compare-at price must be greater than the listed price.';
  }

  return null;
}

/** Whether `originalPrice` can render as an in-stock discount; does not itself verify provenance. */
export function hasDisplayableDiscount(offer: StoreOffer | null): boolean {
  if (!offer || !offer.inStock) return false;
  if (!Number.isFinite(offer.price) || offer.price <= 0) return false;
  if (typeof offer.originalPrice !== 'number' || !Number.isFinite(offer.originalPrice)) return false;
  return offer.originalPrice > offer.price;
}

/**
 * Live savings for the admin offer editor.
 *
 * Accepts the raw string inputs so it can run on every keystroke. Returns null
 * unless both prices are valid and the regular price is above the sale price.
 */
export function computeOfferDiscount(
  price: string,
  originalPrice: string
): { percent: number; amount: string } | null {
  if (!price.trim() || !originalPrice.trim()) return null;
  const sale = parseDecimal(price);
  const regular = parseDecimal(originalPrice);
  if (sale === null || regular === null) return null;
  if (!Number.isFinite(sale) || !Number.isFinite(regular)) return null;
  if (sale <= 0 || regular <= sale) return null;

  const percent = Math.round(((regular - sale) / regular) * 100);
  const amount = `$${(regular - sale).toFixed(2).replace(/\.00$/, '')}`;
  return { percent, amount };
}
