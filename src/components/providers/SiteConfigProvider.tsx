'use client';

import React, { createContext, useContext } from 'react';
import { CategoryInfo } from '@/types/product';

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
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  categories: [],
  affiliateDisclosureText: '',
});

export function SiteConfigProvider({
  categories,
  affiliateDisclosureText = '',
  children,
}: {
  categories: CategoryInfo[];
  affiliateDisclosureText?: string;
  children: React.ReactNode;
}) {
  return (
    <SiteConfigContext.Provider value={{ categories, affiliateDisclosureText }}>
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useCategories(): CategoryInfo[] {
  return useContext(SiteConfigContext).categories;
}

/** Affiliate/FTC notice edited in /admin/content. Empty string hides it. */
export function useAffiliateDisclosureText(): string {
  return useContext(SiteConfigContext).affiliateDisclosureText;
}
