import React from 'react';
import type { Metadata } from 'next';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: 'Privacy & Cookie Policy',
  description: 'Privacy and third-party affiliate tracking cookie policy for VoltEdge.',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 sm:p-10 space-y-6">
        <h1 className="text-3xl font-extrabold text-white">Privacy & Cookie Policy</h1>
        <p className="text-xs text-slate-400">Effective Date: February 2026</p>

        <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
          <p>
            VoltEdge respects your privacy. We do not require user accounts, nor do we collect personal payment details on this website.
          </p>
          <h2 className="text-lg font-bold text-white pt-2">Affiliate Tracking Cookies (Awin)</h2>
          <p>
            When you click an outbound deal link on VoltEdge, you are redirected through <code className="text-sky-300">awin1.com</code>. Awin places a standard attribution cookie on your browser solely to credit VoltEdge for referring your visit to the merchant (such as UGREEN, Anker, or AliExpress US).
          </p>
          <h2 className="text-lg font-bold text-white pt-2">Log Files & Analytics</h2>
          <p>
            Like most web platforms hosted on Vercel, standard non-identifying server logs (browser type, referring page, and timestamp) are processed to ensure site security and uptime.
          </p>
        </div>
      </div>
    </div>
  );
}
