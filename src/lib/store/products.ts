import { cache } from 'react';
import { Product, ProductCategory, ReviewStatus } from '@/types/product';
import {
  TABLES,
  deleteRows,
  isSupabaseConfigured,
  selectRows,
  upsertRows,
  type Row,
} from './db';
import { formatZodError, productDraftSchema, productSchema } from './schemas';
import { StoreError } from './errors';
import { canonicalSourceUrl } from '@/lib/source-url';
import { hasProductPriceChanged } from '@/lib/products/utils';

/**
 * Product store backed by the `products` table.
 *
 * `images`, `specs` and `offers` stay JSONB because the admin CMS edits whole
 * product documents; everything else is a normal column.
 */

export interface ProductRow {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  category: string;
  short_description: string | null;
  description: string | null;
  images: unknown;
  specs: unknown;
  offers: unknown;
  rating: number | string | null;
  review_count: number | string | null;
  featured: boolean | null;
  bestseller: boolean | null;
  promo_code: string | null;
  custom_discount_badge: string | null;
  video_url: string | null;
  visible: boolean | null;
  review_status: string | null;
  source_url: string | null;
  last_fetched_at: string | null;
  price_checked_at: string | null;
  fetch_warnings: unknown;
  created_at: string | null;
  updated_at: string | null;
}

let warnedUnconfigured = false;

/**
 * Local dev without Supabase still renders the compiled-in catalogue so the UI
 * is workable offline. In production we never serve those fabricated prices,
 * ratings or offers: an unconfigured store is an empty catalogue.
 *
 * The default catalogue is imported dynamically so it never ships inside the
 * production server bundle.
 */
