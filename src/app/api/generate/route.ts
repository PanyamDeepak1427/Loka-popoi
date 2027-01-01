// Trigger Next.js reload
import { NextRequest, NextResponse } from 'next/server';
import { parseJSON } from '@/lib/groq';
import { geminiChat, mapSelectedModel } from '@/lib/gemini';
import { runPerplexityResearch } from '@/lib/perplexityResearch';
import { enrichHtmlWithGeneratedImages } from '@/lib/imageGen';
import { ITERATIVE_DESIGN_INTELLIGENCE_PROMPT } from '@/services/prompts/iterativeDesignIntelligencePrompt';
import { GLOBAL_THEME_CORRECTION_PROMPT } from '@/services/prompts/globalThemeCorrectionPrompt';
import { authenticateRequest } from '@/services/auth/session';
import { classifyProductFromText } from '@/services/planning/pipeline';
import { buildActiveSkillPrompt } from '@/services/plugins/registry';
import { scanGeneratedOutput } from '@/services/plugins/securityScanner';
import {
  POPOI_UI_DESIGN_INTELLIGENCE_PROMPT,
  selectDesignSystemReference,
} from '@/services/prompts/uiDesignIntelligenceStandard';
import type { WebsiteBlueprint } from '@/services/website-cloner/types';

// ─── Intent detection helper (runs server-side) ───────────────────────────────
// Returns true when the prompt is asking to modify/change the existing product.
// Called from the route so we can use the same logic in one place.
export function isModifyIntent(prompt: string, hasScreens: boolean): boolean {
  if (!hasScreens) return false;
  const p = prompt.toLowerCase();
  const modifyKeywords = [
    // English
    'change', 'update', 'modify', 'edit', 'fix', 'improve', 'adjust', 'revise',
    'add', 'remove', 'delete', 'replace', 'rename', 'move',
    'make it', 'make the', 'convert', 'switch', 'toggle',
    'darker', 'lighter', 'bigger', 'smaller', 'wider', 'narrower',
    'color', 'colour', 'font', 'style', 'layout', 'theme', 'design',
    'button', 'header', 'footer', 'navbar', 'sidebar', 'icon', 'dropdown', 'menu', 'submenu',
    'navigation', 'animation', 'interaction', 'responsive', 'illustration', 'section',
    'instead', 'rather', 'also', 'additionally', 'plus',
    'rebuild', 'redo', 'regenerate', 're-generate', 'refresh',
    'apply', 'use', 'set', 'turn', 'enable', 'disable',
    'need', 'want', 'should', 'must', 'please',
    'create', 'build', 'generate', 'make', 'new', 'page', 'screen'
  ];
  return modifyKeywords.some(kw => new RegExp(`\\b${kw}\\b`, 'i').test(p));
}

// ─── Platform context builder ─────────────────────────────────────────────────
function buildPlatformCtx(platform: string) {
  if (platform === 'mobile') {
    return `PLATFORM: Mobile Application (mobile-first, 375×812 — iPhone size).
- Use BOTTOM tab navigation or hamburger side drawer — NOT a sidebar.
- Large touch targets (min 44px height for buttons).
- Single column layouts. Avoid horizontal scroll.
- Use card-based UI, thumb-friendly spacing.
- No hover states — all interactions must work by tap.`;
  }
  if (platform === 'all') {
    return `PLATFORM: Universal / Responsive Application (mobile through desktop).
- Use responsive CSS: fluid widths (width:100%), flex-wrap, and media-query-style max-width containers.
- Sidebar collapses to bottom-tab on small screens.
- Font sizes use clamp() for fluid scaling.
- All layouts must render well at 375px wide AND 1440px wide.
- Touch-friendly tap targets (min 44px) and keyboard-accessible forms.`;
  }
  return `PLATFORM: Web Application (desktop-first, 1440×900).
- Use sidebar navigation or top nav bar.
- Dense information layout with multi-column grids.
- Fixed pixel layouts are fine.
- No mobile-specific patterns (no bottom tabs, no hamburger-only nav).`;
}

function buildDesignModeCtx(designMode: string) {
  if (designMode === '3d') {
    return `DESIGN MODE: 3D Experience (WebGL).
- The user has requested a 3D website.
- You MUST use React Three Fiber (\`@react-three/fiber\`), \`@react-three/drei\`, or Spline (\`@splinetool/react-spline\`) to create the UI.
- Instead of standard 2D HTML/CSS for the main content, output a React component structure or HTML that includes a 3D Canvas.
- Example: \`<div style="width:100vw; height:100vh;"><Canvas><ambientLight /><pointLight position={[10, 10, 10]} /><Box /></Canvas></div>\` (or similar representation if outputting HTML).
- Make sure it looks stunning, interactive, and spatial.`;
  }
  return `DESIGN MODE: 2D Standard Web.
- Create standard flat 2D HTML/CSS UI components.`;
}

// ─── Structure system prompt ───────────────────────────────────────────────────
const STRUCTURE_SYSTEM = `You are a UI/UX architect. Given a product or website description, plan a complete HIERARCHICAL MULTI-LEVEL screen tree (matching: Main Home Page > Subpages > Subpages inside Subpages).

Return ONLY valid JSON — no markdown, no explanation, no code fences:
{
  "projectName": "App Name",
  "description": "Brief description",
  "screens": [
    {
      "id": "s1",
      "name": "Main Home Page",
      "tech": "Next.js",
      "description": "Detailed description of what this screen shows and does",
      "x": 0,
      "y": 0,
      "connectsTo": ["s2", "s3", "s4"],
      "color": "#3b82f6"
    }
  ]
}

Hierarchy & Tree Rules (STRICT):
- PRD / Explicit Page Count Rule (CRITICAL):
  - If the user prompt or PRD document lists, names, or specifies N pages/screens/modules (for example 15, 24, 30+ pages), you MUST generate ALL N screens end-to-end without omitting, merging, or capping at 13. Every single page mentioned in a PRD must appear as its own screen node!
  - Only when the user gives a short high-level idea without an explicit page list, generate 9-13 meaningful screens organized as a branching tree from the Main Home Page:
    1. Level 0 (Root, id "s1"): Main Home Page / landing page for public websites, or the most appropriate main entry screen for applications. Do not default to a dashboard unless the user explicitly requests an application dashboard.
    2. Level 1 (Primary Subpages): core sections/pages, each branching via connectsTo to nested Subpages inside it.
    3. Level 2 (Subpages inside Subpages): detailed feature/category/item screens under each Level 1 subpage.
    4. Level 3 (Deep Subpages): deep detail/action screens branching from a Level 2 subpage (e.g., Item Detail, Checkout, Settings Detail, Analytics Drilldown).
- If the request is a public-facing website (company, service, portfolio, marketing, blog, restaurant, product or campaign website), plan website pages such as Home, About, Services/Products, Pricing, Contact, Blog and relevant detail pages. Do NOT invent a User Dashboard, KPI dashboard, admin sidebar or analytics screens unless explicitly requested.
- If the request is an internal SaaS/admin application, plan authenticated workspaces and include a dashboard only when it serves a real user workflow.
- If authentication (Login / Sign Up) is needed, include it cleanly without breaking the main tree (e.g., as a secondary screen or entry node).
- NO "html" field — that is generated separately.
- connectsTo: MUST form a clean directed tree (no backwards loops) so every screen has a clear "Main Home Page > Subpage > Nested Subpage" path.
- tech must be one of: Next.js, React, Vue.js, Nuxt.js, SvelteKit, Node.js, Express.js, Remix, HTML/CSS
- colors: vary from #3b82f6 #8b5cf6 #10b981 #f59e0b #ef4444 #06b6d4
- x and y can be 0 — positions are automatically computed as a left-to-right tree from the connectsTo graph.`;

// ─── Rebuild structure prompt (when modifying existing product) ───────────────
const REBUILD_STRUCTURE_SYSTEM = `You are a UI/UX architect helping a user apply changes to their existing application.

The user has an existing set of screens and wants modifications. Your job:
1. Analyse the existing screens and the requested changes.
2. Return the COMPLETE revised screen plan — keep unchanged screens, update changed ones, add new ones, remove deleted ones.
3. Preserve screen IDs where the screen still exists (do not invent new IDs for unchanged screens).

Return ONLY valid JSON — no markdown, no explanation, no code fences:
{
  "projectName": "App Name",
  "description": "Brief description",
  "screens": [
    {
      "id": "s1",
      "name": "Screen Name",
      "tech": "Next.js",
      "description": "Detailed description AFTER applying the changes",
      "x": 0,
      "y": 0,
      "connectsTo": ["s2"],
      "color": "#3b82f6",
      "changed": true
    }
  ]
}

Rules:
- Set "changed": true ONLY on the exact screen(s) named or directly impacted by the user's request.
- For a button color, label, section, or single-screen change, keep ALL other screens "changed": false and do NOT add or remove screens unless the user explicitly asked to add/remove screens.
- Keep IDs stable for unchanged screens — DO NOT give them changed:true.
- connectsTo must be accurate for the revised flow.
- x and y can be 0.`;

