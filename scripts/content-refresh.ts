import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { canonicalSourceUrl } from '../src/lib/source-url';
import { scrapeProduct } from '../src/lib/scrape';
import { estimateReadingTime } from '../src/lib/guides';
import { formatZodError, guideInputSchema, type GuideInput } from '../src/lib/store/schemas';
import { readProducts, upsertBySourceUrl } from '../src/lib/store/products';
import { TABLES, selectRows, upsertRows, type Row } from '../src/lib/store/db';
import type { Product, ProductCategory, StoreOffer } from '../src/types/product';

/**
 * Safe local content refresher.
 *
 * Dry-run by default. `--apply` writes; `--force` only replaces non-empty
 * fields with other non-empty incoming values. Nothing is ever deleted. A local
 * JSON backup of currently readable products + guides is written before apply.
 */

const ROOT = process.cwd();
const CONTENT_GUIDES_DIR = join(ROOT, 'content', 'guides');
const BACKUP_DIR = join(ROOT, 'backups');

interface CliOptions {
  apply: boolean;
  force: boolean;
  guides: string[];
  includeAllGuides: boolean;
  addGuides: boolean;
  refreshProducts: boolean;
  products: string[];
  limit: number;
  delayMs: number;
}

function argValue(name: string): string | null {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length) ?? null;
}

