import { NextRequest, NextResponse } from 'next/server';
import { geminiChat } from '@/lib/gemini';
import dns from 'node:dns/promises';
import net from 'node:net';
import { authenticateRequest } from '@/services/auth/session';
import { buildWebsiteBlueprint, detectAccessRestrictions } from '@/services/website-cloner/extractor';
import type { NavigationMenuRecord, WebsiteBlueprint } from '@/services/website-cloner/types';
import { extractInternalPageLinks, extractNavigationLinks, normalizeWebsiteUrl, parseSitemapLocations } from '@/services/website-cloner/discovery';
import { verifyClonedScreens } from '@/services/website-cloner/qa';
import { verifyWebsiteScreens } from '@/services/website-cloner/verification';
import { loadWebsiteCheckpoint, saveWebsiteCheckpoint } from '@/services/website-cloner/checkpoints';

// SSRF guard: the website importer is intentionally limited to public hosts.
async function validatePublicUrl(input: string): Promise<URL> {
  let parsed: URL;
  try { parsed = new URL(input); } catch { throw new Error('Please enter a valid website URL.'); }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only HTTP and HTTPS URLs are supported.');
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === 'metadata.google.internal' || hostname === 'host.docker.internal') {
    throw new Error('This host is not allowed.');
  }
  const records = await dns.lookup(hostname, { all: true });
  for (const record of records) {
    const ip = record.address;
    if (net.isIP(ip) === 4) {
      const [a, b] = ip.split('.').map(Number);
      const privateOrReservedV4 = a === 0 || a === 10 || a === 127 || a >= 224 ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && (b === 0 || b === 168)) ||
        (a === 198 && (b === 18 || b === 19 || b === 51)) ||
        (a === 203 && b === 0);
      if (privateOrReservedV4) throw new Error('Private or reserved network addresses are not allowed.');
    } else if (net.isIP(ip) === 6) {
      const normalized = ip.toLowerCase();
      if (
        normalized === '::' || normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') ||
        /^fe[89ab]/i.test(normalized) || normalized.startsWith('ff') || normalized.startsWith('::ffff:')
      ) {
        throw new Error('Private or reserved network addresses are not allowed.');
      }
    }
  }
  return parsed;
}

async function fetchPublicUrl(input: string, init: RequestInit = {}, maxRedirects = 5): Promise<Response> {
  let current = await validatePublicUrl(input);
  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount++) {
    const response = await fetch(current, { ...init, redirect: 'manual' });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    if (!location) return response;
    if (redirectCount === maxRedirects) throw new Error('Website redirected too many times.');
    current = await validatePublicUrl(new URL(location, current).toString());
  }
  throw new Error('Website redirected too many times.');
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface NavLink {
  text: string;
  href: string;
}

interface SiteMeta {
  title: string;
  colors: string[];
  fonts: string[];
  imageUrls: string[];
  navLinks: NavLink[];
  primaryNavLinks: NavLink[];
  hasHero: boolean;
  sections: string[];
  viewportWidth: number;
  viewportHeight: number;
  deviceType: 'desktop' | 'tablet' | 'mobile';
}

interface CrawledPage {
  url: string;
  title: string;
  rawHtml: string;
  cleanedHtml: string;
  imageUrls: string[];
}

interface ScreenPlan {
  id: string;
  name: string;
  sourceUrl?: string;
  description: string;
  x: number;
  y: number;
  connectsTo: string[];
  color: string;
}

