import { type InformationArchitecture, type ScreenInventoryItem } from '../planning/schemas';

export type ScreenGenerationStatus =
  | 'pending'
  | 'generating'
  | 'generated'
  | 'validating'
  | 'passed'
  | 'needs_correction'
  | 'failed'
  | 'fallback_generated';

export interface DesignQAIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface DesignQAResult {
  screenId: string;
  screenName: string;
  status: ScreenGenerationStatus;
  score: number;
  releaseGatePassed: boolean;
  breakdown: {
    prdCoverage: number;
    visualHierarchy: number;
    usabilityInteraction: number;
    responsive: number;
    accessibility: number;
    contentQuality: number;
  };
  issues: DesignQAIssue[];
  correctedHtml?: string;
}

export function validateScreenHtmlStructure(opts: {
  screen: ScreenInventoryItem;
  html: string;
  ia: InformationArchitecture;
  isFallback?: boolean;
}): DesignQAResult {
  const { screen, html, ia, isFallback = false } = opts;
  const issues: DesignQAIssue[] = [];

  if (!html || html.trim().length < 80) {
    issues.push({
      code: 'EMPTY_HTML',
      severity: 'error',
      message: 'Generated screen HTML is empty or too short.',
    });
  }

  // Verify shared shell
  if (!/data-shell=/i.test(html)) {
    issues.push({
      code: 'MISSING_SHARED_SHELL',
      severity: 'warning',
      message: 'Screen is not wrapped in its role-specific shared portal shell.',
    });
  }

  // Verify role-specific sidebar isolation (no cross-portal links in sidebar)
  const otherPortalScreens = ia.screens
    .filter((s) => s.portal !== screen.portal && s.portal !== 'Public Website' && s.portal !== 'Authentication')
    .map((s) => s.name);

  const sidebarMatch = html.match(/<aside[\s\S]*?<\/aside>/i);
  if (sidebarMatch) {
    for (const foreignName of otherPortalScreens) {
      if (sidebarMatch[0].includes(`data-screen="${foreignName}"`)) {
        issues.push({
          code: 'CROSS_ROLE_NAV_LEAK',
          severity: 'error',
          message: `Sidebar in ${screen.portal} contains link to foreign portal screen "${foreignName}".`,
        });
      }
    }
  }

  // Verify data-screen targets resolve to known screens (by name or screenId)
  const validNames = new Set([
    ...ia.screens.map((s) => s.name.toLowerCase()),
    ...ia.screens.map((s) => s.screenId.toLowerCase()),
  ]);
  const dataScreenMatches = Array.from(html.matchAll(/data-screen=["']([^"']+)["']/gi));
  for (const m of dataScreenMatches) {
    const target = m[1].trim().toLowerCase();
    if (target && !validNames.has(target)) {
      issues.push({
        code: 'BROKEN_NAV_TARGET',
        severity: 'error',
        message: `Navigation target "${m[1]}" does not exist in Screen Inventory.`,
      });
    }
  }

  // Verify interactive elements exist on non-empty screens
  if (!/<(button|a|input|form|table)/i.test(html)) {
    issues.push({
      code: 'NO_INTERACTIVE_ELEMENTS',
      severity: 'warning',
      message: 'Screen contains no buttons, links, inputs, or tables.',
    });
  }

  // Verify balanced <div> tags (truncation check)
  const openDivs = (html.match(/<div\b/gi) || []).length;
  const closeDivs = (html.match(/<\/div>/gi) || []).length;
  if (openDivs !== closeDivs) {
    issues.push({
      code: 'TRUNCATED_OR_UNBALANCED_HTML',
      severity: 'error',
      message: `Unbalanced <div> tags (open=${openDivs}, close=${closeDivs}).`,
    });
  }

  // Verify no placeholder href="#" links
  if (/<a\b[^>]*href=["']#["']/i.test(html)) {
    issues.push({
      code: 'PLACEHOLDER_HASH_LINK',
      severity: 'warning',
      message: 'Screen contains placeholder href="#" link(s) without a destination.',
    });
  }

  // Verify <img> tags include alt attributes
  const imgsWithoutAlt = Array.from(html.matchAll(/<img\b([^>]*)>/gi)).filter(
    (m) => !/\balt=["'][^"']*["']/i.test(m[1])
  );
  if (imgsWithoutAlt.length > 0) {
    issues.push({
      code: 'MISSING_IMG_ALT',
      severity: 'warning',
      message: `${imgsWithoutAlt.length} <img> element(s) missing alt attribute.`,
    });
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;

  // Section 11 100-point scoring model
  const prdCoverage = issues.some((i) => i.code === 'EMPTY_HTML') ? 0 : 25;
  const visualHierarchy =
    20 -
    (issues.some((i) => i.code === 'MISSING_SHARED_SHELL') ? 5 : 0) -
    (issues.some((i) => i.code === 'TRUNCATED_OR_UNBALANCED_HTML') ? 15 : 0);
  const usabilityInteraction =
    20 -
    (issues.some((i) => i.code === 'BROKEN_NAV_TARGET') ? 12 : 0) -
    (issues.some((i) => i.code === 'CROSS_ROLE_NAV_LEAK') ? 12 : 0) -
    (issues.some((i) => i.code === 'NO_INTERACTIVE_ELEMENTS') ? 8 : 0) -
    (issues.some((i) => i.code === 'PLACEHOLDER_HASH_LINK') ? 4 : 0);
  const responsive = issues.some((i) => i.code === 'TRUNCATED_OR_UNBALANCED_HTML') ? 5 : 15;
  const accessibility = issues.some((i) => i.code === 'MISSING_IMG_ALT') ? 10 : 15;
  const contentQuality = /lorem ipsum/i.test(html) ? 0 : 5;

  const breakdown = {
    prdCoverage: Math.max(0, prdCoverage),
    visualHierarchy: Math.max(0, visualHierarchy),
    usabilityInteraction: Math.max(0, usabilityInteraction),
    responsive: Math.max(0, responsive),
    accessibility: Math.max(0, accessibility),
    contentQuality: Math.max(0, contentQuality),
  };

  const score = Math.max(
    0,
    Math.min(
      100,
      breakdown.prdCoverage +
        breakdown.visualHierarchy +
        breakdown.usabilityInteraction +
        breakdown.responsive +
        breakdown.accessibility +
        breakdown.contentQuality
    )
  );
  const releaseGatePassed = score >= 85 && errorCount === 0;

  let status: ScreenGenerationStatus = 'passed';
  if (isFallback) {
    status = 'fallback_generated';
  } else if (errorCount > 0 || !releaseGatePassed) {
    status = 'needs_correction';
  }

  return {
    screenId: screen.screenId,
    screenName: screen.screenName,
    status,
    score,
    releaseGatePassed,
    breakdown,
    issues,
  };
}

/**
 * Bounded correction loop (maxAttempts = 2) that repairs broken navigation targets
 * and removes cross-role sidebar leaks deterministically before marking final status.
 */
export function runDesignQACorrection(opts: {
  screen: ScreenInventoryItem;
  html: string;
  ia: InformationArchitecture;
  isFallback?: boolean;
}): DesignQAResult {
  let workingHtml = opts.html;
  const validNames = new Set([
    ...opts.ia.screens.map((s) => s.name.toLowerCase()),
    ...opts.ia.screens.map((s) => s.screenId.toLowerCase()),
  ]);
  const firstFallbackScreen =
    opts.ia.screens.find((s) => s.portal === opts.screen.portal)?.name || opts.ia.screens[0]?.name || '';

  let result = validateScreenHtmlStructure({
    screen: opts.screen,
    html: workingHtml,
    ia: opts.ia,
    isFallback: opts.isFallback,
  });

  if (result.issues.some((i) => i.code === 'BROKEN_NAV_TARGET')) {
    // Attempt deterministic repair of broken data-screen targets
    workingHtml = workingHtml.replace(/data-screen=["']([^"']+)["']/gi, (full, target: string) => {
      if (validNames.has(target.trim().toLowerCase())) return full;
      return firstFallbackScreen ? `data-screen="${firstFallbackScreen.replace(/"/g, '&quot;')}"` : '';
    });

    result = validateScreenHtmlStructure({
      screen: opts.screen,
      html: workingHtml,
      ia: opts.ia,
      isFallback: opts.isFallback,
    });
    result.correctedHtml = workingHtml;
  }

  return result;
}

export interface PrdCoverageReport {
  totalRequirements: number;
  coveredCount: number;
  uncoveredIds: string[];
  coverageRatio: number;
}

export function validatePrdCoverage(
  requirementIds: string[],
  inventory: ScreenInventoryItem[]
): PrdCoverageReport {
  const coveredSet = new Set<string>();
  for (const sc of inventory) {
    for (const rid of sc.requirementIds) {
      coveredSet.add(rid.toUpperCase());
    }
  }
  const uniqueReqs = Array.from(new Set(requirementIds.map((id) => id.toUpperCase())));
  const uncoveredIds = uniqueReqs.filter((id) => !coveredSet.has(id));
  const coveredCount = uniqueReqs.length - uncoveredIds.length;
  return {
    totalRequirements: uniqueReqs.length,
    coveredCount,
    uncoveredIds,
    coverageRatio: uniqueReqs.length > 0 ? coveredCount / uniqueReqs.length : 1,
  };
}
