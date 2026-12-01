import type { AffiliateNetwork, ProductCategory } from '@/types/product';

export type ScrapeSource = 'aliexpress' | 'ugreen' | 'anker' | 'awin' | 'generic';

export interface ScrapedSpec {
  label: string;
  value: string;
}

/** Store/affiliate details derived from the URL. */
export interface ScrapedOffer {
  storeName: string;
  network: AffiliateNetwork;
  advertiserId?: string;
  /** Merchant destination URL — never an Awin wrapper (the site wraps it later). */
  url: string;
  inStock: true;
  /** Tags from this offer's own store only (e.g. ["aliexpress"]). */
  tags?: string[];
}

/**
 * Normalised result of scraping a product page. Every field is nullable on
 * purpose: stores block bots, hide prices behind JS, or simply omit metadata,
 * and the form must be able to fill only what is real. Ratings and review
 * counts are never invented.
 */
export interface ScrapeResult {
  url: string;
  resolvedUrl: string;
  source: ScrapeSource;
  /** Blocked pages return no partial price/gallery data. */
  status: 'ok' | 'blocked';
  title: string | null;
  brand: string | null;
  category: ProductCategory | null;
  price: number | null;
  originalPrice: number | null;
  discount: number | null;
  rating: number | null;
  reviewCount: number | null;
  /** Items sold, when verified on the page; not fabricated. */
  soldCount: number | null;
  description: string | null;
  shortDescription: string | null;
  images: string[];
  videoUrl: string | null;
  /** Seller video reference only; never auto-fill or re-host. */
  sourceVideoUrl: string | null;
  specs: ScrapedSpec[];
  offer: ScrapedOffer;
  warnings: string[];
  /** True when at least one important field could not be read. */
  partial: boolean;
}
