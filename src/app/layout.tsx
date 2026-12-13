import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AnnouncementBar } from '@/components/layout/AnnouncementBar';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { SiteConfigProvider } from '@/components/providers/SiteConfigProvider';
import { getSiteConfigSafe } from '@/lib/data/site-config';
import { getAllProducts } from '@/lib/data/products';
import { getSiteUrl } from '@/lib/site-url';
import { DEFAULT_LOCALE, LOCALE_DIRECTION } from '@/lib/i18n/config';
import { JsonLd } from '@/components/seo/JsonLd';
import { CloudflareAnalytics } from '@/components/analytics/CloudflareAnalytics';
import { ConsentBanner } from '@/components/analytics/ConsentBanner';
import { AnalyticsProviderBootstrap } from '@/components/analytics/AnalyticsProviderBootstrap';
import { buildOrganizationSchema, buildWebsiteSchema } from '@/lib/structured-data';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
});

/**
 * Site copy, categories and product data are edited live from /admin, so the
 * whole tree renders per-request. At this content volume the cost is nil and it
 * guarantees an admin save is visible on the next page load.
 */
export const runtime = 'edge';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: 'VoltEdge | Next-Gen Smart Tech, GaN Chargers & Desk Essentials',
    template: '%s | VoltEdge Hardware Lab',
  },
  description:
    'Independent hardware curation for 140W+ GaN III fast chargers, Qi2 15W MagSafe stations, asymmetric monitor light bars, and Thunderbolt 4 desk setups.',
  keywords: [
    'GaN Charger',
    'UGREEN Nexode Pro',
    'Anker MagGo Qi2',
    'Monitor Light Bar',
    'Thunderbolt 4 Dock',
    'Desk Setup Accessories',
  ],
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'VoltEdge',
    title: 'VoltEdge — Next-Gen Smart Tech & Desk Essentials',
    description:
      'Compare verified deals on 160W GaN chargers, Qi2 MagSafe docks, and studio workspace gear.',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [config, products] = await Promise.all([getSiteConfigSafe(), getAllProducts()]);

  return (
    <html lang={DEFAULT_LOCALE} dir={LOCALE_DIRECTION[DEFAULT_LOCALE]} className="dark">
      <body className={`${inter.className} min-h-screen flex flex-col bg-[#0B0F17] text-slate-50 antialiased`}>
        <JsonLd data={[buildOrganizationSchema(), buildWebsiteSchema()]} />
        <CloudflareAnalytics />
        <SiteConfigProvider
          categories={config.categories}
          affiliateDisclosureText={config.affiliateDisclosureText}
        >
          <AnnouncementBar config={config.announcement} products={products} />
          <Header />
          <main className="flex-1">{children}</main>
          <Footer categories={config.categories} />
          <AnalyticsProviderBootstrap />
          <ConsentBanner />
        </SiteConfigProvider>
      </body>
    </html>
  );
}
