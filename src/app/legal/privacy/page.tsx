import React from 'react';
import type { Metadata } from 'next';
import { languageAlternates } from '@/lib/i18n/config';
import { buildPageOpenGraph } from '@/lib/seo';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: 'Privacy & Cookie Policy',
  description: 'Privacy and third-party affiliate tracking cookie policy for VoltEdge.',
  alternates: {
    canonical: '/legal/privacy',
    languages: languageAlternates('/legal/privacy'),
  },
  openGraph: buildPageOpenGraph({
    title: 'Privacy & Cookie Policy',
    description: 'Privacy and third-party affiliate tracking cookie policy for VoltEdge.',
    url: '/legal/privacy',
  }),
};

export default function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 sm:p-10 space-y-6">
        <h1 className="text-3xl font-extrabold text-white">Privacy & Cookie Policy</h1>
        <p className="text-xs text-slate-400">Effective Date: December 2026</p>

        <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
          <p>
            VoltEdge respects your privacy. We do not require user accounts, nor do we collect personal payment details on this website.
          </p>
          <h2 className="text-lg font-bold text-white pt-2">Affiliate Tracking Cookies (Awin)</h2>
          <p>
            When you click an outbound buy link on VoltEdge, you are redirected through <code className="text-sky-300">awin1.com</code>. Awin places a standard attribution cookie on your browser solely to credit VoltEdge for referring your visit to the AliExpress listing.
          </p>
          <h2 className="text-lg font-bold text-white pt-2">Analytics (Opt-In Only)</h2>
          <p>
            VoltEdge uses <strong className="text-white">Cloudflare Workers Analytics Engine</strong>, a
            first-party, cookie-less analytics service, to understand which pages and guides are useful.
            Analytics are disabled by default. No analytics event is sent unless you explicitly select{' '}
            <strong className="text-white">Allow analytics</strong> in the consent banner.
          </p>
          <p>
            When you allow analytics, we store a small set of limited fields: the event type (for
            example a product or guide view, a site search, or an outbound affiliate click), the page path,
            the interface language and currency, the viewport category, product or guide identifiers,
            placement labels, and a randomly generated event ID with a timestamp. We also store a coarse
            country (an ISO two-letter country code derived at the Cloudflare edge, never your city or
            region) and a closed traffic-source category (Google, Pinterest, Direct, or Other derived from
            a UTM source or referrer domain; the raw referring domain is never stored). For site searches we
            store a sanitized form of the query, with obvious personal data and embedded URL query
            strings removed.
          </p>
          <p>
            We do not store your IP address in the analytics dataset. A short-lived SHA-256 hash of your IP
            address is used in memory only to rate-limit requests and is never written to storage. We do
            not use advertising profiles, cross-site tracking, session replay, or sell data.
          </p>
          <h2 className="text-lg font-bold text-white pt-2">Your Choices</h2>
          <p>
            You can change or withdraw your choice at any time using{' '}
            <strong className="text-white">Analytics settings</strong> in the footer. Withdrawing stops all
            future analytics events. Your preference is stored locally in your browser and is not sent to
            us. Analytics data is retained for up to three months, after which Cloudflare deletes it.
          </p>
          <h2 className="text-lg font-bold text-white pt-2">Hosting &amp; Server Logs</h2>
          <p>
            VoltEdge is hosted on Cloudflare Pages. Cloudflare processes standard request logs (such as
            browser type, referring page, and timestamp) to keep the site secure and available.
          </p>
        </div>
      </div>
    </div>
  );
}
