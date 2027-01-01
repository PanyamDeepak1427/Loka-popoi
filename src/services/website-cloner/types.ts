export type WebsiteType =
  | 'corporate'
  | 'saas'
  | 'product'
  | 'ecommerce'
  | 'portfolio'
  | 'agency'
  | 'editorial'
  | 'educational'
  | 'blog'
  | 'landing'
  | 'webapp'
  | 'multipage';

export interface SectionRecord {
  id: string;
  order: number;
  tag: string;
  role: 'header' | 'hero' | 'content' | 'grid' | 'pricing' | 'testimonial' | 'faq' | 'cta' | 'footer';
  heading: string;
  textSummary: string;
  wordCount: number;
  imageUrls: string[];
  ctaLabels: string[];
  rawSnippet: string;
  status?: 'inspected' | 'planned' | 'generated' | 'verified' | 'needs_repair' | 'unavailable';
}

export interface AssetManifestEntry {
  id: string;
  originalUrl: string;
  assetType: 'logo' | 'favicon' | 'og_image' | 'image' | 'background' | 'video_poster' | 'svg' | 'font';
  pageUrl: string;
  sectionId: string;
  status: 'discovered' | 'reused' | 'inaccessible' | 'fallback';
  alt?: string;
  width?: number;
  height?: number;
  localPath?: string;
  loadStatus?: 'pending' | 'loaded' | 'failed' | 'unverified';
}

export interface NavigationMenuRecord {
  id: string;
  label: string;
  links: { text: string; href: string }[];
  interaction: 'hover' | 'click' | 'unknown';
  source: 'static-dom' | 'browser-observation';
  position?: number;
}

export interface InteractionInventory {
  stickyHeader: boolean;
  dropdownMenus: number;
  tabsCount: number;
  accordionsCount: number;
  carouselsCount: number;
  modalsCount: number;
  cssKeyframesCount: number;
  cssTransitionsCount: number;
  scrollRevealTargets: number;
  reducedMotionSupported: boolean;
}

export interface FailureFlags {
  blockedByBot: boolean;
  requiresAuth: boolean;
  captchaDetected: boolean;
  clientRenderedShell: boolean;
  infiniteScrollDetected: boolean;
  notes: string[];
}

export interface WebsiteBlueprint {
  metadata: {
    url: string;
    finalUrl: string;
    title: string;
    description: string;
    faviconUrl?: string;
    ogImageUrl?: string;
    websiteType: WebsiteType;
    viewportWidth: number;
    viewportHeight: number;
    deviceType: 'desktop' | 'tablet' | 'mobile';
  };
  pageInventory: {
    url: string;
    title: string;
    isEntry: boolean;
    status?: 'inspected' | 'planned' | 'generated' | 'verified' | 'needs_repair' | 'unavailable';
  }[];
  sections: SectionRecord[];
  assetManifest: AssetManifestEntry[];
  navigation: {
    primaryLinks: { text: string; href: string }[];
    footerLinks: { text: string; href: string }[];
    menus?: NavigationMenuRecord[];
    hasStickyHeader: boolean;
    hasMobileMenuTrigger: boolean;
  };
  designTokens: {
    colors: string[];
    fontFamilies: string[];
  };
  interactions: InteractionInventory;
  failureFlags: FailureFlags;
}

export interface ScreenQualityCheck {
  screenId: string;
  name: string;
  htmlLength: number;
  textLength: number;
  imageCount: number;
  hasHeader: boolean;
  hasFooter: boolean;
  sourceSectionsExpected?: number;
  sourceSectionsMatched?: number;
  interactionsPresent?: string[];
  interactionsMissing?: string[];
  status: 'passed' | 'partial' | 'failed';
  issues: string[];
}

export interface CloneQualityReport {
  verified: boolean;
  pipelineStages?: {
    id: 'intelligence' | 'reconstruction' | 'verification' | 'repair' | 'orchestration';
    name: string;
    status: 'complete' | 'partial' | 'failed';
    detail: string;
  }[];
  sectionsExtracted: number;
  imagesDiscovered: number;
  assetsReused: number;
  assetsInaccessible: number;
  interactionsDetected: number;
  pagesDiscovered: number;
  pagesGenerated: number;
  inaccessibleElements: string[];
  warnings: string[];
  perScreen: ScreenQualityCheck[];
}
