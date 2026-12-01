'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { slugify } from '@/lib/utils';

interface MarkdownBodyProps {
  content: string;
}

/**
 * Client boundary for the guide body.
 *
 * `react-markdown` uses React hooks internally but does not ship a `'use
 * client'` directive, so it cannot be bundled into an Edge Server Component.
 * Rendering it through this client component keeps the exact same markup and
 * heading ids while letting the guide page run on the Edge runtime.
 */
export function MarkdownBody({ content }: MarkdownBodyProps) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        h2: ({ children }) => {
          const id = slugify(String(children));
          return <h2 id={id}>{children}</h2>;
        },
        h3: ({ children }) => {
          const id = slugify(String(children));
          return <h3 id={id}>{children}</h3>;
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}
