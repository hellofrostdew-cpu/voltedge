import {
  DEFAULT_CURRENCY,
  DEFAULT_LOCALE,
  type Locale,
} from './config';

/** Locale-aware currency formatting. Prices stay USD; only presentation varies. */
export function formatCurrency(
  amount: number,
  locale: Locale = DEFAULT_LOCALE,
  currency: string = DEFAULT_CURRENCY
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Locale-aware human date. Falls back to the raw string when unparseable. */
export function formatDate(
  value: string | Date,
  locale: Locale = DEFAULT_LOCALE
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return typeof value === 'string' ? value : '';
  }
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