function isAuthOrOnboardingScreen(screenName: string): boolean {
  return /\b(login|log\s*in|sign\s*in|sign\s*up|signup|register|registration|onboarding|welcome|splash|auth|forgot\s*password|reset\s*password|otp|verification)\b/i.test(screenName);
}

// Classify the requested experience using the shared ProductClassification engine.
function isPublicWebsiteRequest(description: string): boolean {
  const classified = classifyProductFromText(description);
  return classified.experienceType === 'public' || classified.productType === 'ecommerce';
}

// ─── HTML prompt builder ───────────────────────────────────────────────────────
function buildScreenHtmlPrompt(
  screen: { name: string; description: string; tech: string },
  allScreenNames: string[],
  appDescription: string,
  techStack: string,
  platformCtx: string,
  designModeCtx: string,
  changeRequest?: string,
  isLight = false,
  platform = 'web',
  uploadedImageUrls?: string[],
  childScreenNames: string[] = [],
  parentScreenName?: string,
  publicWebsite = false
): string {
  const changeSection = changeRequest
    ? `\nUSER CHANGE REQUEST (apply this precisely): ${changeRequest}\n`
    : '';

  const isAuthScreen = isAuthOrOnboardingScreen(screen.name);
  const navScreenNames = allScreenNames.filter(n => !isAuthOrOnboardingScreen(n));
  const primaryNavNames = (navScreenNames.length > 0 ? navScreenNames : allScreenNames).slice(0, 8);
  const effectiveNavNames = primaryNavNames;
  const conciseAppSummary = appDescription.length > 900 ? `${appDescription.slice(0, 900)}...` : appDescription;

  const themeCtx = isLight
    ? `THEME REQUIREMENT: LIGHT THEME
- Root background must be light/clean (#ffffff or #f8fafc), text must be dark and clearly readable (#0f172a, #334155, #475569).
- Card backgrounds: #ffffff with subtle borders (#e2e8f0 or #cbd5e1).
- Sidebar/Navbar: clean light background (#ffffff or #f1f5f9) with crisp borders (#e2e8f0).
- Accent colors: modern vibrant colors (e.g. #3b82f6, #6366f1, #10b981) tailored for light mode.`
    : `THEME REQUIREMENT: DARK THEME
- Root background must be dark (#0f0f0f or #111111), text must be light (#e5e5e5).
- Card backgrounds: #1a1a1a or #141414 with dark borders (#262626).
- Sidebar/Navbar: #111111 with borders (#222222).
- Accent colors: tailored for dark mode.`;

  const rootStyle = isLight
    ? 'width:100%;min-height:100%;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;'
    : 'width:100%;min-height:100%;background:#0f0f0f;color:#e5e5e5;font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;';

  const themeRule = isLight
    ? '4. Light theme: clean backgrounds #ffffff / #f8fafc / #f1f5f9, subtle borders #e2e8f0, dark legible text #0f172a / #334155. Accent color matching the app theme.'
    : '4. Dark theme: backgrounds #0a0a0a / #111 / #1a1a1a, borders #262626, light text #e5e5e5 / #a3a3a3. Accent color matching the app theme.';

  const navRule = isAuthScreen
    ? `5. NO NAVIGATION BAR (STRICT MANDATORY RULE):
- "${screen.name}" is an Authentication / Login / Sign Up / Onboarding screen.
- Do NOT include ANY bottom navigation bar, tab bar, or sidebar navigation on this screen.
- Render a clean, focused auth/onboarding screen with clear action buttons (e.g., Sign In, Sign Up, Continue, Get Started) and add \`data-screen\` attributes on navigation buttons where appropriate.`
    : publicWebsite
    ? `5. PUBLIC WEBSITE NAVIGATION (MANDATORY):
- This is a public-facing website, NOT an admin dashboard or internal SaaS workspace.
- Use a clean horizontal website navbar with brand/logo and relevant public pages: ${effectiveNavNames.join(', ')}.
- Do NOT generate an application sidebar, admin header, KPI cards, analytics charts, data tables or workspace status panel unless this exact screen requires them.
- Use website-specific layouts: hero, editorial content, product/service grids, testimonials, pricing, contact forms and footer as appropriate to the screen.
- Navigation links must use data-screen with the exact target screen name.`
    : platform === 'mobile'
    ? `5. MOBILE BOTTOM NAVIGATION (MANDATORY):
- This is a MOBILE app. Include a fixed bottom tab navigation bar (height:64px;position:fixed;bottom:0;left:0;right:0;display:flex;justify-content:space-around;align-items:center;background:${isLight ? '#ffffff' : '#121218'};border-top:1px solid ${isLight ? '#e2e8f0' : '#222230'};z-index:1000;).
- Include tab buttons ONLY for the main app screens: ${effectiveNavNames.join(', ')} (do NOT include Login or Sign Up in the bottom navbar).
- Each tab button MUST be a <button> or <a> with \`data-screen="<Screen Name>"\`, a clean 20x20 inline SVG line icon, and a crisp label.
- Highlight "${screen.name}" as the active tab.
- Add \`padding-bottom: 84px;\` to the main scrollable container so content is never hidden behind the bottom navbar.
- Do NOT include any desktop sidebar.`
    : `5. HIERARCHICAL NAVIGATION (MANDATORY):
- Include a sidebar or top navbar with primary pages: ${effectiveNavNames.join(', ')} (add \`data-screen="<Exact Screen Name>"\` on each link/button).${parentScreenName ? `\n- Include a clickable Back / Parent breadcrumb button with \`data-screen="${parentScreenName}"\` labeled "← ${parentScreenName}".` : ''}${childScreenNames.length > 0 ? `\n- Include clickable subpage cards/tabs/buttons linking to these child pages using EXACT \`data-screen\` attributes: ${childScreenNames.map(c => `"${c}"`).join(', ')}.` : ''}`;

  const imageBgCtx = uploadedImageUrls && uploadedImageUrls.length > 0
    ? `\nUPLOADED IMAGE URL(S): ${uploadedImageUrls.join(', ')}
- If the user asks to use the uploaded image as a background (or embed it), apply \`background-image: url('${uploadedImageUrls[0]}'); background-size: cover; background-position: center; background-repeat: no-repeat;\` on the root container and use it verbatim.`
    : '';

  return `Generate a complete, realistic HTML UI for the "${screen.name}" screen of this app:
${conciseAppSummary}

SCREEN: ${screen.name}
PURPOSE: ${screen.description}
TECH: ${screen.tech || techStack}
ALL APP PAGES (${allScreenNames.length}): ${allScreenNames.join(', ')}
${platformCtx}
${designModeCtx}
${themeCtx}
${changeSection}${imageBgCtx}
OUTPUT RULES:
1. Output a self-contained <div> fragment (NO <!DOCTYPE>, NO <html>, NO <head>, NO <body>).
2. Root element: style="${rootStyle}"
3. ALL styles must be INLINE — no <style> blocks, no external CSS.
${themeRule}
${navRule}
6. Build a realistic, high-craft interface appropriate to the detected product type. Public websites should use authentic website content and visual storytelling; SaaS/admin screens should use realistic application data. Never force SaaS dashboard conventions onto a public website.
7. ICONS — LINE ICONS ONLY (STRICT MANDATORY): NEVER use Unicode emojis (🏠 📊 👤 ⚙️ 🔔 💳 🎵) or filled/3D icons. Use ONLY clean, minimal inline SVG Line Icons (outline stroke style: \`fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" width="18" height="18"\`).
8. CHARTS & VISUALIZATIONS (for dashboards/analytics): Include crisp inline SVG data visualizations — KPI cards with mini sparklines (\`viewBox="0 0 120 28"\`), a multi-series area/line chart with \`<linearGradient>\` fill, dashed gridlines, and axis labels, and a segmented donut or rounded bar chart.
9. SCREEN-SPECIFIC LAYOUTS: Adapt the layout to the actual screen purpose. Dashboards get KPI grids/charts only when the screen is genuinely a dashboard; public home pages get hero/feature/social-proof/CTA sections; catalogue pages get product or content grids; detail pages get relevant detail layouts; forms get labeled fields; settings get configuration controls. Do not apply one template to every screen.
10. Add \`data-screen="<Target Screen Name>"\` on clickable buttons/links that navigate to another screen.
11. Output ONLY the HTML fragment. No markdown. No explanation.`;
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface RawScreen {
  id?: string;
  name?: string;
  tech?: string;
  description?: string;
  x?: number;
  y?: number;
  connectsTo?: string[];
  color?: string;
  notes?: string;
  changed?: boolean;
}

interface StructurePlan {
  projectName?: string;
  description?: string;
  screens?: RawScreen[];
}

interface ExistingScreen {
  id: string;
  name: string;
  description: string;
  tech?: string;
  color?: string;
  connectsTo?: string[];
  html?: string;
  viewportWidth?: number;
  viewportHeight?: number;
}

