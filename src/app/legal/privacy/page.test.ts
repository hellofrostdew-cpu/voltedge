import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PrivacyPolicyPage from './page';

function render(): string {
  return renderToStaticMarkup(createElement(PrivacyPolicyPage));
}

describe('privacy policy', () => {
  it('names the real analytics processor and opt-in behaviour', () => {
    const html = render();
    expect(html).toContain('Cloudflare Workers Analytics Engine');
    expect(html).toContain('Analytics are disabled by default');
    expect(html).toContain('Allow analytics');
    expect(html).toContain('three months');
  });

  it('does not claim Vercel hosting or unreleased tracking', () => {
    const html = render();
    expect(html).not.toContain('Vercel');
    expect(html).not.toContain('February 2026');
  });

  it('documents withdrawal and the no-PII guarantees', () => {
    const html = render();
    expect(html).toContain('Analytics settings');
    expect(html).toContain('We do not store your IP address');
    expect(html).toContain('sanitized form of the query');
    expect(html).toContain('session replay');
  });
});
