import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AnnouncementBar } from '@/components/layout/AnnouncementBar';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { SiteConfigProvider } from '@/components/providers/SiteConfigProvider';
import { getSiteConfigSafe } from '@/lib/data/site-config';
import { getAllProducts } from '@/lib/data/products';
import { getAllGuidesSafe } from '@/lib/guides';
import { getSiteUrl } from '@/lib/site-url';
import { DEFAULT_LOCALE, LOCALE_DIRECTION } from '@/lib/i18n/config';
import { JsonLd } from '@/components/seo/JsonLd';
import { CloudflareAnalytics } from '@/components/analytics/CloudflareAnalytics';
import { ConsentBanner } from '@/components/analytics/ConsentBanner';
import { AnalyticsProviderBootstrap } from '@/components/analytics/AnalyticsProviderBootstrap';
import { buildOrganizationSchema, buildWebsiteSchema } from '@/lib/structured-data';
import {
  DEFAULT_OG_DESCRIPTION,
  DEFAULT_OG_TITLE,
  SHARE_IMAGE,
  SHARE_IMAGE_ALT,
  SHARE_IMAGE_PATH,
  SITE_NAME,
} from '@/lib/seo';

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
    default: 'VoltEdge | Curated Tech Deals, GaN Chargers & Desk Gear',
    template: '%s | VoltEdge',
  },
  description:
    'Curated GaN chargers, Qi2 MagSafe stations, monitor light bars, and Thunderbolt 4 workspace gear with checked prices and check dates.',
  keywords: [
    'GaN Charger',
    'UGREEN Nexode Pro',
    'Anker MagGo Qi2',
    'Monitor Light Bar',
    'Thunderbolt 4 Dock',
    'Desk Setup Accessories',
  ],
  verification: {
    google: 'BTavdqRKFS1-IkQ-9C2Wild7UFWpbI1DPRY1ahDaKJ8',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-32x32.png', type: 'image/png', sizes: '32x32' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: SITE_NAME,
    title: DEFAULT_OG_TITLE,
    description: DEFAULT_OG_DESCRIPTION,
    images: [SHARE_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    images: [{ url: SHARE_IMAGE_PATH, alt: SHARE_IMAGE_ALT }],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [config, products, guides] = await Promise.all([
    getSiteConfigSafe(),
    getAllProducts(),
    getAllGuidesSafe(),
  ]);

  return (
    <html lang={DEFAULT_LOCALE} dir={LOCALE_DIRECTION[DEFAULT_LOCALE]} className="dark">
      <body className={`${inter.className} min-h-screen flex flex-col bg-[#0B0F17] text-slate-50 antialiased`}>
        <JsonLd data={[buildOrganizationSchema(), buildWebsiteSchema()]} />
        <CloudflareAnalytics />
        <SiteConfigProvider
          categories={config.categories}
          affiliateDisclosureText={config.affiliateDisclosureText}
          siteCopy={config.siteCopy}
        >
          <AnnouncementBar config={config.announcement} products={products} />
          <Header />
          <main className="flex-1">{children}</main>
          <Footer categories={config.categories} guides={guides} siteCopy={config.siteCopy} />
          <AnalyticsProviderBootstrap />
          <ConsentBanner />
        </SiteConfigProvider>
      </body>
    </html>
  );
}
