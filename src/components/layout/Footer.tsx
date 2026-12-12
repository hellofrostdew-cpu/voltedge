import React from 'react';
import Link from 'next/link';
import { Zap, ShieldAlert, ExternalLink, Lock } from 'lucide-react';
import { CategoryInfo } from '@/types/product';
import { AnalyticsSettingsLink } from '@/components/analytics/AnalyticsSettingsLink';

export function Footer({ categories }: { categories: CategoryInfo[] }) {
  return (
    <footer className="border-t border-slate-800/80 bg-[#070A10] text-slate-400 mt-20">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {/* FTC Affiliate Compliance Banner — intentionally hardcoded, never editable from the admin */}
        <div className="mb-10 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 backdrop-blur-md">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-sky-400 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-slate-300">
              <strong className="text-white">FTC Affiliate Disclosure:</strong> VoltEdge is an independent hardware curation publication. We participate in the{' '}
              <span className="text-sky-300 font-medium">Awin Affiliate Network</span> (Publisher ID: 3117636) and partner programs with UGREEN, Anker, and AliExpress US. When you click outbound links marked with <ExternalLink className="inline h-3 w-3" /> and make a purchase, we may earn a commission at zero additional cost to you.
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          {/* Column 1: Brand */}
          <div className="space-y-3">
            <Link href="/" className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-purple-500 text-slate-950">
                <Zap className="h-4 w-4 fill-slate-950" />
              </div>
              <span className="text-lg font-extrabold text-white">
                Volt<span className="text-sky-400">Edge</span>
              </span>
            </Link>
            <p className="text-xs leading-relaxed text-slate-400">
              Next-generation curation for GaN III power electronics, Qi2 15W MagSafe stations, asymmetric monitor lighting, and high-bandwidth Thunderbolt 4 workspaces.
            </p>
          </div>

          {/* Column 2: Categories */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">
              Curated Categories
            </h3>
            <ul className="space-y-2 text-xs">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link href={`/catalog?category=${cat.id}`} className="hover:text-sky-400 transition">
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Buying Guides */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">
              Engineering Guides
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/guides/best-gan-chargers-2026" className="hover:text-sky-400 transition">
                  Best GaN III Fast Chargers (2026)
                </Link>
              </li>
              <li>
                <Link href="/guides/ultimate-magsafe-desk-setup" className="hover:text-sky-400 transition">
                  Qi2 MagSafe & TB4 Desk Setup Guide
                </Link>
              </li>
              <li>
                <Link href="/guides/monitor-light-bar-guide" className="hover:text-sky-400 transition">
                  Asymmetric Monitor Light Bar Science
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Legal & Compliance */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">
              Legal & Transparency
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/legal/affiliate-disclosure" className="hover:text-sky-400 transition">
                  Affiliate Disclosure (FTC)
                </Link>
              </li>
              <li>
                <Link href="/legal/privacy" className="hover:text-sky-400 transition">
                  Privacy & Cookie Policy
                </Link>
              </li>
              <li>
                <Link href="/legal/terms" className="hover:text-sky-400 transition">
                  Terms of Service
                </Link>
              </li>
              <li>
                <AnalyticsSettingsLink />
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-800/80 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} VoltEdge Hardware Lab. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <p className="hidden sm:inline">Prices and availability verified via Awin Product Feeds.</p>
            <Link
              href="/admin/login"
              aria-label="Admin access"
              title="Admin access"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-800/80 px-2 py-1 text-[11px] text-slate-600 transition hover:border-slate-700 hover:text-slate-400"
            >
              <Lock className="h-3 w-3" /> Admin
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
