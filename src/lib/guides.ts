import { cache } from 'react';
import { Guide, GuideHeading } from '@/types/guide';
import { ProductCategory } from '@/types/product';
import { slugify } from './utils';
import { formatZodError, guideInputSchema, type GuideInput } from './store/schemas';
import { getGuideViews, getViewsFor } from './store/views';
import { TABLES, deleteRows, isSupabaseConfigured, selectRows, upsertRows, type Row } from './store/db';
import { StoreError } from './store/errors';

/**
 * Buying guides, stored in the `guides` table (one row per guide) instead of
 * markdown files on disk. The read shape stays identical, so pages and the
 * admin editor did not change.
 */

interface GuideRow {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  published_at: string | null;
  updated_at: string | null;
  author: string;
  author_role: string;
  category: string;
  cover_image: string;
  reading_time: string;
  featured_products: unknown;
}

function extractHeadings(markdown: string): GuideHeading[] {
  const lines = markdown.split('\n');
  const headings: GuideHeading[] = [];

  for (const line of lines) {
    const match = line.match(/^(#{2,3})\s+(.+)$/);
    if (match) {
      const level = match[1].length;
      const text = match[2].replace(/[*_`]/g, '').trim();
      headings.push({
        id: slugify(text),
        text,
        level,
      });
    }
  }
  return headings;
}

/** `published_at`/`updated_at` come back as timestamps; the UI wants YYYY-MM-DD. */
function dateOnly(value: string | null): string {
  if (!value) return '';
  return value.slice(0, 10);
}

/** Date-only input -> an explicit UTC midnight timestamp for Postgres. */
function timestamp(date: string): string {
  return `${date}T00:00:00.000Z`;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function rowToGuide(row: GuideRow, views: number): Guide {
  return {
    slug: row.slug,
    frontmatter: {
      title: row.title,
      excerpt: row.excerpt,
      publishedAt: dateOnly(row.published_at),
      updatedAt: dateOnly(row.updated_at),
      author: row.author,
      authorRole: row.author_role,
      category: row.category as ProductCategory,
      coverImage: row.cover_image,
      readingTime: row.reading_time,
      featuredProducts: stringArray(row.featured_products),
    },
    content: row.content,
    headings: extractHeadings(row.content),
    views,
  };
}

function guideToRow(input: GuideInput): Row {
  return {
    slug: input.slug,
    title: input.title,
    excerpt: input.excerpt,
    content: input.content,
    published_at: timestamp(input.publishedAt),
    updated_at: timestamp(input.updatedAt),
    author: input.author,
    author_role: input.authorRole,
    category: input.category,
    cover_image: input.coverImage,
    reading_time: input.readingTime || estimateReadingTime(input.content),
    featured_products: input.featuredProducts,
  };
}

export const getAllGuides = cache(async function getAllGuides(): Promise<Guide[]> {
  if (!isSupabaseConfigured()) return [];

  const [rows, views] = await Promise.all([
    selectRows<GuideRow>(TABLES.guides, {
      order: 'published_at.desc.nullslast,slug.asc',
    }),
    getGuideViews(),
  ]);

  return rows.map((row) => rowToGuide(row, views[row.slug] ?? 0));
});

/** Public list read that degrades to [] on failure instead of failing the page. */
export async function getAllGuidesSafe(): Promise<Guide[]> {
  try {
    return await getAllGuides();
  } catch (error) {
    console.error('[public-data] getAllGuides failed; degrading to an empty list.', error);
    return [];
  }
}

/** Guides that recommend a product, derived from verified `featuredProducts`. */
export async function getGuidesForProduct(productSlug: string): Promise<Guide[]> {
  const guides = await getAllGuides();
  return guides.filter((guide) => (guide.frontmatter.featuredProducts ?? []).includes(productSlug));
}

export const getGuideBySlug = cache(async function getGuideBySlug(
  slug: string
): Promise<Guide | undefined> {
  const safe = safeSlug(slug);
  if (!safe || !isSupabaseConfigured()) return undefined;

  const [rows, views] = await Promise.all([
    selectRows<GuideRow>(TABLES.guides, {
      filters: { slug: `eq.${safe}` },
      limit: 1,
    }),
    getViewsFor(safe),
  ]);

  const row = rows[0];
  return row ? rowToGuide(row, views) : undefined;
});

/** Raw, editable shape used by the admin guide editor. */
export async function getGuideInput(slug: string): Promise<GuideInput | undefined> {
  const guide = await getGuideBySlug(slug);
  if (!guide) return undefined;
  return {
    slug: guide.slug,
    ...guide.frontmatter,
    featuredProducts: guide.frontmatter.featuredProducts ?? [],
    content: guide.content,
  };
}

export function estimateReadingTime(markdown: string): string {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 220));
  return `${minutes} min read`;
}

function safeSlug(slug: string): string | null {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null;
}

function parseInput(input: unknown): GuideInput {
  const parsed = guideInputSchema.safeParse(input);
  if (!parsed.success) throw new StoreError(formatZodError(parsed.error));
  return parsed.data;
}

async function slugExists(slug: string): Promise<boolean> {
  const rows = await selectRows<{ slug: string }>(TABLES.guides, {
    select: 'slug',
    filters: { slug: `eq.${slug}` },
    limit: 1,
  });
  return rows.length > 0;
}

export async function createGuide(rawInput: unknown): Promise<Guide> {
  const input = parseInput(rawInput);
  if (await slugExists(input.slug)) {
    throw new StoreError(`A guide with the slug "${input.slug}" already exists.`, 409);
  }

  await upsertRows(TABLES.guides, [guideToRow(input)], 'slug');

  return {
    slug: input.slug,
    frontmatter: {
      title: input.title,
      excerpt: input.excerpt,
      publishedAt: input.publishedAt,
      updatedAt: input.updatedAt,
      author: input.author,
      authorRole: input.authorRole,
      category: input.category as ProductCategory,
      coverImage: input.coverImage,
      readingTime: input.readingTime || estimateReadingTime(input.content),
      featuredProducts: input.featuredProducts,
    },
    content: input.content,
    headings: extractHeadings(input.content),
    views: 0,
  };
}

export async function updateGuide(previousSlug: string, rawInput: unknown): Promise<Guide> {
  const previous = safeSlug(previousSlug);
  if (!previous || !(await slugExists(previous))) {
    throw new StoreError('Guide not found.', 404);
  }

  const input = parseInput(rawInput);
  if (input.slug !== previous && (await slugExists(input.slug))) {
    throw new StoreError(`A guide with the slug "${input.slug}" already exists.`, 409);
  }

  await upsertRows(TABLES.guides, [guideToRow(input)], 'slug');
  if (input.slug !== previous) {
    await deleteRows(TABLES.guides, { slug: `eq.${previous}` });
  }

  return {
    slug: input.slug,
    frontmatter: {
      title: input.title,
      excerpt: input.excerpt,
      publishedAt: input.publishedAt,
      updatedAt: input.updatedAt,
      author: input.author,
      authorRole: input.authorRole,
      category: input.category as ProductCategory,
      coverImage: input.coverImage,
      readingTime: input.readingTime || estimateReadingTime(input.content),
      featuredProducts: input.featuredProducts,
    },
    content: input.content,
    headings: extractHeadings(input.content),
    views: 0,
  };
}

export async function deleteGuide(slug: string): Promise<void> {
  const safe = safeSlug(slug);
  if (!safe || !(await slugExists(safe))) {
    throw new StoreError('Guide not found.', 404);
  }
  await deleteRows(TABLES.guides, { slug: `eq.${safe}` });
}
