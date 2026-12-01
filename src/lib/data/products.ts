import { Product } from '@/types/product';
import {
  findProductBySlug,
  publicProducts,
  readProducts,
} from '@/lib/store/products';

export { getLowestPriceOffer } from '@/lib/pricing';

/**
 * Server-side product facade.
 *
 * Keeps the original synchronous call signatures used across the App Router so
 * pages did not need rewriting, while the actual data now comes from the
 * admin-managed JSON store (with a compiled-in fallback).
 *
 * Do NOT import this module from a Client Component — it reaches the
 * filesystem. Client code should import pure helpers from '@/lib/pricing'.
 */

/** Public catalogue (hidden products excluded). */
export function getAllProducts(): Product[] {
  return publicProducts();
}

/** Everything, including hidden rows. Admin/API use only. */
export function getAllProductsIncludingHidden(): Product[] {
  return readProducts();
}

export function getFeaturedProducts(): Product[] {
  return publicProducts().filter((product) => product.featured);
}

export function getProductBySlug(slug: string): Product | undefined {
  return findProductBySlug(slug);
}

export function getProductsByCategory(category: string): Product[] {
  const products = publicProducts();
  if (category === 'all' || !category) return products;
  return products.filter((product) => product.category === category);
}
