import React from 'react';
import { ContentEditor } from '@/components/admin/ContentEditor';
import { getSiteConfig } from '@/lib/store/site-config';

export const runtime = 'edge';

export const dynamic = 'force-dynamic';

export default async function AdminContentPage() {
  const config = await getSiteConfig();
  return <ContentEditor initialConfig={config} />;
}
