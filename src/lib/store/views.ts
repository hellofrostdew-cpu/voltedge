import { readJson, writeJson } from './db';

const FILE = 'guide-views.json';
type ViewsMap = Record<string, number>;

function readViews(): ViewsMap {
  const { data } = readJson<ViewsMap>(FILE);
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
}

export function getGuideViews(): ViewsMap {
  return readViews();
}

export function getViewsFor(slug: string): number {
  return readViews()[slug] ?? 0;
}

export function incrementGuideView(slug: string): number {
  const views = readViews();
  const next = (views[slug] ?? 0) + 1;
  writeJson(FILE, { ...views, [slug]: next });
  return next;
}
