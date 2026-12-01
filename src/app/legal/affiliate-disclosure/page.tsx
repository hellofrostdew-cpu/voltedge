import React from 'react';
import type { Metadata } from 'next';

export const runtime = 'edge';

export const metadata: Metadata = {
  title: 'FTC Affiliate Disclosure',
  description: 'Full FTC affiliate compliance and monetization disclosure for VoltEdge.',
};

export default function AffiliateDisclosurePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 sm:p-10 space-y-6">
        <h1 className="text-3xl font-extrabold text-white">FTC Affiliate Disclosure</h1>
        <p className="text-xs text-slate-400">Last Updated: February 2026</p>

        <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
          <p>
            In compliance with the Federal Trade Commission (FTC) guidelines (16 CFR Part 255), please assume the following about links and posts on <strong>VoltEdge</strong>:
          </p>
          <p>
            Any outbound link on VoltEdge directing to external retailers—including <strong>UGREEN</strong>, <strong>Anker</strong>, and <strong>AliExpress US</strong>—is an affiliate link routed through the <strong>Awin Affiliate Network (Publisher ID: 3117636)</strong>. If you click on these links and purchase an item, VoltEdge receives a small affiliate commission at <strong>no additional cost to you</strong>.
          </p>
          <h2 className="text-lg font-bold text-white pt-2">Editorial Integrity</h2>
          <p>
            Our hardware guides and specification comparisons are written independently. Manufacturers cannot pay to alter our thermal testing data, CRI measurements, or specification badges.All affiliate links strictly include <code className="text-sky-300">rel=&quot;nofollow sponsored noopener noreferrer&quot;</code> attributes.
          </p>
        </div>
      </div>
    </div>
  );
}
