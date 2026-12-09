import { describe, expect, it } from 'vitest';
import { imageUrlSchema, safeHrefSchema } from './schemas';

describe('safeHrefSchema', () => {
  it('accepts same-origin paths and http(s) URLs', () => {
    expect(safeHrefSchema.safeParse('/catalog').success).toBe(true);
    expect(safeHrefSchema.safeParse('/legal/privacy').success).toBe(true);
    expect(safeHrefSchema.safeParse('https://example.com/deal').success).toBe(true);
    expect(safeHrefSchema.safeParse('http://example.com').success).toBe(true);
  });

  it('rejects script and protocol-relative URLs', () => {
    expect(safeHrefSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(safeHrefSchema.safeParse('data:text/html,hi').success).toBe(false);
    expect(safeHrefSchema.safeParse('//evil.example').success).toBe(false);
    expect(safeHrefSchema.safeParse('').success).toBe(false);
  });
});

describe('imageUrlSchema', () => {
  it('accepts https URLs and single-slash paths', () => {
    expect(imageUrlSchema.safeParse('https://cdn.example.com/a.jpg').success).toBe(true);
    expect(imageUrlSchema.safeParse('/images/a.jpg').success).toBe(true);
  });

  it('rejects protocol-relative paths and non-https URLs', () => {
    expect(imageUrlSchema.safeParse('//evil.example/a.jpg').success).toBe(false);
    expect(imageUrlSchema.safeParse('http://cdn.example.com/a.jpg').success).toBe(false);
    expect(imageUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
  });
});
