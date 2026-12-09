import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { DEFAULT_LOCALE, type Locale } from './i18n/config';
import { formatCurrency } from './i18n/format';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Parse numeric form strings with either `.` or `,` decimals; never NaN. */
export function parseDecimal(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;

  let raw = value.replace(/\s+/g, '').replace(/[^0-9.,-]/g, '');
  const lastComma = raw.lastIndexOf(',');
  const lastDot = raw.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    raw = lastComma > lastDot ? raw.replace(/\./g, '').replace(/,/g, '.') : raw.replace(/,/g, '');
  } else if (lastComma >= 0) {
    raw = /,\d{1,2}$/.test(raw) ? raw.replace(/\./g, '').replace(/,/g, '.') : raw.replace(/,/g, '');
  }

  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Admin number inputs always use PERIOD decimals, never locale commas. */
export function formatDecimalForInput(value: unknown): string {
  const parsed = parseDecimal(value);
  return parsed === null ? '' : String(parsed);
}

export function formatPrice(amount: number, locale: Locale = DEFAULT_LOCALE): string {
  const parsed = parseDecimal(amount) ?? 0;
  return formatCurrency(parsed, locale);
}

export function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    // Punctuation (commas, degree signs, hyphen lookalikes, etc.) is a word
    // separator, never merged away: "Cable,Dual" -> "cable-dual".
    .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
    .replace(/[_\s]+/g, '-')
    .replace(/-+/g, '-')
    .trim()
    .replace(/^-+|-+$/g, '');

  // The store caps slugs at 120 chars. Trim on the last hyphen boundary so the
  // tail is never a half word.
  if (slug.length <= 120) return slug;
  const clipped = slug.slice(0, 120);
  const boundary = clipped.lastIndexOf('-');
  return (boundary > 0 ? clipped.slice(0, boundary) : clipped).replace(/-+$/g, '');
}

export function calculateDiscountPercentage(price: number, originalPrice?: number): number | null {
  if (!originalPrice || originalPrice <= price) return null;
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}
