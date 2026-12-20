import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ContactPage, { metadata } from './page';

function render(): string {
  return renderToStaticMarkup(createElement(ContactPage));
}

describe('contact page', () => {
  it('uses the approved title, description, canonical and indexing metadata', () => {
    expect(metadata.title).toEqual({
      absolute: 'Contact VoltEdge | Corrections, Feedback and Business Inquiries',
    });
    expect(metadata.description).toBe(
      'Contact VoltEdge about product corrections, broken links, privacy questions, feedback, or relevant business inquiries.'
    );
    expect(metadata.alternates?.canonical).toBe('/contact');
    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it('renders the approved H1, sections and help list', () => {
    const html = render();
    expect(html).toContain('>Contact VoltEdge</h1>');
    expect(html).toContain('Get in touch');
    expect(html).toContain('What we can help with');
    expect(html).toContain('Incorrect product information');
    expect(html).toContain('Orders, shipping and returns');
    expect(html).toContain('Privacy');
    expect(html).toContain('Response times');
  });

  it('renders an email-only contact with a mailto link and privacy link', () => {
    const html = render();
    expect(html).toContain('href="mailto:hellofrostdew@gmail.com"');
    expect(html).toContain('hellofrostdew@gmail.com');
    expect(html).toContain('href="/legal/privacy"');
    expect(html).not.toContain('<form');
  });

  it('does not promise a response time', () => {
    expect(render()).toContain('we do not guarantee a response');
  });
});
