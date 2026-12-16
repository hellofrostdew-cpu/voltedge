import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AnnouncementBar } from '@/components/layout/AnnouncementBar';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { SiteConfigProvider } from '@/components/providers/SiteConfigProvider';
import { DEFAULT_SITE_CONFIG } from '@/lib/store/default-site-config';
import { DEFAULT_LOCALE, LOCALE_DIRECTION } from '@/lib/i18n/config';
import NotFound from './not-found';

/**
 * App-wide 404 document.
 *
 * Next 15.5 renders `not-found.tsx` through the root layout, and because that
 * layout is `force-dynamic` the generated `/_not-found` route always becomes a
 * Node.js function, which `next-on-pages` rejects. `global-not-found` is the
 * documented escape hatch: it replaces the root layout for the 404 route only,
 * so the route stays static while every normal page keeps rendering live admin
 * data.
 *
 * The chrome is reproduced with the compiled-in defaults. Unknown URLs still
 * show the same branded header, announcement bar, 404 card and footer; only
 * admin edits to the announcement/footer copy are not reflected on this one
 * route.
 */
export const runtime = 'edge';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: '404 — Page Not Found | VoltEdge',
  description:
    'The page you requested could not be found. Browse the VoltEdge catalog or return home.',
};

export default function GlobalNotFound() {
  return (
    <html lang={DEFAULT_LOCALE} dir={LOCALE_DIRECTION[DEFAULT_LOCALE]} className="dark">
      <body
        className={`${inter.className} min-h-screen flex flex-col bg-[#0B0F17] text-slate-50 antialiased`}
      >
        <SiteConfigProvider
          categories={DEFAULT_SITE_CONFIG.categories}
          affiliateDisclosureText={DEFAULT_SITE_CONFIG.affiliateDisclosureText}
          siteCopy={DEFAULT_SITE_CONFIG.siteCopy}
        >
          <AnnouncementBar config={DEFAULT_SITE_CONFIG.announcement} />
          <Header />
          <main className="flex-1">
            <NotFound />
          </main>
          <Footer categories={DEFAULT_SITE_CONFIG.categories} siteCopy={DEFAULT_SITE_CONFIG.siteCopy} />
        </SiteConfigProvider>
      </body>
    </html>
  );
}
