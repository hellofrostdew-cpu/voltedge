import { describe, expect, it } from 'vitest';
import { extractPage } from './extract';

describe('extractPage fallbacks', () => {
  it('uses multiple title sources instead of giving up on a missing title tag', () => {
    const page = extractPage('<main><h1>GaN Desk Charger</h1></main>', 'https://example.com/p');
    expect(page.title).toBe('GaN Desk Charger');
    expect(page.extractionTrace.some((entry) => entry.field === 'title' && entry.source === 'h1' && entry.result === 'hit')).toBe(
      true
    );
  });

  it('falls back to a substantial paragraph when meta descriptions are absent', () => {
    const paragraph =
      'This compact charger uses gallium nitride to provide reliable USB-C Power Delivery for a laptop, tablet, and phone without excessive heat.';
    const page = extractPage(
      `<html><head><title>Charger</title></head><body><p>${paragraph}</p></body></html>`,
      'https://example.com/p'
    );
    expect(page.description).toBe(paragraph);
    expect(
      page.extractionTrace.some(
        (entry) => entry.field === 'description' && entry.source === 'first-long-paragraph' && entry.result === 'hit'
      )
    ).toBe(true);
  });

  it('reads image and brand fallbacks while leaving missing fields null', () => {
    const page = extractPage(
      `<meta property="og:image" content="/charger.jpg"><meta property="product:brand" content="Example"><h1>Charger</h1>`,
      'https://example.com/products/charger'
    );
    expect(page.images[0]).toBe('https://example.com/charger.jpg');
    expect(page.brand).toBe('Example');
    expect(page.price).toBeNull();
    expect(page.description).toBeNull();
  });
});
