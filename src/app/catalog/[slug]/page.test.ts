import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product, StoreOffer } from '@/types/product';

const mocks = vi.hoisted(() => ({
  getProductBySlug: vi.fn(),
  getProductsByCategory: vi.fn(async () => []),
  getCategoryById: vi.fn(async () => null),
  getGuidesForProduct: vi.fn(async () => []),
}));

vi.mock('@/lib/data/products', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/data/products')>();
  return {
    ...actual,
    getProductBySlug: mocks.getProductBySlug,
    getProductsByCategory: mocks.getProductsByCategory,
  };
});

vi.mock('@/lib/data/categories', () => ({ getCategoryById: mocks.getCategoryById }));
vi.mock('@/lib/guides', () => ({ getGuidesForProduct: mocks.getGuidesForProduct }));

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

function makeProduct(offers: StoreOffer[], overrides: Partial<Product> = {}): Product {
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

async function renderPage(): Promise<string> {
  const { default: ProductDetailPage } = await import('./page');
  const element = await ProductDetailPage({ params: Promise.resolve({ slug: 'test-product' }) });
  return renderToStaticMarkup(element);
}

async function metadataTitle(): Promise<string> {
  const { generateMetadata } = await import('./page');
  const metadata = await generateMetadata({ params: Promise.resolve({ slug: 'test-product' }) });
  return typeof metadata.title === 'string' ? metadata.title : String(metadata.title);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getProductsByCategory.mockResolvedValue([]);
  mocks.getCategoryById.mockResolvedValue(null);
  mocks.getGuidesForProduct.mockResolvedValue([]);
});

describe('ProductDetail accurate in-stock rendering + metadata', () => {
  it('renders accurate price + discount + originalPrice for in-stock discount', async () => {
    mocks.getProductBySlug.mockResolvedValue(makeProduct([offer({ price: 20, originalPrice: 25 })]));
    const html = await renderPage();
    expect(html).toContain('$20.00');
    expect(html).toContain('$25.00');
    expect(html).toContain('Save 20%');
    expect(html).toContain('Buy at Merchant');
    expect(html).not.toContain('No currently listed in-stock offer');
  });

  it('renders currently valid in-stock + positive + undiscounted output', async () => {
    mocks.getProductBySlug.mockResolvedValue(makeProduct([offer({ price: 20 })]));
    const html = await renderPage();
    expect(html).toContain('$20.00');
    expect(html).not.toContain('Save ');
    expect(html).not.toContain('No currently listed in-stock offer');
  });

  it('renders safe no-in-stock + all-out-of-stock + no-offer states', async () => {
    for (const offers of [
      [],
      [offer({ price: 10, originalPrice: 20, inStock: false })],
      [offer({ price: Number.NaN, inStock: true })],
      [offer({ price: 0, inStock: true })],
    ]) {
      mocks.getProductBySlug.mockResolvedValue(makeProduct(offers));
      const html = await renderPage();
      expect(html).toContain('No currently listed in-stock offer');
      expect(html).toContain('Check availability');
      expect(html).not.toContain('Save ');
      expect(html).not.toContain('$0.00');
      expect(html).not.toContain('Buy at ');
      expect(html).not.toContain('https://www.awin1.com/');
    }
  });

  it('does not render discount when originalPrice is invalid + lower + equal + not in-stock', async () => {
    const invalidOriginals = [undefined, Number.NaN, Number.POSITIVE_INFINITY, 0, 10, 20, 15];
    for (const originalPrice of invalidOriginals) {
      mocks.getProductBySlug.mockResolvedValue(makeProduct([offer({ price: 20, originalPrice })]));
      expect(await renderPage()).not.toContain('Save ');
    }
  });

  it('generates SEO title with price for lowest in-stock offer', async () => {
    mocks.getProductBySlug.mockResolvedValue(
      makeProduct([
        offer({ price: 10, inStock: false }),
        offer({ price: 30, inStock: true }),
        offer({ price: 20, inStock: true }),
      ])
    );
    expect(await metadataTitle()).toBe('Test Product — Specs & Best Deal ($20.00)');
  });

  it('generates availability SEO title without price when no in-stock offer exists', async () => {
    mocks.getProductBySlug.mockResolvedValue(makeProduct([offer({ price: 10, inStock: false })]));
    expect(await metadataTitle()).toBe('Test Product — Specs & Availability');
  });

  it('renders the checked date below the price when present', async () => {
    mocks.getProductBySlug.mockResolvedValue(
      makeProduct([offer({ storeName: 'Merchant US', price: 20 })], {
        priceCheckedAt: '2026-12-15T12:00:00.000Z',
      })
    );
    const html = await renderPage();
    expect(html).toContain('· Merchant US · checked 15 Dec 2026');
  });

  it('renders no checked label for legacy products without a date', async () => {
    mocks.getProductBySlug.mockResolvedValue(makeProduct([offer({ price: 20 })]));
    expect(await renderPage()).not.toContain('checked');
  });
});
