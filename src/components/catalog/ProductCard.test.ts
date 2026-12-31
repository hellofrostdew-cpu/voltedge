import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProductCard } from './ProductCard';
import type { Product, StoreOffer } from '@/types/product';

function offer(overrides: Partial<StoreOffer> = {}): StoreOffer {
  return {
    storeName: 'Merchant US',
    network: 'direct',
    price: 20,
    url: 'https://merchant.example/product',
    inStock: true,
    ...overrides,
  };
}

function product(offers: StoreOffer[], overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    slug: 'test-product',
    name: 'Test Product',
    category: 'desk-setup',
    shortDescription: 'A test product.',
    images: ['https://cdn.example.com/test.jpg'],
    specs: [],
    offers,
    rating: 0,
    reviewCount: 0,
    ...overrides,
  };
}

function renderCard(productValue: Product): string {
  return renderToStaticMarkup(React.createElement(ProductCard, { product: productValue }));
}

describe('ProductCard accurate offer rendering', () => {
  it('renders currently valid in-stock + positive + undiscounted output', () => {
    const html = renderCard(product([offer({ price: 20 })]));
    expect(html).toContain('$20.00');
    expect(html).toContain('Check Price');
    expect(html).toContain('Merchant');
    expect(html).not.toContain('Save ');
    expect(html).not.toContain('No current offer listed');
    expect(html).not.toContain('$0.00');
  });

  it('shows a two-decimal rating exactly and keeps one-decimal ratings unchanged', () => {
    const twoDecimals = renderCard(product([offer()], { rating: 4.73, reviewCount: 12 }));
    expect(twoDecimals).toContain('>4.73<');
    expect(twoDecimals).not.toContain('>4.7<');

    const oneDecimal = renderCard(product([offer()], { rating: 4.7, reviewCount: 12 }));
    expect(oneDecimal).toContain('>4.7<');
    expect(oneDecimal).not.toContain('4.70');
  });

  it('renders a struck-through compare-at price and calculated saving', () => {
    const html = renderCard(
      product([offer({ price: 119.99, compareAtPrice: 149.99, inStock: true })])
    );
    expect(html).toContain('<del');
    expect(html).toContain('line-through');
    expect(html).toContain('$149.99');
    expect(html).toContain('$119.99');
    expect(html).toContain('Save 20%');
    expect(html.indexOf('$149.99')).toBeLessThan(html.indexOf('$119.99'));
    expect(html.indexOf('$119.99')).toBeLessThan(html.indexOf('Save 20%'));
  });

  it('renders nothing extra when compare-at is blank or not above the listed price', () => {
    for (const compareAtPrice of [undefined, 119.99, 99.99, Number.NaN]) {
      const html = renderCard(product([offer({ price: 119.99, compareAtPrice })]));
      expect(html).toContain('$119.99');
      expect(html).not.toContain('Save ');
      expect(html).not.toContain('<del');
      expect(html).not.toContain('line-through');
    }
  });

  it('keeps unpriced offers at check-price wording without a discount', () => {
    const html = renderCard(product([offer({ price: 0, compareAtPrice: 149.99 })]));
    expect(html).toContain('Check price at the store');
    expect(html).not.toContain('$149.99');
    expect(html).not.toContain('$0.00');
    expect(html).not.toContain('Save ');
    expect(html).not.toContain('<del');
  });

  it('never renders saved originalPrice or Save% even when stored', () => {
    const html = renderCard(product([offer({ price: 20, originalPrice: 25, inStock: true })]));
    expect(html).toContain('$20.00');
    expect(html).not.toContain('$25.00');
    expect(html).not.toContain('Save 20%');
    expect(html).not.toContain('Save ');
  });

  it('renders honest no-offer wording on out-of-stock', () => {
    const html = renderCard(product([offer({ price: 20, originalPrice: 30, inStock: false })]));
    expect(html).toContain('No current offer listed');
    expect(html).toContain('Check availability');
    expect(html).not.toContain('Save 33%');
    expect(html).not.toContain('$30.00');
    expect(html).not.toContain('$20.00');
    expect(html).not.toContain('$0.00');
    expect(html).not.toContain('Check Price');
    expect(html).not.toContain('In Stock');
  });

  it('does not choose cheaper out-of-stock + expensive in-stock', () => {
    const html = renderCard(
      product([
        offer({ storeName: 'Out', price: 10, originalPrice: 20, inStock: false }),
        offer({ storeName: 'In', price: 30, inStock: true }),
      ])
    );
    expect(html).toContain('$30.00');
    expect(html).not.toContain('$10.00');
    expect(html).not.toContain('Save 50%');
  });

  it('renders safe no-offer + all-out-of-stock states without fallback', () => {
    for (const offers of [
      [],
      [offer({ price: 1, inStock: false })],
    ]) {
      const html = renderCard(product(offers));
      expect(html).toContain('No current offer listed');
      expect(html).toContain('Check availability');
      expect(html).not.toContain('Check price at the store');
      expect(html).not.toContain('$0.00');
      expect(html).not.toContain('Save ');
      expect(html).not.toContain('https://www.awin1.com/');
      expect(html).not.toContain('Check Price');
    }
  });

  it('renders check-price wording and a tracked CTA for unpriced offers', () => {
    for (const price of [0, Number.NaN, Number.POSITIVE_INFINITY]) {
      const html = renderCard(
        product([
          offer({
            storeName: 'Simbye (Awin)',
            network: 'awin',
            advertiserId: '12345',
            price,
            url: 'https://www.simbye.example/europe-esim',
            inStock: true,
          }),
        ])
      );
      expect(html).toContain('Check price at the store');
      expect(html).toContain('Check Price');
      expect(html).toContain('Simbye');
      expect(html).toContain('https://www.awin1.com/cread.php?');
      expect(html).toContain('clickref=ve_test-product_simbyeawin_card');
      expect(html).not.toContain('No current offer listed');
      expect(html).not.toContain('—');
      expect(html).not.toContain('$0.00');
      expect(html).not.toContain('Check availability');
    }
  });

  it('keeps a priced offer unchanged when another offer is unpriced', () => {
    const html = renderCard(
      product([
        offer({ storeName: 'Simbye (Awin)', network: 'awin', price: 0, url: 'https://www.simbye.example/europe-esim' }),
        offer({ storeName: 'AliExpress', network: 'aliexpress', price: 20, inStock: true }),
      ])
    );
    expect(html).toContain('$20.00');
    expect(html).toContain('Check Price');
    expect(html).toContain('AliExpress');
    expect(html).not.toContain('Check price at the store');
    expect(html).not.toContain('$0.00');
  });

  it('never renders a discount for any originalPrice shape', () => {
    const invalidOriginals = [undefined, Number.NaN, Number.POSITIVE_INFINITY, 0, 10, 20, 15];
    for (const originalPrice of invalidOriginals) {
      const html = renderCard(product([offer({ price: 20, originalPrice })]));
      expect(html).not.toContain('Save ');
      expect(html).not.toContain('line-through');
    }
  });

  it('does not let contradictory promo fields render when no in-stock offer exists', () => {
    const noOfferProduct = {
      ...product([offer({ inStock: false })]),
      customDiscountBadge: 'Save 50%',
      promoCode: 'SAVE50',
    };
    const html = renderCard(noOfferProduct);
    expect(html).not.toContain('Save 50%');
    expect(html).not.toContain('SAVE50');
  });

  it('never renders stored promo/discount/urgency fields when an offer exists', () => {
    const html = renderCard({
      ...product([offer({ price: 20 })]),
      customDiscountBadge: 'Prime Day: Save 22%',
      promoCode: 'ANKER10',
    });
    expect(html).not.toContain('Prime Day');
    expect(html).not.toContain('ANKER10');
    expect(html).not.toContain('Save 22%');
  });

  it('renders Featured rather than Bestseller for the bestseller flag', () => {
    const html = renderCard(product([offer({ price: 20 })], { bestseller: true }));
    expect(html).toContain('Featured');
    expect(html).not.toContain('Bestseller');
  });

  it('renders the checked date below the price when present', () => {
    const html = renderCard(
      product([offer({ storeName: 'Merchant US', price: 20 })], {
        priceCheckedAt: '2026-12-15T12:00:00.000Z',
      })
    );

    expect(html).toContain('· Merchant US · checked 15 Dec 2026');
  });

  it('renders no checked label for legacy products without a date', () => {
    expect(renderCard(product([offer({ price: 20 })]))).not.toContain('checked');
  });
});
