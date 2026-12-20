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
  badgeLabel: string;
  affiliateLabel: string;
  linkLabel: string;
  linkHref: string;
}

export interface TrustCopyItem {
  heading: string;
  body: string;
}

export interface SiteCopy {
  brand: {
    tagline: string;
  };
  header: {
    allProductsLabel: string;
    guidesLabel: string;
    searchPlaceholder: string;
    mobileSearchPlaceholder: string;
    mobileCatalogLabel: string;
    mobileGuidesLabel: string;
  };
  home: {
    categories: {
      heading: string;
      intro: string;
      ctaLabel: string;
    };
    deals: {
      badge: string;
      heading: string;
      intro: string;
      ctaPrefix: string;
      ctaSuffix: string;
      emptyState: string;
    };
    trust: {
      items: [TrustCopyItem, TrustCopyItem, TrustCopyItem, TrustCopyItem];
    };
    guides: {
      badge: string;
      heading: string;
      intro: string;
      ctaLabel: string;
    };
  };
  productCard: {
    bestsellerLabel: string;
    priceCheckedLabel: string;
    noOfferLabel: string;
    checkPriceLabel: string;
    checkAvailabilityLabel: string;
    specsLabel: string;
    checkMerchantLabel: string;
  };
  catalog: {
    badge: string;
    heading: string;
    intro: string;
    searchPlaceholder: string;
    sortLabel: string;
    sortFeatured: string;
    sortRating: string;
    sortPriceAsc: string;
    sortPriceDesc: string;
    allProductsLabel: string;
    quickSpecLabel: string;
    resultsPrefix: string;
    resultsSuffix: string;
    clearFiltersLabel: string;
    emptyHeading: string;
    emptyParagraph: string;
    resetFiltersLabel: string;
  };
  productPage: {
    priceLabel: string;
    soldViaPrefix: string;
    buyAtPrefix: string;
    noOfferLabel: string;
    noOfferHelp: string;
    compareOffersHeading: string;
    availableStatus: string;
    unavailableStatus: string;
    termsNote: string;
    checkAvailabilityLabel: string;
    offerAvailableCta: string;
    offerUnavailableCta: string;
    brandSpecLabel: string;
    featuredBadge: string;
    specsHeading: string;
    affiliateNote: string;
    videoBadge: string;
    videoHeading: string;
    videoCaption: string;
    relatedGuidesBadge: string;
    relatedGuidesHeading: string;
    relatedGuidesIntro: string;
    readGuideLabel: string;
    relatedProductsPrefix: string;
  };
  guideCard: {
    readGuideLabel: string;
    authorPrefix: string;
    fallbackCategoryLabel: string;
  };
  guidesHub: {
    badge: string;
    heading: string;
    intro: string;
  };
  guidePage: {
    badge: string;
    sidebarHeading: string;
    sidebarBody: string;
    featuredBadge: string;
    picksHeading: string;
    guidesBreadcrumbLabel: string;
    tocHeading: string;
  };
  footer: {
    disclosureText: string;
    blurb: string;
    categoriesHeading: string;
    guidesHeading: string;
    legalHeading: string;
    guidesFallbackLabel: string;
    aboutLabel: string;
    contactLabel: string;
    affiliateLabel: string;
    privacyLabel: string;
    termsLabel: string;
    analyticsSettingsLabel: string;
    copyrightName: string;
    rightsLabel: string;
    priceNote: string;
  };
  notFound: {
    heading: string;
    paragraph: string;
    homeButtonLabel: string;
    catalogButtonLabel: string;
  };
}

export interface SiteConfig {
  announcement: AnnouncementConfig;
  hero: HeroConfig;
  categories: CategoryInfo[];
  /** Affiliate/FTC notice rendered below product lists and offer tables. */
  affiliateDisclosureText: string;
  /** Editable public copy for shared chrome, cards, catalog, guides, footer and 404. */
  siteCopy: SiteCopy;
  updatedAt?: string;
}
