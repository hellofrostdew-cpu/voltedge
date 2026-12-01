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

export function getHighestPriceOffer(product: Product): StoreOffer {
  const offers = Array.isArray(product.offers) ? product.offers : [];
  if (offers.length === 0) return FALLBACK_OFFER;
  return [...offers].sort((a, b) => b.price - a.price)[0];
}

export function hasRealOffers(product: Product): boolean {
  return Array.isArray(product.offers) && product.offers.length > 0;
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
