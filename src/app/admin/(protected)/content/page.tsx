import React from 'react';
import { ContentEditor } from '@/components/admin/ContentEditor';
import { getSiteConfig } from '@/lib/store/site-config';

export const dynamic = 'force-dynamic';

export default function AdminContentPage() {
  return <ContentEditor initialConfig={getSiteConfig()} />;
}
