import { describe, expect, it } from 'vitest';
import { computeOfferDiscount, getLowestPriceOffer } from './pricing';
import type { Product } from '@/types/product';

function productWithOffers(offers: Product['offers']): Product {
  return {
    id: 'p1',
    slug: 'p1',
    name: 'Test product',
    category: 'power-charging',
    shortDescription: 'Test',
    images: [],
    specs: [],
    offers,
    rating: 0,
    reviewCount: 0,
  };
}

describe('getLowestPriceOffer', () => {
  it('returns the cheapest offer', () => {
    const product = productWithOffers([
      { storeName: 'B', network: 'direct', price: 30, url: 'https://b.example', inStock: true },
      { storeName: 'A', network: 'direct', price: 20, url: 'https://a.example', inStock: true },
    ]);
    expect(getLowestPriceOffer(product).storeName).toBe('A');
  });

  it('returns a safe fallback when there are no offers', () => {
    const offer = getLowestPriceOffer(productWithOffers([]));
    expect(offer.price).toBe(0);
    expect(offer.inStock).toBe(false);
  });
});

describe('computeOfferDiscount', () => {
  it('computes a rounded percentage and amount', () => {
    expect(computeOfferDiscount('75', '100')).toEqual({ percent: 25, amount: '$25' });
  });

  it('returns null when the regular price is not above the sale price', () => {
    expect(computeOfferDiscount('100', '100')).toBeNull();
    expect(computeOfferDiscount('120', '100')).toBeNull();
  });

  it('returns null for missing or invalid values', () => {
    expect(computeOfferDiscount('', '100')).toBeNull();
    expect(computeOfferDiscount('abc', '100')).toBeNull();
  });
});
