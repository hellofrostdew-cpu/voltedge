import { CategoryInfo } from '@/types/product';
import { getSiteConfig } from '@/lib/store/site-config';

/** Server-side category access. Client components receive these via props/context. */
export async function getCategories(): Promise<CategoryInfo[]> {
  const config = await getSiteConfig();
  return config.categories;
}

export async function getCategoryById(id: string): Promise<CategoryInfo | undefined> {
  const categories = await getCategories();
  return categories.find((category) => category.id === id);
}
