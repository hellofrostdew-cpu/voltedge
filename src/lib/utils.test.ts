import { describe, expect, it } from 'vitest';
import { formatDecimalForInput, parseDecimal, slugify } from './utils';

describe('formatDecimalForInput', () => {
  it('uses period decimals', () => {
    expect(formatDecimalForInput(1.09)).toBe('1.09');
    expect(formatDecimalForInput(9.55)).toBe('9.55');
    expect(formatDecimalForInput('1,09')).toBe('1.09');
    expect(formatDecimalForInput('4,8')).toBe('4.8');
  });
});

describe('parseDecimal', () => {
  it('accepts comma and period forms', () => {
    expect(parseDecimal('1,09')).toBe(1.09);
    expect(parseDecimal('9.55')).toBe(9.55);
  });

  it('rejects non-numeric input', () => {
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal(null)).toBeNull();
  });
});

describe('slugify', () => {
  it('treats punctuation as word separators', () => {
    expect(slugify('240W USB C to Type C Cable,Dual 540° Rotating')).toBe(
      '240w-usb-c-to-type-c-cable-dual-540-rotating'
    );
  });
});
