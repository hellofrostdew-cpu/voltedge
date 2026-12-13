import { CategoryInfo } from './product';

export type HeroStatTone = 'sky' | 'violet' | 'emerald';

export interface HeroStat {
  /** Use "auto" to render the live product count. */
  value: string;
  label: string;
  tone: HeroStatTone;
}

export type HeroMediaType = 'gradient' | 'image' | 'video';

export interface HeroConfig {
  badge: string;
  headlinePrefix: string;
  headlineHighlight: string;
  subheadline: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  stats: HeroStat[];
  /** Visual treatment for the hero background. */
  mediaType?: HeroMediaType;
  /** Background video/image URL — https:// or a path starting with /. */
  mediaUrl?: string;
  /** Poster frame shown before a video loads (and when reduced motion is on). */
  posterUrl?: string;
}

export interface AnnouncementConfig {
  visible: boolean;
  primaryText: string;
  secondaryText: string;
  complianceText: string;
  linkLabel: string;
  linkHref: string;
}

export interface SiteConfig {
  announcement: AnnouncementConfig;
  hero: HeroConfig;
  categories: CategoryInfo[];
  /**
   * Affiliate/FTC notice rendered below product lists and offer tables.
   * An empty string is intentional and hides the notice on the storefront.
   */
  affiliateDisclosureText: string;
  updatedAt?: string;
}