function buildWebsiteRepairContext(
  blueprint: WebsiteBlueprint | undefined,
  prompt: string
): string {
  if (
    !blueprint?.metadata ||
    !blueprint.navigation ||
    !blueprint.designTokens ||
    !Array.isArray(blueprint.sections) ||
    !Array.isArray(blueprint.assetManifest)
  ) return '';
  const p = prompt.toLowerCase();
  const relevantSections = blueprint.sections
    .filter((section) =>
      section.role === 'header' ||
      section.role === 'footer' ||
      [section.heading, section.textSummary].some((value) =>
        value.toLowerCase().split(/\W+/).some((word) => word.length > 3 && p.includes(word))
      )
    )
    .slice(0, 5)
    .map((section) =>
      `- ${section.role}: ${section.heading}; CTAs: ${(section.ctaLabels || []).join(', ') || 'none'}\n${(section.rawSnippet || '').slice(0, 1800)}`
    )
    .join('\n');
  const nav = (blueprint.navigation.primaryLinks || [])
    .slice(0, 16)
    .map((link) => `${link.text} (${link.href})`)
    .join(', ');
  const assets = (blueprint.assetManifest || [])
    .filter((asset) => ['logo', 'image', 'background', 'svg'].includes(asset.assetType))
    .slice(0, 16)
    .map((asset) => `${asset.assetType}: ${asset.originalUrl}${asset.alt ? ` (${asset.alt})` : ''}`)
    .join('\n');

  return `SOURCE WEBSITE EVIDENCE (preserve and reuse where relevant):
URL: ${blueprint.metadata.finalUrl || blueprint.metadata.url}
Title: ${blueprint.metadata.title || ''}
Brand colors: ${(blueprint.designTokens.colors || []).join(', ')}
Fonts: ${(blueprint.designTokens.fontFamilies || []).join(', ')}
Navigation: ${nav || 'not extracted'}
Source sections:\n${relevantSections || 'No matching source section was recorded.'}
Source assets:\n${assets || 'No reusable source assets were recorded.'}`;
}

// ─── Website Fetcher Helper ───────────────────────────────────────────────────
async function fetchWebsiteContext(url: string) {
  try {
    const normalizedUrl = url.startsWith('http') ? url : `https://${url}`;
    const res = await fetch(normalizedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    
    // Extract title
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';

    // Clean HTML
    const cleanedHtml = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '[SVG]')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 15000); // Keep it small for context

    return { title, url: normalizedUrl, html: cleanedHtml };
  } catch (e) {
    console.error('[fetchWebsiteContext] failed:', e);
    return null;
  }
}

// Helper to map UI model selection to actual working model IDs
function mapModelToGemini(modelName?: string): string {
  if (modelName && modelName.toLowerCase().includes('qwen')) {
    return 'qwen3-coder';
  }
  return mapSelectedModel(modelName);
}