interface StructurePlan {
  projectName: string;
  description: string;
  screens: ScreenPlan[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function mapModelToGemini(modelName?: string): string {
  if (!modelName) return 'gemini-3-flash-preview';
  const name = modelName.toLowerCase();
  if (name.includes('qwen')) return 'qwen3-coder';
  if (name.includes('nemotron') || name.includes('nvidia')) return 'nvidia/nemotron-3-ultra-550b-a55b';
  if (name.includes('4') || name.includes('hydrogen')) return 'gemini-4-hydrogen';
  if (name.includes('3.5')) return 'gemini-3.5-flash-lite';
  if (name.includes('3.1')) return 'gemini-3.1-flash-lite';
  return 'gemini-3-flash-preview';
}

function makeAbsolute(href: string, base: string): string {
  if (!href || href.startsWith('data:') || href.startsWith('javascript:')) return href;
  try {
    return new URL(href, base).href;
  } catch {
    return href;
  }
}

function cleanHtmlForPrompt(rawHtml: string, maxLen = 20000): string {
  return rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '[SVG]')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function extractImages(html: string, baseUrl: string): string[] {
  const candidates: string[] = [];
  for (const match of html.matchAll(/<(?:img|source)\b([^>]*)>/gi)) {
    const attrs = match[1];
    for (const attr of ['src', 'data-src', 'data-lazy-src', 'data-original', 'srcset', 'data-srcset']) {
      const value = attrs.match(new RegExp(`\\b${attr}=["']([^"']+)`, 'i'))?.[1];
      if (!value) continue;
      const urls = attr.toLowerCase().includes('srcset')
        ? value.split(',').map((part) => part.trim().split(/\s+/)[0])
        : [value];
      candidates.push(...urls);
    }
  }
  return Array.from(new Set(candidates
    .map((url) => makeAbsolute(url, baseUrl))
    .filter((url) => /^https?:\/\//i.test(url) && !/\.(?:ico|woff2?|ttf)(?:[?#]|$)/i.test(url))))
    .slice(0, 25);
}

function isInternalHtmlPage(href: string, origin: string): boolean {
  try {
    const u = new URL(href);
    if (u.origin !== origin) return false;
    const p = u.pathname.toLowerCase();
    if (/\.(png|jpg|jpeg|gif|webp|svg|avif|ico|css|js|json|xml|pdf|zip|mp4|webm|woff2?|ttf)$/.test(p)) return false;
    if (/\/(login|signin|sign-in|signup|sign-up|logout|auth|oauth|wp-admin|wp-login)/.test(p)) return false;
    return true;
  } catch {
    return false;
  }
}

function titleFromUrl(pageUrl: string): string {
  try {
    const pathname = new URL(pageUrl).pathname.replace(/\/+$/, '');
    if (!pathname || pathname === '/') return 'Home';
    const last = pathname.split('/').filter(Boolean).pop() || 'Page';
    return last
      .replace(/[-_]+/g, ' ')
      .replace(/\.\w+$/, '')
      .replace(/\b\w/g, c => c.toUpperCase());
  } catch {
    return 'Page';
  }
}

async function fetchCssAndDetectTech(
  html: string,
  baseUrl: string
): Promise<{ cssText: string; cdnLinks: string; techStack: string }> {
  const isTailwind = /tailwind/i.test(html);
  const isBootstrap = /bootstrap/i.test(html);
  const isBulma = /bulma/i.test(html);
  const isMaterialize = /materialize/i.test(html);
  const isFoundation = /foundation/i.test(html);
  const isReact = /react(?:dom)?[\/\-]/i.test(html) || /\breact\b/.test(html);
  const isVue = /vue(?:\.min)?\.js/i.test(html) || /\bVue\b/.test(html);
  const isAlpine = /alpinejs/i.test(html);
  const isJQuery = /jquery/i.test(html);

  const cdnParts: string[] = [];
  if (isTailwind) cdnParts.push('<script src="https://cdn.tailwindcss.com"></script>');
  if (isBootstrap) cdnParts.push('<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5/dist/css/bootstrap.min.css">');
  if (isBulma) cdnParts.push('<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bulma@0.9.4/css/bulma.min.css">');
  if (isMaterialize) cdnParts.push('<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/materialize/1.0.0/css/materialize.min.css">');
  if (isFoundation) cdnParts.push('<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/foundation-sites@6.7.5/dist/css/foundation.min.css">');
  const gfontMatch = html.match(/fonts\.googleapis\.com\/css[^"']+/i);
  if (gfontMatch) cdnParts.push(`<link rel="stylesheet" href="https://${gfontMatch[0]}">`);

  const techStackLabel = [
    isReact ? 'React' : '',
    isVue ? 'Vue' : '',
    isTailwind ? 'Tailwind CSS' : '',
    isBootstrap ? 'Bootstrap' : '',
    isJQuery ? 'jQuery' : '',
    isAlpine ? 'Alpine.js' : '',
  ].filter(Boolean).join(', ') || 'HTML/CSS';

  // Extract inline <style> blocks
  const inlineStyles = Array.from(html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi))
    .map(m => m[1])
    .join('\n')
    .slice(0, 60000);

  // Fetch up to 12 linked CSS files (support rel before href OR href before rel)
  const cssHrefs = Array.from(html.matchAll(/<link\b[^>]*>/gi))
    .map(m => m[0])
    .filter(tag => /\brel=["']stylesheet["']/i.test(tag))
    .map(tag => tag.match(/\bhref=["']([^"']+)["']/i)?.[1] || '')
    .filter(Boolean)
    .map(href => makeAbsolute(href, baseUrl))
    .filter(u => u.startsWith('http') && !u.includes('fonts.googleapis'))
    .slice(0, 12);

  let cssText = inlineStyles;
  await Promise.all(cssHrefs.map(async (href) => {
    try {
      const r = await fetchPublicUrl(href, { signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        const txt = await r.text();
        const cssBase = href;
        const resolvedCss = txt
          .replace(/@import[^;]+;/g, '')
          .replace(/url\((["']?)([^)"']+)\1\)/gi, (full, q, rawUrl: string) => {
            const trimmed = rawUrl.trim();
            if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('http') || trimmed.startsWith('#')) {
              return full;
            }
            try {
              const abs = new URL(trimmed, cssBase).toString();
              return `url(${q}${abs}${q})`;
            } catch {
              return full;
            }
          })
          .slice(0, 80000);
        cssText += '\n' + resolvedCss;
      }
    } catch { /* ignore failed CSS fetches */ }
  }));

  return { cssText: cssText.trim(), cdnLinks: cdnParts.join('\n'), techStack: techStackLabel };
}

function extractSiteMeta(html: string, baseUrl: string): SiteMeta {
  const origin = new URL(baseUrl).origin;
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : 'Website';

  const colorMatches = html.match(/#[0-9a-fA-F]{3,8}\b|rgb\([^)]+\)|hsl\([^)]+\)/g) || [];
  const uniqueColors = Array.from(new Set(colorMatches)).slice(0, 20);

  const fontMatches = html.match(/font-family:\s*['"]?([^'";,}]+)/gi) || [];
  const fontFamilies = fontMatches.map(f => f.replace(/font-family:\s*['"]?/i, '').split(',')[0].trim()).filter(Boolean);
  const uniqueFonts = Array.from(new Set(fontFamilies)).slice(0, 5);

  const imageUrls = extractImages(html, baseUrl);

  const navLinks = extractInternalPageLinks(html, baseUrl, 50).map(({ href, text }) => ({ href, text }));
  const primaryNavLinks = extractNavigationLinks(html, baseUrl, 50).map(({ href, text }) => ({ href, text }));

  const hasHero = /<section[^>]*(?:hero|banner|jumbotron)[^>]*>/i.test(html) ||
    /class="[^"]*(?:hero|banner|jumbotron)[^"]*"/i.test(html);

  const sectionMatches = html.match(/(?:id|class)=["'][^"']*(?:about|features|pricing|contact|services|team|faq|testimonial)[^"']*["']/gi) || [];
  const sections = Array.from(new Set(sectionMatches.map(m => {
    const nameMatch = m.match(/about|features|pricing|contact|services|team|faq|testimonial/i);
    return nameMatch ? nameMatch[0] : '';
  }).filter(Boolean)));

  const { viewportWidth, viewportHeight, deviceType } = detectViewport(html);

  return { title, colors: uniqueColors, fonts: uniqueFonts, imageUrls, navLinks, primaryNavLinks, hasHero, sections, viewportWidth, viewportHeight, deviceType };
}

function detectViewport(html: string): { viewportWidth: number; viewportHeight: number; deviceType: 'desktop' | 'tablet' | 'mobile' } {
  const viewportMeta = html.match(/<meta[^>]+name=["']viewport["'][^>]*content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']viewport["']/i);

  if (viewportMeta) {
    const content = viewportMeta[1];
    const fixedWidth = content.match(/width=(\d+)/);
    if (fixedWidth) {
      const w = parseInt(fixedWidth[1], 10);
      if (w <= 480) return { viewportWidth: 375, viewportHeight: 812, deviceType: 'mobile' };
      if (w <= 1024) return { viewportWidth: 768, viewportHeight: 1024, deviceType: 'tablet' };
      return { viewportWidth: w, viewportHeight: Math.round(w * 0.625), deviceType: 'desktop' };
    }
  }

  const hasMobileOnly = /<meta[^>]+name=["']HandheldFriendly["'][^>]*content=["']true["']/i.test(html)
    || /class=["'][^"']*\b(mobile-only|m-site|wap)\b/i.test(html);
  if (hasMobileOnly) return { viewportWidth: 375, viewportHeight: 812, deviceType: 'mobile' };

  return { viewportWidth: 1440, viewportHeight: 900, deviceType: 'desktop' };
}

async function discoverSitemapLinks(baseUrl: string, existingLinks: NavLink[]): Promise<NavLink[]> {
  const origin = new URL(baseUrl).origin;
  const merged = [...existingLinks];
  const seen = new Set([normalizeWebsiteUrl(baseUrl, baseUrl), ...existingLinks.map((link) => normalizeWebsiteUrl(link.href, baseUrl))]);
  const pending = [`${origin}/sitemap.xml`];
  const visitedSitemaps = new Set<string>();
  const discovered: string[] = [];

  while (pending.length > 0 && visitedSitemaps.size < 8 && discovered.length < 50) {
    const sitemapUrl = pending.shift()!;
    const normalizedSitemap = normalizeWebsiteUrl(sitemapUrl, baseUrl);
    if (!normalizedSitemap || visitedSitemaps.has(normalizedSitemap)) continue;
    visitedSitemaps.add(normalizedSitemap);
    try {
      const response = await fetchPublicUrl(normalizedSitemap, { signal: AbortSignal.timeout(4000) });
      if (!response.ok) continue;
      const xml = await response.text();
      if (/<sitemapindex\b/i.test(xml)) {
        for (const match of xml.matchAll(/<sitemap\b[^>]*>[\s\S]*?<loc(?:\s[^>]*)?>([\s\S]*?)<\/loc>[\s\S]*?<\/sitemap>/gi)) {
          const child = normalizeWebsiteUrl(match[1].replace(/&amp;/gi, '&').trim(), normalizedSitemap);
          if (child && new URL(child).origin === origin && /\.xml(?:\.gz)?(?:\?|$)/i.test(child)) pending.push(child);
        }
        continue;
      }
      discovered.push(...parseSitemapLocations(xml, baseUrl, 50 - discovered.length));
    } catch {
      // Sitemap failure does not discard links already discovered from the page.
    }
  }

  for (const href of discovered) {
    const normalized = normalizeWebsiteUrl(href, baseUrl);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    merged.push({ href: normalized, text: titleFromUrl(normalized) });
    if (merged.length >= 50) break;
  }
  return merged;
}

async function crawlSubpages(navLinks: NavLink[]): Promise<Map<string, CrawledPage>> {
  const pageMap = new Map<string, CrawledPage>();
  const targets = navLinks.slice(0, 50);
  const BATCH_SIZE = 8;

  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    const batch = targets.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(async (link) => {
        const res = await fetchPublicUrl(link.href, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return null;
        const ctype = res.headers.get('content-type') || '';
        if (!ctype.includes('text/html')) return null;
        const html = await res.text();
        const tMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
        return {
          url: link.href,
          title: tMatch ? tMatch[1].trim() : link.text,
          rawHtml: html,
          cleanedHtml: cleanHtmlForPrompt(html, 35000),
          imageUrls: extractImages(html, link.href),
        };
      })
    );

    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) {
        pageMap.set(r.value.url, r.value);
      }
    }
  }
  return pageMap;
}

function extractJSON<T>(raw: string): T {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/im, '')
    .replace(/```\s*$/im, '')
    .trim();

  const start = cleaned.indexOf('{');
  if (start === -1) throw new Error('No JSON object found in model response');

  let depth = 0;
  let end = -1;
  for (let i = start; i < cleaned.length; i++) {
    if (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  if (end === -1) throw new Error('Unterminated JSON in model response');

  return JSON.parse(cleaned.slice(start, end + 1)) as T;
}

function cleanHtmlResponse(raw: string): string {
  return raw
    .replace(/^```(?:html)?\s*/im, '')
    .replace(/```\s*$/im, '')
    .trim();
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] || char);
}

/** Restore source evidence omitted by a generated clone without another model round trip. */
function restoreSourceNavigationAndImages(
  html: string,
  blueprint: WebsiteBlueprint,
  pathToScreenName: Map<string, string>,
  pageUrl: string,
  pageImageUrls: string[]
): string {
  let repaired = html;
  const sourceLinks = blueprint.navigation.primaryLinks.slice(0, 12);
  const sourceMenus = blueprint.navigation.menus || [];
  const generatedNavigation = [
    ...(repaired.match(/<header\b[^>]*>[\s\S]*?<\/header>/gi) || []),
    ...(repaired.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi) || []),
  ].join(' ').toLowerCase();
  const matchedSourceLinks = sourceLinks.filter((link) =>
    generatedNavigation.includes(link.text.trim().toLowerCase())
  ).length;
  const requiredSourceLinks = sourceLinks.length === 0
    ? 0
    : Math.min(sourceLinks.length, Math.max(2, Math.ceil(sourceLinks.length * 0.6)));
  const hasNavigation = Boolean(generatedNavigation) && matchedSourceLinks >= requiredSourceLinks;
  const missingMenus = sourceMenus.filter((menu) =>
    !generatedNavigation.includes(menu.label.trim().toLowerCase()) ||
    !menu.links.slice(0, 3).some((link) => generatedNavigation.includes(link.text.trim().toLowerCase()))
  );

  if ((!hasNavigation || missingMenus.length > 0) && (sourceLinks.length > 0 || sourceMenus.length > 0)) {
    const logo = blueprint.assetManifest.find((asset) => asset.assetType === 'logo');
    const brand = logo
      ? `<img src="${escapeHtml(logo.originalUrl)}" alt="${escapeHtml(blueprint.metadata.title)}" style="display:block;max-height:42px;max-width:190px;object-fit:contain;">`
      : `<span style="font-size:20px;font-weight:700;white-space:nowrap">${escapeHtml(blueprint.metadata.title || 'Home')}</span>`;
    const menuChildHrefs = new Set(sourceMenus.flatMap((menu) => menu.links.map((link) => normalizeWebsiteUrl(link.href, pageUrl)).filter(Boolean)));
    const renderAnchor = (link: { text: string; href: string }) => {
      let target = '';
      try { target = pathToScreenName.get(new URL(link.href).pathname.replace(/\/+$/, '') || '/') || ''; } catch { /* keep source href */ }
      return `<a href="${escapeHtml(link.href)}"${target ? ` data-screen="${escapeHtml(target)}"` : ''} style="color:inherit;text-decoration:none;white-space:nowrap;padding:10px 12px;font-size:14px;font-weight:500">${escapeHtml(link.text)}</a>`;
    };
    const renderMenu = (menu: NavigationMenuRecord) => {
      const menuId = `popoi-${menu.id.replace(/[^a-z0-9_-]/gi, '-')}`;
      const children = menu.links.slice(0, 24).map(renderAnchor).join('');
      const toggleMenu = `var m=document.getElementById('${menuId}');var o=this.getAttribute('aria-expanded')==='true';this.setAttribute('aria-expanded',String(!o));if(m)m.style.display=o?'none':'grid'`;
      const openMenu = `var m=document.getElementById('${menuId}');if(m){m.style.display='grid';this.setAttribute('aria-expanded','true')}`;
      return `<div style="position:relative;display:inline-flex;align-items:center"><button type="button" aria-haspopup="true" aria-expanded="false" aria-controls="${escapeHtml(menuId)}" onclick="${toggleMenu}" onmouseenter="${openMenu}" style="color:inherit;background:transparent;border:0;white-space:nowrap;padding:10px 12px;font:inherit;cursor:pointer">${escapeHtml(menu.label)} <span aria-hidden="true">⌄</span></button><div id="${escapeHtml(menuId)}" role="menu" style="display:none;position:absolute;z-index:1001;top:100%;left:0;min-width:280px;max-width:min(720px,90vw);padding:14px;background:#fff;color:#172033;border:1px solid rgba(20,30,50,.16);box-shadow:0 16px 44px rgba(0,0,0,.16);border-radius:8px;grid-template-columns:repeat(2,minmax(150px,1fr));gap:4px">${children}</div></div>`;
    };
    const usedMenus = new Set<string>();
    const links = sourceLinks.filter((link) => !menuChildHrefs.has(normalizeWebsiteUrl(link.href, pageUrl))).map((link) => {
      const menu = sourceMenus.find((candidate) => candidate.label.trim().toLowerCase() === link.text.trim().toLowerCase());
      if (menu) {
        usedMenus.add(menu.id);
        return renderMenu(menu);
      }
      return renderAnchor(link);
    });
    for (const menu of sourceMenus) if (!usedMenus.has(menu.id)) links.push(renderMenu(menu));
    const nav = `<header data-popoi-source-navigation="true" style="position:sticky;top:0;z-index:1000;width:100%;box-sizing:border-box;background:#fff;color:#172033;border-bottom:1px solid rgba(20,30,50,.12);"><div style="max-width:1240px;min-height:68px;margin:0 auto;padding:10px 24px;display:flex;align-items:center;justify-content:space-between;gap:24px;box-sizing:border-box"><a href="${escapeHtml(pageUrl)}" style="display:flex;align-items:center;color:inherit;text-decoration:none">${brand}</a><nav aria-label="Primary navigation" style="display:flex;align-items:center;justify-content:flex-end;gap:2px;overflow-x:auto;max-width:78%">${links.join('')}</nav></div></header>`;
    const incompleteHeader = repaired.match(/<header\b[^>]*>[\s\S]*?<\/header>/i);
    const incompleteNav = incompleteHeader ? null : repaired.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/i);
    if (incompleteHeader?.index !== undefined) {
      repaired = `${repaired.slice(0, incompleteHeader.index)}${nav}${repaired.slice(incompleteHeader.index + incompleteHeader[0].length)}`;
    } else if (incompleteNav?.index !== undefined) {
      repaired = `${repaired.slice(0, incompleteNav.index)}${nav}${repaired.slice(incompleteNav.index + incompleteNav[0].length)}`;
    } else {
    const mainStart = repaired.search(/<main\b[^>]*>/i);
    const bodyStart = repaired.search(/<body\b[^>]*>/i);
    const insertionPoint = mainStart >= 0 ? mainStart : bodyStart >= 0 ? bodyStart + repaired.slice(bodyStart).match(/^<body\b[^>]*>/i)![0].length : -1;
    if (insertionPoint >= 0) repaired = `${repaired.slice(0, insertionPoint)}${nav}${repaired.slice(insertionPoint)}`;
    else repaired = `${nav}${repaired}`;
    }
  }

  const manifestImages = blueprint.assetManifest.filter((asset) => {
    if (asset.assetType !== 'image') return false;
    try {
      const assetUrl = new URL(asset.pageUrl);
      const currentUrl = new URL(pageUrl);
      return assetUrl.origin === currentUrl.origin && (assetUrl.pathname.replace(/\/+$/, '') || '/') === (currentUrl.pathname.replace(/\/+$/, '') || '/');
    } catch { return asset.pageUrl === pageUrl; }
  });
  const candidateAssets = [
    ...manifestImages,
    ...pageImageUrls.map((originalUrl, index) => ({
      id: `page_image_${index}`,
      originalUrl,
      assetType: 'image' as const,
      pageUrl,
      sectionId: '',
      status: 'reused' as const,
      alt: undefined,
    })),
  ].filter((asset, index, all) => all.findIndex((candidate) => candidate.originalUrl === asset.originalUrl) === index).slice(0, 12);
  const insertedBySection = new Map<string, number>();
  for (const asset of candidateAssets) {
    const normalizedUrl = asset.originalUrl.replace(/&amp;/g, '&');
    if (repaired.includes(normalizedUrl) || repaired.includes(escapeHtml(normalizedUrl))) continue;
    const section = blueprint.sections.find((item) => item.id === asset.sectionId);
    const heading = section?.heading.replace(/<[^>]+>/g, '').trim();
    let insertionPoint = -1;
    if (heading && heading.length > 4) {
      const headingAt = repaired.toLowerCase().indexOf(heading.toLowerCase());
      if (headingAt >= 0) {
        const sectionEnd = repaired.toLowerCase().indexOf('</section>', headingAt);
        if (sectionEnd >= 0) insertionPoint = sectionEnd;
      }
    }
    const sectionKey = section?.id || 'fallback';
    const alreadyAdded = insertedBySection.get(sectionKey) || 0;
    if (alreadyAdded >= 2) continue;
    const image = `<img src="${escapeHtml(normalizedUrl)}" alt="${escapeHtml(asset.alt || heading || blueprint.metadata.title)}" loading="lazy" style="display:block;width:100%;height:auto;max-height:520px;object-fit:cover;border-radius:8px;margin:18px auto">`;
    if (insertionPoint >= 0) {
      repaired = `${repaired.slice(0, insertionPoint)}${image}${repaired.slice(insertionPoint)}`;
    } else {
      const mainEnd = repaired.toLowerCase().lastIndexOf('</main>');
      const bodyEnd = repaired.toLowerCase().lastIndexOf('</body>');
      const fallbackPoint = mainEnd >= 0 ? mainEnd : bodyEnd;
      if (fallbackPoint >= 0) repaired = `${repaired.slice(0, fallbackPoint)}${image}${repaired.slice(fallbackPoint)}`;
      else repaired += image;
    }
    insertedBySection.set(sectionKey, alreadyAdded + 1);
  }
  return repaired;
}

function hasSubstantialContent(rawHtml: string): boolean {
  const textOnly = rawHtml
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return textOnly.length >= 200;
}

/**
 * Sanitize and adapt a real fetched HTML page so its CSS, fonts, images, and navbar
 * render pixel-perfectly inside an iframe while binding internal links to PrototypeModal screens.
 */
function buildDirectCloneHtml(
  rawHtml: string,
  pageUrl: string,
  pathToScreenName: Map<string, string>,
  embeddedCss = ''
): string {
  const origin = new URL(pageUrl).origin;

  let doc = rawHtml
    // Unwrap <noscript> image/picture fallbacks used by lazy-loaders
    .replace(/<noscript>([\s\S]*?<(?:img|picture)[\s\S]*?)<\/noscript>/gi, '$1')
    // Remove scripts (prevents hydration wipes, frame-busters, redirects)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    // Remove CSP / X-Frame meta tags
    .replace(/<meta[^>]+http-equiv=["'](?:Content-Security-Policy|X-Frame-Options)["'][^>]*>/gi, '')
    // Remove lazy-loading attributes so all images load eagerly
    .replace(/\sloading=["']lazy["']/gi, ' loading="eager"')
    // If an element has a data-src/data-lazy-src/data-original, strip any placeholder data:image src first so we don't emit duplicate src attributes
    .replace(/<img\b([^>]*?)\bsrc=["']data:image\/[^"']*["']([^>]*?\bdata-(?:lazy-)?src=)/gi, '<img$1$2')
    .replace(/<img\b([^>]*?)\bsrc=["']data:image\/[^"']*["']([^>]*?\bdata-original=)/gi, '<img$1$2')
    // Promote lazy-loaded images & srcsets to real src/srcset
    .replace(/\sdata-(?:lazy-)?src=(["'])([^"']+)\1/gi, ' src=$1$2$1')
    .replace(/\sdata-original=(["'])([^"']+)\1/gi, ' src=$1$2$1')
    .replace(/\sdata-(?:lazy-)?srcset=(["'])([^"']+)\1/gi, ' srcset=$1$2$1')
    // Promote data-bg / data-background-image to inline background-image
    .replace(/\sdata-(?:bg|background(?:-image)?)=(["'])([^"']+)\1/gi, ' style="background-image:url($1$2$1);background-size:cover;background-position:center;"')
    // Remove integrity/crossorigin attributes that can block CSS/fonts under srcDoc
    .replace(/\sintegrity=["'][^"']*["']/gi, '')
    .replace(/\scrossorigin(?:=["'][^"']*["'])?/gi, '')
    // Make root-relative src/href/poster absolute
    .replace(/\b(src|href|poster)=(["'])\/(?!\/)([^"']*)\2/gi, `$1=$2${origin}/$3$2`)
    // Make protocol-relative // urls https://
    .replace(/\b(src|href|poster)=(["'])\/\/([^"']*)\2/gi, `$1=$2https://$3$2`)
    // Make root-relative URLs inside srcset absolute (e.g. Next.js /_next/image?url=...)
    .replace(/\bsrcset=(["'])([^"']+)\1/gi, (_m, q, val: string) => {
      const fixed = val.replace(/(^|,\s*)\/(?!\/)/g, `$1${origin}/`);
      return `srcset=${q}${fixed}${q}`;
    })
    // Ensure <video> elements autoplay muted inline inside iframe
    .replace(/<video\b(?![^>]*\bmuted\b)([^>]*)>/gi, '<video muted playsinline autoplay loop$1>')
    // Reveal SSR scroll-animated elements (Framer Motion, GSAP, AOS) and clear initial clip-path/transform locks
    .replace(/(\bstyle=["'][^"']*?)\bopacity\s*:\s*0(?=[;\s"'])/gi, '$1opacity:1')
    .replace(/(\bstyle=["'][^"']*?)\bclip-path\s*:\s*inset\([^)]+\)/gi, '$1clip-path:none')
    // Hide fullscreen SSR preloader/splash overlays (e.g. fixed inset-0 z-[99999]) that normally unmount via JS
    .replace(
      /<div\b([^>]*class=["'][^"']*fixed[^"']*inset-0[^"']*z-\[\d+\][^"']*["'][^>]*)>/gi,
      (_m, attrs) => `<div${attrs} data-aardha-hide-overlay="1">`
    );

  // Bind data-screen="<Screen Name>" on <a> tags matching cloned pages for Preview navigation
  doc = doc.replace(/<a\b([^>]*?)href=(["'])([^"']+)\2([^>]*)>/gi, (full, pre, q, hrefVal, post) => {
    try {
      if (hrefVal.startsWith('#') || hrefVal.startsWith('javascript:') || hrefVal.startsWith('mailto:') || hrefVal.startsWith('tel:')) {
        return full;
      }
      const resolved = new URL(hrefVal, pageUrl);
      if (resolved.origin === origin) {
        const normPath = resolved.pathname.replace(/\/+$/, '') || '/';
        const lastSegment = normPath.split('/').filter(Boolean).pop()?.toLowerCase() || '';
        let targetScreen = pathToScreenName.get(normPath);
        if (!targetScreen && lastSegment) {
          for (const [p, name] of pathToScreenName.entries()) {
            const pSeg = p.split('/').filter(Boolean).pop()?.toLowerCase() || '';
            if (pSeg && pSeg === lastSegment) {
              targetScreen = name;
              break;
            }
          }
        }
        if (targetScreen && !/data-screen=/i.test(pre + post)) {
          return `<a${pre}href=${q}${hrefVal}${q} data-screen="${targetScreen.replace(/"/g, '&quot;')}"${post}>`;
        }
      }
    } catch { /* ignore invalid href */ }
    return full;
  });

  // Rewrite root-relative url(/...) inside embedded CSS to absolute origin URLs
  const safeEmbeddedCss = embeddedCss
    ? embeddedCss.replace(/url\((["']?)\/(?!\/)([^)"']+)\1\)/gi, `url($1${origin}/$2$1)`)
    : '';

  // Lightweight safe animation & interactivity shim (runs inside srcDoc without hydration conflicts)
  const animationShim = `<script>
(function(){
  document.addEventListener('DOMContentLoaded', function(){
    document.querySelectorAll('video').forEach(function(v){
      v.muted = true; v.playsInline = true; v.loop = true;
      var p = v.play && v.play(); if(p && p.catch) p.catch(function(){});
    });
    if ('IntersectionObserver' in window) {
      var targets = document.querySelectorAll('section, article, [data-aos], .card');
      var io = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if (entry.isIntersecting) {
            entry.target.style.transition = 'opacity 0.65s cubic-bezier(0.16,1,0.3,1), transform 0.65s cubic-bezier(0.16,1,0.3,1)';
            entry.target.style.opacity = '1';
            entry.target.style.transform = 'translateY(0)';
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.05 });
      targets.forEach(function(el){ io.observe(el); });
    }
    function findDropdownPanel(trigger) {
      if (!trigger) return null;
      var ctrlId = trigger.getAttribute('aria-controls');
      if (ctrlId) {
        var byId = document.getElementById(ctrlId);
        if (byId) return byId;
      }
      var next = trigger.nextElementSibling;
      if (next && (next.tagName === 'UL' || next.tagName === 'DIV' || next.tagName === 'NAV' || /menu|dropdown|popover|sub/i.test(next.className || ''))) {
        return next;
      }
      var parent = trigger.parentElement;
      if (parent) {
        var cand = parent.querySelector(':scope > ul, :scope > [role="menu"], :scope > [class*="dropdown"], :scope > [class*="submenu"], :scope > [class*="mega"], :scope > div.hidden, :scope > div[class*="opacity-0"], :scope > div[class*="invisible"], :scope > div[class*="absolute"]');
        if (cand && cand !== trigger && !cand.contains(trigger)) return cand;
      }
      return null;
    }

    function closeAllDropdowns(exceptPanel) {
      document.querySelectorAll('[data-popoi-dropdown-open="1"]').forEach(function(panel) {
        if (panel === exceptPanel) return;
        panel.removeAttribute('data-popoi-dropdown-open');
        if (panel.getAttribute('data-popoi-had-hidden') === '1') panel.classList.add('hidden');
        if (panel.getAttribute('data-popoi-had-invisible') === '1') panel.classList.add('invisible');
        if (panel.getAttribute('data-popoi-had-opacity0') === '1') panel.classList.add('opacity-0');
        if (panel.getAttribute('data-popoi-had-pe-none') === '1') panel.classList.add('pointer-events-none');
      });
      document.querySelectorAll('[data-popoi-trigger-open="1"]').forEach(function(btn) {
        btn.removeAttribute('data-popoi-trigger-open');
        if (btn.hasAttribute('aria-expanded')) btn.setAttribute('aria-expanded', 'false');
      });
    }

    function openDropdownPanel(trigger, panel) {
      closeAllDropdowns(panel);
      if (panel.classList.contains('hidden')) { panel.setAttribute('data-popoi-had-hidden', '1'); panel.classList.remove('hidden'); }
      if (panel.classList.contains('invisible')) { panel.setAttribute('data-popoi-had-invisible', '1'); panel.classList.remove('invisible'); }
      if (panel.classList.contains('opacity-0')) { panel.setAttribute('data-popoi-had-opacity0', '1'); panel.classList.remove('opacity-0'); }
      if (panel.classList.contains('pointer-events-none')) { panel.setAttribute('data-popoi-had-pe-none', '1'); panel.classList.remove('pointer-events-none'); }
      panel.setAttribute('data-popoi-dropdown-open', '1');
      if (trigger) {
        trigger.setAttribute('data-popoi-trigger-open', '1');
        if (trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'true');
      }
    }

    document.body.addEventListener('click', function(e){
      var toggle = e.target && e.target.closest ? e.target.closest('[aria-expanded], [aria-haspopup], [data-bs-toggle="dropdown"], [data-toggle="dropdown"], nav button, header button, nav a[href="#"], header a[href="#"], [class*="dropdown"] > button, [class*="dropdown"] > a') : null;
      if (toggle && !toggle.hasAttribute('data-screen')) {
        var panel = findDropdownPanel(toggle);
        if (panel) {
          e.preventDefault();
          var isOpen = panel.getAttribute('data-popoi-dropdown-open') === '1';
          if (isOpen) {
            closeAllDropdowns(null);
          } else {
            openDropdownPanel(toggle, panel);
          }
          return;
        }
      }
      if (!e.target || !e.target.closest || !e.target.closest('[data-popoi-dropdown-open="1"]')) {
        closeAllDropdowns(null);
      }
      var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (a) {
        var id = a.getAttribute('href').slice(1);
        var target = id && document.getElementById(id);
        if (target) { e.preventDefault(); target.scrollIntoView({ behavior: 'smooth' }); }
      }
    });
  });
})();
</script>`;

  // Inject <base href="..."> at start of <head>, and place embedded CSS + visibility overrides at END of </head> so they win cascade order
  const baseTag = `<base href="${pageUrl}">`;
  const overrideStyle = `${safeEmbeddedCss ? `<style>${safeEmbeddedCss}</style>` : ''}<style>[data-aardha-hide-overlay="1"], [class*="preloader"], [id*="preloader"], [class*="splash-screen"] { display: none !important; } img, picture, picture img, figure img, video, [data-aos], [data-sr-id], .aos-init, .wow, .reveal, section, article, main > div, [style*="opacity: 0"], [style*="opacity:0"], [class*="GeneralUp"], [class*="fade"], [class*="slide"] { opacity: 1 !important; transform: none !important; visibility: visible !important; } [class*="pin-spacer"] { height: auto !important; min-height: 0 !important; padding: 0 !important; } [data-popoi-dropdown-open="1"] { display: block !important; opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; transform: none !important; max-height: 1200px !important; z-index: 9999 !important; } html, body { height: auto !important; min-height: 100%; overflow-y: visible !important; } a, button, [role="button"], [data-screen] { cursor: pointer; } img { max-width: 100%; }</style>`;
  if (/<head[^>]*>/i.test(doc)) {
    doc = doc.replace(/<head([^>]*)>/i, `<head$1>${baseTag}`);
    if (/<\/head>/i.test(doc)) {
      doc = doc.replace(/<\/head>/i, `${overrideStyle}</head>`);
    } else {
      doc = doc.replace(/<head([^>]*)>/i, `<head$1>${overrideStyle}`);
    }
  } else if (/<html[^>]*>/i.test(doc)) {
    doc = doc.replace(/<html([^>]*)>/i, `<html$1><head>${baseTag}${overrideStyle}</head>`);
  } else {
    doc = `<!DOCTYPE html><html><head><meta charset="utf-8">${baseTag}${overrideStyle}</head><body>${doc}</body></html>`;
  }

  if (/<\/body>/i.test(doc)) {
    doc = doc.replace(/<\/body>/i, `${animationShim}</body>`);
  } else {
    doc += animationShim;
  }

  return doc;
}

// ─── Prompts ─────────────────────────────────────────────────────────────────

function buildStructurePrompt(meta: SiteMeta, url: string, userDesc: string): string {
  const navList = meta.navLinks
    .map((l, i) => `  ${i + 1}. "${l.text}" -> ${l.href}`)
    .join('\n') || '  (none detected)';

  return `You are a UI architect planning a complete end-to-end website clone.

Website URL: ${url}
Site title: ${meta.title}
Device type: ${meta.deviceType}
Sections detected: ${meta.sections.join(', ') || 'none'}
User requirements: ${userDesc || 'Clone the entire website including all pages and design.'}

Discovered internal pages:
${navList}

Your task:
1. Create a screen for Home ("s1") AND a separate screen for EVERY discovered internal page listed above (up to 50 screens).
2. Preserve the exact "sourceUrl" for each screen (Home uses "${url}", each subpage uses its URL from above).
3. Skip only duplicate entries or social media links.
4. Connect Home ("s1") to all other screens via connectsTo, and cross-connect related pages.
5. Use varied colors: #3b82f6 #8b5cf6 #10b981 #f59e0b #ef4444 #06b6d4

Return ONLY valid JSON (no markdown, no explanation):
{
  "projectName": "string",
  "description": "string",
  "screens": [
    {
      "id": "s1",
      "name": "Home",
      "sourceUrl": "${url}",
      "description": "Hero section, features, testimonials, CTA, footer",
      "x": 80,
      "y": 180,
      "connectsTo": ["s2", "s3"],
      "color": "#3b82f6"
    }
  ]
}`;
}

function buildHtmlPrompt(
  screenPlan: ScreenPlan,
  meta: SiteMeta,
  pageHtml: string,
  pageImages: string[],
  url: string,
  userDesc: string,
  detectedTech: string,
  allScreenNames: string[],
  cssText: string,
  cdnLinks: string
): string {
  const images = Array.from(new Set([...pageImages, ...meta.imageUrls])).slice(0, 25);
  const colors = meta.colors.slice(0, 15);
  const fontList = meta.fonts.slice(0, 3).join(', ') || 'Inter, system-ui, sans-serif';
  const bgColor = colors.find(c => c.startsWith('#') && c.length === 7) || '#ffffff';
  const isHome = screenPlan.name.toLowerCase().includes('home') || screenPlan.id === 's1';
  const W = meta.viewportWidth;
  const H = meta.viewportHeight;

  const navPagesGuide = allScreenNames.join(', ');

  return `Build a COMPLETE, PIXEL-PERFECT clone of the "${screenPlan.name}" page.
Source website: ${url}
Page URL: ${screenPlan.sourceUrl || url}
Original tech stack: ${detectedTech}
Viewport: ${W}x${H}px
All site pages in navbar: ${navPagesGuide}
User notes: ${userDesc || 'Clone the full design, layout, typography, colors, and content faithfully.'}

--- REAL IMAGE URLS FROM THIS PAGE ---
${images.join('\n') || '(none found)'}

--- REAL COLORS FROM SITE ---
${colors.join(', ')}

--- REAL CSS / DESIGN TOKENS FROM SITE ---
${cssText.slice(0, 16000) || '/* none */'}

--- REAL PAGE HTML STRUCTURE & CONTENT ---
${pageHtml.slice(0, 35000)}

--- YOUR OUTPUT: COMPLETE SELF-CONTAINED HTML DOCUMENT ---

RULES:
A. Output starts with <!DOCTYPE html>.
B. Include these CDN/Font links in <head> if helpful:
${cdnLinks || ''}
   Plus a <style> block replicating the site's exact layout, colors, typography (${fontList}), spacing, cards, navbar, hero, and footer.
C. body { margin: 0; font-family: ${fontList}; background: ${bgColor}; width: 100%; min-height: ${H}px; }
D. Navbar MUST include links for the cloned pages (${navPagesGuide}) with \`data-screen="<Page Name>"\` so clicking any link in Preview navigates to that page.
E. Images: use the real URLs above as src="...". Add loading="lazy" onerror="this.style.opacity=0".
F. ALL text, headings, cards, pricing, features, and footer links must be REAL content from the page HTML above. Never use Lorem ipsum.
G. Use clean inline SVG line icons where icons are needed.
H. DO NOT include inline <script> tags.
I. ${isHome ? 'Include full Hero, Features/Products, Stats/Social Proof, CTA, and Footer sections matching the source.' : `Build the complete "${screenPlan.name}" page with the exact header/navbar, page hero, main sections/content from the page HTML above, and footer.`}

Output ONLY the raw HTML starting with <!DOCTYPE html>. No markdown fences, no explanation.`;
}

// ─── Handler ─────────────────────────────────────────────────────────────────

async function inspectNavigationMenus(page: any): Promise<NavigationMenuRecord[]> {
  const selector = 'header [aria-haspopup], header [aria-expanded], header [data-bs-toggle="dropdown"], header [data-toggle="dropdown"], header nav button, header nav [role="button"], nav [aria-haspopup], nav [aria-expanded], nav [data-bs-toggle="dropdown"], nav [data-toggle="dropdown"], nav button, nav [role="button"]';
  const count = Math.min(await page.locator(selector).count().catch(() => 0), 20);
  const menus: NavigationMenuRecord[] = [];
  for (let index = 0; index < count; index++) {
    const trigger = page.locator(selector).nth(index);
    try {
      const details = await trigger.evaluate((element: HTMLElement) => ({
        label: (element.innerText || element.getAttribute('aria-label') || element.getAttribute('title') || '').replace(/\s+/g, ' ').trim(),
        hasClickSemantics: element.tagName === 'BUTTON' || element.hasAttribute('aria-haspopup') || element.hasAttribute('aria-expanded') || element.hasAttribute('data-bs-toggle') || element.hasAttribute('data-toggle') || element.getAttribute('href') === '#',
      }));
      if (!details.label) continue;
      let interaction: NavigationMenuRecord['interaction'] = 'hover';
      await trigger.hover({ timeout: 700 }).catch(() => undefined);
      await page.waitForTimeout(100);
      let observed = await trigger.evaluate((element: HTMLElement) => {
        const controlled = element.getAttribute('aria-controls');
        const parent = element.parentElement;
        const panel = (controlled && document.getElementById(controlled)) ||
          element.nextElementSibling || parent?.querySelector(':scope > ul, :scope > [role="menu"], :scope > [class*="dropdown"], :scope > [class*="submenu"], :scope > [class*="mega"], :scope > div');
        if (!panel) return null;
        const style = getComputedStyle(panel);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return null;
        const links = Array.from(panel.querySelectorAll('a[href]')).map((anchor) => ({
          text: (anchor.textContent || anchor.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(),
          href: (anchor as HTMLAnchorElement).href,
        })).filter((link) => link.text && /^https?:/i.test(link.href));
        return links.length ? links : null;
      }).catch(() => null);
      if ((!observed || observed.length === 0) && details.hasClickSemantics) {
        interaction = 'click';
        await trigger.click({ timeout: 700, noWaitAfter: true }).catch(() => undefined);
        await page.waitForTimeout(120);
        observed = await trigger.evaluate((element: HTMLElement) => {
          const controlled = element.getAttribute('aria-controls');
          const parent = element.parentElement;
          const panel = (controlled && document.getElementById(controlled)) || element.nextElementSibling ||
            parent?.querySelector(':scope > ul, :scope > [role="menu"], :scope > [class*="dropdown"], :scope > [class*="submenu"], :scope > [class*="mega"], :scope > div');
          if (!panel) return null;
          const style = getComputedStyle(panel);
          if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return null;
          const links = Array.from(panel.querySelectorAll('a[href]')).map((anchor) => ({
            text: (anchor.textContent || anchor.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(),
            href: (anchor as HTMLAnchorElement).href,
          })).filter((link) => link.text && /^https?:/i.test(link.href));
          return links.length ? links : null;
        }).catch(() => null);
      }
      if (observed?.length) {
        const internal = observed.filter((link: { href: string }) => {
          try { return new URL(link.href).origin === new URL(page.url()).origin; } catch { return false; }
        });
        if (internal.length) menus.push({
          id: `menu_${index + 1}`,
          label: details.label,
          links: internal,
          interaction,
          source: 'browser-observation',
          position: index,
        });
      }
      await page.keyboard.press('Escape').catch(() => undefined);
      await page.waitForTimeout(30);
    } catch {
      // A disappearing trigger is an unavailable interaction sample, not a failed page inspection.
    }
  }
  const seen = new Set<string>();
  return menus.filter((menu) => {
    const key = `${menu.label.toLowerCase()}:${menu.links.map((link) => link.href).join('|')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function renderPageWithPlaywright(url: string): Promise<{
  html: string;
  cssText: string;
  screenshotBase64?: string;
  navigationMenus: NavigationMenuRecord[];
} | null> {
  try {
    const pwModuleName = 'playwright';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pw = (await import(/* webpackIgnore: true */ pwModuleName)) as any;
    const browser = await pw.chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.route('**/*', async (route: any) => {
        const requestUrl = route.request().url();
        if (/^(?:data|blob|about):/i.test(requestUrl)) return route.continue();
        try {
          await validatePublicUrl(requestUrl);
          return route.continue();
        } catch {
          return route.abort();
        }
      });
      // Avoid waiting for networkidle: analytics, streaming and long-polling keep
      // many otherwise-ready pages busy until the full 20 second timeout. The
      // existing hydration wait and scroll pass below give the page time to settle.
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(800);
      // Scroll through the full page so lazy-loaded sections, images, and IntersectionObserver animations trigger
      await page.evaluate(async () => {
        const totalH = Math.min(document.body.scrollHeight || 0, 12000);
        const step = 700;
        for (let y = 0; y <= totalH; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 140));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(600);
      const extracted = await page.evaluate(() => {
        const cssChunks: string[] = [];
        for (const sheet of Array.from(document.styleSheets)) {
          try {
            const rules = Array.from(sheet.cssRules || []);
            cssChunks.push(rules.map((r) => r.cssText).join('\n'));
          } catch {
            // Cross-origin stylesheet cannot be read via cssRules; <link> stays in <head>
          }
        }
        return {
          html: document.documentElement.outerHTML,
          cssText: cssChunks.join('\n').slice(0, 60000),
        };
      });
      const buf = await page.screenshot({ type: 'jpeg', quality: 75, fullPage: true });
      const navigationMenus = await inspectNavigationMenus(page);
      return {
        html: `<!DOCTYPE html>\n${extracted.html}`,
        cssText: extracted.cssText,
        screenshotBase64: buf.toString('base64'),
        navigationMenus,
      };
    } finally {
      await browser.close();
    }
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const requestStartedAt = Date.now();
    let sourceFetchMs = 0;
    let discoveryMs = 0;
    let reconstructionMs = 0;
    let verificationMs = 0;
    let aiRequestCount = 0;
    const { url, description, techStack, selectedModel, selectedProvider, selectedModelId, providerApiKey, credentialRef, autoRoute, authorizedCandidates, targetPlatform, jobId } = await req.json();

    if (!url) {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    const normalizedUrl = url.startsWith('http') ? url : `https://${url}`;
    const publicUrl = await validatePublicUrl(normalizedUrl);
    const safeNormalizedUrl = publicUrl.toString();
    const geminiModel = mapModelToGemini(selectedModel);
    const providerOverride = {
      provider: selectedProvider,
      apiKey: providerApiKey,
      credentialRef,
      modelId: selectedModelId,
      userId: auth.userId,
      autoRoute: Boolean(autoRoute),
      authorizedCandidates,
    };

    // ── Step 1: Fetch the entry website (with Playwright JS-render upgrade) ──
    let rawHtml = '';
    let playwrightCss = '';
    let entryScreenshotBase64: string | undefined;
    let playwrightMenus: NavigationMenuRecord[] = [];
    let fetchErrorMsg: string | null = null;
    let lastHttpStatus = 200;
    let finalUrl = safeNormalizedUrl;

    const sourceFetchStartedAt = Date.now();
    try {
      const siteRes = await fetchPublicUrl(safeNormalizedUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(20000),
      });
      lastHttpStatus = siteRes.status;
      if (siteRes.url && siteRes.url !== safeNormalizedUrl) {
        await validatePublicUrl(siteRes.url);
        finalUrl = siteRes.url;
      }
      if (!siteRes.ok) throw new Error(`HTTP ${siteRes.status}: ${siteRes.statusText}`);
      rawHtml = await siteRes.text();
    } catch (fetchErr) {
      fetchErrorMsg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
    } finally {
      sourceFetchMs = Date.now() - sourceFetchStartedAt;
    }

    const cleanDescPreview = (description || '').trim();
    const wantsSinglePageOnly = /\b(only\s+this\s+page|single\s+page|just\s+this\s+page|landing\s+page\s+only|home\s*page\s+only)\b/i.test(cleanDescPreview);

    // Always attempt headless browser render on entry URL so JS/GSAP/lazy-loaded sites hydrate and scroll cleanly
    const rendered = await renderPageWithPlaywright(finalUrl);
    if (rendered?.html) {
      rawHtml = rendered.html;
      playwrightCss = rendered.cssText;
      entryScreenshotBase64 = rendered.screenshotBase64;
      playwrightMenus = rendered.navigationMenus;
      fetchErrorMsg = null;
    }

    if (!rawHtml && fetchErrorMsg) {
      return NextResponse.json({ error: `Could not fetch website: ${fetchErrorMsg}. The site may block bots or require authentication.` }, { status: 502 });
    }

    const accessCheck = detectAccessRestrictions(rawHtml, lastHttpStatus);
    if ((accessCheck.captchaDetected || accessCheck.blockedByBot) && !hasSubstantialContent(rawHtml)) {
      return NextResponse.json(
        {
          error: `Website access restricted: ${accessCheck.notes.join(' ')}`,
          failureFlags: accessCheck,
        },
        { status: 403 }
      );
    }

    // ── Step 2: Extract metadata + CSS + discover sitemap links ─────────────
    const discoveryStartedAt = Date.now();
    const [meta, techInfo] = await Promise.all([
      Promise.resolve(extractSiteMeta(rawHtml, finalUrl)),
      fetchCssAndDetectTech(rawHtml, finalUrl),
    ]);

    meta.navLinks = wantsSinglePageOnly ? [] : await discoverSitemapLinks(finalUrl, meta.navLinks);
    if (!wantsSinglePageOnly && playwrightMenus.length > 0) {
      const seenPageUrls = new Set(meta.navLinks.map((link) => normalizeWebsiteUrl(link.href, finalUrl)).filter(Boolean));
      for (const menu of playwrightMenus) {
        for (const menuLink of menu.links) {
          const normalized = normalizeWebsiteUrl(menuLink.href, finalUrl);
          if (!normalized || seenPageUrls.has(normalized)) continue;
          seenPageUrls.add(normalized);
          meta.navLinks.push({ href: normalized, text: menuLink.text || titleFromUrl(normalized) });
          if (meta.navLinks.length >= 50) break;
        }
        if (meta.navLinks.length >= 50) break;
      }
    }

    if (targetPlatform === 'mobile') {
      meta.viewportWidth = 375;
      meta.viewportHeight = 812;
      meta.deviceType = 'mobile';
    }
    discoveryMs = Date.now() - discoveryStartedAt;

    const mergedEntryCss = [techInfo.cssText, playwrightCss].filter(Boolean).join('\n');
    const blueprint = buildWebsiteBlueprint({
      url: safeNormalizedUrl,
      finalUrl,
      html: rawHtml,
      cssText: mergedEntryCss,
      title: meta.title,
      colors: meta.colors,
      fontFamilies: meta.fonts,
      navLinks: meta.navLinks,
      primaryNavLinks: meta.primaryNavLinks,
      navigationMenus: playwrightMenus,
      viewportWidth: meta.viewportWidth,
      viewportHeight: meta.viewportHeight,
      deviceType: meta.deviceType,
      httpStatus: lastHttpStatus,
    });

    // ── Step 3: Crawl discovered internal subpages in parallel (unless single-page requested) ──
    const homeCleanedHtml = cleanHtmlForPrompt(rawHtml, 40000);
    const subpageMap = wantsSinglePageOnly ? new Map() : await crawlSubpages(meta.navLinks);

    // ── Step 4: Phase 1 — Plan all screens from discovered pages ────────────
    const cleanDesc = (description || '').trim();
    const customInstructionText = cleanDesc.replace(
      /^(?:please\s+)?(?:clone|copy|replicate|recreate|mirror)\s+(?:(?:this|the|entire|full|complete)\s+)?(?:website|site)\b[\s,:-]*/i,
      ''
    );
    const hasCustomChanges = /\b(add|change|modify|update|redesign|replace|remove|delete|make|set|improve|fix|adjust|restyle|animate|include)\b/i.test(
      customInstructionText
    );

    const buildPlanFromCrawled = (): StructurePlan => {
      const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4'];
      const subScreens: ScreenPlan[] = meta.navLinks.slice(0, 49).map((l, idx) => ({
        id: `s${idx + 2}`,
        name: l.text,
        sourceUrl: l.href,
        description: `Cloned page from ${l.href}`,
        x: 0,
        y: 0,
        connectsTo: ['s1'],
        color: colors[(idx + 1) % colors.length],
      }));
      return {
        projectName: meta.title || 'Website Clone',
        description: `Full clone of ${normalizedUrl}`,
        screens: [
          {
            id: 's1',
            name: 'Home',
            sourceUrl: safeNormalizedUrl,
            description: 'Homepage with hero, features, and footer',
            x: 80,
            y: 180,
            connectsTo: subScreens.map(s => s.id),
            color: '#3b82f6',
          },
          ...subScreens,
        ],
      };
    };

    // Route inventory is source evidence. Do not spend a model call inventing a
    // second page plan that can omit discovered routes or stall a full-site clone.
    let plan: StructurePlan = buildPlanFromCrawled();

    if (!plan.screens?.length) {
      plan.screens = [{ id: 's1', name: 'Home', sourceUrl: safeNormalizedUrl, description: 'Homepage', x: 80, y: 180, connectsTo: [], color: '#3b82f6' }];
    }

    // Ensure every discovered navLink is represented if AI dropped some
    const existingNamesLower = new Set(plan.screens.map(s => s.name.toLowerCase()));
    for (const link of meta.navLinks.slice(0, 49)) {
      if (plan.screens.length >= 50) break;
      const alreadyIncluded =
        plan.screens.some(s => s.sourceUrl === link.href) ||
        existingNamesLower.has(link.text.toLowerCase());
      if (!alreadyIncluded) {
        const newId = `s${plan.screens.length + 1}`;
        plan.screens.push({
          id: newId,
          name: link.text,
          sourceUrl: link.href,
          description: `Cloned page from ${link.href}`,
          x: 0,
          y: 0,
          connectsTo: ['s1'],
          color: '#8b5cf6',
        });
        if (!plan.screens[0].connectsTo.includes(newId)) {
          plan.screens[0].connectsTo.push(newId);
        }
      }
    }

    // ── Step 5: Phase 2 — Clone each page directly (pixel-perfect) or via AI ─
    const allScreenNames = plan.screens.map((s: ScreenPlan) => s.name);
    const screens: any[] = [];
    const checkpointId = typeof jobId === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(jobId) ? jobId : undefined;
    const checkpointScreenList = checkpointId
      ? loadWebsiteCheckpoint({
            userId: auth.userId,
            checkpointId,
            url: safeNormalizedUrl,
            description: (description || '').trim(),
          })
      : [];
    const checkpointScreens = new Map(checkpointScreenList.map((screen) => [screen.id, screen]));

    // Build path -> screenName lookup for Preview navbar/link routing
    const pathToScreenName = new Map<string, string>();
    const entryPath = new URL(safeNormalizedUrl).pathname.replace(/\/+$/, '') || '/';
    if (plan.screens[0]) {
      pathToScreenName.set(entryPath, plan.screens[0].name);
      pathToScreenName.set('/', plan.screens[0].name);
    }
    for (const sp of plan.screens) {
      if (sp.sourceUrl) {
        try {
          const p = new URL(sp.sourceUrl).pathname.replace(/\/+$/, '') || '/';
          pathToScreenName.set(p, sp.name);
        } catch { /* ignore */ }
      }
    }

    const reconstructionStartedAt = Date.now();
    const CLONE_CONCURRENCY = 3;
    for (let batchStart = 0; batchStart < plan.screens.length; batchStart += CLONE_CONCURRENCY) {
      const pageBatch = plan.screens.slice(batchStart, batchStart + CLONE_CONCURRENCY);
      const generatedBatch = await Promise.all(pageBatch.map(async (screenPlan, batchOffset) => {
      const i = batchStart + batchOffset;

      // Match screenPlan to its crawled subpage HTML if available
      let matchedPage: CrawledPage | undefined;
      if (screenPlan.sourceUrl && subpageMap.has(screenPlan.sourceUrl)) {
        matchedPage = subpageMap.get(screenPlan.sourceUrl);
      } else {
        const nameLower = screenPlan.name.toLowerCase();
        const matchedLink = meta.navLinks.find(l => l.text.toLowerCase() === nameLower || l.href.toLowerCase().includes(nameLower.replace(/\s+/g, '-')));
        if (matchedLink) matchedPage = subpageMap.get(matchedLink.href);
      }

      const pageUnavailable = i > 0 && !matchedPage;
      const rawPageHtml = matchedPage ? matchedPage.rawHtml : pageUnavailable ? '' : rawHtml;
      const pageUrl = matchedPage ? matchedPage.url : screenPlan.sourceUrl || safeNormalizedUrl;
      const pageHtml = matchedPage ? matchedPage.cleanedHtml : pageUnavailable ? '' : homeCleanedHtml;
      const pageImages = matchedPage ? matchedPage.imageUrls : pageUnavailable ? [] : meta.imageUrls;

      const checkpointed = checkpointScreens.get(screenPlan.id) || checkpointScreenList.find((screen) =>
        screen.name === screenPlan.name && screen.sourceUrl === pageUrl
      );
      if (
        checkpointed && checkpointed.name === screenPlan.name && checkpointed.sourceUrl === pageUrl &&
        checkpointed.html.length >= 200 && !checkpointed.html.includes('Could not generate') &&
        !checkpointed.html.includes('data-popoi-source-unavailable')
      ) {
        const chromeH = Math.round(Math.min(Math.max(meta.viewportWidth * 0.022, 24), 40));
        const frameW = meta.viewportWidth;
        const frameH = meta.viewportHeight + chromeH;
        const rowStride = meta.viewportWidth > 500 ? Math.max(frameH + 240, 6750) : frameH + 150;
        return {
          id: screenPlan.id,
          name: screenPlan.name || 'Screen',
          tech: techInfo.techStack || techStack || 'HTML/CSS',
          description: screenPlan.description || '',
          x: 80 + (i % 3) * (frameW + 200),
          y: 80 + Math.floor(i / 3) * rowStride,
          connectsTo: screenPlan.connectsTo || [],
          color: screenPlan.color || '#3b82f6',
          html: restoreSourceNavigationAndImages(
            checkpointed.html,
            blueprint,
            pathToScreenName,
            pageUrl,
            pageImages
          ),
          notes: `Cloned from ${pageUrl}`,
          createdAt: new Date().toISOString(),
          viewportWidth: meta.viewportWidth,
          viewportHeight: meta.viewportHeight,
          source: 'ai' as const,
        };
      }

      let html = '';

      const mergedCss = [techInfo.cssText, playwrightCss].filter(Boolean).join('\n');

      const shouldUseAiForPage = hasCustomChanges && i === 0;
      if (pageUnavailable) {
        html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(screenPlan.name)}</title></head><body><main data-popoi-source-unavailable="true" style="min-height:80vh;padding:48px;font:16px/1.6 system-ui,sans-serif;color:#263142"><h1>${escapeHtml(screenPlan.name)} was discovered but could not be inspected</h1><p>POPOI kept this route in the website inventory. The source page could not be fetched during this run.</p><a href="${escapeHtml(pageUrl)}" rel="noopener noreferrer">Open source page</a></main></body></html>`;
      } else if (!shouldUseAiForPage && hasSubstantialContent(rawPageHtml)) {
        // Direct pixel-perfect clone preserving all real CSS, fonts, images, colors, videos, and animations
        html = buildDirectCloneHtml(rawPageHtml, pageUrl, pathToScreenName, mergedCss);
      } else {
        const htmlPrompt = buildHtmlPrompt(
          screenPlan,
          meta,
          pageHtml,
          pageImages,
          safeNormalizedUrl,
          description,
          techInfo.techStack,
          allScreenNames,
          mergedCss,
          techInfo.cdnLinks
        );

        const visionCapable =
          selectedProvider === 'Google AI Studio' ||
          /\b(gemini|gpt-4o|gpt-4-turbo|gpt-4\.1|claude-3|claude-sonnet-4|claude-opus-4|vision|vl|omni)\b/i.test(
            `${geminiModel} ${selectedModelId || ''}`
          );
        const visualFiles =
          i === 0 && entryScreenshotBase64 && visionCapable
            ? [{ type: 'image/jpeg', data: entryScreenshotBase64 }]
            : undefined;

        try {
          aiRequestCount += 1;
          const rawHtmlResp = await geminiChat(
            'You are an expert frontend developer building a complete, visually faithful HTML page clone. Output ONLY raw HTML starting with <!DOCTYPE html>. No markdown fences, no explanation.',
            htmlPrompt,
            visualFiles,
            false,
            16384,
            geminiModel,
            { ...providerOverride, taskType: 'ui_generation' }
          );
          html = cleanHtmlResponse(rawHtmlResp);

          if (!html.includes('<!DOCTYPE') && !html.includes('<html') && !html.includes('<body')) {
            const fontList = meta.fonts.slice(0, 2).join(', ') || 'Inter, system-ui, sans-serif';
            html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${screenPlan.name}</title>${techInfo.cdnLinks}<style>body{margin:0;font-family:${fontList};}</style></head><body>${html}</body></html>`;
          }

          if (html.length < 200) throw new Error('HTML response too short — likely empty');
        } catch (htmlErr) {
          console.error(`[fetch-website] Phase 2 failed for "${screenPlan.name}":`, htmlErr);
          if (hasSubstantialContent(rawPageHtml)) {
            html = buildDirectCloneHtml(rawPageHtml, pageUrl, pathToScreenName, techInfo.cssText);
          } else {
            const msg = htmlErr instanceof Error ? htmlErr.message : String(htmlErr);
            html = `<div style="width:100%;min-height:100%;display:flex;align-items:center;justify-content:center;background:#0f0f0f;color:#666;font-size:13px;font-family:system-ui;flex-direction:column;gap:12px;padding:40px;text-align:center;">
  <div style="color:#ddd;font-weight:500;">Could not generate "${screenPlan.name}"</div>
  <div style="font-size:11px;color:#cc4444;max-width:400px;line-height:1.6;background:rgba(255,0,0,0.05);padding:10px;border-radius:6px;border:1px solid rgba(255,0,0,0.1);">${msg}</div>
</div>`;
          }
        }
      }

      html = restoreSourceNavigationAndImages(html, blueprint, pathToScreenName, pageUrl, pageImages);

      const chromeH = Math.round(Math.min(Math.max(meta.viewportWidth * 0.022, 24), 40));
      const frameW = meta.viewportWidth;
      const frameH = meta.viewportHeight + chromeH;
      const rowStride = meta.viewportWidth > 500 ? Math.max(frameH + 240, 6750) : frameH + 150;
      const col = i % 3;
      const row = Math.floor(i / 3);

      return {
        id: screenPlan.id || `s${i + 1}`,
        name: screenPlan.name || 'Screen',
        tech: techInfo.techStack || techStack || 'HTML/CSS',
        description: screenPlan.description || '',
        x: 80 + col * (frameW + 200),
        y: 80 + row * rowStride,
        connectsTo: screenPlan.connectsTo || [],
        color: screenPlan.color || '#3b82f6',
        html,
        notes: `Cloned from ${pageUrl}`,
        createdAt: new Date().toISOString(),
        viewportWidth: meta.viewportWidth,
        viewportHeight: meta.viewportHeight,
        source: 'ai' as const,
        sourceUnavailable: pageUnavailable,
      };
      }));
      screens.push(...generatedBatch.filter((screen): screen is NonNullable<typeof screen> => Boolean(screen)));
      if (checkpointId) {
        const completedScreens = generatedBatch.flatMap((screen) =>
          screen && screen.html.length >= 200 && !screen.html.includes('Could not generate') &&
          !screen.html.includes('data-popoi-source-unavailable')
            ? [{
            id: screen.id,
            name: screen.name,
            html: screen.html,
            sourceUrl: String(screen.notes || '').replace(/^Cloned from\s+/i, ''),
              }]
            : []
        );
        try {
          saveWebsiteCheckpoint({
            userId: auth.userId,
            checkpointId,
            url: safeNormalizedUrl,
            description: (description || '').trim(),
            completedScreens,
            plannedScreenIds: plan.screens.map((screen) => screen.id),
            status: 'in_progress',
          });
        } catch (checkpointError) {
          console.warn('[fetch-website] Checkpoint save failed:', checkpointError instanceof Error ? checkpointError.message : checkpointError);
        }
      }
    }

    // ── Step 6: Build connections ────────────────────────────────────────────
    if (checkpointId) {
      try {
        saveWebsiteCheckpoint({
          userId: auth.userId,
          checkpointId,
          url: safeNormalizedUrl,
          description: (description || '').trim(),
          completedScreens: [],
          plannedScreenIds: plan.screens.map((screen) => screen.id),
          status: 'completed',
        });
      } catch (checkpointError) {
        console.warn('[fetch-website] Final checkpoint status save failed:', checkpointError instanceof Error ? checkpointError.message : checkpointError);
      }
    }

    const connections: { id: string; source: string; target: string }[] = [];
    screens.forEach((s) => {
      (s.connectsTo || []).forEach((targetId: string) => {
        if (screens.find(sc => sc.id === targetId)) {
          connections.push({ id: `${s.id}-${targetId}`, source: s.id, target: targetId });
        }
      });
    });

    reconstructionMs = Date.now() - reconstructionStartedAt;
    const verificationStartedAt = Date.now();
    const qaReport = verifyClonedScreens(blueprint, screens);
    const sourcePages = [
      { url: finalUrl, html: rawHtml },
      ...Array.from(subpageMap.values()).map((page) => ({ url: page.url, html: page.rawHtml })),
    ];
    const visualVerification = await verifyWebsiteScreens(
      screens.map((screen) => {
        const sourceUrl = screen.notes?.replace(/^Cloned from\s+/i, '') || finalUrl;
        const sourcePage = sourcePages.find((page) => page.url === sourceUrl) ||
          sourcePages.find((page) => {
            try { return new URL(page.url).pathname === new URL(sourceUrl).pathname; } catch { return false; }
          });
        return {
          id: screen.id,
          name: screen.name,
          html: screen.html,
          sourceUrl: sourcePage?.url || finalUrl,
          sourceHtml: sourcePage?.html,
          sourceAvailable: Boolean(sourcePage),
          screenNames: screens.map((candidate) => candidate.name),
        };
      }),
      async (assetUrl) => { await validatePublicUrl(assetUrl); },
      50
    );
    qaReport.perScreen = qaReport.perScreen.map((check) => {
      const visualChecks = visualVerification.checks.filter((visual) => visual.screenId === check.screenId);
      const fullyVerified = visualChecks.length === 2 && visualChecks.every((visual) => visual.status === 'verified');
      if (fullyVerified) return check;
      const visualIssues = visualChecks.flatMap((visual) => visual.issues);
      const note = visualVerification.mode === 'unavailable'
        ? `Browser visual verification unavailable: ${visualVerification.reason || 'Playwright is unavailable.'}`
        : visualIssues.join(' ') || 'This screen did not receive both desktop and mobile visual checks.';
      return {
        ...check,
        status: check.status === 'failed' ? 'failed' as const : 'partial' as const,
        issues: [...check.issues, note],
      };
    });
    qaReport.verified =
      qaReport.verified &&
      visualVerification.mode === 'playwright' &&
      visualVerification.unverifiedScreens.length === 0 &&
      visualVerification.checks.length === screens.length * 2 &&
      visualVerification.checks.every((check) => check.status === 'verified');
    verificationMs = Date.now() - verificationStartedAt;
    qaReport.pipelineStages = [
      {
        id: 'intelligence',
        name: 'Website Intelligence Engine',
        status: blueprint.pageInventory.length > 0 ? 'complete' : 'partial',
        detail: `Inspected ${blueprint.pageInventory.length} page(s), ${blueprint.sections.length} section(s), and ${blueprint.assetManifest.length} asset(s).`,
      },
      {
        id: 'reconstruction',
        name: 'Reconstruction Engine',
        status: screens.length >= Math.min(blueprint.pageInventory.length, 50) ? 'complete' : 'partial',
        detail: `Generated ${screens.length} of ${Math.min(blueprint.pageInventory.length, 50)} planned screen(s).`,
      },
      {
        id: 'verification',
        name: 'Verification Engine',
        status: qaReport.verified ? 'complete' : 'partial',
        detail: visualVerification.mode === 'playwright'
          ? `${visualVerification.checks.filter((check) => check.status === 'verified').length} of ${visualVerification.checks.length} desktop/mobile checks passed.`
          : `Static checks ran; browser comparison is unavailable${visualVerification.reason ? `: ${visualVerification.reason}` : '.'}`,
      },
      {
        id: 'repair',
        name: 'Intelligent Repair Engine',
        status: 'complete',
        detail: 'Ran a targeted source-navigation and image recovery pass on generated and resumed screens before final verification.',
      },
      {
        id: 'orchestration',
        name: 'Adaptive Model Orchestrator',
        status: 'complete',
        detail: checkpointId
          ? 'Used the shared model gateway and user-scoped resumable checkpoints.'
          : 'Used the shared model gateway where generation was required; reused source HTML where available.',
      },
    ];
    const pageInventory = blueprint.pageInventory.map((page) => {
      const matchedScreen = page.isEntry
        ? screens[0]
        : screens.find((screen) => screen.notes?.includes(page.url)) ||
          screens.find((screen) => screen.name.toLowerCase() === page.title.toLowerCase());
      if (!matchedScreen) return { ...page, status: 'unavailable' as const };
      if (matchedScreen.sourceUnavailable) return { ...page, status: 'unavailable' as const };
      const check = qaReport.perScreen.find((item) => item.screenId === matchedScreen.id);
      const visualChecks = visualVerification.checks.filter((item) => item.screenId === matchedScreen.id);
      const visualPassed = visualChecks.length > 0 && visualChecks.every((item) => item.status === 'verified');
      return {
        ...page,
        status: check?.status === 'passed'
          ? visualVerification.mode === 'unavailable' || visualChecks.length === 0
            ? 'generated' as const
            : visualPassed ? 'verified' as const : 'needs_repair' as const
          : 'needs_repair' as const,
      };
    });
    const entryCheck = qaReport.perScreen.find((screen) => screen.screenId === 's1');
    const entryVisualChecks = visualVerification.checks.filter((check) => check.screenId === 's1');
    const updatedBlueprint = {
      ...blueprint,
      pageInventory,
      sections: blueprint.sections.map((section) => ({
        ...section,
        status: entryCheck?.status !== 'passed'
          ? 'needs_repair' as const
          : visualVerification.mode === 'unavailable' || entryVisualChecks.length === 0
            ? 'generated' as const
            : entryVisualChecks.every((check) => check.status === 'verified')
              ? 'verified' as const
              : 'needs_repair' as const,
      })),
    };

    return NextResponse.json({
      projectName: plan.projectName || meta.title || 'Website Clone',
      description: plan.description || `Full clone of ${normalizedUrl}`,
      screens,
      connections,
      blueprint: updatedBlueprint,
      qaReport,
      visualVerification,
      timingsMs: {
        sourceFetch: sourceFetchMs,
        discovery: discoveryMs,
        reconstruction: reconstructionMs,
        verification: verificationMs,
        total: Date.now() - requestStartedAt,
        aiRequests: aiRequestCount,
      },
    });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[/api/fetch-website] Unhandled error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
