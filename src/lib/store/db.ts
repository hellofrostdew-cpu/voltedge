import fs from 'fs';
import path from 'path';

/**
 * Low-level JSON persistence.
 *
 * Writes are atomic (temp file + rename) and every overwrite keeps a timestamped
 * backup so a bad admin save can always be rolled back by hand.
 *
 * NOTE: this store needs a writable, persistent filesystem. It works on a local
 * machine, a VPS, or a Docker volume. On read-only serverless platforms
 * (Vercel/Netlify functions) writes will throw EROFS — swap this module for a
 * database driver behind the same function signatures before deploying there.
 */

export const DATA_DIR = path.join(process.cwd(), 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const MAX_BACKUPS_PER_FILE = 20;

export interface ReadResult<T> {
  data: T | null;
  /** True when the JSON file was read and parsed successfully. */
  fromDisk: boolean;
  error?: string;
}

function ensureDataDir(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function readJson<T = unknown>(fileName: string): ReadResult<T> {
  const fullPath = path.join(DATA_DIR, fileName);
  try {
    const raw = fs.readFileSync(fullPath, 'utf8');
    return { data: JSON.parse(raw) as T, fromDisk: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isMissing = (error as NodeJS.ErrnoException)?.code === 'ENOENT';
    return { data: null, fromDisk: false, error: isMissing ? 'missing' : message };
  }
}

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function backup(fileName: string): void {
  const fullPath = path.join(DATA_DIR, fileName);
  if (!fs.existsSync(fullPath)) return;

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const base = fileName.replace(/\.json$/, '');
  fs.copyFileSync(fullPath, path.join(BACKUP_DIR, `${base}-${timestamp()}.json`));

  const backups = fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => name.startsWith(`${base}-`))
    .sort();
  for (const stale of backups.slice(0, Math.max(0, backups.length - MAX_BACKUPS_PER_FILE))) {
    try {
      fs.unlinkSync(path.join(BACKUP_DIR, stale));
    } catch {
      /* best effort */
    }
  }
}

/**
 * Atomically replaces a JSON file.
 *
 * All writes go through this single synchronous function, so within one Node
 * process two requests can never interleave a partial write. Across processes
 * the rename() is still atomic, meaning readers only ever see a complete file.
 */
export function writeJson(fileName: string, data: unknown): void {
  ensureDataDir();
  const fullPath = path.join(DATA_DIR, fileName);
  backup(fileName);

  const tempPath = path.join(DATA_DIR, `.${fileName}.${process.pid}.tmp`);
  fs.writeFileSync(tempPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  fs.renameSync(tempPath, fullPath);
}

/** Verifies the data directory accepts writes before the admin wastes a save. */
export function assertWritable(): void {
  ensureDataDir();
  const probe = path.join(DATA_DIR, `.write-probe-${process.pid}`);
  fs.writeFileSync(probe, 'ok', 'utf8');
  fs.unlinkSync(probe);
}
