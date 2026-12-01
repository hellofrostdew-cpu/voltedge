import { CategoryInfo, PRODUCT_CATEGORY_IDS } from '@/types/product';
import { SiteConfig } from '@/types/site-config';
import { readJson, writeJson } from './db';
import { DEFAULT_SITE_CONFIG } from './default-site-config';
import { DEFAULT_CATEGORIES } from './defaults';
import { formatZodError, siteConfigSchema } from './schemas';
import { StoreError } from './errors';

const FILE = 'site-config.json';

function canonicalCategories(categories: CategoryInfo[]): CategoryInfo[] {
  // Keep the four fixed IDs, in a stable order, filling gaps from defaults.
  return PRODUCT_CATEGORY_IDS.map((id) => {
    const found = categories.find((cat) => cat.id === id);
    const fallback = DEFAULT_CATEGORIES.find((cat) => cat.id === id) as CategoryInfo;
    return found ?? fallback;
  });
}

function normalise(config: SiteConfig): SiteConfig {
  return {
    ...config,
    categories: canonicalCategories(config.categories),
  };
}

export function getSiteConfig(): SiteConfig {
  const { data } = readJson(FILE);
  if (data === null) return normalise(DEFAULT_SITE_CONFIG);

  const parsed = siteConfigSchema.safeParse(data);
  if (!parsed.success) {
    console.warn(
      `[store] ${FILE} failed validation, serving built-in defaults: ${formatZodError(parsed.error)}`
    );
    return normalise(DEFAULT_SITE_CONFIG);
  }
  return normalise(parsed.data as SiteConfig);
}

export function updateSiteConfig(input: Record<string, unknown>): SiteConfig {
  const parsed = siteConfigSchema.safeParse({
    ...input,
    updatedAt: new Date().toISOString(),
  });
  if (!parsed.success) throw new StoreError(formatZodError(parsed.error));

  const next = normalise(parsed.data as SiteConfig);
  writeJson(FILE, next);
  return next;
}
