import type { StoreOffer } from '@/types/product';

const DATE_INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

type PriceOffer = Pick<StoreOffer, 'price' | 'originalPrice'>;
type PriceCheckedProduct = {
  offers: PriceOffer[];
  priceCheckedAt?: string;
};

/** Human-readable verification date; missing or malformed values render nothing. */
export function formatPriceCheckedDate(value?: string | null): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const formatted = date.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

  // en-US renders "Dec 15, 2026"; the storefront label uses "15 Dec 2026".
  const [month, day, year] = formatted.replace(',', '').split(' ');
  return month && day && year ? `${day} ${month} ${year}` : formatted;
}

/** `YYYY-MM-DD` for an admin date input; invalid or missing values stay empty. */
export function toPriceCheckedDateInput(value?: string | null): string {
  if (typeof value !== 'string' || !value.trim()) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  return date.toISOString().slice(0, 10);
}

/** Converts a date input to an ISO timestamp without shifting the calendar day. */
export function toPriceCheckedAtIso(value?: string | null): string | undefined {
  const input = value?.trim();
  if (!input || !DATE_INPUT_PATTERN.test(input)) return undefined;

  const date = new Date(`${input}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== input) {
    return undefined;
  }

  return date.toISOString();
}

/** Preserve an existing admin-entered compare-at input across auto-fill. */
export function findCompareAtPriceInput(
  offers: ReadonlyArray<{ compareAtPrice?: string }>
): string {
  return offers.find((offer) => offer.compareAtPrice?.trim())?.compareAtPrice ?? '';
}

function priceKey(offer: PriceOffer): string {
  return `${Number(offer.price)}|${offer.originalPrice == null ? '' : Number(offer.originalPrice)}`;
}

/** Compares sale + regular prices, ignoring title, copy, image or offer-order edits. */
export function hasProductPriceChanged(
  original: PriceCheckedProduct | null | undefined,
  nextOffers: PriceOffer[]
): boolean {
  if (!original) return true;

  const before = original.offers.map(priceKey).sort();
  const after = nextOffers.map(priceKey).sort();

  if (before.length !== after.length) return true;
  return before.some((key, index) => key !== after[index]);
}

export interface ResolvePriceCheckedAtInput {
  isNew: boolean;
  original?: PriceCheckedProduct | null;
  nextOffers: PriceOffer[];
  /** Raw `YYYY-MM-DD` value from the optional admin override. */
  manualDate?: string | null;
  /** True once the admin edits the date field, including clearing it. */
  manualDateTouched?: boolean;
  now?: Date;
}

/**
 * New products start checked now. Existing products keep their date unless a
 * price changes or the admin supplies an explicit manual override.
 */
export function resolvePriceCheckedAt({
  isNew,
  original,
  nextOffers,
  manualDate,
  manualDateTouched = false,
  now = new Date(),
}: ResolvePriceCheckedAtInput): string | undefined {
  const nowIso = now.toISOString();
  const manualIso = toPriceCheckedAtIso(manualDate);
  const priceChanged = isNew || hasProductPriceChanged(original, nextOffers);

  if (manualIso) return manualIso;

  if (manualDateTouched && !manualDate?.trim()) {
    return isNew || priceChanged ? nowIso : undefined;
  }

  if (isNew || priceChanged) return nowIso;
  return original?.priceCheckedAt;
}
