'use client';

import React, { createContext, useContext } from 'react';
import { CategoryInfo } from '@/types/product';
import { SiteCopy } from '@/types/site-config';
import { DEFAULT_AFFILIATE_DISCLOSURE_TEXT, DEFAULT_SITE_COPY } from '@/lib/store/default-site-config';

/**
 * Supplies runtime-editable site data to Client Components.
 *
 * Categories live in data/site-config.json and can be renamed from the admin,
 * so client components (header nav, catalog filters) can no longer import the
 * old static CATEGORIES constant — that would also cause hydration drift.
 */

interface SiteConfigContextValue {
  categories: CategoryInfo[];
  affiliateDisclosureText: string;
  siteCopy: SiteCopy;
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  categories: [],
  affiliateDisclosureText: DEFAULT_AFFILIATE_DISCLOSURE_TEXT,
  siteCopy: DEFAULT_SITE_COPY,
});

export function SiteConfigProvider({
  categories,
  affiliateDisclosureText = DEFAULT_AFFILIATE_DISCLOSURE_TEXT,
  siteCopy = DEFAULT_SITE_COPY,
  children,
}: {
  categories: CategoryInfo[];
  affiliateDisclosureText?: string;
  siteCopy?: SiteCopy;
  children: React.ReactNode;
}) {
  return (
    <SiteConfigContext.Provider value={{ categories, affiliateDisclosureText, siteCopy }}>
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useCategories(): CategoryInfo[] {
  return useContext(SiteConfigContext).categories;
}

/** Affiliate/FTC notice; blank values fall back to the compiled legal text. */
export function useAffiliateDisclosureText(): string {
  const text = useContext(SiteConfigContext).affiliateDisclosureText.trim();
  return text || DEFAULT_AFFILIATE_DISCLOSURE_TEXT;
}

/** Editable public copy grouped in `site_config.site_copy`. */
export function useSiteCopy(): SiteCopy {
  return useContext(SiteConfigContext).siteCopy;
}
