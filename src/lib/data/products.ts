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
 * Product data lives in Supabase and is read over HTTPS, so every function is
 * async. Do NOT import this module from a Client Component — client code should
 * import pure helpers from '@/lib/pricing' and receive products as props.
 */

/** Public catalogue (hidden products excluded). */
export async function getAllProducts(): Promise<Product[]> {
  return publicProducts();
}

/** Everything, including hidden rows. Admin/API use only. */
export async function getAllProductsIncludingHidden(): Promise<Product[]> {
  return readProducts();
}

export async function getFeaturedProducts(): Promise<Product[]> {
  const products = await publicProducts();
  return products.filter((product) => product.featured);
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  return findProductBySlug(slug);
}

export async function getProductsByCategory(category: string): Promise<Product[]> {
  const products = await publicProducts();
  if (category === 'all' || !category) return products;
  return products.filter((product) => product.category === category);
}
