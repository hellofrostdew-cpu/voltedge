export type ProductCategory =
  | 'power-charging'
  | 'desk-setup'
  | 'audio-edc'
  | 'travel-car';

export const PRODUCT_CATEGORY_IDS: ProductCategory[] = [
  'power-charging',
  'desk-setup',
  'audio-edc',
  'travel-car',
];

export type AffiliateNetwork = 'awin' | 'aliexpress' | 'direct';

export type ReviewStatus = 'draft' | 'needs_review' | 'published';

export const REVIEW_STATUSES: ReviewStatus[] = ['draft', 'needs_review', 'published'];

export interface TechSpec {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface StoreOffer {
  storeName: string;
  network: AffiliateNetwork;
  advertiserId?: string;
  price: number;
  /** Admin-entered optional compare-at price used only for public discount display. */
  compareAtPrice?: number;
  originalPrice?: number;
  url: string;
  inStock: boolean;
  /** Legacy partner badge kept for existing records. */
  badge?: 'official' | 'bestseller' | 'fast-ship';
  /** Legacy stored field; preserved in data but not rendered publicly. */
  dealTag?: string;
  /** Tags derived from this offer's own store; no hardcoded brand tags. */
  tags?: string[];
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  brand?: string;
  category: ProductCategory;
  shortDescription: string;
  /** Long-form overview. Optional — the card only needs the short description. */
  description?: string;
  images: string[];
  specs: TechSpec[];
  offers: StoreOffer[];
  rating: number;
  reviewCount: number;
  featured?: boolean;
  bestseller?: boolean;
  /** Legacy stored field; preserved in data but not rendered publicly. */
  promoCode?: string;
  /** Legacy stored field; preserved in data but not rendered publicly. */
  customDiscountBadge?: string;
  /** YouTube / Vimeo / direct MP4 showcase video. */
  videoUrl?: string;
  /** Public visibility. Missing means visible (legacy records). */
  visible?: boolean;
  /** Editorial readiness. Only `published` products appear on the public site. */
  reviewStatus?: ReviewStatus;
  /** Canonical merchant product URL used to prevent duplicates. */
  sourceUrl?: string;
  /** Last time source data was fetched; ISO-8601. */
  lastFetchedAt?: string;
  /** Last time the price was verified; ISO-8601. Missing on legacy products. */
  priceCheckedAt?: string;
  /** Warnings captured during the last automated fetch. */
  fetchWarnings?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryInfo {
  id: ProductCategory;
  name: string;
  shortName: string;
  description: string;
  iconName: string;
  badgeText: string;
}
