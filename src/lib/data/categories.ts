import { CategoryInfo } from '@/types/product';
import { getSiteConfig } from '@/lib/store/site-config';
import { DEFAULT_SITE_CONFIG } from '@/lib/store/default-site-config';

/** Server-side category access. Client components receive these via props/context. */
export async function getCategories(): Promise<CategoryInfo[]> {
  const config = await getSiteConfig();
  return config.categories;
}

/** Public read that degrades to the built-in category set on failure. */
export async function getCategoriesSafe(): Promise<CategoryInfo[]> {
  try {
    return await getCategories();
  } catch (error) {
    console.error(
      '[public-data] getCategories failed; using built-in categories.',
      error
    );
    return DEFAULT_SITE_CONFIG.categories;
  }
}

export async function getCategoryById(id: string): Promise<CategoryInfo | undefined> {
  const categories = await getCategories();
  return categories.find((category) => category.id === id);
}
