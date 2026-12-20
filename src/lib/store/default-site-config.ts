import { SiteConfig, SiteCopy } from '@/types/site-config';
import { DEFAULT_CATEGORIES } from './defaults';

export const DEFAULT_AFFILIATE_DISCLOSURE_TEXT =
  'Prices and availability are subject to change without notice. We may earn a commission from purchases made through links on this site, at no additional cost to you. Please verify all details directly with the retailer before purchasing.';

export const DEFAULT_SITE_COPY: SiteCopy = {
  brand: {
    tagline: 'Tech Curation',
  },
  header: {
    allProductsLabel: 'All Products',
    guidesLabel: 'Buying Guides',
    searchPlaceholder: 'Search 140W GaN, Qi2, TB4...',
    mobileSearchPlaceholder: 'Search 140W GaN, MagSafe, DAC...',
    mobileCatalogLabel: '⚡ All Curated Tech',
    mobileGuidesLabel: '📘 Buying Guides',
  },
  home: {
    categories: {
      heading: 'Shop by Category',
      intro:
        'Every product is selected using manufacturer-stated specifications, the checked variant, its rating, and a manually checked AliExpress price.',
      ctaLabel: 'View Full Catalog',
    },
    deals: {
      badge: 'Curated Picks',
      heading: 'Price-Checked Deals',
      intro:
        'GaN chargers, MagSafe stations, and Thunderbolt hubs, with AliExpress price and check date shown on every card.',
      ctaPrefix: 'Compare All',
      ctaSuffix: 'Devices',
      emptyState:
        'No featured products are published yet. Browse the full catalog to see all available products.',
    },
    trust: {
      items: [
        {
          heading: 'Price Checked',
          body:
            'Every product shows the checked price and the date it was last checked.',
        },
        {
          heading: 'Listing Specs Confirmed',
          body:
            'Listing titles, brands, specifications, and variants are checked manually against the merchant listing.',
        },
        {
          heading: 'Variant and Buy Link Checked',
          body:
            'The listed variant and outbound buy link are checked against the merchant listing; confirm your options and final terms at checkout.',
        },
        {
          heading: 'Affiliate Links Through Awin',
          body:
            'All outbound buy links go through the Awin Affiliate Network. We may earn a commission at no additional cost to you.',
        },
      ],
    },
    guides: {
      badge: 'Buying Guides',
      heading: 'Comparison Guides',
      intro:
        'Compare specifications, compatibility requirements, and buying criteria before you choose a charger, dock, cable, or desk accessory.',
      ctaLabel: 'View All Buying Guides',
    },
  },
  productCard: {
    bestsellerLabel: 'Featured',
    priceCheckedLabel: 'Price Checked',
    noOfferLabel: 'No current offer listed',
    checkPriceLabel: 'Check Price',
    checkAvailabilityLabel: 'Check availability',
    specsLabel: 'Specs',
    checkMerchantLabel: 'Check at merchant',
  },
  catalog: {
    badge: 'Curated Tech Catalog',
    heading: 'Curated Tech Catalog',
    intro:
      'Search curated GaN chargers, Qi2 MagSafe docks, monitor light bars, hubs, cables, and desk gear by listed specification or category.',
    searchPlaceholder:
      "Filter by product name, brand, or spec (e.g. '140W', 'Qi2', 'UGREEN', 'LDAC')...",
    sortLabel: 'Sort By:',
    sortFeatured: 'Featured',
    sortRating: 'Highest Rated',
    sortPriceAsc: 'Price: Low to High',
    sortPriceDesc: 'Price: High to Low',
    allProductsLabel: 'All Products',
    quickSpecLabel: 'Quick Spec Filter:',
    resultsPrefix: 'Showing',
    resultsSuffix: 'curated tech products',
    clearFiltersLabel: 'Clear active filters',
    emptyHeading: 'No Matching Products Found',
    emptyParagraph:
      "We couldn't find any curated products matching your search or specification filter. Try searching for \"140W\", \"Qi2\", or \"Thunderbolt\".",
    resetFiltersLabel: 'Reset All Filters',
  },
  productPage: {
    priceLabel: 'Checked AliExpress price',
    soldViaPrefix: 'Sold via',
    buyAtPrefix: 'Buy at',
    noOfferLabel: 'No current offer listed',
    noOfferHelp: 'Check current availability and terms with the merchant.',
    compareOffersHeading: 'AliExpress offer',
    availableStatus: 'Listed as available when checked',
    unavailableStatus: 'No current listing shown',
    termsNote: 'Merchant terms apply at checkout',
    checkAvailabilityLabel: 'Check availability',
    offerAvailableCta: 'View listing',
    offerUnavailableCta: 'Check at merchant',
    brandSpecLabel: 'Listed Spec',
    featuredBadge: 'Featured',
    specsHeading: 'Hardware Specifications',
    affiliateNote:
      'Affiliate link: VoltEdge may earn a commission from Awin/AliExpress at no extra cost to you.',
    videoBadge: 'Product Video',
    videoHeading: 'Product Overview',
    videoCaption:
      'Product overview of the {brand} hardware, ports, and listed specifications.',
    relatedGuidesBadge: 'Buying Guidance',
    relatedGuidesHeading: 'Guides for This Product',
    relatedGuidesIntro:
      'Relevant buying checks and comparisons that reference this product.',
    readGuideLabel: 'Read guide →',
    relatedProductsPrefix: 'More in',
  },
  guideCard: {
    readGuideLabel: 'Read Guide',
    authorPrefix: 'By',
    fallbackCategoryLabel: 'Buying Guide',
  },
  guidesHub: {
    badge: 'Buying Guides',
    heading: 'Buying Guides',
    intro:
      'Compare specifications, compatibility requirements, and buying criteria across chargers, docks, cables, monitors, and desk gear.',
  },
  guidePage: {
    badge: 'Buying Guide',
    sidebarHeading: 'Editorial Independence',
    sidebarBody:
      'Products are selected using manufacturer-stated specifications, the checked variant, product ratings, and manually checked prices. Outbound buy links go through the Awin Affiliate Network.',
    featuredBadge: '⚡ Featured in This Guide',
    picksHeading: 'Featured Products',
    guidesBreadcrumbLabel: 'Buying Guides',
    tocHeading: 'In This Buying Guide',
  },
  footer: {
    disclosureText:
      'FTC Affiliate Disclosure: VoltEdge is an independent tech curation publication. Outbound buy links currently go through the Awin Affiliate Network to AliExpress listings. When you click an outbound link and make a purchase, we may earn a commission at no additional cost to you.',
    blurb:
      'Curation for GaN chargers, Qi2 MagSafe stations, monitor lighting, and USB-C hubs and desk accessories, with checked prices and check dates shown on each product.',
    categoriesHeading: 'Curated Categories',
    guidesHeading: 'Buying Guides',
    legalHeading: 'Legal & Transparency',
    guidesFallbackLabel: 'Browse all guides',
    aboutLabel: 'About',
    contactLabel: 'Contact',
    affiliateLabel: 'Affiliate Disclosure (FTC)',
    privacyLabel: 'Privacy & Cookie Policy',
    termsLabel: 'Terms of Service',
    analyticsSettingsLabel: 'Analytics settings',
    copyrightName: 'VoltEdge',
    rightsLabel: 'All rights reserved.',
    priceNote:
      'Prices are checked against merchant listings; the check date is shown on each product, and availability can change.',
  },
  notFound: {
    heading: '404 — Page Not Found',
    paragraph:
      'The page you requested could not be found. It may have moved, or the link may be incorrect.',
    homeButtonLabel: 'Back to Home',
    catalogButtonLabel: 'Browse the Catalog',
  },
};

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  announcement: {
    visible: true,
    badgeLabel: 'Curated',
    affiliateLabel: 'Awin Affiliate',
    linkLabel: 'Affiliate Disclosure',
    linkHref: '/legal/affiliate-disclosure',
  },
  hero: {
    badge: 'Specs Checked Against the Listing • GaN & Qi2 Products',
    headlinePrefix: 'Power Your Desk With',
    headlineHighlight: 'Next-Gen Silicon.',
    subheadline:
      'We curate GaN chargers, Qi2 magnetic charging stations, monitor light bars, USB-C hubs, cables, and desk accessories. Every listing is checked for title, brand, specifications, variant, and buy link, with the AliExpress price and check date shown on each product.',
    primaryCta: { label: 'Browse the Catalog', href: '/catalog' },
    secondaryCta: { label: 'Read Buying Guides', href: '/guides' },
    mediaType: 'video',
    mediaUrl: '/videos/hero-banner.mp4',
    posterUrl: '/images/hero/hero-banner.jpg',
    stats: [
      { value: '240W', label: 'Highest PD 3.1 Rating in Catalog', tone: 'sky' },
      { value: 'Awin', label: 'Affiliate Network for All Buy Links', tone: 'violet' },
      { value: 'auto', label: 'Products Checked Against AliExpress', tone: 'emerald' },
    ],
  },
  categories: DEFAULT_CATEGORIES,
  affiliateDisclosureText: DEFAULT_AFFILIATE_DISCLOSURE_TEXT,
  siteCopy: DEFAULT_SITE_COPY,
};
