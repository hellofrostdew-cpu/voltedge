import React from 'react';
import { DeepLinkBuilder } from '@/components/admin/DeepLinkBuilder';

export const runtime = 'edge';

export const dynamic = 'force-dynamic';

export default function AdminAffiliatePage() {
  const publisherId = process.env.NEXT_PUBLIC_AWIN_PUBLISHER_ID || '3117636';
  return <DeepLinkBuilder publisherId={publisherId} />;
}
