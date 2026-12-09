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
