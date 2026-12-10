import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const analyticsMocks = vi.hoisted(() => ({ trackEvent: vi.fn() }));

vi.mock('@/lib/analytics', () => ({ trackEvent: analyticsMocks.trackEvent }));

import { AffiliateLink } from './AffiliateLink';
import type { AffiliateClickPayload } from '@/lib/analytics';

const analytics: AffiliateClickPayload = {
  productSlug: 'p',
  productName: 'Product',
  category: 'desk-setup',
  offerStoreName: 'Merchant',
  network: 'aliexpress',
  inStock: true,
  placement: 'card',
  clickref: 've_p_merchant_card',
  currency: 'USD',
};

function invokeOnClick(link: React.ReactElement, event?: { preventDefault: () => void; stopPropagation: () => void }): void {
  const onClick = (link.props as React.AnchorHTMLAttributes<HTMLAnchorElement>).onClick;
  onClick?.(event as React.MouseEvent<HTMLAnchorElement>);
}

beforeEach(() => vi.clearAllMocks());

describe('AffiliateLink instrumentation safety', () => {
  it('renders unchanged safe external link + required rel + target + href + class', () => {
    const html = renderToStaticMarkup(
      AffiliateLink({
        href: 'https://merchant.example',
        className: 'x',
        analytics,
        children: 'Check Deal',
      })
    );
    expect(html).toContain('href="https://merchant.example"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="nofollow sponsored noopener noreferrer"');
    expect(html).toContain('class="inline-flex items-center justify-center transition-all x"');
  });

  it('emits affiliate_click once and preserves incoming onClick', () => {
    const onClick = vi.fn();
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    const link = AffiliateLink({ href: 'https://merchant.example', analytics, onClick, children: 'Go' });
    invokeOnClick(link as React.ReactElement, event);

    expect(analyticsMocks.trackEvent).toHaveBeenCalledTimes(1);
    expect(analyticsMocks.trackEvent).toHaveBeenCalledWith('affiliate_click', analytics);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledWith(event);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.stopPropagation).not.toHaveBeenCalled();
  });

  it('does not emit analytics when no payload is supplied + no onClick regression', () => {
    const link = AffiliateLink({ href: '/x', children: 'Go' });
    invokeOnClick(link as React.ReactElement, { preventDefault: vi.fn(), stopPropagation: vi.fn() });
    expect(analyticsMocks.trackEvent).not.toHaveBeenCalled();
  });
});
