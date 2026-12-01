import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Zap } from 'lucide-react';
import { LoginForm } from '@/components/admin/LoginForm';
import { isAdminRequest } from '@/lib/auth-guard';

export const runtime = 'edge';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Sign In',
  robots: { index: false, follow: false },
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function AdminLoginPage({ searchParams }: LoginPageProps) {
  if (await isAdminRequest()) {
    redirect('/admin');
  }

  const { next } = await searchParams;
  const nextPath = next && next.startsWith('/admin') && !next.startsWith('/admin/login') ? next : '/admin';

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0B0F17] px-4 py-12">
      <div className="pointer-events-none absolute inset-0 bg-glow-radial" />
      <div className="pointer-events-none absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-purple-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 top-1/4 h-72 w-72 rounded-full bg-sky-500/20 blur-3xl" />

      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-purple-500 text-slate-950 shadow-electric-glow">
            <Zap className="h-6 w-6 fill-slate-950" />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-white">
            Volt<span className="text-sky-400">Edge</span> Console
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Restricted area — authorised editors only.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-2xl backdrop-blur-md">
          <LoginForm nextPath={nextPath} />
        </div>

        <div className="mt-6 flex justify-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 transition hover:text-slate-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to site
          </Link>
        </div>
      </div>
    </div>
  );
}
