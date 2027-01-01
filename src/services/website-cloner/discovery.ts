export interface DiscoveredPageLink {
  href: string;
  text: string;
  source: 'navigation' | 'internal-link' | 'sitemap';
}

const TRACKING_PARAMS = /^(?:utm_[^=]+|fbclid|gclid|mc_cid|mc_eid|ref_src|ref_url)$/i;
const NON_PAGE_EXTENSION = /\.(?:avif|css|gif|ico|jpe?g|js|json|pdf|png|svg|webm|webp|woff2?|ttf|otf|zip|mp[34])$/i;
const AUTH_PATH = /\/(?:auth|login|logout|oauth|register|sign[-_]?in|sign[-_]?up|signup|wp-admin|wp-login)(?:\/|$)/i;

export function normalizeWebsiteUrl(raw: string, baseUrl: string): string | null {
  try {
    const url = new URL(raw, baseUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
    return url.toString();
  } catch {
    return null;
  }
}

function isInternalPageUrl(candidate: string, origin: string): boolean {
  try {
    const url = new URL(candidate);
    return url.origin === origin && !NON_PAGE_EXTENSION.test(url.pathname) && !AUTH_PATH.test(url.pathname);
  } catch {
    return false;
  }
}

function labelFromPath(href: string): string {
  const segment = new URL(href).pathname.split('/').filter(Boolean).pop();
  return segment ? decodeURIComponent(segment).replace(/[-_]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()) : 'Home';
}

function extractAnchors(markup: string, baseUrl: string, source: DiscoveredPageLink['source']): DiscoveredPageLink[] {
  const origin = new URL(baseUrl).origin;
  const links: DiscoveredPageLink[] = [];
  for (const match of markup.matchAll(/<(?:a|area)\b([^>]*)>([\s\S]*?)(?:<\/a\s*>|$)/gi)) {
    const attrs = match[1];
    const rawHref = attrs.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
    if (!rawHref || rawHref.startsWith('#') || /^(?:javascript|mailto|tel|data):/i.test(rawHref)) continue;
    const href = normalizeWebsiteUrl(rawHref, baseUrl);
    if (!href || !isInternalPageUrl(href, origin)) continue;
    const text = (match[2].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ').trim() || attrs.match(/\baria-label\s*=\s*(["'])(.*?)\1/i)?.[2] ||
      attrs.match(/\btitle\s*=\s*(["'])(.*?)\1/i)?.[2] || labelFromPath(href)).slice(0, 80);
    links.push({ href, text, source });
  }
  return links;
}

function dedupeLinks(links: DiscoveredPageLink[], maxPages: number): DiscoveredPageLink[] {
  const seen = new Set<string>();
  const result: DiscoveredPageLink[] = [];
  for (const link of links) {
    if (seen.has(link.href)) continue;
    seen.add(link.href);
    result.push(link);
    if (result.length >= maxPages) break;
  }
  return result;
}

/** Keeps source navigation separate from page discovery so footer links do not become the navbar. */
export function extractNavigationLinks(html: string, baseUrl: string, maxLinks = 50): DiscoveredPageLink[] {
  const navBlocks = [
    ...(html.match(/<nav\b[^>]*>[\s\S]*?<\/nav\s*>/gi) || []),
    ...(html.match(/<header\b[^>]*>[\s\S]*?<\/header\s*>/gi) || []),
    ...(html.match(/<ul\b[^>]*(?:class|id)\s*=\s*["'][^"']*(?:menu|nav|navigation)[^"']*["'][^>]*>[\s\S]*?<\/ul\s*>/gi) || []),
  ];
  return dedupeLinks(extractAnchors(navBlocks.length ? navBlocks.join('\n') : html, baseUrl, 'navigation'), maxLinks);
}

/** Discovers bounded same-origin routes from all accessible anchors, including closed menu markup. */
export function extractInternalPageLinks(html: string, baseUrl: string, maxPages = 50): DiscoveredPageLink[] {
  const navigation = extractNavigationLinks(html, baseUrl, maxPages);
  const allInternal = extractAnchors(html, baseUrl, 'internal-link');
  const canonical = html.match(/<link\b(?=[^>]*\brel\s*=\s*["'][^"']*canonical[^"']*["'])(?=[^>]*\bhref\s*=\s*["']([^"']+)["'])[^>]*>/i)?.[1];
  const canonicalUrl = canonical ? normalizeWebsiteUrl(canonical, baseUrl) : null;
  if (canonicalUrl && isInternalPageUrl(canonicalUrl, new URL(baseUrl).origin)) {
    allInternal.unshift({ href: canonicalUrl, text: labelFromPath(canonicalUrl), source: 'internal-link' });
  }
  return dedupeLinks([
    ...navigation,
    ...allInternal.filter((link) => !navigation.some((navLink) => navLink.href === link.href)),
  ], maxPages);
}

export function parseSitemapLocations(xml: string, baseUrl: string, maxPages = 50): string[] {
  const origin = new URL(baseUrl).origin;
  const locations: string[] = [];
  const seen = new Set<string>();
  for (const match of xml.matchAll(/<loc(?:\s[^>]*)?>([\s\S]*?)<\/loc>/gi)) {
    const candidate = match[1].replace(/&amp;/gi, '&').trim();
    const normalized = normalizeWebsiteUrl(candidate, baseUrl);
    if (!normalized || !isInternalPageUrl(normalized, origin) || seen.has(normalized)) continue;
    seen.add(normalized);
    locations.push(normalized);
    if (locations.length >= maxPages) break;
  }
  return locations;
}
