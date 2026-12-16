import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProductDisclaimer } from './ProductDisclaimer';
import { SiteConfigProvider } from '@/components/providers/SiteConfigProvider';
import { DEFAULT_AFFILIATE_DISCLOSURE_TEXT } from '@/lib/store/default-site-config';

function render(text: string): string {
  return renderToStaticMarkup(
    <SiteConfigProvider categories={[]} affiliateDisclosureText={text}>
      <ProductDisclaimer />
    </SiteConfigProvider>
  );
}

describe('ProductDisclaimer', () => {
  it('renders the disclosure text with the required styling', () => {
    const html = render('We may earn a commission from purchases made through links.');

    expect(html).toContain('We may earn a commission');
    expect(html).toContain('my-2');
    expect(html).toContain('max-w-4xl');
    expect(html).toContain('mx-auto');
    expect(html).toContain('border-t');
    expect(html).toContain('border-white/10');
    expect(html).toContain('pt-2');
    expect(html).toContain('text-xs');
    expect(html).toContain('leading-relaxed');
    expect(html).toContain('text-gray-400');
  });

  it('falls back to compiled legal text when the stored value is blank', () => {
    const html = render('');
    expect(html).toContain(DEFAULT_AFFILIATE_DISCLOSURE_TEXT);
    expect(html).not.toBe('');
  });

  it('falls back for whitespace-only values', () => {
    const html = render('   \n\t  ');
    expect(html).toContain(DEFAULT_AFFILIATE_DISCLOSURE_TEXT);
  });
});
