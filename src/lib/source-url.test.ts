import { describe, expect, it } from 'vitest';
import { canonicalSourceUrl, sourceUrlsMatch } from './source-url';

describe('canonicalSourceUrl', () => {
  it('strips tracking, fragments, www and trailing slash while keeping meaningful query', () => {
    expect(
      canonicalSourceUrl(
        'HTTP://WWW.Example.com/product/?utm_source=x&gclid=y&color=black&fbclid=z#reviews'
      )
    ).toBe('https://example.com/product?color=black');
  });

  it('unwraps Awin destinations', () => {
    const destination = encodeURIComponent('https://www.example.com/p?utm_source=awin&id=4');
    expect(canonicalSourceUrl(`https://www.awin1.com/cread.php?ued=${destination}&clickref=x`)).toBe(
      'https://example.com/p?id=4'
    );
  });

  it('canonicalises AliExpress item URLs to one numeric item id', () => {
    expect(
      canonicalSourceUrl(
        'https://www.aliexpress.com/item/123456789.html?spm=abc&pdp_npi=4&_t=x#reviews'
      )
    ).toBe('https://www.aliexpress.us/item/123456789.html');
    expect(
      sourceUrlsMatch(
        'https://www.aliexpress.us/item/123456789.html?utm_source=x',
        'https://www.aliexpress.com/item/123456789.html?spm=y'
      )
    ).toBe(true);
  });

  it('unwraps nested AliExpress affiliate destinations', () => {
    const inner = encodeURIComponent('https://www.aliexpress.us/item/987654.html?spm=x');
    const target = encodeURIComponent(`https://s.click.aliexpress.com/deep_link.htm?dl_target_url=${inner}`);
    expect(canonicalSourceUrl(`https://www.awin1.com/cread.php?ued=${target}`)).toBe(
      'https://www.aliexpress.us/item/987654.html'
    );
  });

  it('rejects invalid and non-http URLs', () => {
    expect(canonicalSourceUrl('javascript:alert(1)')).toBeNull();
    expect(canonicalSourceUrl('not a url at all ::::')).toBeNull();
    expect(canonicalSourceUrl('')).toBeNull();
  });
});