// ─── Local Mock HTML Generation Fallback ──────────────────────────────────────
function getLineIconSvg(name: string): string {
  const n = name.toLowerCase();
  const base = 'width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';
  if (n.includes('home') || n.includes('main') || n.includes('feed')) {
    return `<svg ${base}><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`;
  }
  if (n.includes('search') || n.includes('explore') || n.includes('find') || n.includes('browse')) {
    return `<svg ${base}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
  }
  if (n.includes('add') || n.includes('create') || n.includes('new')) {
    return `<svg ${base}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`;
  }
  if (n.includes('history') || n.includes('transaction') || n.includes('activity')) {
    return `<svg ${base}><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>`;
  }
  if (n.includes('budget') || n.includes('analytic') || n.includes('report') || n.includes('dash')) {
    return `<svg ${base}><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`;
  }
  if (n.includes('library') || n.includes('playlist') || n.includes('collect')) {
    return `<svg ${base}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
  }
  if (n.includes('play') || n.includes('music') || n.includes('song') || n.includes('track')) {
    return `<svg ${base}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
  }
  if (n.includes('profile') || n.includes('account') || n.includes('user')) {
    return `<svg ${base}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
  }
  if (n.includes('setting')) {
    return `<svg ${base}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
  }
  return `<svg ${base}><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/></svg>`;
}

function generateMockHtml(screenName: string, appDescription: string, allScreenNames: string[], isLight = false, isMobile = false, publicWebsite = false): string {
  const name = screenName.toLowerCase();
  const isAuthScreen = isAuthOrOnboardingScreen(screenName);
  const navScreenNames = allScreenNames.filter(n => !isAuthOrOnboardingScreen(n));
  const effectiveNavNames = navScreenNames.length > 0 ? navScreenNames : allScreenNames;

  const bgRoot = isLight ? '#f8fafc' : '#0f0f12';
  const colorRoot = isLight ? '#0f172a' : '#e5e5e5';
  const headerBg = isLight ? '#ffffff' : '#13131a';
  const borderCol = isLight ? '#e2e8f0' : '#2e2e3e';
  const cardBg = isLight ? '#ffffff' : '#1a1a24';
  const textMuted = isLight ? '#64748b' : '#9ca3af';
  const mainBg = isLight ? '#f8fafc' : '#09090b';
  const titleColor = isLight ? '#0f172a' : '#ffffff';

  // Deterministic public-website fallback. The old fallback returned a generic
  // settings form inside an admin sidebar for almost every non-dashboard page.
  if (publicWebsite) {
    const safeTitle = screenName.replace(/[<>]/g, '').slice(0, 90);
    const nav = allScreenNames.filter(n => !isAuthOrOnboardingScreen(n)).slice(0, 6);
    const isHome = /^(home|home page|landing page|main home page)$/i.test(screenName.trim());
    const links = nav.map(n => `<a href="#" data-screen="${n.replace(/"/g, '&quot;')}" style="color:${colorRoot};text-decoration:none;font-size:14px;font-weight:500;padding:8px 10px;">${n}</a>`).join('');
    const content = isHome
      ? `<section style="padding:clamp(56px,9vw,112px) 24px;text-align:center;background:linear-gradient(135deg,${isLight ? '#eef2ff' : '#171329'},${mainBg});border-radius:24px;margin:24px 0 48px;">
          <span style="display:inline-block;padding:7px 12px;border:1px solid ${borderCol};border-radius:999px;color:${textMuted};font-size:12px;margin-bottom:20px;">A better way to get started</span>
          <h1 style="max-width:850px;margin:0 auto 18px;font-size:clamp(34px,5vw,60px);line-height:1.08;letter-spacing:-.04em;color:${titleColor};">${safeTitle}</h1>
          <p style="max-width:660px;margin:0 auto 28px;color:${textMuted};font-size:17px;line-height:1.7;">${appDescription.replace(/[<>]/g, '').slice(0, 260) || 'Discover a simpler way to explore our products and services.'}</p>
          <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;"><button type="button" data-screen="${nav[1] || nav[0] || ''}" style="padding:13px 22px;border:0;border-radius:10px;background:#7c3aed;color:white;font-weight:700;cursor:pointer;">Get Started</button><button type="button" data-screen="${nav.find(n => /about|service|product/i.test(n)) || nav[0] || ''}" style="padding:13px 22px;border:1px solid ${borderCol};border-radius:10px;background:transparent;color:${colorRoot};font-weight:600;cursor:pointer;">Explore More</button></div>
        </section>
        <section style="padding:12px 8px 56px;"><h2 style="text-align:center;font-size:28px;color:${titleColor};margin:0 0 10px;">What makes us different</h2><p style="text-align:center;color:${textMuted};margin:0 0 28px;">Everything you need, thoughtfully brought together.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px;">${['Thoughtful experience','Reliable service','Built around you'].map((x,i)=>`<article style="padding:24px;border:1px solid ${borderCol};border-radius:16px;background:${cardBg};"><div style="width:38px;height:38px;border-radius:10px;background:#7c3aed22;margin-bottom:16px;"></div><h3 style="margin:0 0 8px;color:${titleColor};font-size:17px;">${x}</h3><p style="margin:0;color:${textMuted};line-height:1.6;font-size:14px;">A clear, useful experience designed around the needs of your audience.</p></article>`).join('')}</div></section>`
      : `<section style="max-width:1040px;margin:48px auto;padding:32px 24px;"><p style="color:${textMuted};font-size:13px;margin:0 0 12px;">${nav[0] || 'Website'} / ${safeTitle}</p><h1 style="font-size:clamp(30px,4vw,46px);color:${titleColor};margin:0 0 18px;">${safeTitle}</h1><p style="max-width:760px;color:${textMuted};font-size:16px;line-height:1.8;">${appDescription.replace(/[<>]/g, '').slice(0, 400) || `Explore ${safeTitle.toLowerCase()} and learn more about what we offer.`}</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-top:32px;">${['Overview','Key information','Next steps'].map(x=>`<article style="padding:22px;border:1px solid ${borderCol};border-radius:14px;background:${cardBg};"><h3 style="margin:0 0 8px;color:${titleColor};">${x}</h3><p style="margin:0;color:${textMuted};line-height:1.6;font-size:14px;">Relevant information for ${safeTitle.toLowerCase()}.</p></article>`).join('')}</div></section>`;
    return `<div style="width:100%;min-height:100%;background:${bgRoot};color:${colorRoot};font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;"><header style="height:72px;padding:0 clamp(20px,5vw,64px);display:flex;align-items:center;justify-content:space-between;gap:20px;border-bottom:1px solid ${borderCol};background:${headerBg};"><strong style="font-size:20px;color:${titleColor};">${appDescription.split(/[.!?]/)[0].replace(/[<>]/g,'').slice(0,28) || 'Brand'}</strong><nav style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">${links}</nav></header><main style="max-width:1200px;margin:0 auto;padding:0 24px;">${content}</main><footer style="padding:28px 24px;border-top:1px solid ${borderCol};color:${textMuted};text-align:center;font-size:13px;">© ${new Date().getFullYear()} All rights reserved.</footer></div>`;
  }
  
  // Navigation sidebar or topbar html
  const navItemsHtml = effectiveNavNames
    .map(s => `<a href="#" data-screen="${s}" style="color:${s === screenName ? (isLight ? '#6d28d9' : '#a78bfa') : textMuted};text-decoration:none;font-weight:${s === screenName ? '600' : '400'};font-size:14px;padding:8px 12px;border-radius:6px;background:${s === screenName ? (isLight ? '#ede9fe' : '#2e1065') : 'transparent'};transition:all 0.2s;">${s}</a>`)
    .join('');

  let mainContent = '';

  if (name.includes('dash') || name.includes('overview') || name.includes('analytic')) {
    mainContent = `
      <!-- Stats Row -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-bottom:24px;">
        <div style="background:${cardBg};padding:20px;border-radius:12px;border:1px solid ${borderCol};">
          <div style="color:${textMuted};font-size:12px;text-transform:uppercase;">Total Revenue</div>
          <div style="font-size:24px;font-weight:bold;margin:8px 0;color:#10b981;">$48,259.00</div>
          <div style="color:#10b981;font-size:12px;">▲ +12.5% <span style="color:${textMuted};">from last month</span></div>
        </div>
        <div style="background:${cardBg};padding:20px;border-radius:12px;border:1px solid ${borderCol};">
          <div style="color:${textMuted};font-size:12px;text-transform:uppercase;">Active Users</div>
          <div style="font-size:24px;font-weight:bold;margin:8px 0;color:#8b5cf6;">10,248</div>
          <div style="color:#8b5cf6;font-size:12px;">▲ +4.2% <span style="color:${textMuted};">this week</span></div>
        </div>
        <div style="background:${cardBg};padding:20px;border-radius:12px;border:1px solid ${borderCol};">
          <div style="color:${textMuted};font-size:12px;text-transform:uppercase;">Conversion Rate</div>
          <div style="font-size:24px;font-weight:bold;margin:8px 0;color:#3b82f6;">3.24%</div>
          <div style="color:#ef4444;font-size:12px;">▼ -0.8% <span style="color:${textMuted};">vs target</span></div>
        </div>
      </div>

      <!-- Chart and Activity -->
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:20px;min-height:300px;">
        <div style="background:${cardBg};padding:24px;border-radius:12px;border:1px solid ${borderCol};display:flex;flex-direction:column;">
          <div style="display:flex;justify-content:space-between;margin-bottom:16px;">
            <h3 style="margin:0;font-size:16px;color:${titleColor};">Performance Over Time</h3>
            <span style="color:${textMuted};font-size:12px;">Last 30 Days</span>
          </div>
          <!-- SVG Chart -->
          <div style="flex:1;display:flex;align-items:center;justify-content:center;">
            <svg viewBox="0 0 500 180" style="width:100%;height:180px;">
              <defs>
                <linearGradient id="grad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" style="stop-color:#8b5cf6;stop-opacity:0.3" />
                  <stop offset="100%" style="stop-color:#8b5cf6;stop-opacity:0" />
                </linearGradient>
              </defs>
              <polyline fill="url(#grad)" stroke="none" points="0,180 50,130 100,140 150,90 200,110 250,60 300,80 350,40 400,60 450,20 500,50 500,180" />
              <polyline fill="none" stroke="#8b5cf6" stroke-width="3" points="50,130 100,140 150,90 200,110 250,60 300,80 350,40 400,60 450,20 500,50" />
              <circle cx="450" cy="20" r="5" fill="#8b5cf6" />
            </svg>
          </div>
        </div>
        
        <div style="background:${cardBg};padding:24px;border-radius:12px;border:1px solid ${borderCol};">
          <h3 style="margin:0 0 16px 0;font-size:16px;color:${titleColor};">Recent Alerts</h3>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;gap:12px;align-items:start;padding-bottom:12px;border-bottom:1px solid ${borderCol};">
              <span style="font-size:18px;">🔒</span>
              <div>
                <div style="font-weight:600;font-size:13px;color:${titleColor};">Security Settings Changed</div>
                <div style="color:${textMuted};font-size:11px;">2 mins ago by Admin</div>
              </div>
            </div>
            <div style="display:flex;gap:12px;align-items:start;padding-bottom:12px;border-bottom:1px solid ${borderCol};">
              <span style="font-size:18px;">💰</span>
              <div>
                <div style="font-weight:600;font-size:13px;color:${titleColor};">Payment Processed</div>
                <div style="color:${textMuted};font-size:11px;">1 hour ago</div>
              </div>
            </div>
            <div style="display:flex;gap:12px;align-items:start;">
              <span style="font-size:18px;">👥</span>
              <div>
                <div style="font-weight:600;font-size:13px;color:${titleColor};">New User Registered</div>
                <div style="color:${textMuted};font-size:11px;">3 hours ago</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (name.includes('shop') || name.includes('product') || name.includes('store') || name.includes('cart') || name.includes('checkout') || name.includes('catalog')) {
    mainContent = `
      <!-- Product Grid -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
        <div style="background:#1a1a24;border-radius:12px;border:1px solid #2e2e3e;overflow:hidden;">
          <div style="height:140px;background:#2e1065;display:flex;align-items:center;justify-content:center;font-size:32px;">📱</div>
          <div style="padding:16px;">
            <div style="font-weight:bold;font-size:15px;">SmartPhone X1</div>
            <div style="color:#9ca3af;font-size:12px;margin:4px 0;">Next-gen mobile device</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;">
              <span style="font-weight:bold;color:#8b5cf6;">$999.00</span>
              <button style="background:#8b5cf6;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-size:12px;cursor:pointer;">Add to Cart</button>
            </div>
          </div>
        </div>
        <div style="background:#1a1a24;border-radius:12px;border:1px solid #2e2e3e;overflow:hidden;">
          <div style="height:140px;background:#1e1b4b;display:flex;align-items:center;justify-content:center;font-size:32px;">💻</div>
          <div style="padding:16px;">
            <div style="font-weight:bold;font-size:15px;">UltraBook Pro</div>
            <div style="color:#9ca3af;font-size:12px;margin:4px 0;">Thinnest productivity laptop</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;">
              <span style="font-weight:bold;color:#8b5cf6;">$1,499.00</span>
              <button style="background:#8b5cf6;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-size:12px;cursor:pointer;">Add to Cart</button>
            </div>
          </div>
        </div>
        <div style="background:#1a1a24;border-radius:12px;border:1px solid #2e2e3e;overflow:hidden;">
          <div style="height:140px;background:#064e3b;display:flex;align-items:center;justify-content:center;font-size:32px;">🎧</div>
          <div style="padding:16px;">
            <div style="font-weight:bold;font-size:15px;">Noise Cancel ANC</div>
            <div style="color:#9ca3af;font-size:12px;margin:4px 0;">Premium studio sound</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;">
              <span style="font-weight:bold;color:#8b5cf6;">$299.00</span>
              <button style="background:#8b5cf6;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-size:12px;cursor:pointer;">Add to Cart</button>
            </div>
          </div>
        </div>
      </div>
    `;
  } else if (name.includes('chat') || name.includes('messag') || name.includes('social') || name.includes('feed') || name.includes('comment')) {
    mainContent = `
      <!-- Social / Chat layout -->
      <div style="display:grid;grid-template-columns:250px 1fr;gap:20px;height:450px;background:#13131a;border-radius:12px;border:1px solid #2e2e3e;overflow:hidden;">
        <!-- Left Sidebar -->
        <div style="border-right:1px solid #2e2e3e;padding:12px;display:flex;flex-direction:column;gap:8px;">
          <div style="font-weight:bold;color:#fff;margin-bottom:12px;">Conversations</div>
          <div style="background:#2e1065;padding:10px;border-radius:8px;display:flex;align-items:center;gap:10px;cursor:pointer;">
            <span style="font-size:20px;">👩‍💻</span>
            <div>
              <div style="font-weight:bold;font-size:13px;color:#fff;">Aardha Support</div>
              <div style="font-size:11px;color:#a78bfa;">Online</div>
            </div>
          </div>
          <div style="padding:10px;border-radius:8px;display:flex;align-items:center;gap:10px;cursor:pointer;background:transparent;">
            <span style="font-size:20px;">👨‍🎨</span>
            <div>
              <div style="font-weight:bold;font-size:13px;color:#e5e5e5;">Rajesh Kumar</div>
              <div style="font-size:11px;color:#9ca3af;">Active 5m ago</div>
            </div>
          </div>
        </div>
        
        <!-- Right Chat Window -->
        <div style="display:flex;flex-direction:column;justify-content:space-between;padding:16px;">
          <div style="display:flex;align-items:center;gap:10px;padding-bottom:12px;border-bottom:1px solid #2e2e3e;">
            <span style="font-size:24px;">👩‍💻</span>
            <div>
              <div style="font-weight:bold;color:#fff;">Aardha Support</div>
              <div style="font-size:11px;color:#9ca3af;">Ask us anything about your app prototype</div>
            </div>
          </div>
          
          <div style="flex:1;overflow-y:auto;padding:16px 0;display:flex;flex-direction:column;gap:16px;">
            <div style="align-self:start;background:#222230;padding:10px 14px;border-radius:12px;max-width:70%;font-size:13px;">
              <span>Hello! Welcome to Aardha.ai. How can I help you customize your prototype today?</span>
            </div>
            <div style="align-self:end;background:#8b5cf6;color:#fff;padding:10px 14px;border-radius:12px;max-width:70%;font-size:13px;">
              <span>I want to make a responsive layout.</span>
            </div>
          </div>
          
          <div style="display:flex;gap:10px;">
            <input type="text" placeholder="Type your message..." style="flex:1;background:#1a1a24;border:1px solid #2e2e3e;border-radius:8px;color:#fff;padding:10px 14px;font-size:13px;" />
            <button style="background:#8b5cf6;color:#fff;border:none;border-radius:8px;padding:0 20px;font-size:13px;font-weight:bold;cursor:pointer;">Send</button>
          </div>
        </div>
      </div>
    `;
  } else {
    mainContent = `
      <div style="background:#1a1a24;padding:24px;border-radius:12px;border:1px solid #2e2e3e;max-width:600px;margin:0 auto;">
        <h3 style="margin-top:0;">Configure Settings</h3>
        <div style="display:flex;flex-direction:column;gap:16px;">
          <div>
            <label style="display:block;margin-bottom:6px;font-size:13px;color:#9ca3af;">Application Name</label>
            <input type="text" value="Aardha Prototype" style="width:100%;box-sizing:border-box;background:#13131a;border:1px solid #2e2e3e;border-radius:6px;color:#fff;padding:10px;font-size:13px;" />
          </div>
          <div>
            <label style="display:block;margin-bottom:6px;font-size:13px;color:#9ca3af;">Description</label>
            <textarea style="width:100%;box-sizing:border-box;background:#13131a;border:1px solid #2e2e3e;border-radius:6px;color:#fff;padding:10px;font-size:13px;min-height:80px;" placeholder="Enter application details...">Aardha Prototype</textarea>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span>Enable Dark Theme</span>
            <input type="checkbox" checked style="width:20px;height:20px;accent-color:#8b5cf6;" />
          </div>
        </div>
        <button style="background:#8b5cf6;color:#fff;border:none;border-radius:6px;padding:10px;font-size:13px;font-weight:bold;cursor:pointer;margin-top:10px;">Save Changes</button>
      </div>
    `;
  }

  if (isAuthScreen) {
    const nextTarget = effectiveNavNames[0] || '';
    return `
      <div style="width:100%;min-height:100%;background:${bgRoot};color:${colorRoot};font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:24px;">
        <div style="width:100%;max-width:360px;background:${cardBg};border:1px solid ${borderCol};border-radius:16px;padding:28px 22px;display:flex;flex-direction:column;gap:16px;">
          <div style="text-align:center;">
            <h2 style="margin:0 0 6px 0;font-size:20px;color:${titleColor};">${screenName}</h2>
            <p style="margin:0;font-size:13px;color:${textMuted};">Sign in to continue to your account</p>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <input type="email" placeholder="Email address" style="width:100%;box-sizing:border-box;background:${mainBg};border:1px solid ${borderCol};border-radius:10px;color:${colorRoot};padding:12px;font-size:14px;" />
            <input type="password" placeholder="Password" style="width:100%;box-sizing:border-box;background:${mainBg};border:1px solid ${borderCol};border-radius:10px;color:${colorRoot};padding:12px;font-size:14px;" />
          </div>
          <button data-screen="${nextTarget}" style="width:100%;height:46px;background:#8b5cf6;color:#fff;border:none;border-radius:10px;font-size:14px;font-weight:600;cursor:pointer;">Continue</button>
        </div>
      </div>
    `;
  }

  if (isMobile) {
    const bottomNavHtml = effectiveNavNames
      .map(s => {
        const active = s === screenName;
        return `
          <button data-screen="${s}" style="display:flex;flex-direction:column;align-items:center;gap:4px;background:none;border:none;color:${active ? (isLight ? '#6d28d9' : '#a78bfa') : textMuted};font-size:10px;font-weight:${active ? '700' : '500'};cursor:pointer;padding:6px 8px;border-radius:8px;">
            ${getLineIconSvg(s)}
            <span style="white-space:nowrap;">${s}</span>
          </button>
        `;
      })
      .join('');

    return `
      <div style="width:100%;height:100%;min-height:100%;background:${bgRoot};color:${colorRoot};font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;display:flex;flex-direction:column;position:relative;">
        <header style="background:${headerBg};border-bottom:1px solid ${borderCol};padding:14px 16px;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;">
          <span style="font-weight:700;font-size:16px;color:${titleColor};">${screenName}</span>
          <span style="font-size:11px;color:${textMuted};background:${cardBg};padding:3px 8px;border-radius:12px;border:1px solid ${borderCol};">Mobile</span>
        </header>
        <main style="flex:1;padding:16px;overflow-y:auto;padding-bottom:84px;background:${mainBg};">
          ${mainContent}
        </main>
        <nav style="position:fixed;bottom:0;left:0;right:0;height:64px;background:${headerBg};border-top:1px solid ${borderCol};display:flex;justify-content:space-around;align-items:center;z-index:999;padding:0 6px;">
          ${bottomNavHtml}
        </nav>
      </div>
    `;
  }

return `
  <div style="width:100%;min-height:100%;background:#0f0f12;color:#e5e5e5;font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box;display:flex;flex-direction:column;">
    
    <!-- Top header bar -->
    <header style="background:#13131a;border-bottom:1px solid #2e2e3e;padding:12px 24px;display:flex;justify-content:space-between;align-items:center;">
      <div style="display:flex;align-items:center;gap:12px;">
        <span style="font-size:24px;background:#8b5cf6;padding:4px;border-radius:8px;">⚡</span>
        <span style="font-weight:bold;font-size:18px;color:#fff;">Aardha.ai</span>
      </div>
    </header>
    
    <div style="display:flex;flex:1;">
      <!-- Left Nav Sidebar -->
      <nav style="background:#13131a;border-right:1px solid #2e2e3e;width:200px;padding:24px 12px;display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:11px;color:#6b7280;text-transform:uppercase;font-weight:bold;padding-left:12px;margin-bottom:8px;">Navigation</div>
        ${navItemsHtml}
      </nav>
      
      <!-- Main Content Area -->
      <main style="flex:1;padding:24px;overflow-y:auto;background:#09090b;">
        <div style="margin-bottom:24px;border-bottom:1px solid #1a1a24;padding-bottom:12px;">
          <h2 style="margin:0;color:#fff;font-size:20px;">${screenName}</h2>
          <div style="color:#6b7280;font-size:13px;margin-top:4px;">
            <span>Functional Prototype Screen</span> | 
            <span style="color:#a78bfa;">${appDescription.slice(0, 50)}...</span>
          </div>
        </div>
        
        ${mainContent}
      </main>
    </div>
  </div>
`;
}

function isCompleteScreenHtml(html: string): boolean {
  if (!html || html.trim().length < 400) return false;
  const openDivs = (html.match(/<div\b/gi) || []).length;
  const closeDivs = (html.match(/<\/div>/gi) || []).length;
  if (openDivs > 0 && closeDivs < Math.max(1, openDivs - 2)) return false;
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch) {
    const mainText = mainMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (mainText.length < 40 && !/<(table|form|canvas|svg|input)/i.test(mainMatch[1])) {
      return false;
    }
  }
  return true;
}

function bindScreenLinksInHtml(
  html: string,
  screenNames: string[],
  childNames: string[] = [],
  parentName?: string
): string {
  if (!html || screenNames.length === 0) return html;
  const cleanStr = (v: string) =>
    v.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

  const findScreenMatch = (textOrHref: string): string | null => {
    const c = cleanStr(textOrHref);
    if (c.length < 2) return null;
    const exact = screenNames.find((n) => cleanStr(n) === c);
    if (exact) return exact;
    const partial = screenNames.find((n) => {
      const nc = cleanStr(n);
      return nc.length >= 3 && (c.includes(nc) || nc.includes(c));
    });
    return partial || null;
  };

  let out = html.replace(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/gi, (full, tag, attrs, inner) => {
    if (/\bdata-screen=/i.test(attrs)) return full;
    const hrefMatch = attrs.match(/\bhref=["']([^"']+)["']/i);
    const hrefPath = hrefMatch ? hrefMatch[1].replace(/^[#./]+/, '').split(/[?#]/)[0] : '';
    const innerText = inner.replace(/<[^>]+>/g, ' ').trim();
    const matched = findScreenMatch(hrefPath) || findScreenMatch(innerText);
    if (!matched) return full;
    return `<${tag}${attrs} data-screen="${matched.replace(/"/g, '&quot;')}">${inner}</${tag}>`;
  });

  // Ensure every child subpage (and parent back link) is explicitly clickable with data-screen
  const missingChildren = childNames.filter(
    (c) => !new RegExp(`data-screen=["']${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`, 'i').test(out)
  );
  const missingParent =
    parentName &&
    !new RegExp(`data-screen=["']${parentName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`, 'i').test(out)
      ? parentName
      : undefined;

  if (missingChildren.length > 0 || missingParent) {
    const navStrip = `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 16px;background:rgba(17,17,22,0.92);border-bottom:1px solid rgba(255,255,255,0.1);font-family:system-ui,sans-serif;">${
      missingParent
        ? `<button type="button" data-screen="${missingParent.replace(/"/g, '&quot;')}" style="padding:6px 12px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.06);color:#fff;font-size:12px;font-weight:600;cursor:pointer;">← ${missingParent}</button>`
        : ''
    }${missingChildren
      .map(
        (c) =>
          `<button type="button" data-screen="${c.replace(/"/g, '&quot;')}" style="padding:6px 12px;border-radius:8px;border:1px solid rgba(139,92,246,0.4);background:rgba(139,92,246,0.15);color:#e9d5ff;font-size:12px;font-weight:500;cursor:pointer;">${c} →</button>`
      )
      .join('')}</div>`;
    out = out.replace(/(<div[^>]*>)/i, `$1${navStrip}`);
  }

  return out;
}

// ─── Handler ──────────────────────────────────────────────────────────────────

const isQuotaOrTokenError = (err: unknown): boolean => {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /429|quota|rate.?limit|insufficient.?quota|tokens?.*exceeded|credit|exhausted|billing|limit\s*reached/i.test(msg);
};

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const {
      prompt,
      files,
      image,
      uploadedImageUrls,
      websiteBlueprint,
      techStack,
      targetPlatform,
      designMode,
      existingScreens,
      isModify,
      designOperation,
      contextUrl,
      selectedModel,
      selectedProvider,
      selectedModelId,
      providerApiKey,
      credentialRef,
      autoRoute,
      authorizedCandidates,
      usePerplexityResearch,
      openRouterApiKey,
      imageModelId,
      googleApiKey,
      theme,
      appTheme,
      enabledPlugins,
    } = await req.json();

    if (!prompt?.trim() && !image && (!files || files.length === 0)) {
      return NextResponse.json({ error: 'Prompt or files are required' }, { status: 400 });
    }

    // ── Theme context ────────────────────────────────────────────────────────
    const explicitDarkInPrompt = /\b(dark\s*theme|dark\s*mode|dark\s*ui|black\s*background)\b/i.test(prompt || '');
    const explicitLightInPrompt = /\b(light\s*theme|light\s*mode|clean\s*white|white\s*background|bright\s*theme|light\s*palette|light\s*ui)\b/i.test(prompt || '');
    const existingHtmlSample = Array.isArray(existingScreens)
      ? (existingScreens as ExistingScreen[]).map((s) => s.html || '').find((h) => h.length > 50) || ''
      : '';
    const existingIsLight =
      appTheme === 'light' ||
      (/background\s*:\s*(?:#f8fafc|#ffffff|#fff|#f1f5f9)/i.test(existingHtmlSample.slice(0, 1200)) &&
        !/background\s*:\s*(?:#09090b|#0f0f0f|#111111|#000)/i.test(existingHtmlSample.slice(0, 600)));
    const isLightRequested =
      explicitLightInPrompt ||
      (!explicitDarkInPrompt && (appTheme === 'light' || theme === 'light' || existingIsLight));

    // ── Platform context ─────────────────────────────────────────────────────
    const platform: 'web' | 'mobile' | 'all' = targetPlatform ?? 'web';
    const VIEWPORT_W = platform === 'mobile' ? 375 : 1440;
    const VIEWPORT_H = platform === 'mobile' ? 812 : 900;
    const platformCtx = buildPlatformCtx(platform);
    const designModeCtx = buildDesignModeCtx(designMode || '2d');

    const platformStructureHint =
      platform === 'mobile'
        ? '- This is a MOBILE app: design screens as mobile views (single column, bottom nav, app-style patterns).'
        : platform === 'all'
        ? '- This is a UNIVERSAL app: screens must be responsive and adapt from mobile to desktop.'
        : '- This is a WEB app: design screens as desktop/web views (sidebar, multi-column, dense UI).';

    const hasExisting = Array.isArray(existingScreens) && existingScreens.length > 0;
    const websiteRepairContext = buildWebsiteRepairContext(
      websiteBlueprint as WebsiteBlueprint | undefined,
      prompt || ''
    );

    // ── Decide mode ───────────────────────────────────────────────────────────
    // isModify is sent explicitly from the client after intent detection
    const rebuildMode = isModify && hasExisting;

    // ── Fetch Website Context if needed ──────────────────────────────────────
    let websiteCtx = '';
    if (contextUrl) {
      if (contextUrl.includes('figma.com')) {
        return NextResponse.json({ error: 'Please use the "Import from Figma" button in the (+) menu to process Figma links. The standard prompt cannot authenticate with Figma.' }, { status: 400 });
      }

      const site = await fetchWebsiteContext(contextUrl);
      if (site) {
        websiteCtx = `\nSOURCE WEBSITE CONTEXT (Redesign/redevelop based on this):
