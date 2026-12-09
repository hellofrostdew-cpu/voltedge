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
 *
 * Read policy:
 *  - List reads (`getAllProducts`, `getFeaturedProducts`, …) are "safe": a
 *    Supabase/network failure is logged and degrades to an empty list so the
 *    public site still renders instead of returning a 500 for every page.
 *  - Detail reads (`getProductBySlug`) throw on infrastructure failure so the
 *    detail page reaches `error.tsx` instead of pretending the product is 404.
 *  - Admin reads (`readProducts` / all-products) keep throwing: an editor must
 *    never see an empty dashboard when the database is actually unreachable.
 */

function logReadFailure(scope: string, error: unknown): void {
  console.error(`[public-data] ${scope} failed; degrading to an empty list.`, error);
}

/** Public catalogue (hidden products excluded). Degrades to [] on failure. */
export async function getAllProducts(): Promise<Product[]> {
  try {
    return await publicProducts();
  } catch (error) {
    logReadFailure('getAllProducts', error);
    return [];
  }
}

/** Everything, including hidden rows. Admin/API use only — failures propagate. */
export async function getAllProductsIncludingHidden(): Promise<Product[]> {
  return readProducts();
}

/** Degrades to [] on failure. */
export async function getFeaturedProducts(): Promise<Product[]> {
  const products = await getAllProducts();
  return products.filter((product) => product.featured);
}

/** Infrastructure failures propagate so the detail page can show error.tsx. */
export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  return findProductBySlug(slug);
}

/** Degrades to [] on failure. */
export async function getProductsByCategory(category: string): Promise<Product[]> {
  const products = await getAllProducts();
  if (category === 'all' || !category) return products;
  return products.filter((product) => product.category === category);
}
