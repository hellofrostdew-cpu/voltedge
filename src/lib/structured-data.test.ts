import { describe, expect, it } from 'vitest';
import {
  buildArticleSchema,
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  buildProductSchema,
  buildWebsiteSchema,
} from './structured-data';
import type { Product } from '@/types/product';
import type { Guide } from '@/types/guide';

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    slug: 'test-product',
    name: 'Test Product',
    brand: 'TestBrand',
    category: 'power-charging',
    shortDescription: 'A test product.',
    images: ['/images/a.jpg'],
    specs: [{ label: 'Power', value: '160W' }],
    offers: [
      {
        storeName: 'Store A',
        network: 'direct',
        price: 49.99,
        url: 'https://store.example.com/p',
        inStock: true,
      },
    ],
    rating: 4.5,
    reviewCount: 12,
    ...overrides,
  };
}

describe('buildProductSchema', () => {
  it('emits a Product with offers, rating and specs', () => {
    const schema = buildProductSchema(product());
    expect(schema['@type']).toBe('Product');
    expect(schema.name).toBe('Test Product');
    expect(schema.brand).toEqual({ '@type': 'Brand', name: 'TestBrand' });
    expect((schema.offers as unknown[]).length).toBe(1);
    expect(schema.aggregateRating).toMatchObject({
      '@type': 'AggregateRating',
      ratingValue: 4.5,
      reviewCount: 12,
    });
    expect((schema.additionalProperty as unknown[]).length).toBe(1);
  });

  it('omits aggregateRating when there are no reviews', () => {
    const schema = buildProductSchema(product({ rating: 0, reviewCount: 0 }));
    expect(schema.aggregateRating).toBeUndefined();
  });

  it('produces absolute image URLs', () => {
    const schema = buildProductSchema(product());
    expect((schema.image as string[])[0]).toMatch(/^https:\/\//);
  });
});

describe('buildArticleSchema', () => {
  it('maps guide frontmatter to an Article', () => {
    const guide: Guide = {
      slug: 'guide-one',
      content: '',
      headings: [],
      frontmatter: {
        title: 'Guide One',
        excerpt: 'Excerpt',
        publishedAt: '2026-01-15',
        updatedAt: '2026-02-20',
        author: 'Marcus',
        authorRole: 'Engineer',
        category: 'power-charging',
        coverImage: 'https://images.example.com/cover.jpg',
        readingTime: '5 min read',
        featuredProducts: [],
      },
    };
    const schema = buildArticleSchema(guide);
    expect(schema['@type']).toBe('Article');
    expect(schema.datePublished).toBe('2026-01-15');
    expect(schema.dateModified).toBe('2026-02-20');
    expect(schema.author).toEqual({ '@type': 'Person', name: 'Marcus' });
  });
});

describe('buildBreadcrumbSchema', () => {
  it('numbers items and omits the item URL on the current page', () => {
    const schema = buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: 'Current' },
    ]);
    const items = schema.itemListElement as Array<Record<string, unknown>>;
    expect(items[0]).toMatchObject({ position: 1, name: 'Home' });
    expect(items[0].item).toMatch(/^https:\/\//);
    expect(items[1]).toEqual({ '@type': 'ListItem', position: 2, name: 'Current' });
  });
});

describe('site-level schemas', () => {
  it('exposes Organization and WebSite search action', () => {
    expect(buildOrganizationSchema()['@type']).toBe('Organization');
    const website = buildWebsiteSchema();
    expect(website['@type']).toBe('WebSite');
    expect((website.potentialAction as Record<string, unknown>).target).toContain(
      '/catalog?q={search_term_string}'
    );
  });
});