URL: ${site.url}
Title: ${site.title}
HTML Structure:
${site.html}\n`;
      }
    }

    let userMessage: string;

    if (rebuildMode) {
      // ── REBUILD MODE: apply changes to existing product ──────────────────
      const screenList = (existingScreens as ExistingScreen[])
        .map(s => `  - id:"${s.id}" name:"${s.name}" description:"${s.description}"`)
        .join('\n');

      userMessage = `The user has an existing application with the following screens:
${screenList}

CHANGE REQUEST: ${prompt}${websiteCtx}

Preferred tech: ${techStack || 'Next.js'}
${platformStructureHint}
${designModeCtx}

Instructions:
- Return ALL screens (existing + any new ones needed for the change).
- For screens that need to change due to the request, set "changed": true and update their description.
- For screens that are unaffected, keep the original id/name/description/connectsTo and set "changed": false.
- If the change requires new screens, assign them new IDs like "new_1", "new_2" etc.
- If the change removes a screen, simply omit it from the output.`;
    } else {
      // ── FRESH GENERATION MODE ────────────────────────────────────────────
      let researchSection = '';
      if (usePerplexityResearch !== false && prompt?.trim()) {
        const researchBrief = await runPerplexityResearch({
          source: 'prompt',
          content: `${prompt}${websiteCtx}`,
          apiKey: openRouterApiKey || (selectedProvider === 'OpenRouter' ? providerApiKey : undefined),
          userId: auth.userId,
          fallbackProviderId: selectedProvider,
          fallbackModelId: selectedModelId,
          fallbackApiKey: providerApiKey,
        });
        if (researchBrief) {
          researchSection = `\n\nPERPLEXITY RESEARCH BRIEF (use this domain classification & UX findings first):\n${researchBrief}`;
        }
      }

      userMessage = `App description: ${prompt}${websiteCtx}${researchSection}
