import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Product } from '@/types/product';
import { productSchema } from './schemas';
import { productToRow, rowToProduct, type ProductRow } from './products';

function product(rating: number): Product {
  return {
    id: 'prod-rating',
    slug: 'rating-test-product',
    name: 'Rating Test Product',
    category: 'desk-setup',
    shortDescription: 'A test product.',
    images: ['https://cdn.example.com/product.jpg'],
    specs: [],
    offers: [
      {
        storeName: 'Merchant US',
        network: 'direct',
        price: 20,
        url: 'https://merchant.example/product',
        inStock: true,
      },
    ],
    rating,
    reviewCount: 12,
  };
}

function reload(row: ReturnType<typeof productToRow>, databaseRating: number | string) {
  return rowToProduct({ ...row, rating: databaseRating } as unknown as ProductRow);
}

describe('product rating storage round-trip', () => {
  it('keeps a saved 4.73 after save and reload', () => {
    const saved = productSchema.parse(product(4.73)) as Product;
    const row = productToRow(saved);

    expect(row.rating).toBe(4.73);
    expect(reload(row, row.rating as number).rating).toBe(4.73);
    expect(reload(row, '4.73').rating).toBe(4.73);
  });

  it('keeps existing one-decimal ratings 4.7 and 4.8 unchanged', () => {
    for (const rating of [4.7, 4.8]) {
      const saved = productSchema.parse(product(rating)) as Product;
      const row = productToRow(saved);

      expect(row.rating).toBe(rating);
      expect(reload(row, row.rating as number).rating).toBe(rating);
      expect(reload(row, rating.toFixed(2)).rating).toBe(rating);
    }
  });
});

describe('rating database precision', () => {
  it('stores ratings with two decimal places in fresh installs and existing databases', () => {
    const schemaSql = readFileSync('supabase/schema.sql', 'utf8');
    const migrationSql = readFileSync(
      'supabase/migrations/20261231_rating_two_decimals.sql',
      'utf8'
    );

    expect(schemaSql).toMatch(/rating\s+numeric\(3,2\)/);
    expect(migrationSql).toMatch(/alter column rating type numeric\(3,2\)/i);
  });
});
