import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { isAdminRequest } from '@/lib/auth-guard';
import { assertWritable } from '@/lib/store/db';

export const runtime = 'edge';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
};

async function storeIsWritable(): Promise<boolean> {
  try {
    await assertWritable();
    return true;
  } catch {
    return false;
  }
}

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Middleware already gates /admin/*; this is defence in depth for direct
  // server renders and any future middleware matcher changes.
  if (!(await isAdminRequest())) {
    redirect('/admin/login');
  }

  return <AdminShell writable={await storeIsWritable()}>{children}</AdminShell>;
}
