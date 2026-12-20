import React from 'react';
import Link from 'next/link';
import { Zap, ShieldAlert } from 'lucide-react';
import { CategoryInfo } from '@/types/product';
import { Guide } from '@/types/guide';
import { SiteCopy } from '@/types/site-config';
import { DEFAULT_SITE_COPY } from '@/lib/store/default-site-config';
import { AnalyticsSettingsLink } from '@/components/analytics/AnalyticsSettingsLink';

interface FooterProps {
  categories: CategoryInfo[];
  guides?: Guide[];
  siteCopy?: SiteCopy;
}

export function Footer({ categories, guides = [], siteCopy = DEFAULT_SITE_COPY }: FooterProps) {
  const copy = siteCopy.footer;
  const disclosure = copy.disclosureText.trim() || DEFAULT_SITE_COPY.footer.disclosureText;
  const footerGuides = [...guides]
    .sort((a, b) => {
      const aDate = a.frontmatter.publishedAt || '';
      const bDate = b.frontmatter.publishedAt || '';
      if (aDate !== bDate) {
        if (!aDate) return 1;
        if (!bDate) return -1;
        return bDate.localeCompare(aDate);
      }
      return a.slug.localeCompare(b.slug);
    })
    .slice(0, 3);

  return (
    <footer className="border-t border-slate-800/80 bg-[#070A10] text-slate-400 mt-20">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {/* FTC Affiliate Compliance Banner — unconditional, never hidden by empty fields. */}
        <div className="mb-10 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 backdrop-blur-md">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-sky-400 shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed text-slate-300">{disclosure}</p>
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
            <p className="text-xs leading-relaxed text-slate-400">{copy.blurb}</p>
          </div>

          {/* Column 2: Categories */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">
              {copy.categoriesHeading}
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
              {copy.guidesHeading}
            </h3>
            <ul className="space-y-2 text-xs">
              {footerGuides.map((guide) => (
                <li key={guide.slug}>
                  <Link href={`/guides/${guide.slug}`} className="hover:text-sky-400 transition">
                    {guide.frontmatter.title}
                  </Link>
                </li>
              ))}
              {footerGuides.length === 0 && (
                <li>
                  <Link href="/guides" className="hover:text-sky-400 transition">
                    {copy.guidesFallbackLabel}
                  </Link>
                </li>
              )}
            </ul>
          </div>

          {/* Column 4: Legal & Compliance */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3">
              {copy.legalHeading}
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/about" className="hover:text-sky-400 transition">
                  {copy.aboutLabel}
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-sky-400 transition">
                  {copy.contactLabel}
                </Link>
              </li>
              <li>
                <Link href="/legal/affiliate-disclosure" className="hover:text-sky-400 transition">
                  {copy.affiliateLabel}
                </Link>
              </li>
              <li>
                <Link href="/legal/privacy" className="hover:text-sky-400 transition">
                  {copy.privacyLabel}
                </Link>
              </li>
              <li>
                <Link href="/legal/terms" className="hover:text-sky-400 transition">
                  {copy.termsLabel}
                </Link>
              </li>
              <li>
                <AnalyticsSettingsLink label={copy.analyticsSettingsLabel} />
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-800/80 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} {copy.copyrightName}. {copy.rightsLabel}</p>
          <div className="flex items-center gap-4">
            <p className="hidden sm:inline">{copy.priceNote}</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
