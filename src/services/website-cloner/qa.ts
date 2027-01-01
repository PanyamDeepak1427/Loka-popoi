import type { CloneQualityReport, ScreenQualityCheck, WebsiteBlueprint } from './types';

export function verifyClonedScreens(
  blueprint: WebsiteBlueprint,
  screens: { id: string; name: string; html: string }[]
): CloneQualityReport {
  const perScreen: ScreenQualityCheck[] = [];
  const warnings: string[] = [...blueprint.failureFlags.notes];
  const inaccessibleElements: string[] = [];

  for (const s of screens) {
    const html = s.html || '';
    const isErrorFallback =
      html.includes('Could not generate') || html.includes('data-popoi-source-unavailable') || html.length < 300;
    const textOnly = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const imageCount = (html.match(/<img\b/gi) || []).length;
    const hasHeader = /<header\b|<nav\b/i.test(html);
    const navigationHtml = [
      ...(html.match(/<header\b[^>]*>[\s\S]*?<\/header>/gi) || []),
      ...(html.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi) || []),
    ].join(' ').toLowerCase();
    const hasFooter = /<footer\b/i.test(html);
    const issues: string[] = [];
    const isEntryScreen = s.id === 's1';
    const sourceHeadings = isEntryScreen
      ? blueprint.sections
          .map((section) => section.heading.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
          .filter((heading) => heading.length > 4 && !/^(HEADER|FOOTER|SECTION)$/i.test(heading))
      : [];
    const normalizedText = textOnly.toLowerCase();
    const matchedHeadings = sourceHeadings.filter((heading) => normalizedText.includes(heading.toLowerCase()));
    const interactionsPresent: string[] = [];
    const interactionsMissing: string[] = [];
    const interactionChecks: [string, boolean, RegExp][] = [
      ['dropdowns', blueprint.interactions.dropdownMenus > 0, /aria-haspopup|aria-expanded|role=["']menu["']|\b(?:dropdown|submenu|mega-menu)\b/i],
      ['tabs', blueprint.interactions.tabsCount > 0, /role=["']tab["']|\btablist\b/i],
      ['accordions', blueprint.interactions.accordionsCount > 0, /<details\b|\baccordion\b/i],
      ['carousels', blueprint.interactions.carouselsCount > 0, /\b(?:carousel|swiper|splide)\b/i],
      ['dialogs', blueprint.interactions.modalsCount > 0, /role=["']dialog["']|aria-modal/i],
    ];
    for (const [label, expected, marker] of interactionChecks) {
      if (!expected) continue;
      if (marker.test(html)) interactionsPresent.push(label);
      else interactionsMissing.push(label);
    }

    if (isErrorFallback) issues.push('Page fell back to error placeholder or empty HTML.');
    if (textOnly.length < 150) issues.push('Low visible text content extracted.');
    if (isEntryScreen && blueprint.sections.some((section) => section.role === 'header') && !hasHeader) {
      issues.push('Header or navigation detected in source was missing in output.');
    }
    if (isEntryScreen && blueprint.navigation.primaryLinks.length > 0) {
      const requiredLinks = blueprint.navigation.primaryLinks.slice(0, Math.min(5, blueprint.navigation.primaryLinks.length));
      const missingLinks = requiredLinks.filter((link) => !navigationHtml.includes(link.text.trim().toLowerCase()));
      if (missingLinks.length > 0) {
        issues.push(`Source navigation labels missing from the generated header: ${missingLinks.map((link) => link.text).join(', ')}.`);
      }
    }
    if (isEntryScreen && sourceHeadings.length > 0 && matchedHeadings.length < sourceHeadings.length) {
      issues.push(`Only ${matchedHeadings.length} of ${sourceHeadings.length} inspected source section headings were found in output.`);
    }
    if (isEntryScreen && blueprint.assetManifest.some((a) => a.assetType === 'image') && imageCount === 0) {
      issues.push('Expected images on entry page were not present in output.');
    }
    if (isEntryScreen && blueprint.sections.some((sec) => sec.role === 'footer') && !hasFooter) {
      issues.push('Footer section detected in reference was missing in generated output.');
    }
    if (interactionsMissing.length > 0) {
      issues.push(`Source interactions missing recognizable markup: ${interactionsMissing.join(', ')}.`);
    }

    const status: ScreenQualityCheck['status'] = isErrorFallback
      ? 'failed'
      : issues.length > 0
        ? 'partial'
        : 'passed';

    if (status === 'failed') {
      inaccessibleElements.push(`${s.name}: ${issues.join(' ')}`);
    }

    perScreen.push({
      screenId: s.id,
      name: s.name,
      htmlLength: html.length,
      textLength: textOnly.length,
      imageCount,
      hasHeader,
      hasFooter,
      sourceSectionsExpected: sourceHeadings.length,
      sourceSectionsMatched: matchedHeadings.length,
      interactionsPresent,
      interactionsMissing,
      status,
      issues,
    });
  }

  for (const asset of blueprint.assetManifest) {
    if (asset.status === 'inaccessible') {
      inaccessibleElements.push(`Asset ${asset.originalUrl} (${asset.assetType}) inaccessible`);
    }
  }

  const passedCount = perScreen.filter((p) => p.status === 'passed').length;
  const entryCheck = perScreen[0];
  const expectedPageCount = Math.min(blueprint.pageInventory.length, 50);
  const verified =
    screens.length > 0 &&
    screens.length >= expectedPageCount &&
    Boolean(entryCheck && entryCheck.status === 'passed') &&
    passedCount === perScreen.length &&
    !blueprint.failureFlags.blockedByBot &&
    !blueprint.failureFlags.captchaDetected;

  const interactionsDetected =
    blueprint.interactions.dropdownMenus +
    blueprint.interactions.tabsCount +
    blueprint.interactions.accordionsCount +
    blueprint.interactions.carouselsCount +
    blueprint.interactions.modalsCount +
    blueprint.interactions.cssKeyframesCount +
    blueprint.interactions.scrollRevealTargets;

  return {
    verified,
    sectionsExtracted: blueprint.sections.length,
    imagesDiscovered: blueprint.assetManifest.filter((a) => a.assetType === 'image' || a.assetType === 'logo').length,
    assetsReused: blueprint.assetManifest.filter((a) => a.status === 'reused').length,
    assetsInaccessible: blueprint.assetManifest.filter((a) => a.status === 'inaccessible').length,
    interactionsDetected,
    pagesDiscovered: blueprint.pageInventory.length,
    pagesGenerated: screens.length,
    inaccessibleElements,
    warnings,
    perScreen,
  };
}
