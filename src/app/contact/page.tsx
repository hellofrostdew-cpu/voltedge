import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { languageAlternates } from '@/lib/i18n/config';
import { buildPageOpenGraph } from '@/lib/seo';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: { absolute: 'Contact VoltEdge | Corrections, Feedback and Business Inquiries' },
  description:
    'Contact VoltEdge about product corrections, broken links, privacy questions, feedback, or relevant business inquiries.',
  alternates: { canonical: '/contact', languages: languageAlternates('/contact') },
  robots: { index: true, follow: true },
  openGraph: buildPageOpenGraph({
    title: 'Contact VoltEdge | Corrections, Feedback and Business Inquiries',
    description:
      'Contact VoltEdge about product corrections, broken links, privacy questions, feedback, or relevant business inquiries.',
    url: '/contact',
  }),
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 sm:p-10 space-y-6">
        <h1 className="text-3xl font-extrabold text-white">Contact VoltEdge</h1>

        <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
          <h2 className="text-lg font-bold text-white pt-2">Get in touch</h2>
          <p>
            For product corrections, broken links, privacy questions, general feedback, or relevant
            business inquiries, email us at{' '}
            <a
              href="mailto:hellofrostdew@gmail.com"
              className="text-sky-400 hover:text-sky-300 underline underline-offset-2 transition"
            >
              hellofrostdew@gmail.com
            </a>
            .
          </p>
          <p>
            Please include the page address and enough detail for us to understand the issue. For a
            product correction, include the product name and the information you believe is
            incorrect.
          </p>

          <h2 className="text-lg font-bold text-white pt-2">What we can help with</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Incorrect product information</li>
            <li>Broken or incorrect buy links</li>
            <li>Questions about VoltEdge buying guides</li>
            <li>Privacy and cookie questions</li>
            <li>Relevant affiliate or business inquiries</li>
            <li>General feedback about the website</li>
          </ul>

          <h2 className="text-lg font-bold text-white pt-2">Orders, shipping and returns</h2>
          <p>
            VoltEdge does not sell products directly. We cannot process orders, payments, shipping,
            returns, refunds, or warranty claims.
          </p>
          <p>
            For help with a purchase, contact the retailer where the order was placed and provide
            your order number. Retailer policies and deadlines apply.
          </p>

          <h2 className="text-lg font-bold text-white pt-2">Privacy</h2>
          <p>
            Please do not send passwords, payment-card details, or other sensitive information by
            email. Information you send will be used to review and respond to your message. See the{' '}
            <Link href="/legal/privacy" className="text-sky-400 hover:text-sky-300 underline underline-offset-2 transition">
              Privacy and Cookie Policy
            </Link>{' '}
            for more information.
          </p>

          <h2 className="text-lg font-bold text-white pt-2">Response times</h2>
          <p>
            We review messages as time allows, but we do not guarantee a response or a specific
            response time.
          </p>
        </div>
      </div>
    </div>
  );
}
