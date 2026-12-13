import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProductDisclaimer } from './ProductDisclaimer';
import { SiteConfigProvider } from '@/components/providers/SiteConfigProvider';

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
    expect(html).toContain('mt-2');
    expect(html).toContain('mb-8');
    expect(html).toContain('max-w-4xl');
    expect(html).toContain('mx-auto');
    expect(html).toContain('border-t');
    expect(html).toContain('border-white/10');
    expect(html).toContain('pt-4');
    expect(html).toContain('text-xs');
    expect(html).toContain('leading-relaxed');
    expect(html).toContain('text-gray-400');
  });

  it('renders nothing when the admin clears the field', () => {
    expect(render('')).toBe('');
  });

  it('renders nothing for whitespace-only values', () => {
    expect(render('   \n\t  ')).toBe('');
  });
});
