import { CategoryInfo } from '@/types/product';
import { getSiteConfig } from '@/lib/store/site-config';

/** Server-side category access. Client components receive these via props/context. */
export function getCategories(): CategoryInfo[] {
  return getSiteConfig().categories;
}

export function getCategoryById(id: string): CategoryInfo | undefined {
  return getCategories().find((category) => category.id === id);
}