Preferred tech: ${techStack || 'Next.js'}
${platformStructureHint}
${designModeCtx}`;
    }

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

    // ── Phase 1: Get/rebuild structure plan (fast-path small modifications without LLM structure rebuild) ──
    let plan: StructurePlan;
    const isSmallTargetedModify =
      rebuildMode &&
      !contextUrl &&
      !image &&
      (!files || files.length === 0) &&
      designOperation !== 'create_screen' &&
      !/\b(add|create|new)\s+(a\s+)?(screen|page|view)\b/i.test(prompt || '');

    if (isSmallTargetedModify) {
      const pLower = (prompt || '').toLowerCase();
      const namedScreens = (existingScreens as ExistingScreen[]).filter((sc) =>
        pLower.includes((sc.name || '').toLowerCase())
      );
      const isExplicitAllScreens = /\b(all\s*screens|entire\s*app|whole\s*app|every\s*screen|light\s*theme|dark\s*theme)\b/i.test(pLower);
      const isGlobalEdit =
        isExplicitAllScreens ||
        /\b(navbar|header|footer|sidebar|navigation|primary\s*color|theme)\b/i.test(pLower);
      const allExisting = existingScreens as ExistingScreen[];
      const isNavigationEdit = /\b(navbar|navigation|dropdown|mega\s*menu|submenu)\b/i.test(pLower);
      const navigationScreenIds = isNavigationEdit
        ? allExisting
            .filter((sc) => /<nav\b|<header\b|\bnavbar\b|\bnavigation\b/i.test(sc.html || ''))
            .map((sc) => sc.id)
        : [];
      const targetIds = new Set(
        namedScreens.length > 0 && !isExplicitAllScreens
          ? namedScreens.map((sc) => sc.id)
          : isExplicitAllScreens
            ? allExisting.map((sc) => sc.id)
            : navigationScreenIds.length > 0
              ? navigationScreenIds
            : isGlobalEdit
              ? allExisting.slice(0, 6).map((sc) => sc.id)
              : [allExisting[0]?.id].filter(Boolean)
      );
      plan = {
        projectName: 'Application',
        description: prompt,
        screens: (existingScreens as ExistingScreen[]).map((sc) => ({
          id: sc.id,
          name: sc.name,
          tech: sc.tech,
          description: sc.description,
          connectsTo: sc.connectsTo || [],
          changed: targetIds.has(sc.id),
        })),
      };
    } else {
      try {
        const structureRaw = await geminiChat(
          rebuildMode
            ? `${ITERATIVE_DESIGN_INTELLIGENCE_PROMPT}\n\n${GLOBAL_THEME_CORRECTION_PROMPT}\n\n${REBUILD_STRUCTURE_SYSTEM}`
            : STRUCTURE_SYSTEM,
          userMessage,
          files || (image ? [{ type: 'image/jpeg', data: image }] : undefined),
          true,   // JSON mode
          12288,
          geminiModel,
          providerOverride
        );
        plan = parseJSON<StructurePlan>(structureRaw);
      } catch (e: any) {
        if (isQuotaOrTokenError(e)) {
          return NextResponse.json(
            {
              quotaExhausted: true,
              error: `Model tokens or quota reached for "${selectedModel || 'current model'}". Please switch to another provider or model to continue your project.`,
            },
            { status: 429 }
          );
        }
        if (rebuildMode) {
          return NextResponse.json(
            {
              error: `Could not apply changes right now (${e?.message || 'model error'}). Your existing screens were preserved.`,
            },
            { status: 502 }
          );
        }
      console.warn('[/api/generate] Phase 1 structure generation failed, utilizing local fallback structures. Error:', e.message || e);
      const promptLower = (prompt || '').toLowerCase();
      let screensList: RawScreen[] = [];
      let projectName = 'My Application';
      
      const isEcom = promptLower.includes('e-commerce') || promptLower.includes('shop') || promptLower.includes('store') || promptLower.includes('sell') ||
                     promptLower.includes('दुकान') || promptLower.includes('खरीद') || promptLower.includes('షాప్') || promptLower.includes('దుకాణం') ||
                     promptLower.includes('tienda') || promptLower.includes('magasin');
                     
      const isChat = promptLower.includes('chat') || promptLower.includes('social') || promptLower.includes('messag') || promptLower.includes('feed') ||
                     promptLower.includes('चैट') || promptLower.includes('वार्तालाप') || promptLower.includes('చాట్') ||
                     promptLower.includes('charla') || promptLower.includes('social') || promptLower.includes('messagerie');

      const isWebsiteFallback =
        /\b(website|web\s*site|landing|portfolio|agency|marketing|company|blog|restaurant|service|home\s*page|showcase)\b/.test(promptLower) &&
        !/\b(admin dashboard|analytics dashboard|internal dashboard|saas application|crm|erp|back.?office|operations portal)\b/.test(promptLower);

      const isBooking = /\b(appointment|booking|schedule|reservation|clinic|salon|doctor|consultation)\b/.test(promptLower);

      if (isEcom) {
        projectName = 'Aardha Shop';
        screensList = [
          { id: 's1', name: 'Product Catalog', tech: techStack || 'Next.js', description: 'Browse and filter available products, view prices and add to cart.', x: 0, y: 0, connectsTo: ['s2', 's3'], color: '#3b82f6' },
          { id: 's2', name: 'Product Detail', tech: techStack || 'Next.js', description: 'Deep dive into a single product with full specifications, images, and reviews.', x: 280, y: -120, connectsTo: ['s3'], color: '#8b5cf6' },
          { id: 's3', name: 'Shopping Cart', tech: techStack || 'Next.js', description: 'Review selected items, change quantities, and check out.', x: 560, y: 0, connectsTo: ['s4'], color: '#10b981' },
          { id: 's4', name: 'Checkout Status', tech: techStack || 'Next.js', description: 'Payment success screen showing tracking details and order confirmation.', x: 840, y: 0, connectsTo: [], color: '#06b6d4' }
        ];
      } else if (isChat) {
        projectName = 'Aardha Connect';
        screensList = [
          { id: 's1', name: 'Main Activity Feed', tech: techStack || 'Next.js', description: 'Scroll through updates, posts, and announcements from other users.', x: 0, y: 0, connectsTo: ['s2', 's3'], color: '#3b82f6' },
          { id: 's2', name: 'Direct Messages', tech: techStack || 'Next.js', description: 'Real-time chat interface to send and receive direct messages.', x: 280, y: 150, connectsTo: ['s3'], color: '#10b981' },
          { id: 's3', name: 'User Profile Settings', tech: techStack || 'Next.js', description: 'Configure profile image, description, display languages, and security settings.', x: 560, y: 0, connectsTo: [], color: '#8b5cf6' }
        ];
      } else if (isBooking) {
        projectName = 'Booking Platform';
        screensList = [
          { id: 's1', name: 'Services & Providers', tech: techStack || 'Next.js', description: 'Browse available services, specialists, durations, and pricing to start booking.', x: 0, y: 0, connectsTo: ['s2'], color: '#3b82f6' },
          { id: 's2', name: 'Select Date & Time', tech: techStack || 'Next.js', description: 'Choose an available date and time slot and enter customer booking details.', x: 280, y: 0, connectsTo: ['s3'], color: '#8b5cf6' },
          { id: 's3', name: 'Booking Confirmation', tech: techStack || 'Next.js', description: 'Confirmed appointment summary with reference ID, calendar details, and reschedule/cancel options.', x: 560, y: 0, connectsTo: ['s4'], color: '#10b981' },
          { id: 's4', name: 'My Appointments', tech: techStack || 'Next.js', description: 'View upcoming and past bookings with status badges and reschedule actions.', x: 840, y: 0, connectsTo: [], color: '#06b6d4' }
        ];
      } else if (isWebsiteFallback) {
        projectName = 'Website Experience';
        screensList = [
          { id: 's1', name: 'Home', tech: techStack || 'Next.js', description: 'Public landing page with hero headline, value proposition, feature highlights, social proof, and primary CTA.', x: 0, y: 0, connectsTo: ['s2', 's3'], color: '#3b82f6' },
          { id: 's2', name: 'Features & Solutions', tech: techStack || 'Next.js', description: 'Detailed product or service overview with benefit cards, use cases, and comparison highlights.', x: 280, y: -120, connectsTo: ['s3'], color: '#8b5cf6' },
          { id: 's3', name: 'Pricing & Contact', tech: techStack || 'Next.js', description: 'Transparent pricing plans, FAQ accordion, and contact or inquiry form.', x: 280, y: 120, connectsTo: [], color: '#10b981' }
        ];
      } else {
        projectName = 'Aardha Dashboard';
        screensList = [
          { id: 's1', name: 'Performance Overview', tech: techStack || 'Next.js', description: 'Central statistics dashboard showing metrics, charts, and system health status.', x: 0, y: 0, connectsTo: ['s2', 's3'], color: '#3b82f6' },
          { id: 's2', name: 'Analytics Reports', tech: techStack || 'Next.js', description: 'Detailed breakdown of system data logs and exportable PDF/CSV lists.', x: 280, y: -120, connectsTo: [], color: '#10b981' },
          { id: 's3', name: 'Account Settings', tech: techStack || 'Next.js', description: 'Manage display name, theme selection, language Switcher, and API credentials.', x: 280, y: 120, connectsTo: [], color: '#8b5cf6' }
        ];
      }
      
      plan = {
        projectName,
        description: prompt,
        screens: screensList
      };
    }
    }

    if (!plan.screens?.length) {
      const pLower = (prompt || '').toLowerCase();
      const isWeb = /\b(website|web\s*site|landing|portfolio|agency|marketing|company|blog|restaurant|service|home\s*page|showcase)\b/.test(pLower);
      plan.screens = [{ id: 's1', name: isWeb ? 'Home' : 'Dashboard', tech: techStack || 'Next.js', description: prompt, x: 0, y: 0, connectsTo: [], color: '#3b82f6' }];
    }

    // ── Phase 2: Generate/re-generate HTML ───────────────────────────────────
    const allScreenNames = plan.screens.map(s => s.name || 'Screen');
    const idToName = new Map<string, string>(plan.screens.map((s, idx) => [s.id || `s${idx + 1}`, s.name || 'Screen']));
    const parentNameMap = new Map<string, string>();
    for (const sc of plan.screens) {
      const pName = sc.name || 'Screen';
      for (const targetId of sc.connectsTo || []) {
        if (!parentNameMap.has(targetId)) {
          parentNameMap.set(targetId, pName);
        }
      }
    }
    const appSummaryForScreens = plan.description || prompt;
    const publicWebsite = isPublicWebsiteRequest(`${prompt} ${appSummaryForScreens}`);

    // Build a lookup of existing HTML so unchanged screens can be recycled
    const existingHtmlMap = new Map<string, ExistingScreen>();
    if (hasExisting) {
      for (const sc of existingScreens as ExistingScreen[]) {
        existingHtmlMap.set(sc.id, sc);
      }
    }

    const screens: any[] = [];
    const BATCH_SIZE = rebuildMode ? 4 : 2;

    for (let start = 0; start < plan.screens.length; start += BATCH_SIZE) {
      if (!rebuildMode && start > 0 && plan.screens.length > 6) {
        await new Promise((r) => setTimeout(r, 350));
      }
      const batch = plan.screens.slice(start, start + BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map(async (s, offset) => {
          const i = start + offset;
          const screenId = s.id || `s${i + 1}`;
          const childNames = (s.connectsTo || []).map(cid => idToName.get(cid)).filter((n): n is string => Boolean(n));
          const parentName = parentNameMap.get(screenId);
          const isGlobalThemeChange =
            rebuildMode &&
            /\b(light\s*theme|light\s*mode|dark\s*theme|dark\s*mode|all\s*screens|entire\s*app|whole\s*app|every\s*screen|make\s*them|white\s*background|light\s*ui|dark\s*ui|primary\s*color|global\s*nav)\b/i.test(prompt || '');
          const existing = existingHtmlMap.get(screenId);
          const needsHtml = !rebuildMode || isGlobalThemeChange || s.changed === true || !existing?.html;
          let html = '';

          if (!needsHtml && existing?.html) {
            html = existing.html;
          } else {
            const basePrompt = buildScreenHtmlPrompt(
              { name: s.name || 'Screen', description: s.description || '', tech: s.tech || techStack || 'Next.js' },
              allScreenNames,
              appSummaryForScreens,
              techStack || 'Next.js',
              platformCtx,
              designModeCtx,
              rebuildMode ? prompt : undefined,
              isLightRequested,
              platform,
              uploadedImageUrls,
              childNames,
              parentName,
              publicWebsite
            );
            const htmlPrompt =
              rebuildMode && existing?.html
                ? `SURGICAL PATCH MODE (PRESERVE EXISTING SCREEN):