describe('accurate offer schema consistency', () => {
  it('matches in-stock + out-of-stock schema to actual offers without dropping OutOfStock', () => {
    const schema = buildProductSchema(
      product({
        offers: [
          { storeName: 'Out', network: 'direct', price: 10, url: 'https://out.example', inStock: false },
          { storeName: 'In', network: 'direct', price: 20, url: 'https://in.example', inStock: true },
        ],
      })
    );
    const offers = schema.offers as Array<Record<string, unknown>>;

    expect(offers).toHaveLength(2);
    expect(offers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          availability: 'https://schema.org/OutOfStock',
          price: 10,
          priceCurrency: 'USD',
          seller: { '@type': 'Organization', name: 'Out' },
        }),
        expect.objectContaining({
          availability: 'https://schema.org/InStock',
          price: 20,
          priceCurrency: 'USD',
          seller: { '@type': 'Organization', name: 'In' },
        }),
      ])
    );
  });

  it('emits OutOfStock schema for all out-of-stock offers rather than inventing InStock', () => {
    const schema = buildProductSchema(
      product({
        offers: [
          { storeName: 'Out A', network: 'direct', price: 10, url: 'https://a.example', inStock: false },
          { storeName: 'Out B', network: 'direct', price: 20, url: 'https://b.example', inStock: false },
        ],
      })
    );
    const offers = schema.offers as Array<Record<string, unknown>>;
    expect(offers.every((entry) => entry.availability === 'https://schema.org/OutOfStock')).toBe(true);
    expect(offers.some((entry) => entry.availability === 'https://schema.org/InStock')).toBe(false);
  });

  it('matches rendered + schema price + availability for cheapest in-stock selection', async () => {
    const { getLowestInStockOffer } = await import('./pricing');
    const productValue = product({
      offers: [
        { storeName: 'Out', network: 'direct', price: 10, url: 'https://out.example', inStock: false },
        { storeName: 'In', network: 'direct', price: 20, url: 'https://in.example', inStock: true },
      ],
    });
    const bestOffer = getLowestInStockOffer(productValue);
    const schema = buildProductSchema(productValue);
    const schemaOffers = schema.offers as Array<Record<string, unknown>>;

    expect(bestOffer?.price).toBe(20);
    expect(schemaOffers.some((entry) => entry.price === bestOffer?.price && entry.availability === 'https://schema.org/InStock')).toBe(
      true
    );
    expect(schemaOffers.some((entry) => entry.price === 10 && entry.availability === 'https://schema.org/OutOfStock')).toBe(true);
  });

  it('does not invent commercial fields or discount fields', () => {
    const schema = buildProductSchema(product());
    const offers = schema.offers as Array<Record<string, unknown>>;
    expect(offers[0]).not.toHaveProperty('priceValidUntil');
    expect(offers[0]).not.toHaveProperty('originalPrice');
    expect(offers[0]).not.toHaveProperty('compareAtPrice');
    expect(offers[0]).not.toHaveProperty('shippingDetails');
    expect(offers[0]).not.toHaveProperty('hasMerchantReturnPolicy');
  });

  it('keeps compare-at prices out of JSON-LD and emits only the listed price', () => {
    const schema = buildProductSchema(
      product({
        offers: [
          {
            storeName: 'Store A',
            network: 'direct',
            price: 119.99,
            compareAtPrice: 149.99,
            url: 'https://store.example.com/p',
            inStock: true,
          },
        ],
      })
    );
    const offers = schema.offers as Array<Record<string, unknown>>;
    expect(offers[0].price).toBe(119.99);
    expect(offers[0]).not.toHaveProperty('compareAtPrice');
    expect(JSON.stringify(schema)).not.toContain('149.99');
  });
});


describe('malformed offer schema safety', () => {
  it('does not emit invalid prices or in-stock zero-price offers, but retains OutOfStock listed offers', () => {
    const schema = buildProductSchema(
      product({
        offers: [
          { storeName: 'Bad NaN in', network: 'direct', price: Number.NaN, url: 'https://a.example', inStock: true },
          { storeName: 'Bad zero in', network: 'direct', price: 0, url: 'https://b.example', inStock: true },
          { storeName: 'Bad negative in', network: 'direct', price: -1, url: 'https://c.example', inStock: true },
          { storeName: 'Bad NaN out', network: 'direct', price: Number.NaN, url: 'https://d.example', inStock: false },
          { storeName: 'Out zero', network: 'direct', price: 0, url: 'https://e.example', inStock: false },
          { storeName: 'Out listed', network: 'direct', price: 10, url: 'https://f.example', inStock: false },
        ],
      })
    );
    const offers = schema.offers as Array<Record<string, unknown>>;
    expect(offers).toHaveLength(2);
    expect(offers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ price: 0, availability: 'https://schema.org/OutOfStock' }),
        expect.objectContaining({ price: 10, availability: 'https://schema.org/OutOfStock' }),
      ])
    );
    expect(offers.some((entry) => entry.availability === 'https://schema.org/InStock')).toBe(false);
    expect(JSON.stringify(schema)).not.toContain('null');
  });
});
