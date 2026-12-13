import { SiteConfig } from '@/types/site-config';
import { DEFAULT_CATEGORIES } from './defaults';

export const DEFAULT_AFFILIATE_DISCLOSURE_TEXT =
  'Prices and availability are subject to change without notice. We may earn a commission from purchases made through links on this site, at no additional cost to you. Please verify all details directly with the retailer before purchasing.';

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  announcement: {
    visible: true,
    primaryText: 'Verified Awin Tech Deals',
    secondaryText:
      'Lab-Curated GaN III Chargers, Qi2 MagSafe & Thunderbolt 4 Gear (Updated 2026)',
    complianceText: 'Direct Anker, UGREEN & AliExpress US Pricing',
    linkLabel: 'FTC Disclosure',
    linkHref: '/legal/affiliate-disclosure',
  },
  hero: {
    badge: '2026 Hardware Benchmarks • GaN III & Qi2 Certified',
    headlinePrefix: 'Power Your Desk With',
    headlineHighlight: 'Next-Gen Silicon.',
    subheadline:
      'We test and curate high-density 160W GaN chargers, Qi2 15W foldable MagSafe stations, Ra98 asymmetric monitor light bars, and 40Gbps Thunderbolt 4 hubs—tracking live prices across UGREEN, Anker, and AliExpress US.',
    primaryCta: { label: 'Explore Verified Deals', href: '/catalog' },
    secondaryCta: { label: 'Read Buying Guides', href: '/guides' },
    mediaType: 'video',
    mediaUrl: '/videos/hero-banner.mp4',
    posterUrl: '/images/hero/hero-banner.jpg',
    stats: [
      { value: '240W', label: 'PD 3.1 Tested Standard', tone: 'sky' },
      { value: '100%', label: 'Verified Awin Merchants', tone: 'violet' },
      { value: 'auto', label: 'Curated Daily Essentials', tone: 'emerald' },
    ],
  },
  categories: DEFAULT_CATEGORIES,
  affiliateDisclosureText: DEFAULT_AFFILIATE_DISCLOSURE_TEXT,
};
