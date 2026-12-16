import React from 'react';
import { List } from 'lucide-react';
import { GuideHeading } from '@/types/guide';

interface TableOfContentsProps {
  headings: GuideHeading[];
  headingLabel?: string;
}

export function TableOfContents({ headings, headingLabel = 'In This Buying Guide' }: TableOfContentsProps) {
  if (headings.length === 0) return null;

  return (
    <nav
      aria-label="Table of Contents"
      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 backdrop-blur-md"
    >
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400 mb-3">
        <List className="h-4 w-4" /> {headingLabel}
      </div>
      <ul className="space-y-2.5 text-xs">
        {headings.map((heading) => (
          <li
            key={heading.id}
            className={heading.level === 3 ? 'pl-4' : ''}
          >
            <a
              href={`#${heading.id}`}
              className="text-slate-300 hover:text-sky-400 transition-colors block leading-snug"
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
