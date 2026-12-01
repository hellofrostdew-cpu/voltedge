import { Product } from '@/types/product';
import { DEFAULT_PRODUCTS } from './defaults';
import { readJson, writeJson } from './db';
import { formatZodError, productSchema, productsFileSchema } from './schemas';
import { StoreError } from './errors';

const FILE = 'products.json';

/** Reads every product from disk, falling back to the compiled-in seed. */
export function readProducts(): Product[] {
  const { data } = readJson(FILE);
  if (data === null) return DEFAULT_PRODUCTS.map((p) => ({ ...p }));

  const parsed = productsFileSchema.safeParse(data);
  if (!parsed.success) {
    console.warn(
      `[store] ${FILE} failed validation, serving built-in defaults: ${formatZodError(parsed.error)}`
    );
    return DEFAULT_PRODUCTS.map((p) => ({ ...p }));
  }
  return parsed.data as Product[];
}

function persist(products: Product[]): Product[] {
  const parsed = productsFileSchema.parse(products);
  writeJson(FILE, parsed);
  return parsed as Product[];
}

export function publicProducts(): Product[] {
  return readProducts().filter((product) => product.visible !== false);
}

export function findProductBySlug(slug: string): Product | undefined {
  return publicProducts().find((product) => product.slug === slug);
}

export function findProductById(id: string): Product | undefined {
  return readProducts().find((product) => product.id === id);
}

function assertSlugAvailable(products: Product[], slug: string, ignoreId?: string): void {
  const clash = products.find((p) => p.slug === slug && p.id !== ignoreId);
  if (clash) {
    throw new StoreError(`Slug "${slug}" is already used by "${clash.name}".`, 409);
  }
}

export function createProduct(input: Record<string, unknown>): Product {
  const now = new Date().toISOString();
  const candidate = {
    ...input,
    id: typeof input.id === 'string' && input.id ? input.id : `prod-${crypto.randomUUID()}`,
    createdAt: now,
    updatedAt: now,
  };

  const parsed = productSchema.safeParse(candidate);
  if (!parsed.success) throw new StoreError(formatZodError(parsed.error));

  const products = readProducts();
  assertSlugAvailable(products, parsed.data.slug);
  persist([parsed.data as Product, ...products]);
  return parsed.data as Product;
}

export function updateProduct(id: string, input: Record<string, unknown>): Product {
  const products = readProducts();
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
  persist(products.map((p) => (p.id === id ? (parsed.data as Product) : p)));
  return parsed.data as Product;
}

export function deleteProduct(id: string): void {
  const products = readProducts();
  if (!products.some((p) => p.id === id)) {
    throw new StoreError('Product not found.', 404);
  }
  persist(products.filter((p) => p.id !== id));
}
