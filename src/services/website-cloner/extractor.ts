import type {
  AssetManifestEntry,
  FailureFlags,
  InteractionInventory,
  SectionRecord,
  NavigationMenuRecord,
  WebsiteBlueprint,
  WebsiteType,
} from './types';

function resolveAbsUrl(raw: string, baseUrl: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:') || trimmed.startsWith('#')) {
    return '';
  }
  try {
    if (trimmed.startsWith('//')) return `https:${trimmed}`;
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return '';
  }
}

export function detectAccessRestrictions(html: string, httpStatus = 200): FailureFlags {
  const lower = (html || '').toLowerCase();
  const notes: string[] = [];

  const captchaDetected =
    /g-recaptcha|hcaptcha|cf-turnstile|challenges\.cloudflare\.com|verify\s+you\s+are\s+human|are\s+you\s+a\s+robot/i.test(
      lower
    );
  if (captchaDetected) {
    notes.push('CAPTCHA or anti-bot verification challenge detected on target page.');
  }

  const blockedByBot =
    httpStatus === 403 ||
    httpStatus === 429 ||
    /access\s+denied|just\s+a\s+moment\.\.\.|checking\s+your\s+browser|enable\s+cookies\s+and\s+reload/i.test(lower);
  if (blockedByBot) {
    notes.push(`Target website returned automated access restriction (HTTP ${httpStatus}).`);
  }

  const textOnly = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const requiresAuth =
    textOnly.length < 1500 &&
    /\b(sign\s+in\s+to\s+continue|log\s+in\s+to\s+view|authentication\s+required|members\s+only)\b/i.test(lower);
  if (requiresAuth) {
    notes.push('Target page appears to require authentication.');
  }

  const clientRenderedShell =
    textOnly.length < 250 &&
    /<div\s+id=["'](?:root|app|__next)["'][^>]*>\s*<\/div>/i.test(html);
  if (clientRenderedShell) {
    notes.push('Target page is a client-rendered SPA shell with minimal initial HTML.');
  }

  const infiniteScrollDetected = /infinite[-_]?scroll|load[-_]?more|intersectionobserver/i.test(lower);

  return {
    blockedByBot,
    requiresAuth,
    captchaDetected,
    clientRenderedShell,
    infiniteScrollDetected,
    notes,
  };
}

export function classifyWebsiteType(html: string, url: string, navCount: number): WebsiteType {
  const lower = `${url} ${html.slice(0, 25000)}`.toLowerCase();
  if (/\b(add\s+to\s+cart|checkout|shopping\s+bag|price|\$\d+|woocommerce|shopify)\b/i.test(lower)) {
    return 'ecommerce';
  }
  if (/\b(pricing|free\s+trial|get\s+started|api\s+docs|saas|integrations|dashboard)\b/i.test(lower)) {
    return 'saas';
  }
  if (/\b(course|curriculum|students|enroll|syllabus|university|academy|lesson)\b/i.test(lower)) {
    return 'educational';
  }
  if (/\b(breaking\s+news|editorial|subscribe|journalist|magazine|article|published\s+on)\b/i.test(lower)) {
    return 'editorial';
  }
  if (/\b(our\s+work|case\s+studies|clients|studio|creative\s+agency|branding)\b/i.test(lower)) {
    return 'agency';
  }
  if (/\b(portfolio|resume|projects|about\s+me|hire\s+me)\b/i.test(lower)) {
    return 'portfolio';
  }
  if (/\b(blog|posts|recent\s+articles|read\s+more|comments)\b/i.test(lower)) {
    return 'blog';
  }
  if (/\b(investors|careers|leadership|sustainability|enterprise|global|solutions)\b/i.test(lower)) {
    return 'corporate';
  }
  if (navCount >= 8) return 'multipage';
  return 'landing';
}

function inferSectionRole(tag: string, snippet: string, order: number): SectionRecord['role'] {
  const lower = snippet.toLowerCase();
  if (tag === 'header' || tag === 'nav') return 'header';
  if (tag === 'footer') return 'footer';
  if (order <= 1 && /<h1\b|hero|banner/i.test(lower)) return 'hero';
  if (/pricing|plan|tier|\$\d+\/mo/i.test(lower)) return 'pricing';
  if (/testimonial|quote|review|what\s+clients\s+say/i.test(lower)) return 'testimonial';
  if (/faq|frequently\s+asked/i.test(lower)) return 'faq';
  if (/grid|cards|features|services|solutions/i.test(lower)) return 'grid';
  if (/get\s+started|contact\s+us|subscribe|sign\s+up/i.test(lower) && snippet.length < 2500) return 'cta';
  return 'content';
}

export function extractSections(html: string, baseUrl: string): SectionRecord[] {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  const blockRegex = /<(header|section|article|footer)\b[^>]*>[\s\S]*?<\/\1>/gi;
  let matches = Array.from(cleaned.matchAll(blockRegex));
  if (matches.length === 0) {
    // Fallback for div-based layouts (e.g. Next.js / CMS sites without <section> tags)
    const divRegex = /<div\b[^>]*(?:class|id)=["'][^"']*(?:section|hero|banner|grid|cards|footer|header|wrapper|container|module)[^"']*["'][^>]*>[\s\S]{80,15000}?<\/div>/gi;
    matches = Array.from(cleaned.matchAll(divRegex));
  }
  const sections: SectionRecord[] = [];
  let order = 0;

  for (const m of matches.slice(0, 200)) {
    const snippet = m[0];
    const tag = snippet.match(/^<([a-z0-9]+)/i)?.[1]?.toLowerCase() || 'div';
    const text = snippet.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (text.length < 15 && !/<img\b/i.test(snippet)) continue;

    const headingMatch = snippet.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
    const heading = headingMatch
      ? headingMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
      : tag.toUpperCase();

    const imgs = Array.from(
      snippet.matchAll(/\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/gi)
    )
      .map((im) => resolveAbsUrl(im[1], baseUrl))
      .filter(Boolean);

    const ctas = Array.from(snippet.matchAll(/<(?:a|button)[^>]*>([\s\S]*?)<\/(?:a|button)>/gi))
      .map((b) => b[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
      .filter((t) => t.length >= 2 && t.length <= 40)
      .slice(0, 6);

    sections.push({
      id: `sec_${order + 1}`,
      order,
      tag,
      role: inferSectionRole(tag, snippet, order),
      heading,
      textSummary: text.slice(0, 500),
      wordCount: text ? text.split(/\s+/).length : 0,
      imageUrls: Array.from(new Set(imgs)).slice(0, 12),
      ctaLabels: Array.from(new Set(ctas)),
      rawSnippet: snippet.slice(0, 6000),
      status: 'inspected',
    });
    order++;
  }

  return sections;
}

export function buildAssetManifest(
  html: string,
  cssText: string,
  pageUrl: string,
  sections: SectionRecord[]
): AssetManifestEntry[] {
  const manifest: AssetManifestEntry[] = [];
  const seen = new Set<string>();
  let idx = 0;

  const addAsset = (
    rawUrl: string,
    assetType: AssetManifestEntry['assetType'],
    sectionId: string,
    alt?: string,
    dimensions?: { width?: number; height?: number }
  ) => {
    const abs = resolveAbsUrl(rawUrl, pageUrl);
    if (!abs || seen.has(abs)) return;
    seen.add(abs);
    manifest.push({
      id: `asset_${++idx}`,
      originalUrl: abs,
      assetType,
      pageUrl,
      sectionId,
      status: 'discovered',
      alt,
      width: dimensions?.width,
      height: dimensions?.height,
      loadStatus: 'pending',
    });
  };

  // Favicon & OG image
  const favMatch = html.match(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]+href=["']([^"']+)["']/i);
  if (favMatch) addAsset(favMatch[1], 'favicon', 'head');
  const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  if (ogMatch) addAsset(ogMatch[1], 'og_image', 'head');

  // Section-linked images
  for (const sec of sections) {
    for (const imgUrl of sec.imageUrls) {
      const isLogo = sec.role === 'header' || /logo|brand/i.test(imgUrl);
      addAsset(imgUrl, isLogo ? 'logo' : 'image', sec.id);
    }
  }

  // Remaining <img> / <source srcset> / video posters
  for (const m of html.matchAll(/<img\b([^>]*)>/gi)) {
    const attrs = m[1];
    const srcMatch = attrs.match(/\b(?:data-lazy-src|data-src|data-original|src)=["']([^"']+)["']/i);
    const altMatch = attrs.match(/\balt=["']([^"']*)["']/i);
    if (srcMatch) {
      const isLogo = /logo|brand/i.test(attrs);
      addAsset(srcMatch[1], isLogo ? 'logo' : 'image', 'body', altMatch?.[1]);
    }
  }

  // Picture/source responsive candidates are separate from the parent img src.
  for (const m of html.matchAll(/<(?:img|source)\b([^>]*)>/gi)) {
    const attrs = m[1];
    const srcset = attrs.match(/\b(?:data-srcset|srcset)=["']([^"']+)["']/i)?.[1];
    const alt = attrs.match(/\balt=["']([^"']*)["']/i)?.[1];
    const width = Number(attrs.match(/\bwidth=["']?(\d+)/i)?.[1]) || undefined;
    const height = Number(attrs.match(/\bheight=["']?(\d+)/i)?.[1]) || undefined;
    if (srcset) {
      for (const candidate of srcset.split(',')) {
        const candidateUrl = candidate.trim().split(/\s+/)[0];
        if (candidateUrl) addAsset(candidateUrl, 'image', 'body', alt, { width, height });
      }
    }
  }
  for (const m of html.matchAll(/<(?:svg|image)\b([^>]*)>/gi)) {
    const href = m[1].match(/\b(?:xlink:)?href=["']([^"']+)["']/i)?.[1];
    if (href && !href.startsWith('#')) addAsset(href, 'svg', 'body');
  }
  for (const m of html.matchAll(/\bdata-(?:bg|background|background-image)=["']([^"']+)["']/gi)) {
    addAsset(m[1], 'background', 'body');
  }
  for (const m of html.matchAll(/<link\b([^>]*)>/gi)) {
    const attrs = m[1];
    const href = attrs.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (href && /\.(?:woff2?|ttf|otf)(?:[?#]|$)/i.test(href)) addAsset(href, 'font', 'head');
    if (href && /\.svg(?:[?#]|$)/i.test(href) && /\b(?:icon|preload|image_src)\b/i.test(attrs)) addAsset(href, 'svg', 'head');
  }
  for (const m of html.matchAll(/\bposter=["']([^"']+)["']/gi)) {
    addAsset(m[1], 'video_poster', 'body');
  }

  // CSS background-image URLs
  for (const m of `${html}\n${cssText}`.matchAll(/url\(["']?([^)"']+)["']?\)/gi)) {
    const u = m[1];
    if (/\.(?:png|jpe?g|webp|avif|svg|gif)(?:[?#]|$)/i.test(u)) {
      addAsset(u, 'background', 'styles');
    }
  }

  return manifest.slice(0, 500);
}

export function analyzeInteractionsAndAnimations(html: string, cssText: string): InteractionInventory {
  const combinedCss = `${html}\n${cssText}`;
  return {
    stickyHeader: /position\s*:\s*(?:sticky|fixed)/i.test(combinedCss) || /sticky|fixed/i.test((html.match(/<header[^>]*>/i)?.[0] || '')),
    dropdownMenus: (html.match(/aria-haspopup|aria-expanded|dropdown|mega-menu|submenu/gi) || []).length,
    tabsCount: (html.match(/role=["']tab["']/gi) || []).length,
    accordionsCount: (html.match(/<details\b|accordion/gi) || []).length,
    carouselsCount: (html.match(/carousel|swiper|slick|splide/gi) || []).length,
    modalsCount: (html.match(/role=["']dialog["']|aria-modal/gi) || []).length,
    cssKeyframesCount: (combinedCss.match(/@keyframes\b/gi) || []).length,
    cssTransitionsCount: (combinedCss.match(/\btransition\s*:/gi) || []).length,
    scrollRevealTargets: (html.match(/data-aos|data-sr-id|reveal|animate-on-scroll/gi) || []).length,
    reducedMotionSupported: /prefers-reduced-motion/i.test(combinedCss),
  };
}

export function buildWebsiteBlueprint(opts: {
  url: string;
  finalUrl: string;
  html: string;
  cssText: string;
  title: string;
  colors: string[];
  fontFamilies: string[];
  navLinks: { text: string; href: string }[];
  primaryNavLinks?: { text: string; href: string }[];
  navigationMenus?: NavigationMenuRecord[];
  viewportWidth: number;
  viewportHeight: number;
  deviceType: 'desktop' | 'tablet' | 'mobile';
  httpStatus?: number;
}): WebsiteBlueprint {
  const failureFlags = detectAccessRestrictions(opts.html, opts.httpStatus);
  const sections = extractSections(opts.html, opts.finalUrl);
  const assetManifest = buildAssetManifest(opts.html, opts.cssText, opts.finalUrl, sections);
  const interactions = analyzeInteractionsAndAnimations(opts.html, opts.cssText);
  const descMatch = opts.html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
  const ogImg = assetManifest.find((a) => a.assetType === 'og_image')?.originalUrl;
  const fav = assetManifest.find((a) => a.assetType === 'favicon')?.originalUrl;

  const footerSection = sections.find((s) => s.role === 'footer');
  const footerLinks = footerSection
    ? Array.from(footerSection.rawSnippet.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi))
        .map((m) => ({
          href: resolveAbsUrl(m[1], opts.finalUrl) || m[1],
          text: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        }))
        .filter((l) => l.text.length > 0)
        .slice(0, 20)
    : [];

  return {
    metadata: {
      url: opts.url,
      finalUrl: opts.finalUrl,
      title: opts.title,
      description: descMatch?.[1]?.trim() || '',
      faviconUrl: fav,
      ogImageUrl: ogImg,
      websiteType: classifyWebsiteType(opts.html, opts.finalUrl, opts.navLinks.length),
      viewportWidth: opts.viewportWidth,
      viewportHeight: opts.viewportHeight,
      deviceType: opts.deviceType,
    },
    pageInventory: [
      { url: opts.finalUrl, title: opts.title, isEntry: true, status: 'inspected' },
      ...opts.navLinks.map((n) => ({ url: n.href, title: n.text, isEntry: false, status: 'inspected' as const })),
    ],
    sections,
    assetManifest,
    navigation: {
      primaryLinks: (opts.primaryNavLinks || opts.navLinks).slice(0, 20),
      footerLinks,
      menus: opts.navigationMenus || [],
      hasStickyHeader: interactions.stickyHeader,
      hasMobileMenuTrigger: /hamburger|menu-toggle|mobile-menu|aria-label=["'][^"']*menu/i.test(opts.html),
    },
    designTokens: {
      colors: opts.colors,
      fontFamilies: opts.fontFamilies,
    },
    interactions,
    failureFlags,
  };
}
