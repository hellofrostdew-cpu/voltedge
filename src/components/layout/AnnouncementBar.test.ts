import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnnouncementBar } from './AnnouncementBar';
import type { AnnouncementConfig } from '@/types/site-config';
import type { Product, StoreOffer } from '@/types/product';

const config: AnnouncementConfig = {
  visible: true,
  badgeLabel: 'Curated',
  affiliateLabel: 'Awin Affiliate',
  linkLabel: 'Affiliate Disclosure',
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

function render(products: Product[], cfg: AnnouncementConfig = config): string {
  return renderToStaticMarkup(React.createElement(AnnouncementBar, { config: cfg, products }));
}

describe('AnnouncementBar curated ticker', () => {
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

  it('renders approved labels and code-protected disclosure destination', () => {
    const html = render([product('in', [offer()])]);
    expect(html).toContain('Curated');
    expect(html).toContain('Awin Affiliate');
    expect(html).toContain('Affiliate Disclosure');
    expect(html).toContain('href="/legal/affiliate-disclosure"');
    expect(html).not.toContain('primaryText');
    expect(html).not.toContain('Verified');
  });

  it('never renders savings, discounts, promo codes or deal tags from stored data', () => {
    const html = render([
      {
        ...product('discount', [
          offer({ price: 20, originalPrice: 25, inStock: true, dealTag: '⚡ Flash Deal' }),
        ]),
        promoCode: 'SAVE20',
        customDiscountBadge: 'Flash Sale: Extra 20% Off',
      },
    ]);
    expect(html).not.toContain('−20%');
    expect(html).not.toContain('Flash Deal');
    expect(html).not.toContain('SAVE20');
    expect(html).not.toContain('Flash Sale');
    expect(html).toContain('Product discount');
  });

  it('uses the in-stock offer to decide whether a product appears', () => {
    const html = render([
      product('mixed', [
        offer({ price: 1, inStock: false }),
        offer({ price: 30, originalPrice: 60, inStock: true }),
      ]),
    ]);
    expect(html).toContain('Product mixed');
    expect(html).not.toContain('−50%');
  });

  it('returns null rendering when hidden or no products have an in-stock offer', () => {
    expect(render([])).toBe('');
    expect(render([product('out', [offer({ inStock: false })])])).toBe('');
    expect(render([product('in', [offer()])], { ...config, visible: false })).toBe('');
  });
});
