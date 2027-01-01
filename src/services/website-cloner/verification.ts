export interface WebsiteVisualCheck {
  screenId: string;
  screenName: string;
  viewport: 'desktop' | 'mobile';
  sourceAvailable: boolean;
  sourcePageHeight: number;
  reconstructedPageHeight: number;
  horizontalOverflow: boolean;
  sourceImages: number;
  reconstructedImages: number;
  loadedImages: number;
  screenshotSimilarity: number | null;
  navigationTargetsMissing: number;
  dropdownTriggers: number;
  dropdownsWithoutMenus: number;
  dropdownsTested: number;
  dropdownsOpened: number;
  status: 'verified' | 'partial' | 'unverified';
  issues: string[];
}

export interface WebsiteVisualVerification {
  mode: 'playwright' | 'unavailable';
  checkedScreens: number;
  totalScreens: number;
  checks: WebsiteVisualCheck[];
  unverifiedScreens: string[];
  reason?: string;
}

interface VerificationScreen {
  id: string;
  name: string;
  html: string;
  sourceUrl: string;
  sourceHtml?: string;
  sourceAvailable?: boolean;
  screenNames?: string[];
}

function makeSafeDocument(html: string, baseUrl: string): string {
  let safe = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  const base = `<base href="${baseUrl.replace(/"/g, '&quot;')}">`;
  if (/<head[^>]*>/i.test(safe)) {
    safe = safe.replace(/<head([^>]*)>/i, `<head$1>${base}`);
    return safe;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${base}</head><body style="margin:0">${safe}</body></html>`;
}

async function waitForVisualAssets(page: any): Promise<void> {
  await page.evaluate(async () => {
    const imageWait = Promise.all(
      Array.from(document.images).map((img) =>
        img.complete ? Promise.resolve() : new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
          setTimeout(resolve, 900);
        })
      )
    );
    const fontWait = document.fonts?.ready || Promise.resolve();
    await Promise.race([Promise.all([imageWait, fontWait]), new Promise((resolve) => setTimeout(resolve, 1200))]);
  });
}

async function screenshotSimilarity(page: any, sourcePng: Buffer, clonePng: Buffer): Promise<number> {
  return page.evaluate(async ({ source, clone }: { source: string; clone: string }) => {
    const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
    const [sourceImage, cloneImage] = await Promise.all([loadImage(source), loadImage(clone)]);
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 40;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return 0;
    context.drawImage(sourceImage, 0, 0, canvas.width, canvas.height);
    const reference = context.getImageData(0, 0, canvas.width, canvas.height).data;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(cloneImage, 0, 0, canvas.width, canvas.height);
    const candidate = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let difference = 0;
    for (let i = 0; i < reference.length; i += 4) {
      difference += Math.abs(reference[i] - candidate[i]);
      difference += Math.abs(reference[i + 1] - candidate[i + 1]);
      difference += Math.abs(reference[i + 2] - candidate[i + 2]);
    }
    const meanDifference = difference / (canvas.width * canvas.height * 3);
    return Math.max(0, Math.round((1 - meanDifference / 255) * 100));
  }, {
    source: `data:image/png;base64,${sourcePng.toString('base64')}`,
    clone: `data:image/png;base64,${clonePng.toString('base64')}`,
  });
}

async function verifyDropdownInteractions(page: any): Promise<{ tested: number; opened: number }> {
  return page.evaluate(async () => {
    const triggers = Array.from(document.querySelectorAll<HTMLElement>(
      '[aria-haspopup], [data-bs-toggle="dropdown"], [data-toggle="dropdown"]'
    )).slice(0, 12);
    let tested = 0;
    let opened = 0;
    const isVisible = (element: HTMLElement) => {
      const style = getComputedStyle(element);
      return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
    };
    for (const trigger of triggers) {
      const targetId = trigger.getAttribute('aria-controls') || trigger.getAttribute('data-target') || '';
      const panel = (targetId ? document.getElementById(targetId.replace(/^#/, '')) : null) as HTMLElement | null ||
        trigger.nextElementSibling as HTMLElement | null;
      if (!panel) continue;
      tested += 1;
      trigger.click();
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (trigger.getAttribute('aria-expanded') === 'true' || isVisible(panel)) opened += 1;
      if (trigger.getAttribute('aria-expanded') === 'true') trigger.click();
    }
    return { tested, opened };
  });
}

/**
 * Compare source and reconstructed pages in an isolated browser. This is a
 * bounded visual/structure check, not a claim of pixel-perfect equivalence.
 */
export async function verifyWebsiteScreens(
  screens: VerificationScreen[],
  validateAssetUrl: (url: string) => Promise<void>,
  maxScreens = 12
): Promise<WebsiteVisualVerification> {
  let browser: any;
  try {
    const playwrightName = 'playwright';
    const pw = (await import(/* webpackIgnore: true */ playwrightName)) as any;
    browser = await pw.chromium.launch({ headless: true });
  } catch (err) {
    return {
      mode: 'unavailable',
      checkedScreens: 0,
      totalScreens: screens.length,
      checks: [],
      unverifiedScreens: screens.map((screen) => screen.name),
      reason: err instanceof Error ? err.message : 'Playwright browser runtime is unavailable.',
    };
  }

  const checks: WebsiteVisualCheck[] = [];
  const selected = screens.slice(0, maxScreens);
  const unverifiedScreens = screens.slice(maxScreens).map((screen) => screen.name);

  try {
    for (const screen of selected) {
      for (const viewport of [
        { key: 'desktop' as const, width: 1440, height: 900 },
        { key: 'mobile' as const, width: 390, height: 844 },
      ]) {
        if (screen.sourceAvailable === false || !screen.sourceHtml) {
          checks.push({
            screenId: screen.id,
            screenName: screen.name,
            viewport: viewport.key,
            sourceAvailable: false,
            sourcePageHeight: 0,
            reconstructedPageHeight: 0,
            horizontalOverflow: false,
            sourceImages: 0,
            reconstructedImages: 0,
            loadedImages: 0,
            screenshotSimilarity: null,
            navigationTargetsMissing: 0,
            dropdownTriggers: 0,
            dropdownsWithoutMenus: 0,
            dropdownsTested: 0,
            dropdownsOpened: 0,
            status: 'unverified',
            issues: ['The original page source for this screen was unavailable.'],
          });
          continue;
        }
        const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
        try {
          await page.route('**/*', async (route: any) => {
            const resourceUrl = route.request().url();
            if (/^(data:|blob:|about:)/i.test(resourceUrl)) return route.continue();
            try {
              await validateAssetUrl(resourceUrl);
              return route.continue();
            } catch {
              return route.abort();
            }
          });

          await page.setContent(makeSafeDocument(screen.sourceHtml, screen.sourceUrl), { waitUntil: 'domcontentloaded' });
          await waitForVisualAssets(page);
          const sourceMetrics = await page.evaluate(() => ({
            height: document.documentElement.scrollHeight,
            imageCount: document.images.length,
          }));
          const sourcePng = await page.screenshot({ type: 'png', fullPage: true, animations: 'disabled' });

          await page.setContent(makeSafeDocument(screen.html, screen.sourceUrl), { waitUntil: 'domcontentloaded' });
          await waitForVisualAssets(page);
          const cloneMetrics = await page.evaluate(() => ({
            height: document.documentElement.scrollHeight,
            width: document.documentElement.scrollWidth,
            imageCount: document.images.length,
            loadedImages: Array.from(document.images).filter((image) => image.complete && image.naturalWidth > 0).length,
            navigationTargets: Array.from(document.querySelectorAll('[data-screen]')).map((element) =>
              (element.getAttribute('data-screen') || '').trim().toLowerCase()
            ).filter(Boolean),
            dropdownsWithoutMenus: Array.from(document.querySelectorAll('[aria-haspopup], [aria-expanded], [data-bs-toggle="dropdown"], [data-toggle="dropdown"]')).filter((trigger) => {
              const controlledId = trigger.getAttribute('aria-controls') || trigger.getAttribute('data-target') || '';
              const parent = trigger.parentElement;
              return !(controlledId && document.getElementById(controlledId.replace(/^#/, ''))) &&
                !(trigger.nextElementSibling && /^(UL|DIV|NAV)$/.test(trigger.nextElementSibling.tagName)) &&
                !(parent && parent.querySelector(':scope > ul, :scope > [role="menu"], :scope > [class*="dropdown"], :scope > [class*="submenu"], :scope > [class*="mega"], :scope > div.hidden, :scope > div[class*="absolute"]'));
            }).length,
            dropdownTriggers: document.querySelectorAll('[aria-haspopup], [aria-expanded], [data-bs-toggle="dropdown"], [data-toggle="dropdown"]').length,
          }));
          const clonePng = await page.screenshot({ type: 'png', fullPage: true, animations: 'disabled' });
          const similarity = await screenshotSimilarity(page, sourcePng, clonePng);
          const dropdownInteraction = await verifyDropdownInteractions(page);
          const issues: string[] = [];
          if (cloneMetrics.width > viewport.width + 2) issues.push('Horizontal overflow at this viewport.');
          if (sourceMetrics.height > 0 && Math.abs(cloneMetrics.height - sourceMetrics.height) / sourceMetrics.height > 0.3) {
            issues.push('Page height differs from the source by more than 30%.');
          }
          if (cloneMetrics.imageCount > 0 && cloneMetrics.loadedImages < cloneMetrics.imageCount) {
            issues.push(`${cloneMetrics.imageCount - cloneMetrics.loadedImages} reconstructed image(s) did not load.`);
          }
          const validNames = new Set((screen.screenNames || []).map((name) => name.toLowerCase()));
          const navigationTargetsMissing = cloneMetrics.navigationTargets.filter((target: string) => !validNames.has(target)).length;
          if (navigationTargetsMissing > 0) issues.push(`${navigationTargetsMissing} preview navigation target(s) do not match a generated screen.`);
          if (cloneMetrics.dropdownsWithoutMenus > 0) {
            issues.push(`${cloneMetrics.dropdownsWithoutMenus} dropdown trigger(s) have no associated menu element.`);
          }
          if (dropdownInteraction.tested > dropdownInteraction.opened) {
            issues.push(`${dropdownInteraction.tested - dropdownInteraction.opened} dropdown menu(s) did not open when activated.`);
          }
          if (similarity < 55) issues.push(`Screenshot similarity is low (${similarity} / 100).`);

          checks.push({
            screenId: screen.id,
            screenName: screen.name,
            viewport: viewport.key,
            sourceAvailable: true,
            sourcePageHeight: sourceMetrics.height,
            reconstructedPageHeight: cloneMetrics.height,
            horizontalOverflow: cloneMetrics.width > viewport.width + 2,
            sourceImages: sourceMetrics.imageCount,
            reconstructedImages: cloneMetrics.imageCount,
            loadedImages: cloneMetrics.loadedImages,
            screenshotSimilarity: similarity,
            navigationTargetsMissing,
            dropdownTriggers: cloneMetrics.dropdownTriggers,
            dropdownsWithoutMenus: cloneMetrics.dropdownsWithoutMenus,
            dropdownsTested: dropdownInteraction.tested,
            dropdownsOpened: dropdownInteraction.opened,
            status: issues.length === 0 ? 'verified' : 'partial',
            issues,
          });
        } catch (err) {
          checks.push({
            screenId: screen.id,
            screenName: screen.name,
            viewport: viewport.key,
            sourceAvailable: false,
            sourcePageHeight: 0,
            reconstructedPageHeight: 0,
            horizontalOverflow: false,
            sourceImages: 0,
            reconstructedImages: 0,
            loadedImages: 0,
            screenshotSimilarity: null,
            navigationTargetsMissing: 0,
            dropdownTriggers: 0,
            dropdownsWithoutMenus: 0,
            dropdownsTested: 0,
            dropdownsOpened: 0,
            status: 'unverified',
            issues: [err instanceof Error ? err.message : 'Visual verification failed.'],
          });
        } finally {
          await page.close();
        }
      }
    }
    return { mode: 'playwright', checkedScreens: selected.length, totalScreens: screens.length, checks, unverifiedScreens };
  } finally {
    await browser.close();
  }
}
