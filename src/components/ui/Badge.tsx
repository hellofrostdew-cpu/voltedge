import React from 'react';
import { cn } from '@/lib/utils';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'electric' | 'violet' | 'emerald' | 'slate';
  className?: string;
}

export function Badge({ children, variant = 'electric', className }: BadgeProps) {
  const variants = {
    electric: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
    violet: 'bg-purple-500/15 text-purple-300 border-purple-400/30',
    emerald: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50',
    slate: 'bg-slate-800/90 text-slate-300 border-slate-700',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide',
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
