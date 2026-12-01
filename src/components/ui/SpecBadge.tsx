import React from 'react';
import { cn } from '@/lib/utils';

interface SpecBadgeProps {
  label?: string;
  value: string;
  highlight?: boolean;
  className?: string;
}

export function SpecBadge({ label, value, highlight = false, className }: SpecBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors',
        highlight
          ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
          : 'border-slate-700/80 bg-slate-800/80 text-slate-300',
        className
      )}
    >
      {label && <span className="text-slate-400">{label}:</span>}
      <span>{value}</span>
    </span>
  );
}