function listArg(name: string, fallback: string[] = []): string[] {
  const value = argValue(name);
  if (!value || value === 'all') return fallback;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function intArg(name: string, fallback: number, min = 0, max = 1_000_000): number {
  const raw = argValue(name);
  if (raw === null) return fallback;
  const value = Number(raw);
  return Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function parseCli(): CliOptions {
  const guidesValue = argValue('guides') ?? 'all';
  const productsValue = argValue('products') ?? 'all';
  return {
    apply: process.argv.includes('--apply'),
    force: process.argv.includes('--force'),
    guides: guidesValue === 'all' ? [] : listArg('guides'),
    includeAllGuides: guidesValue === 'all',
    addGuides: process.argv.includes('--add-guides'),
    refreshProducts: process.argv.includes('--refresh-products'),
    products: productsValue === 'all' ? [] : listArg('products'),
    limit: intArg('limit', 1_000, 1, 1_000),
    delayMs: intArg('delay', 1_500, 0, 120_000),
  };
}

/** Minimal dotenv loader; existing shell environment always wins. Secrets are never printed. */
function loadLocalEnv(): void {
  const preexisting = new Set(Object.keys(process.env));
  for (const file of [join(ROOT, '.env'), join(ROOT, '.env.local')]) {
    if (!existsSync(file)) continue;
    const raw = readFileSync(file, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!match?.[1]) continue;
      const key = match[1];
      if (preexisting.has(key)) continue; // shell environment always wins
      let value = (match[2] ?? '').trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

function requireSupabase(): void {
  if (!process.env.SUPABASE_URL?.trim() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    throw new Error('Refusing to run: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  }
  if (!/^https:\/\/[^\s]+$/i.test(process.env.SUPABASE_URL.trim().replace(/\/+$/, ''))) {
    throw new Error('SUPABASE_URL must be an https:// URL.');
  }
}

function safeError(error: unknown): string {
  let message = error instanceof Error ? error.message : String(error);
  for (const secret of [process.env.SUPABASE_SERVICE_ROLE_KEY, process.env.SUPABASE_URL]) {
    if (secret && secret.length >= 4) message = message.split(secret).join('<redacted>');
  }
  return message;
}

function isFilled(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function printChange(action: string, slug: string, keys: string[], details: string[] = []): void {
  console.log(`\n[${action}] ${slug}`);
  if (keys.length === 0 && details.length === 0) console.log('  no changes');
  for (const key of keys) console.log(`  ${key}`);
  for (const line of details) console.log(`  ${line}`);
}

/* ------------------------------- guides ---------------------------------- */

function scalar(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      return JSON.parse(value) as string;
    } catch {
      return value.slice(1, -1);
    }
  }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  return value;
}

function dateOnly(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : '';
}

function parseGuideMarkdown(file: string): GuideInput {
  const raw = readFileSync(file, 'utf8');
  const slug = basename(file, '.md');
  const match = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);
  if (!match?.[1]) throw new Error(`Missing frontmatter in ${file}`);

  const frontmatter: Record<string, string | string[]> = {};
  const lines = match[1].split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    i += 1;
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const keyMatch = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!keyMatch?.[1]) continue;
    const key = keyMatch[1];
    const value = keyMatch[2] ?? '';

    if (value.trim() === '') {
      const items: string[] = [];
      while (i < lines.length) {
        const item = (lines[i] ?? '').match(/^\s+-\s+(.*)$/);
        if (!item?.[1]) break;
        items.push(scalar(item[1]));
        i += 1;
      }
      frontmatter[key] = items;
      continue;
    }
    frontmatter[key] = scalar(value);
  }

  const content = (match[2] ?? '').trim();
  const getString = (key: string, fallback = ''): string => {
    const value = frontmatter[key];
    return typeof value === 'string' ? value : fallback;
  };
  const list = (key: string): string[] => (Array.isArray(frontmatter[key]) ? (frontmatter[key] as string[]) : []);

  const input: GuideInput = {
    slug,
    title: getString('title'),
    excerpt: getString('excerpt'),
    publishedAt: getString('publishedAt', dateOnly(getString('published_at'))),
    updatedAt: getString('updatedAt', dateOnly(getString('updated_at')) || getString('publishedAt')),
    author: getString('author'),
    authorRole: getString('authorRole', getString('author_role')),
    category: getString('category', 'power-charging') as ProductCategory,
    coverImage: getString('coverImage', getString('cover_image')),
    readingTime: getString('readingTime', getString('reading_time')) || estimateReadingTime(content),
    featuredProducts: list('featuredProducts'),
    content,
  };

  const parsed = guideInputSchema.safeParse(input);
  if (!parsed.success) throw new Error(`${file}: ${formatZodError(parsed.error)}`);
  return parsed.data;
}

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

function timestamp(date: string): string {
  return `${date}T00:00:00.000Z`;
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

function rowToGuideInput(row: GuideRow): GuideInput {
  const publishedAt = dateOnly(row.published_at);
  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    publishedAt,
    updatedAt: dateOnly(row.updated_at) || publishedAt,
    author: row.author,
    authorRole: row.author_role,
    category: row.category as ProductCategory,
    coverImage: row.cover_image,
    readingTime: row.reading_time,
    featuredProducts: Array.isArray(row.featured_products)
      ? row.featured_products.filter((item): item is string => typeof item === 'string')
      : [],
    content: row.content,
  };
}

function mergeGuide(existing: GuideInput | undefined, incoming: GuideInput, force: boolean): GuideInput {
  if (!existing) return incoming;
  const merged: Record<string, unknown> = { ...existing };

  for (const [key, value] of Object.entries(incoming)) {
    if (key === 'slug' || value === undefined) continue;
    if (force) {
      if (isFilled(value)) merged[key] = value;
      continue;
    }
    if (!isFilled(merged[key]) && isFilled(value)) merged[key] = value;
  }

  // `updatedAt` tracks a real refresh, but never blanks anything.
  if (isFilled(incoming.updatedAt)) merged.updatedAt = incoming.updatedAt;
  return merged as unknown as GuideInput;
}

function jsonEquals(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

function changedKeys(existing: Record<string, unknown> | undefined, incoming: Record<string, unknown>, force: boolean): string[] {
  if (!existing) return Object.keys(incoming).filter((key) => isFilled(incoming[key]));
  const changed: string[] = [];
  for (const [key, value] of Object.entries(incoming)) {
    if (key === 'id' || key === 'createdAt') continue;
    if (value === undefined || !isFilled(value)) continue;

    // `mergeGuide` applies a supplied `updatedAt` even in fill-only mode;
    // reflect that in the dry-run/apply diff instead of hiding date-only edits.
    if (key === 'updatedAt') {
      if (!jsonEquals(existing[key], value)) changed.push(key);
      continue;
    }

    const currentlyFilled = isFilled(existing[key]);
    if (currentlyFilled && !force) continue;
    if (jsonEquals(existing[key], value)) continue;
    changed.push(key);
  }
  return changed;
}

async function refreshGuides(options: CliOptions): Promise<{ created: number; updated: number; skipped: number; failed: number }> {
  const report = { created: 0, updated: 0, skipped: 0, failed: 0 };
  if (!existsSync(CONTENT_GUIDES_DIR)) {
    console.log('No content/guides directory; nothing to refresh.');
    return report;
  }

  const files = readdirSync(CONTENT_GUIDES_DIR)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => join(CONTENT_GUIDES_DIR, name));

  let localGuides: GuideInput[] = [];
  let parseFailed = 0;
  for (const file of files) {
    try {
      localGuides.push(parseGuideMarkdown(file));
    } catch (error) {
      report.failed += 1;
      parseFailed += 1;
      console.error(`[failed] ${basename(file)}: ${safeError(error)}`);
    }
  }

  const existingRows = await selectRows<GuideRow>(TABLES.guides, { order: 'slug.asc' });
  const existingBySlug = new Map(existingRows.map((row) => [row.slug, row]));
  const existingSlugs = new Set(existingBySlug.keys());

  if (!options.includeAllGuides) localGuides = localGuides.filter((guide) => options.guides.includes(guide.slug));
  else if (options.guides.length > 0) localGuides = localGuides.filter((guide) => options.guides.includes(guide.slug));

  if (!options.addGuides) localGuides = localGuides.filter((guide) => existingSlugs.has(guide.slug));
  localGuides = localGuides.slice(0, options.limit);

  for (const guide of localGuides) {
    const existingRow = existingBySlug.get(guide.slug);
    const existing = existingRow ? rowToGuideInput(existingRow) : undefined;
    const merged = mergeGuide(existing, guide, options.force);
    const mergedCheck = guideInputSchema.safeParse(merged);
    if (!mergedCheck.success) {
      report.failed += 1;
      console.error(`[failed] ${guide.slug}: merged output invalid: ${formatZodError(mergedCheck.error)}`);
      continue;
    }

    const keys = changedKeys(
      existing ? (existing as unknown as Record<string, unknown>) : undefined,
      guide as unknown as Record<string, unknown>,
      options.force
    );
    const action = existing ? (keys.length > 0 || options.force ? 'update' : 'skip') : 'create';

    if (keys.length === 0 && existing) {
      report.skipped += 1;
      printChange(options.apply ? 'skip' : 'would-skip', guide.slug, []);
      continue;
    }

    printChange(options.apply ? action.replace('update', 'updated').replace('create', 'created') : `would-${action}`, guide.slug, keys);
    if (!options.apply) continue;

    try {
      await upsertRows(TABLES.guides, [guideToRow(mergedCheck.data)], 'slug');
      if (existing) report.updated += 1;
      else report.created += 1;
    } catch (error) {
      report.failed += 1;
      console.error(`[failed] ${guide.slug}: ${safeError(error)}`);
    }
  }

  // Count local guides not selected as skipped for a transparent final report.
  report.skipped += Math.max(0, files.length - localGuides.length - parseFailed);
  return report;
}

/* ------------------------------- products -------------------------------- */

function sourceUrlForProduct(product: Product): string | null {
  if (product.sourceUrl) return canonicalSourceUrl(product.sourceUrl);
  const firstOffer = product.offers.find((offer) => offer.url);
  return firstOffer ? canonicalSourceUrl(firstOffer.url) : null;
}

function scrapedOffer(product: Product, result: Awaited<ReturnType<typeof scrapeProduct>>): StoreOffer | null {
  if (result.price === null || result.offer.url === '') return null;
  return {
    storeName: result.offer.storeName,
    network: result.offer.network,
    advertiserId: result.offer.advertiserId,
    price: result.price,
    originalPrice:
      result.originalPrice !== null && result.originalPrice > result.price ? result.originalPrice : undefined,
    url: result.offer.url,
    inStock: true,
    tags: result.offer.tags,
  };
}

async function refreshProducts(options: CliOptions): Promise<{ created: number; updated: number; skipped: number; failed: number }> {
  const report = { created: 0, updated: 0, skipped: 0, failed: 0 };
  const products = await readProducts();
  let selected = products;
  if (options.products.length > 0) {
    selected = selected.filter((p) => options.products.includes(p.id) || options.products.includes(p.slug));
  }
  selected = selected.slice(0, options.limit);

  for (const product of selected) {
    const sourceUrl = sourceUrlForProduct(product);
    if (!sourceUrl) {
      report.skipped += 1;
      printChange('skipped', product.slug, [], ['no canonical source URL could be derived']);
      continue;
    }

    console.log(`\nFetching ${product.slug} …`);
    let incoming: Record<string, unknown>;
    let fetchWarnings: string[] = [];

    try {
      const result = await scrapeProduct(sourceUrl);
      fetchWarnings = result.warnings;
      incoming = {
        sourceUrl: result.sourceUrl ? canonicalSourceUrl(result.sourceUrl) ?? sourceUrl : sourceUrl,
        lastFetchedAt: result.lastFetchedAt ?? new Date().toISOString(),
        fetchWarnings: result.fetchWarnings ?? result.warnings,
        // Fill-only merge in `upsertBySourceUrl`; `--force` only replaces with non-empty scrape data.
        ...(result.title ? { name: result.title } : {}),
        ...(result.shortDescription ? { shortDescription: result.shortDescription } : {}),
        ...(result.description ? { description: result.description } : {}),
        ...(result.brand ? { brand: result.brand } : {}),
        ...(result.category ? { category: result.category } : {}),
        ...(result.images.length > 0 ? { images: result.images } : {}),
        ...(result.specs.length > 0
          ? { specs: result.specs.map((spec) => ({ label: spec.label, value: spec.value })) }
          : {}),
        ...(product.offers.length === 0 && scrapedOffer(product, result) ? { offers: [scrapedOffer(product, result)] } : {}),
      };
    } catch (error) {
      // Still record a fetch attempt + source link; no product fields are cleared.
      const message = safeError(error);
      report.failed += 1;
      incoming = {
        sourceUrl,
        lastFetchedAt: new Date().toISOString(),
        fetchWarnings: [message],
      };
      fetchWarnings = [message];
      console.error(`[fetch-failed] ${product.slug}: ${message}`);
    }

    const existingRecord = product as unknown as Record<string, unknown>;
    const incomingKeys = changedKeys(existingRecord, incoming, options.force);
    // Metadata for this run always changes on `--apply`, even when content is fill-only.
    for (const key of ['sourceUrl', 'lastFetchedAt', 'fetchWarnings']) {
      if (incoming[key] !== undefined && !incomingKeys.includes(key)) incomingKeys.push(key);
    }

    if (!options.apply) {
      printChange('would-update', product.slug, incomingKeys, fetchWarnings.slice(0, 3).map((w) => `warning: ${w}`));
      continue;
    }

    try {
      const result = await upsertBySourceUrl(sourceUrl, incoming, { existingId: product.id, force: options.force });
      if (result.action === 'created') report.created += 1;
      else report.updated += 1;
      printChange(result.action, product.slug, incomingKeys);
    } catch (error) {
      report.failed += 1;
      console.error(`[save-failed] ${product.slug}: ${safeError(error)}`);
    }
  }

  report.skipped += Math.max(0, products.length - selected.length);
  return report;
}

/* ------------------------------- backups --------------------------------- */

async function makeBackup(): Promise<string> {
  mkdirSync(BACKUP_DIR, { recursive: true });
  const products = await readProducts();
  const guides = await selectRows<GuideRow>(TABLES.guides, { order: 'slug.asc' });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = join(BACKUP_DIR, `content-${timestamp}.json`);
  writeFileSync(
    file,
    JSON.stringify({ createdAt: new Date().toISOString(), products, guides }, null, 2),
    'utf8'
  );
  return file;
}

function printSummary(name: string, report: { created: number; updated: number; skipped: number; failed: number }): void {
  console.log(`\n${name}: created=${report.created} updated=${report.updated} skipped=${report.skipped} failed=${report.failed}`);
}

async function main(): Promise<void> {
  const options = parseCli();
  loadLocalEnv();
  requireSupabase();

  console.log(options.apply ? 'APPLY mode' : 'DRY-RUN mode (no writes)');
  console.log(`force=${options.force} addGuides=${options.addGuides} refreshProducts=${options.refreshProducts}`);

  let backupFile: string | null = null;
  if (options.apply) {
    backupFile = await makeBackup();
    console.log(`Backup written: ${resolve(backupFile)}`);
  }

  // Guides first, then products. Nothing is deleted. Product re-fetch uses the
  // original product source URL / first affiliate destination when source_url is null.
  printSummary('Guides', await refreshGuides(options));
  if (options.refreshProducts) printSummary('Products', await refreshProducts(options));

  console.log(`\nMode: ${options.apply ? 'APPLY' : 'DRY-RUN'}; backup=${backupFile ?? 'none'}`);
  if (!options.apply) console.log('No database rows were changed. Re-run with --apply after reviewing this plan.');
}

main().catch((error) => {
  console.error(`Content refresh failed: ${safeError(error)}`);
  process.exitCode = 1;
});