async function defaultProducts(): Promise<Product[]> {
  if (process.env.NODE_ENV === 'production') {
    if (!warnedUnconfigured) {
      warnedUnconfigured = true;
      console.error(
        '[store] Supabase is not configured; refusing to serve the compiled-in catalogue in production.'
      );
    }
    return [];
  }

  if (!warnedUnconfigured) {
    warnedUnconfigured = true;
    console.warn(
      '[store] Supabase is not configured; serving the compiled-in default products (development only).'
    );
  }
  const { DEFAULT_PRODUCTS } = await import('./defaults');
  return DEFAULT_PRODUCTS.map((product) => ({ ...product }));
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function rowToProduct(row: ProductRow): Product {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand || undefined,
    category: row.category as ProductCategory,
    shortDescription: row.short_description ?? '',
    description: row.description || undefined,
    images: asArray<string>(row.images),
    specs: asArray<Product['specs'][number]>(row.specs),
    offers: asArray<Product['offers'][number]>(row.offers),
    rating: Number(row.rating ?? 0),
    reviewCount: Number(row.review_count ?? 0),
    featured: row.featured ?? false,
    bestseller: row.bestseller ?? false,
    promoCode: row.promo_code || undefined,
    customDiscountBadge: row.custom_discount_badge || undefined,
    videoUrl: row.video_url || undefined,
    visible: row.visible ?? true,
    reviewStatus: normaliseReviewStatus(row.review_status),
    sourceUrl: row.source_url || undefined,
    lastFetchedAt: row.last_fetched_at ?? undefined,
    priceCheckedAt: row.price_checked_at ?? undefined,
    fetchWarnings: asArray<string>(row.fetch_warnings).filter((item) => typeof item === 'string'),
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

export function productToRow(product: Product): Row {
  const now = new Date().toISOString();
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    brand: product.brand ?? '',
    category: product.category,
    short_description: product.shortDescription,
    description: product.description ?? '',
    images: product.images,
    specs: product.specs,
    offers: product.offers,
    rating: product.rating,
    review_count: product.reviewCount,
    featured: product.featured ?? false,
    bestseller: product.bestseller ?? false,
    promo_code: product.promoCode ?? null,
    custom_discount_badge: product.customDiscountBadge ?? null,
    video_url: product.videoUrl ?? null,
    visible: product.visible !== false,
    review_status: product.reviewStatus ?? 'published',
    source_url: canonicalSourceUrl(product.sourceUrl) ?? null,
    last_fetched_at: product.lastFetchedAt ?? null,
    price_checked_at: product.priceCheckedAt ?? null,
    fetch_warnings: product.fetchWarnings ?? [],
    created_at: product.createdAt ?? now,
    updated_at: product.updatedAt ?? now,
  };
}

/** Reads every product, including incomplete drafts. Invalid rows are skipped. */
export const readProducts = cache(async function readProducts(): Promise<Product[]> {
  if (!isSupabaseConfigured()) return defaultProducts();

  const rows = await selectRows<ProductRow>(TABLES.products, {
    order: 'created_at.desc.nullslast,id.asc',
  });

  const products: Product[] = [];
  for (const row of rows) {
    const parsed = productDraftSchema.safeParse(rowToProduct(row));
    if (!parsed.success) {
      console.warn(
        `[store] skipping invalid product row "${row.id}": ${formatZodError(parsed.error)}`
      );
      continue;
    }
    products.push(parsed.data as Product);
  }
  return products;
});

function normaliseReviewStatus(value: string | null | undefined): ReviewStatus {
  return value === 'draft' || value === 'needs_review' || value === 'published'
    ? value
    : 'published';
}

function reviewStatusOf(product: Product): ReviewStatus {
  return product.reviewStatus ?? 'published';
}

function parseProduct(reviewStatus: unknown, candidate: object): Product {
  const schema = reviewStatus === 'published' ? productSchema : productDraftSchema;
  const parsed = schema.safeParse(Object.assign({}, candidate, { reviewStatus }));
  if (!parsed.success) throw new StoreError(formatZodError(parsed.error));
  return parsed.data as Product;
}

async function persist(product: Product): Promise<void> {
  const parsed = parseProduct(reviewStatusOf(product), product);
  await upsertRows(TABLES.products, [productToRow(parsed)], 'id');
}

export async function publicProducts(): Promise<Product[]> {
  const products = await readProducts();
  return products.filter(
    (product) =>
      product.visible !== false &&
      reviewStatusOf(product) === 'published' &&
      productSchema.safeParse(product).success
  );
}

export async function findProductBySlug(slug: string): Promise<Product | undefined> {
  const products = await publicProducts();
  return products.find((product) => product.slug === slug);
}

export async function findProductById(id: string): Promise<Product | undefined> {
  const products = await readProducts();
  return products.find((product) => product.id === id);
}

function assertSlugAvailable(products: Product[], slug: string, ignoreId?: string): void {
  const clash = products.find((p) => p.slug === slug && p.id !== ignoreId);
  if (clash) {
    throw new StoreError(`Slug "${slug}" is already used by "${clash.name}".`, 409);
  }
}

function assertSourceUrlAvailable(
  products: Product[],
  sourceUrl: string | undefined,
  ignoreId?: string
): void {
  if (!sourceUrl) return;
  const clash = products.find(
    (p) => p.sourceUrl && canonicalSourceUrl(p.sourceUrl) === sourceUrl && p.id !== ignoreId
  );
  if (clash) {
    throw new StoreError(
      `Source URL is already used by "${clash.name}" (${clash.slug}).`,
      409
    );
  }
}

function canonicalSourceOrThrow(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') throw new StoreError('Source URL must be a string.');
  const canonical = canonicalSourceUrl(value);
  if (!canonical) throw new StoreError('Source URL must be a valid http(s) URL.');
  return canonical;
}

export async function createProduct(input: Record<string, unknown>): Promise<Product> {
  const now = new Date().toISOString();
  const sourceUrl = canonicalSourceOrThrow(input.sourceUrl);
  const reviewStatus = input.reviewStatus ?? 'published';
  const candidate: Record<string, unknown> = {
    ...input,
    id: typeof input.id === 'string' && input.id ? input.id : `prod-${crypto.randomUUID()}`,
    createdAt: now,
    updatedAt: now,
  };
  if (typeof candidate.priceCheckedAt !== 'string' || !candidate.priceCheckedAt.trim()) {
    candidate.priceCheckedAt = now;
  }
  if (sourceUrl) candidate.sourceUrl = sourceUrl;
  else delete candidate.sourceUrl;

  const parsed = parseProduct(reviewStatus, candidate);
  const products = await readProducts();
  assertSlugAvailable(products, parsed.slug);
  assertSourceUrlAvailable(products, parsed.sourceUrl);
  await persist(parsed);
  return parsed;
}

export async function updateProduct(
  id: string,
  input: Record<string, unknown>
): Promise<Product> {
  const products = await readProducts();
  const existing = products.find((p) => p.id === id);
  if (!existing) throw new StoreError('Product not found.', 404);

  const mergedInput: Record<string, unknown> = { ...input };
  if (mergedInput.sourceUrl === undefined || mergedInput.sourceUrl === null || mergedInput.sourceUrl === '') {
    delete mergedInput.sourceUrl;
  } else {
    mergedInput.sourceUrl = canonicalSourceOrThrow(mergedInput.sourceUrl);
  }

  const reviewStatus = mergedInput.reviewStatus ?? reviewStatusOf(existing);
  const now = new Date().toISOString();
  const candidate: Record<string, unknown> = {
    ...existing,
    ...mergedInput,
    id,
    createdAt: existing.createdAt,
    updatedAt: now,
  };

  if (typeof mergedInput.priceCheckedAt !== 'string' || !mergedInput.priceCheckedAt.trim()) {
    const nextOffers = Array.isArray(mergedInput.offers)
      ? (mergedInput.offers as Product['offers'])
      : existing.offers;
    candidate.priceCheckedAt = hasProductPriceChanged(existing, nextOffers)
      ? now
      : existing.priceCheckedAt;
  }

  const parsed = parseProduct(reviewStatus, candidate);

  assertSlugAvailable(products, parsed.slug, id);
  assertSourceUrlAvailable(products, parsed.sourceUrl, id);
  await persist(parsed);
  return parsed;
}

function isFilled(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function mergeNonEmpty(existing: Product, incoming: Record<string, unknown>, force: boolean): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...existing };

  for (const [key, value] of Object.entries(incoming)) {
    if (value === undefined) continue;
    if (key === 'id' || key === 'createdAt' || key === 'updatedAt') continue;

    const alwaysUpdate = key === 'sourceUrl' || key === 'lastFetchedAt' || key === 'fetchWarnings';
    if (alwaysUpdate && value !== undefined) {
      if (key === 'fetchWarnings' || isFilled(value)) merged[key] = value;
      else if (key === 'sourceUrl') merged[key] = value;
      else if (key === 'lastFetchedAt') merged[key] = value;
      continue;
    }

    if (force) {
      // Even in force mode, an empty scraped value never clears user-entered data.
      if (isFilled(value)) merged[key] = value;
      continue;
    }

    if (!isFilled(merged[key]) && isFilled(value)) merged[key] = value;
  }

  return merged;
}

