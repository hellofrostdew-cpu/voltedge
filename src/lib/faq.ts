export interface FaqItem {
  question: string;
  answer: string;
}

function plainText(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Extracts a `## FAQ` section of `### Question` + answer blocks. */
export function extractFaqItems(markdown: string): FaqItem[] {
  const faqMatch = markdown.match(/^##[ \t]+FAQ[ \t]*$/m);
  if (!faqMatch || faqMatch.index === undefined) return [];

  const afterHeading = markdown.slice(faqMatch.index + faqMatch[0].length);
  const nextSection = afterHeading.search(/^##[ \t]+/m);
  const section = nextSection === -1 ? afterHeading : afterHeading.slice(0, nextSection);
  const chunks = section.split(/^###[ \t]+/m).slice(1);
  const items: FaqItem[] = [];

  for (const chunk of chunks) {
    const newline = chunk.indexOf('\n');
    if (newline === -1) continue;
    const question = plainText(chunk.slice(0, newline));
    const answer = plainText(chunk.slice(newline + 1));
    if (question && answer) items.push({ question, answer });
  }

  return items;
}

export function buildFaqSchema(items: FaqItem[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}
