import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { Guide, GuideFrontmatter, GuideHeading } from '@/types/guide';
import { slugify } from './utils';
import { formatZodError, guideInputSchema, type GuideInput } from './store/schemas';
import { getGuideViews } from './store/views';
import { StoreError } from './store/errors';

const GUIDES_DIR = path.join(process.cwd(), 'content/guides');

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

function guidePath(slug: string): string {
  return path.join(GUIDES_DIR, `${slug}.md`);
}

function readGuideFile(fileName: string, views?: number): Guide {
  const slug = fileName.replace(/\.md$/, '');
  const fullPath = path.join(GUIDES_DIR, fileName);
  const fileContents = fs.readFileSync(fullPath, 'utf8');
  const { data, content } = matter(fileContents);

  return {
    slug,
    frontmatter: data as GuideFrontmatter,
    content,
    headings: extractHeadings(content),
    views: views ?? 0,
  };
}

export function getAllGuides(): Guide[] {
  if (!fs.existsSync(GUIDES_DIR)) return [];

  const views = getGuideViews();
  const fileNames = fs
    .readdirSync(GUIDES_DIR)
    .filter((file) => file.endsWith('.md') && !file.startsWith('.'));

  return fileNames
    .map((fileName) => readGuideFile(fileName, views[fileName.replace(/\.md$/, '')]))
    .sort(
      (a, b) =>
        new Date(b.frontmatter.publishedAt).getTime() -
        new Date(a.frontmatter.publishedAt).getTime()
    );
}

export function getGuideBySlug(slug: string): Guide | undefined {
  const safe = safeSlug(slug);
  if (!safe || !fs.existsSync(guidePath(safe))) return undefined;
  return readGuideFile(`${safe}.md`, getGuideViews()[safe]);
}

/** Raw, editable shape used by the admin guide editor. */
export function getGuideInput(slug: string): GuideInput | undefined {
  const guide = getGuideBySlug(slug);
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

function serialise(input: GuideInput): string {
  return matter.stringify(input.content, {
    title: input.title,
    excerpt: input.excerpt,
    publishedAt: input.publishedAt,
    updatedAt: input.updatedAt,
    author: input.author,
    authorRole: input.authorRole,
    category: input.category,
    coverImage: input.coverImage,
    readingTime: input.readingTime || estimateReadingTime(input.content),
    featuredProducts: input.featuredProducts,
  });
}

export function createGuide(rawInput: unknown): Guide {
  const input = parseInput(rawInput);
  if (fs.existsSync(guidePath(input.slug))) {
    throw new StoreError(`A guide with the slug "${input.slug}" already exists.`, 409);
  }
  fs.mkdirSync(GUIDES_DIR, { recursive: true });
  fs.writeFileSync(guidePath(input.slug), serialise(input), 'utf8');
  return readGuideFile(`${input.slug}.md`);
}

export function updateGuide(previousSlug: string, rawInput: unknown): Guide {
  const previous = safeSlug(previousSlug);
  if (!previous || !fs.existsSync(guidePath(previous))) {
    throw new StoreError('Guide not found.', 404);
  }

  const input = parseInput(rawInput);
  if (input.slug !== previous && fs.existsSync(guidePath(input.slug))) {
    throw new StoreError(`A guide with the slug "${input.slug}" already exists.`, 409);
  }

  fs.writeFileSync(guidePath(input.slug), serialise(input), 'utf8');
  if (input.slug !== previous) fs.unlinkSync(guidePath(previous));
  return readGuideFile(`${input.slug}.md`);
}

export function deleteGuide(slug: string): void {
  const safe = safeSlug(slug);
  if (!safe || !fs.existsSync(guidePath(safe))) {
    throw new StoreError('Guide not found.', 404);
  }
  fs.unlinkSync(guidePath(safe));
}