export interface SourceUpsertOptions {
  /** Match an existing product by id even when source_url was previously null. */
  existingId?: string;
  /** Replace non-empty fields only when incoming values are non-empty. */
  force?: boolean;
}

export interface SourceUpsertResult {
  action: 'created' | 'updated';
  id: string;
  product: Product;
}

/**
 * Creates or updates one product by canonical `source_url`. Non-empty existing
 * values are preserved unless `force` is set; incoming empty values never clear.
 */
export async function upsertBySourceUrl(
  rawSourceUrl: string,
  input: Record<string, unknown>,
  options: SourceUpsertOptions = {}
): Promise<SourceUpsertResult> {
  const sourceUrl = canonicalSourceOrThrow(rawSourceUrl);
  if (!sourceUrl) throw new StoreError('A canonical merchant source URL is required.');

  const products = await readProducts();
  const existing =
    (options.existingId ? products.find((p) => p.id === options.existingId) : undefined) ??
    products.find((p) => p.sourceUrl && canonicalSourceUrl(p.sourceUrl) === sourceUrl);

  const incoming: Record<string, unknown> = { ...input, sourceUrl };

  if (!existing) {
    const product = await createProduct({
      reviewStatus: 'needs_review',
      ...incoming,
      sourceUrl,
    });
    return { action: 'created', id: product.id, product };
  }

  const merged = mergeNonEmpty(existing, incoming, Boolean(options.force));
  const product = await updateProduct(existing.id, merged);
  return { action: 'updated', id: existing.id, product };
}

export async function deleteProduct(id: string): Promise<void> {
  const products = await readProducts();
  if (!products.some((p) => p.id === id)) {
    throw new StoreError('Product not found.', 404);
  }
  await deleteRows(TABLES.products, { id: `eq.${id}` });
}