Apply ONLY the user's requested change to the existing HTML below.
- User Request: "${prompt}"
- Theme lock: Keep the ${isLightRequested ? 'LIGHT THEME (#ffffff / #f8fafc backgrounds, dark readable text)' : 'DARK THEME'} unless the user explicitly requested a theme change.
- Preserve all existing layout, portal shell, navigation, sections, components, and prior edits that are unrelated to the request.
${websiteRepairContext ? `- Use the source website evidence below to restore requested missing or incorrect details. Reuse its original assets and preserve source navigation labels and hierarchy.\n${websiteRepairContext}\n` : ''}
${/\b(dropdown|nav(?:bar|igation)?|mega\s*menu|submenu)\b/i.test(prompt) ? `- This request targets a navigation dropdown. Keep the existing header and surrounding layout intact; refine only the dropdown trigger and menu.
- Make the menu visually legible and anchored directly below its trigger, with a solid surface, clear item spacing, border or shadow, and enough stacking order to appear above page content.
- Make the trigger a button with aria-haspopup="true", aria-expanded="false", and aria-controls pointing to a unique menu id. Give the menu role="menu" and each item role="menuitem". Keep navigation targets on menu items, not on the trigger.
- The menu must open on click in the POPOI preview and remain keyboard focusable. Do not rely on hover alone.
` : ''}

