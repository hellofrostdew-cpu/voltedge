import { describe, expect, it } from 'vitest';
import {
  computeOfferDiscount,
  getLowestInStockOffer,
  getLowestPriceOffer,
  hasDisplayableDiscount,
} from './pricing';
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


function offer(overrides: Partial<Product['offers'][number]> = {}): Product['offers'][number] {
  return {
    storeName: 'Merchant',
    network: 'direct',
    price: 30,
    url: 'https://merchant.example/product',
    inStock: true,
    ...overrides,
  };
}

describe('getLowestInStockOffer', () => {
  it('returns the cheapest in-stock offer', () => {
    const product = productWithOffers([
      offer({ storeName: 'Cheap out', price: 10, inStock: false }),
      offer({ storeName: 'Expensive in', price: 30, inStock: true }),
      offer({ storeName: 'Cheapest in', price: 20, inStock: true }),
      offer({ storeName: 'Middle in', price: 25, inStock: true }),
    ]);

    expect(getLowestInStockOffer(product)?.storeName).toBe('Cheapest in');
  });

  it('returns the cheapest in-stock offer among mixed in-stock and out-of-stock offers', () => {
    const product = productWithOffers([
      offer({ storeName: 'Out', price: 1, inStock: false }),
      offer({ storeName: 'In A', price: 40, inStock: true }),
      offer({ storeName: 'In B', price: 20, inStock: true }),
    ]);
    expect(getLowestInStockOffer(product)?.price).toBe(20);
  });

  it('returns null when all offers are out-of-stock', () => {
    expect(
      getLowestInStockOffer(productWithOffers([offer({ price: 1, inStock: false })]))
    ).toBeNull();
  });

  it('returns null when there are no offers', () => {
    expect(getLowestInStockOffer(productWithOffers([]))).toBeNull();
  });

  it('rejects zero, negative, NaN, Infinity, and malformed prices', () => {
    const invalid = [0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const price of invalid) {
      expect(getLowestInStockOffer(productWithOffers([offer({ price })]))).toBeNull();
    }
  });

  it('does not return synthetic fallback data', () => {
    const selected = getLowestInStockOffer(productWithOffers([]));
    expect(selected).not.toEqual(expect.objectContaining({ url: 'https://www.awin1.com/' }));
    expect(selected).toBeNull();
  });

  it('preserves existing getLowestPriceOffer diagnostic contract', () => {
    expect(getLowestPriceOffer(productWithOffers([offer({ price: 30 })])).price).toBe(30);
    expect(getLowestPriceOffer(productWithOffers([])).price).toBe(0);
  });
});

describe('hasDisplayableDiscount', () => {
  it('requires in-stock, valid positive price, valid originalPrice, and originalPrice > price', () => {
    expect(hasDisplayableDiscount(offer({ price: 20, originalPrice: 25, inStock: true }))).toBe(true);
    expect(hasDisplayableDiscount(offer({ price: 20, originalPrice: 25, inStock: false }))).toBe(false);
    expect(hasDisplayableDiscount(offer({ price: 20, originalPrice: 20 }))).toBe(false);
    expect(hasDisplayableDiscount(offer({ price: 20, originalPrice: 15 }))).toBe(false);
    expect(hasDisplayableDiscount(offer({ price: 20, originalPrice: undefined }))).toBe(false);
    expect(hasDisplayableDiscount(offer({ price: 20, originalPrice: Number.NaN }))).toBe(false);
    expect(hasDisplayableDiscount(offer({ price: 20, originalPrice: Number.POSITIVE_INFINITY }))).toBe(false);
    expect(hasDisplayableDiscount(offer({ price: Number.NaN, originalPrice: 25 }))).toBe(false);
    expect(hasDisplayableDiscount(offer({ price: 0, originalPrice: 25 }))).toBe(false);
    expect(hasDisplayableDiscount(offer({ price: -1, originalPrice: 25 }))).toBe(false);
    expect(hasDisplayableDiscount(null)).toBe(false);
  });
});
