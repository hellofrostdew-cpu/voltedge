import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnnouncementBar } from './AnnouncementBar';
import type { AnnouncementConfig } from '@/types/site-config';
import type { Product, StoreOffer } from '@/types/product';

const config: AnnouncementConfig = {
  visible: true,
  primaryText: 'Primary',
  secondaryText: 'Secondary',
  complianceText: 'Compliance',
  linkLabel: 'Disclosure',
  linkHref: '/legal/affiliate-disclosure',
};

function offer(overrides: Partial<StoreOffer> = {}): StoreOffer {
  return {
    storeName: 'Merchant',
    network: 'direct',
    price: 20,
    url: 'https://merchant.example',
    inStock: true,
    ...overrides,
  };
}

function product(id: string, offers: StoreOffer[]): Product {
  return {
    id,
    slug: id,
    name: `Product ${id}`,
    category: 'desk-setup',
    shortDescription: 'Description',
    images: [],
    specs: [],
    offers,
    rating: 0,
    reviewCount: 0,
  };
}

function render(products: Product[]): string {
  return renderToStaticMarkup(React.createElement(AnnouncementBar, { config, products }));
}

describe('AnnouncementBar in-stock discounts', () => {
  it('filters no-offer and all-out-of-stock products', () => {
    const html = render([
      product('none', []),
      product('out', [offer({ price: 10, inStock: false })]),
      product('in', [offer({ price: 20, inStock: true })]),
    ]);
    expect(html).toContain('Product in');
    expect(html).not.toContain('Product none');
    expect(html).not.toContain('Product out');
  });

  it('renders discount only for in-stock + verified originalPrice > price', () => {
    const html = render([
      product('discount', [offer({ price: 20, originalPrice: 25, inStock: true })]),
      product('outdiscount', [offer({ price: 20, originalPrice: 30, inStock: false })]),
      product('nodiscount', [offer({ price: 20, originalPrice: 20, inStock: true })]),
      product('bad', [offer({ price: 20, originalPrice: Number.NaN, inStock: true })]),
    ]);
    expect(html).toContain('Product discount');
    expect(html).toContain('−20%');
    expect(html).not.toContain('Product outdiscount');
    expect(html).toContain('Product nodiscount');
    expect(html).toContain('Product bad');
    expect(html.match(/−\d+%/g)?.length).toBe(2); // rendered ticker duplicates its list
  });

  it('does not choose a cheaper out-of-stock offer', () => {
    const html = render([
      product('mixed', [
        offer({ price: 1, inStock: false }),
        offer({ price: 30, originalPrice: 60, inStock: true }),
      ]),
    ]);
    expect(html).toContain('−50%'); // calculated from in-stock offer originalPrice=60, not out-of-stock originalPrice
  });

  it('returns null rendering when no products have an in-stock offer', () => {
    expect(render([])).toBe('');
    expect(render([product('out', [offer({ inStock: false })])])).toBe('');
  });
});
