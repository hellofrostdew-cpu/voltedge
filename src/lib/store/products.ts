import { cache } from 'react';
import { Product, ProductCategory } from '@/types/product';
import {
  TABLES,
  deleteRows,
  isSupabaseConfigured,
  selectRows,
  upsertRows,
  type Row,
} from './db';
import { formatZodError, productSchema } from './schemas';
import { StoreError } from './errors';

/**
 * Product store backed by the `products` table.
 *
 * `images`, `specs` and `offers` stay JSONB because the admin CMS edits whole
 * product documents; everything else is a normal column.
 */

interface ProductRow {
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

function rowToProduct(row: ProductRow): Product {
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
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

function productToRow(product: Product): Row {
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
    created_at: product.createdAt ?? now,
    updated_at: product.updatedAt ?? now,
  };
}

/** Reads every product. Rows that no longer validate are skipped, not fatal. */
export const readProducts = cache(async function readProducts(): Promise<Product[]> {
  if (!isSupabaseConfigured()) return defaultProducts();

  const rows = await selectRows<ProductRow>(TABLES.products, {
    order: 'created_at.desc.nullslast,id.asc',
  });

  const products: Product[] = [];
  for (const row of rows) {
    const parsed = productSchema.safeParse(rowToProduct(row));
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

async function persist(product: Product): Promise<void> {
  const parsed = productSchema.parse(product);
  await upsertRows(TABLES.products, [productToRow(parsed as Product)], 'id');
}

export async function publicProducts(): Promise<Product[]> {
  const products = await readProducts();
  return products.filter((product) => product.visible !== false);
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

export async function createProduct(input: Record<string, unknown>): Promise<Product> {
  const now = new Date().toISOString();
  const candidate = {
    ...input,
    id: typeof input.id === 'string' && input.id ? input.id : `prod-${crypto.randomUUID()}`,
    createdAt: now,
    updatedAt: now,
  };

  const parsed = productSchema.safeParse(candidate);
  if (!parsed.success) throw new StoreError(formatZodError(parsed.error));

  const products = await readProducts();
  assertSlugAvailable(products, parsed.data.slug);
  await persist(parsed.data as Product);
  return parsed.data as Product;
}

export async function updateProduct(
  id: string,
  input: Record<string, unknown>
): Promise<Product> {
  const products = await readProducts();
  const existing = products.find((p) => p.id === id);
  if (!existing) throw new StoreError('Product not found.', 404);

  const parsed = productSchema.safeParse({
    ...existing,
    ...input,
    id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  });
  if (!parsed.success) throw new StoreError(formatZodError(parsed.error));

  assertSlugAvailable(products, parsed.data.slug, id);
  await persist(parsed.data as Product);
  return parsed.data as Product;
}

export async function deleteProduct(id: string): Promise<void> {
  const products = await readProducts();
  if (!products.some((p) => p.id === id)) {
    throw new StoreError('Product not found.', 404);
  }
  await deleteRows(TABLES.products, { id: `eq.${id}` });
}
