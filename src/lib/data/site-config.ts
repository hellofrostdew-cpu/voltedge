import type { SiteConfig } from '@/types/site-config';
import { getSiteConfig } from '@/lib/store/site-config';
import { DEFAULT_SITE_CONFIG } from '@/lib/store/default-site-config';

/**
 * Public read of the editable site copy. A Supabase/network failure falls back
 * to the compiled-in structure (announcement text, hero copy, categories), which
 * contains no fabricated prices or offers, so the layout can always render.
 */
export async function getSiteConfigSafe(): Promise<SiteConfig> {
  try {
    return await getSiteConfig();
  } catch (error) {
    console.error(
      '[public-data] getSiteConfig failed; using built-in site config.',
      error
    );
    return DEFAULT_SITE_CONFIG;
  }
}
