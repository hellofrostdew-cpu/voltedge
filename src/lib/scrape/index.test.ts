import { beforeEach, describe, expect, it, vi } from 'vitest';
import { scrapeProduct } from './index';
import { fetchProductHtml } from './guard';
import { fetchShopifyProduct } from './shopify';

vi.mock('./shopify', () => ({ fetchShopifyProduct: vi.fn(async () => null) }));

vi.mock('./guard', async (importOriginal) => {
  const original = await importOriginal<typeof import('./guard')>();
  return { ...original, fetchProductHtml: vi.fn() };
});

beforeEach(() => {
  vi.mocked(fetchShopifyProduct).mockResolvedValue(null);
  vi.mocked(fetchProductHtml).mockResolvedValue({
    html: '<html><body><h1>Only a product title</h1></body></html>',
    body: '',
    finalUrl: 'https://example.com/products/only-title',
    status: 200,
    truncated: false,
  });
});

describe('scrapeProduct tolerant acceptance', () => {
  it('returns an incomplete product instead of rejecting it', async () => {
    const result = await scrapeProduct('https://example.com/products/only-title');

    expect(result.title).toBe('Only a product title');
    expect(result.price).toBeNull();
    expect(result.images).toEqual([]);
    expect(result.description).toBeNull();
    expect(result.status).toBe('ok');
    expect(result.reviewStatus).toBe('needs_review');
    expect(result.quality).toBe('needs_review');
    expect(result.missingFields).toContain('price');
    expect(result.missingFields).toContain('images');
    expect(result.sourceUrl).toBe('https://example.com/products/only-title');
    expect(result.lastFetchedAt).toBeTruthy();
    expect(result.extractionTrace.length).toBeGreaterThan(0);
  });

  it('rejects only when no product signal can be read', async () => {
    vi.mocked(fetchProductHtml).mockResolvedValue({
      html: '<html><body><p>Short.</p></body></html>',
      body: '',
      finalUrl: 'https://example.com/empty-no-product-signal',
      status: 200,
      truncated: false,
    });

    await expect(scrapeProduct('https://example.com/empty-no-product-signal')).rejects.toMatchObject({
      code: 'no_data',
    });
  });
});