EXISTING SCREEN HTML:
${existing.html}

Return ONLY the updated complete raw HTML starting with <div.`
                : basePrompt;

            for (let attempt = 0; attempt < 2; attempt++) {
              try {
                const classified = classifyProductFromText(`${prompt} ${appSummaryForScreens}`);
                const dsRef = selectDesignSystemReference(classified.productType, platform);
                const uiSkillsBlock = buildActiveSkillPrompt(
                  Array.isArray(enabledPlugins) ? enabledPlugins : undefined,
                  'ui'
                );
                const raw = await geminiChat(
                  `${POPOI_UI_DESIGN_INTELLIGENCE_PROMPT}${uiSkillsBlock}\n\nDesign-System Reference: ${dsRef.referenceSystem}\nStyle Direction: ${dsRef.styleDirection}\nOutput ONLY raw HTML fragment starting with <div. Include complete, rich main content (cards, tables, forms, actions) and close all tags. No markdown, no explanation.`,
                  htmlPrompt,
                  files || (image ? [{ type: 'image/jpeg', data: image }] : undefined),
                  false,
                  rebuildMode && existing?.html ? 6144 : 16384,
                  geminiModel,
                  {
                    ...providerOverride,
                    taskType: rebuildMode && existing?.html ? 'small_ui_repair' : 'ui_generation',
                  }
                );

                let extractedHtml = raw;
                const htmlMatch = raw.match(/```(?:html)?\s*([\s\S]*?)```/i);
                if (htmlMatch) {
                  extractedHtml = htmlMatch[1];
                }
                let candidate = extractedHtml.trim();
                if (!candidate.startsWith('<')) candidate = `<div>${candidate}</div>`;
                candidate = scanGeneratedOutput(candidate, 'html').sanitizedContent;
                const asksForDropdownRepair = /\b(dropdown|mega\s*menu|submenu)\b/i.test(prompt || '');
                const hasDropdownMarkup =
                  /\baria-haspopup\b|\baria-expanded\b/i.test(candidate) &&
                  /role=["']menu["']|\bdropdown\b|\bsubmenu\b|\bmega-menu\b/i.test(candidate);
                if (isCompleteScreenHtml(candidate) && (!asksForDropdownRepair || hasDropdownMarkup)) {
                  html = bindScreenLinksInHtml(candidate, allScreenNames, childNames, parentName);
                  break;
                }
                console.warn(`[/api/generate] Incomplete HTML on attempt ${attempt + 1} for "${s.name}" (${candidate.length} chars).`);
              } catch (htmlErr: any) {
                console.error(`[/api/generate] HTML gen attempt ${attempt + 1} failed for "${s.name}". Error:`, htmlErr.message || htmlErr);
                if (isQuotaOrTokenError(htmlErr)) {
                  throw htmlErr;
                }
              }
            }

            if (!html) {
              html = existing?.html
                ? existing.html
                : generateMockHtml(s.name || 'Screen', prompt, allScreenNames, isLightRequested, platform === 'mobile', publicWebsite);
            }
          }

          // Rebuilding an existing screen should preserve its current assets. Running
          // image enrichment here used to re-request up to three images for every
          // screen on every small edit, including screens whose HTML was reused.
          // Keep image generation on initial generation and newly-added screens only.
          if (!rebuildMode || !existing?.html) {
            html = await enrichHtmlWithGeneratedImages(html, {
              apiKey: googleApiKey || (selectedProvider === 'Google AI Studio' ? providerApiKey : undefined),
              modelId: imageModelId || undefined,
              userId: auth.userId,
              maxImages: 3,
            });
          }

          return {
            id: screenId,
            name: s.name || 'Screen',
            tech: s.tech || existing?.tech || techStack || 'Next.js',
            description: s.description || '',
            x: 0,
            y: 0,
            viewportWidth: existing?.viewportWidth ?? VIEWPORT_W,
            viewportHeight:
              existing?.viewportHeight ??
              (platform === 'mobile'
                ? 812
                : publicWebsite
                  ? /home|landing/i.test(s.name || '') || screenId === 's1'
                    ? 1800
                    : 1400
                  : 1080),
            connectsTo: s.connectsTo || [],
            color: s.color || existing?.color || '#f97316',
            html,
            notes: s.notes || '',
            createdAt: new Date().toISOString(),
          };
        })
      );

      screens.push(...batchResults);

      if (start + BATCH_SIZE < plan.screens.length) {
        await new Promise(r => setTimeout(r, 300));
      }
    }

    // ── Build connections ────────────────────────────────────────────────────
    const connections: { id: string; source: string; target: string }[] = [];
    screens.forEach(s => {
      (s.connectsTo || []).forEach((targetId: string) => {
        if (screens.find(sc => sc.id === targetId)) {
          connections.push({ id: `${s.id}-${targetId}`, source: s.id, target: targetId });
        }
      });
    });

    // ── Build hierarchical screen paths ("Main Home page > subpages > sub pages inside subpages") ──
    const screenById = new Map(screens.map(s => [s.id, s]));
    const inDeg = new Map<string, number>(screens.map(s => [s.id, 0]));
    connections.forEach(c => inDeg.set(c.target, (inDeg.get(c.target) || 0) + 1));
    const roots = screens.filter(s => (inDeg.get(s.id) || 0) === 0);
    const startNodes = roots.length > 0 ? roots : [screens[0]].filter(Boolean);

    const hierarchyPaths: string[] = [];
    const visitedPathIds = new Set<string>();
    const walkHierarchy = (id: string, trail: string[]) => {
      const sc = screenById.get(id);
      if (!sc || visitedPathIds.has(id)) return;
      visitedPathIds.add(id);
      const nextTrail = [...trail, sc.name];
      hierarchyPaths.push(nextTrail.join(' > '));
      const children = connections.filter(c => c.source === id).map(c => c.target);
      for (const childId of children) {
        walkHierarchy(childId, nextTrail);
      }
    };
    for (const r of startNodes) {
      walkHierarchy(r.id, []);
    }
    for (const s of screens) {
      if (!visitedPathIds.has(s.id)) {
        hierarchyPaths.push(s.name);
      }
    }

    return NextResponse.json({
      projectName: plan.projectName || 'My Application',
      description: plan.description || '',
      screens,
      connections,
      hierarchyPaths,
      wasRebuild: rebuildMode,
    });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[/api/generate]', message);
    const isRateLimit = message.includes('429') || message.includes('rate limit');
    return NextResponse.json({ error: message }, { status: isRateLimit ? 429 : 500 });
  }
}
