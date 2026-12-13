'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  BarChart3,
  Package,
  Type,
  BookOpen,
  Link2,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Zap,
  ShieldAlert,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/admin/products', label: 'Products', icon: Package },
  { href: '/admin/content', label: 'Site Content', icon: Type },
  { href: '/admin/guides', label: 'Guides', icon: BookOpen },
  { href: '/admin/affiliate', label: 'Affiliate Links', icon: Link2 },
];

export function AdminShell({
  children,
  writable,
}: {
  children: React.ReactNode;
  writable: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
    } finally {
      router.replace('/admin/login');
      router.refresh();
    }
  };

  const nav = (
    <nav className="space-y-1">
      {NAV.map((item) => {
        const active =
          item.href === '/admin' ? pathname === '/admin' : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={cn(
              'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition',
              active
                ? 'border border-sky-400/30 bg-sky-500/10 text-sky-300'
                : 'border border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-white'
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#0B0F17]">
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-slate-800 bg-[#0B0F17]/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/admin" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-purple-500 text-slate-950">
            <Zap className="h-4 w-4 fill-slate-950" />
          </span>
          <span className="text-sm font-extrabold text-white">
            Volt<span className="text-sky-400">Edge</span>{' '}
            <span className="text-slate-500">/ admin</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label="Toggle admin menu"
          className="rounded-lg border border-slate-800 p-2 text-slate-300"
        >
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto flex max-w-[1600px]">
        {/* Sidebar */}
        <aside
          className={cn(
            'fixed inset-x-0 top-[57px] z-30 border-b border-slate-800 bg-[#070A10] p-4 lg:sticky lg:top-0 lg:z-auto lg:block lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r lg:px-4 lg:py-6',
            open ? 'block' : 'hidden'
          )}
        >
          <Link href="/admin" className="mb-6 hidden items-center gap-2 lg:flex">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-purple-500 text-slate-950 shadow-electric-glow">
              <Zap className="h-5 w-5 fill-slate-950" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-base font-extrabold text-white">
                Volt<span className="text-sky-400">Edge</span>
              </span>
              <span className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Admin Console
              </span>
            </span>
          </Link>

          {nav}

          <div className="mt-6 space-y-2 border-t border-slate-800 pt-4">
            <Link
              href="/"
              target="_blank"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition hover:text-white"
            >
              <ExternalLink className="h-4 w-4" /> View live site
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition hover:text-rose-300 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" /> {loggingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>

          {!writable && (
            <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-200">
              <ShieldAlert className="mb-1 h-3.5 w-3.5" />
              The database is not writable right now. Admin saves will fail until{' '}
              <code>SUPABASE_URL</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code> are valid and the
              key has write access.
            </div>
          )}
        </aside>

        {/* Content */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
