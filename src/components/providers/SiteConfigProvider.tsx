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
}

const SiteConfigContext = createContext<SiteConfigContextValue>({ categories: [] });

export function SiteConfigProvider({
  categories,
  children,
}: {
  categories: CategoryInfo[];
  children: React.ReactNode;
}) {
  return (
    <SiteConfigContext.Provider value={{ categories }}>{children}</SiteConfigContext.Provider>
  );
}

export function useCategories(): CategoryInfo[] {
  return useContext(SiteConfigContext).categories;
}
