import { describe, expect, it } from 'vitest';
import {
  buildAwinLink,
  buildClickRef,
  resolveOfferTrackingUrl,
} from './affiliate';
import type { StoreOffer } from '@/types/product';

function offer(overrides: Partial<StoreOffer> = {}): StoreOffer {
  return {
    storeName: 'AliExpress US',
    network: 'aliexpress',
    price: 49.99,
    url: 'https://www.aliexpress.com/item/123.html',
    inStock: true,
    ...overrides,
  };
}

describe('buildClickRef', () => {
  it('normalises store and placement into a compact token', () => {
    expect(buildClickRef('gan-charger', 'AliExpress US', 'product-main')).toBe(
      've_gan-charger_aliexpressus_productmain'
    );
  });
});

describe('resolveOfferTrackingUrl', () => {
  it('wraps affiliate networks in an Awin link with our clickref', () => {
    const url = resolveOfferTrackingUrl(offer(), 'gan-charger', 'card');
    expect(url).toContain('awin1.com/cread.php');
    expect(decodeURIComponent(url)).toContain('clickref=ve_gan-charger_aliexpressus_card');
    expect(decodeURIComponent(url)).toContain('ued=https://www.aliexpress.com/item/123.html');
  });

  it('replaces the clickref on an existing Awin URL', () => {
    const url = resolveOfferTrackingUrl(
      offer({
        network: 'awin',
        url: 'https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&clickref=old&ued=https%3A%2F%2Fexample.com',
      }),
      'gan-charger',
      'guide'
    );
    expect(url).toContain('clickref=ve_gan-charger_aliexpressus_guide');
    expect(url).not.toContain('clickref=old');
  });

  it('leaves direct merchant links untouched', () => {
    const direct = 'https://store.example.com/product';
    expect(
      resolveOfferTrackingUrl(offer({ network: 'direct', url: direct }), 'gan-charger', 'card')
    ).toBe(direct);
  });
});

describe('buildAwinLink', () => {
  it('encodes the destination so query strings survive', () => {
    const url = buildAwinLink('https://example.com/a?b=1&c=2', '6378', 'ref');
    expect(url).toContain('ued=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1%26c%3D2');
  });
});
