import React from 'react';
import { cn } from '@/lib/utils';

interface AffiliateLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  children: React.ReactNode;
  className?: string;
}

export function AffiliateLink({ href, children, className, ...props }: AffiliateLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="nofollow sponsored noopener noreferrer"
      className={cn('inline-flex items-center justify-center transition-all', className)}
      {...props}
    >
      {children}
    </a>
  );
}
