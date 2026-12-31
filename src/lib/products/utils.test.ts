import { describe, expect, it } from 'vitest';
import {
  findCompareAtPriceInput,
  formatPriceCheckedDate,
  hasProductPriceChanged,
  resolvePriceCheckedAt,
  toPriceCheckedDateInput,
} from './utils';

const NOW = new Date('2026-12-15T10:30:00.000Z');
const ORIGINAL = {
  priceCheckedAt: '2026-11-01T12:00:00.000Z',
  offers: [{ price: 20, originalPrice: 25 }],
};

describe('formatPriceCheckedDate', () => {
  it('formats a valid date as DD Mon YYYY', () => {
    expect(formatPriceCheckedDate('2026-12-15T12:00:00.000Z')).toBe('15 Dec 2026');
  });

  it('returns null for missing or invalid dates', () => {
    expect(formatPriceCheckedDate()).toBeNull();
    expect(formatPriceCheckedDate('')).toBeNull();
    expect(formatPriceCheckedDate('not-a-date')).toBeNull();
  });
});

describe('findCompareAtPriceInput', () => {
  it('preserves the existing compare-at input for auto-fill', () => {
    expect(
      findCompareAtPriceInput([
        { compareAtPrice: '' },
        { compareAtPrice: '149.99' },
        { compareAtPrice: '199.99' },
      ])
    ).toBe('149.99');
  });

  it('returns blank when no compare-at price exists', () => {
    expect(findCompareAtPriceInput([{ compareAtPrice: '' }, {}])).toBe('');
    expect(findCompareAtPriceInput([])).toBe('');
  });
});

describe('price checked date helpers', () => {
  it('round-trips a calendar date without shifting the day', () => {
    expect(toPriceCheckedDateInput('2026-12-15T23:30:00.000Z')).toBe('2026-12-15');
    expect(toPriceCheckedDateInput('nope')).toBe('');
  });

  it('detects sale and regular price changes but ignores offer order', () => {
    expect(hasProductPriceChanged(ORIGINAL, [{ price: 20, originalPrice: 25 }])).toBe(false);
    expect(hasProductPriceChanged(ORIGINAL, [{ price: 19, originalPrice: 25 }])).toBe(true);
    expect(hasProductPriceChanged(ORIGINAL, [{ price: 20, originalPrice: 30 }])).toBe(true);
    expect(
      hasProductPriceChanged(
        { offers: [{ price: 10 }, { price: 20 }], priceCheckedAt: undefined },
        [{ price: 20 }, { price: 10 }]
      )
    ).toBe(false);
  });
});

describe('resolvePriceCheckedAt', () => {
  it('gives a new product the current timestamp', () => {
    expect(
      resolvePriceCheckedAt({
        isNew: true,
        original: null,
        nextOffers: [{ price: 20 }],
        now: NOW,
      })
    ).toBe(NOW.toISOString());
  });

  it('updates the date when only the price changes', () => {
    expect(
      resolvePriceCheckedAt({
        isNew: false,
        original: ORIGINAL,
        nextOffers: [{ price: 18, originalPrice: 25 }],
        now: NOW,
      })
    ).toBe(NOW.toISOString());
  });

  it('preserves the date for title, description or image-only edits', () => {
    expect(
      resolvePriceCheckedAt({
        isNew: false,
        original: ORIGINAL,
        nextOffers: [{ price: 20, originalPrice: 25 }],
        now: NOW,
      })
    ).toBe(ORIGINAL.priceCheckedAt);
  });

  it('leaves legacy products without a date until their price changes', () => {
    const legacy = { ...ORIGINAL, priceCheckedAt: undefined };

    expect(
      resolvePriceCheckedAt({
        isNew: false,
        original: legacy,
        nextOffers: [{ price: 20, originalPrice: 25 }],
        now: NOW,
      })
    ).toBeUndefined();

    expect(
      resolvePriceCheckedAt({
        isNew: false,
        original: legacy,
        nextOffers: [{ price: 17, originalPrice: 25 }],
        now: NOW,
      })
    ).toBe(NOW.toISOString());
  });

  it('honours a manual date override', () => {
    expect(
      resolvePriceCheckedAt({
        isNew: false,
        original: ORIGINAL,
        nextOffers: [{ price: 18, originalPrice: 25 }],
        manualDate: '2026-12-01',
        manualDateTouched: true,
        now: NOW,
      })
    ).toBe('2026-12-01T12:00:00.000Z');
  });

  it('allows an explicit clear when the price did not change', () => {
    expect(
      resolvePriceCheckedAt({
        isNew: false,
        original: ORIGINAL,
        nextOffers: [{ price: 20, originalPrice: 25 }],
        manualDate: '',
        manualDateTouched: true,
        now: NOW,
      })
    ).toBeUndefined();
  });
});
