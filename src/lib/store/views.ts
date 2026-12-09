import { cache } from 'react';
import { TABLES, isSupabaseConfigured, selectRows, upsertRows } from './db';

/**
 * Guide read counters, stored one row per guide in `guide_views`.
 *
 * Incrementing is read-modify-write on purpose: PostgREST cannot express
 * `views = views + 1` without an RPC, and a lost increment on a read counter is
 * harmless. If exact counts ever matter, move this to a Postgres function.
 */

type ViewsMap = Record<string, number>;

interface ViewRow {
  guide_slug: string;
  views: number | string | null;
}

export const getGuideViews = cache(async function getGuideViews(): Promise<ViewsMap> {
  if (!isSupabaseConfigured()) return {};

  const rows = await selectRows<ViewRow>(TABLES.guideViews, {
    select: 'guide_slug,views',
  });

  const map: ViewsMap = {};
  for (const row of rows) {
    map[row.guide_slug] = Number(row.views ?? 0);
  }
  return map;
});

export async function getViewsFor(slug: string): Promise<number> {
  const rows = await selectRows<ViewRow>(TABLES.guideViews, {
    select: 'guide_slug,views',
    filters: { guide_slug: `eq.${slug}` },
    limit: 1,
  });
  return Number(rows[0]?.views ?? 0);
}

export async function incrementGuideView(slug: string): Promise<number> {
  const views = await getViewsFor(slug);
  const next = views + 1;
  await upsertRows(TABLES.guideViews, [{ guide_slug: slug, views: next }], 'guide_slug');
  return next;
}
