import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildFaqSchema, extractFaqItems } from './faq';

describe('FAQ markdown extraction', () => {
  it('extracts questions and plain-text answers only from the FAQ section', () => {
    const markdown = `
## Before
### Not a question
No.

## FAQ

### Is this **safe**?
Yes. Read [details](/guides/example) for more.

### What about _formatting_?
It remains readable.

## After
### Not included
No.
`;
    expect(extractFaqItems(markdown)).toEqual([
      { question: 'Is this safe?', answer: 'Yes. Read details for more.' },
      { question: 'What about formatting?', answer: 'It remains readable.' },
    ]);
  });

  it('emits valid FAQPage JSON-LD', () => {
    const schema = buildFaqSchema([{ question: 'Q?', answer: 'A.' }]);
    expect(schema['@type']).toBe('FAQPage');
    expect(schema.mainEntity).toEqual([
      {
        '@type': 'Question',
        name: 'Q?',
        acceptedAnswer: { '@type': 'Answer', text: 'A.' },
      },
    ]);
  });

  it('finds FAQ in the expanded guides', () => {
    const guide = readFileSync('content/guides/best-gan-chargers-2026.md', 'utf8');
    expect(extractFaqItems(guide).length).toBeGreaterThan(0);
  });
});
