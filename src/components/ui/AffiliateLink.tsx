'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { trackEvent, type AffiliateClickPayload } from '@/lib/analytics';

interface AffiliateLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  children: React.ReactNode;
  className?: string;
  /** Optional event payload. Existing `onClick`, `rel`, `href`, and `target` are preserved. */
  analytics?: AffiliateClickPayload;
}

export function AffiliateLink({ href, children, className, analytics, onClick, ...props }: AffiliateLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="nofollow sponsored noopener noreferrer"
      className={cn('inline-flex items-center justify-center transition-all', className)}
      {...props}
      onClick={(event) => {
        if (analytics) trackEvent('affiliate_click', analytics);
        onClick?.(event);
      }}
    >
      {children}
    </a>
  );
}
