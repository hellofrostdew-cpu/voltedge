import { cache } from 'react';
import { CategoryInfo, PRODUCT_CATEGORY_IDS } from '@/types/product';
import { SiteConfig, SiteCopy } from '@/types/site-config';
import { TABLES, isSupabaseConfigured, selectRows, upsertRows } from './db';
import {
  DEFAULT_AFFILIATE_DISCLOSURE_TEXT,
  DEFAULT_SITE_CONFIG,
  DEFAULT_SITE_COPY,
} from './default-site-config';
import { DEFAULT_CATEGORIES } from './defaults';
import { formatZodError, mergeSiteCopy, siteConfigSchema, siteCopySchema } from './schemas';
import { StoreError } from './errors';

/**
 * Site copy store. The single `site_config` row (id = 'default') holds the
 * announcement bar, hero block and category copy.
 */

const ROW_ID = 'default';

interface SiteConfigRow {
  id: string;
  announcement: unknown;
  hero: unknown;
  categories: unknown;
  affiliate_disclosure_text: string | null;
  site_copy: unknown;
  updated_at: string | null;
}

let warnedUnconfigured = false;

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

function defaultConfig(): SiteConfig {
  if (!warnedUnconfigured) {
    warnedUnconfigured = true;
    console.warn(
      '[store] Supabase is not configured; serving the compiled-in default site config.'
    );
  }
  return normalise(DEFAULT_SITE_CONFIG);
}

export const getSiteConfig = cache(async function getSiteConfig(): Promise<SiteConfig> {
  if (!isSupabaseConfigured()) return defaultConfig();

  const rows = await selectRows<SiteConfigRow>(TABLES.siteConfig, {
    filters: { id: `eq.${ROW_ID}` },
    limit: 1,
  });

  const row = rows[0];
  if (!row) return normalise(DEFAULT_SITE_CONFIG);

  const parsedCopy = siteCopySchema.safeParse(mergeSiteCopy(row.site_copy));
  const siteCopy: SiteCopy = parsedCopy.success ? parsedCopy.data : DEFAULT_SITE_COPY;
  const disclosure =
    row.affiliate_disclosure_text?.trim() || DEFAULT_AFFILIATE_DISCLOSURE_TEXT;

  const parsed = siteConfigSchema.safeParse({
    announcement: row.announcement,
    hero: row.hero,
    categories: row.categories,
    affiliateDisclosureText: disclosure,
    siteCopy,
    updatedAt: row.updated_at ?? undefined,
  });

  if (!parsed.success) {
    console.warn(
      `[store] site_config row failed validation, serving built-in defaults: ${formatZodError(
        parsed.error
      )}`
    );
    return normalise(DEFAULT_SITE_CONFIG);
  }

  return normalise(parsed.data as SiteConfig);
});

export async function updateSiteConfig(input: Record<string, unknown>): Promise<SiteConfig> {
  const parsed = siteConfigSchema.safeParse({
    ...input,
    siteCopy: mergeSiteCopy(input.siteCopy),
    updatedAt: new Date().toISOString(),
  });
  if (!parsed.success) {
    throw new StoreError(formatZodError(parsed.error));
  }

  const next = normalise(parsed.data as SiteConfig);

  await upsertRows(
    TABLES.siteConfig,
    [
      {
        id: ROW_ID,
        announcement: next.announcement,
        hero: next.hero,
        categories: next.categories,
        affiliate_disclosure_text: next.affiliateDisclosureText,
        site_copy: next.siteCopy,
        updated_at: next.updatedAt,
      },
    ],
    'id'
  );

  return next;
}
