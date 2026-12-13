import React from 'react';
import type { Metadata } from 'next';
import { AnalyticsDashboard } from '@/components/admin/AnalyticsDashboard';
import {
  AnalyticsQueryError,
  getAnalyticsSnapshot,
  type AnalyticsSnapshot,
} from '@/lib/analytics/engine-query';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Analytics · Admin',
  robots: { index: false, follow: false },
};

export default async function AdminAnalyticsPage() {
  let initial: AnalyticsSnapshot | null = null;
  let initialError: string | null = null;

  try {
    initial = await getAnalyticsSnapshot('24h');
  } catch (error) {
    initialError =
      error instanceof AnalyticsQueryError
        ? error.message
        : 'Analytics is unavailable right now. Check the server logs for details.';
  }

  return <AnalyticsDashboard initial={initial} initialError={initialError} />;
}
