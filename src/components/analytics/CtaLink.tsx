'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { trackEvent, type AnalyticsSourcePageType } from '@/lib/analytics';

export function CtaLink({
  href,
  className,
  children,
  ctaName,
  ctaLocation,
  sourceProductSlug,
  sourceGuideSlug,
  sourcePageType,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  ctaName: string;
  ctaLocation: string;
  sourceProductSlug?: string;
  sourceGuideSlug?: string;
  sourcePageType?: AnalyticsSourcePageType;
}) {
  return (
    <Link
      href={href}
      className={className}
      onClick={() =>
        trackEvent(
          'cta_click',
          { ctaName, ctaLocation, destinationPath: href, sourceProductSlug, sourceGuideSlug },
          { sourceProductSlug, sourceGuideSlug, sourcePageType, sourcePlacement: 'product-main' }
        )
      }
    >
      {children}
    </Link>
  );
}
