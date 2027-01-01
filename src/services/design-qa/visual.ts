export interface ViewportVisualCheck {
  viewportWidth: number;
  viewportHeight: number;
  label: string;
  hasHorizontalOverflow: boolean;
  headerHeightPx?: number;
  screenshotBase64?: string;
  passed: boolean;
  error?: string;
}

export interface VisualQAReport {
  mode: 'playwright' | 'unavailable';
  reason?: string;
  checks: ViewportVisualCheck[];
}

export const STANDARD_VIEWPORTS = [
  { label: 'Desktop Wide (1440px)', width: 1440, height: 900 },
  { label: 'Desktop (1280px)', width: 1280, height: 800 },
  { label: 'Tablet Landscape (1024px)', width: 1024, height: 768 },
  { label: 'Tablet Portrait (768px)', width: 768, height: 1024 },
  { label: 'Mobile (390px)', width: 390, height: 844 },
];

/**
 * Renders screen HTML in a headless Playwright browser across 1440/1280/1024/768/390
 * viewports, checking horizontal overflow and capturing screenshots when Playwright is installed.
 */
export async function runVisualViewportQA(html: string): Promise<VisualQAReport> {
  try {
    const pwModuleName = 'playwright';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pw = (await import(/* webpackIgnore: true */ pwModuleName)) as any;
    const browser = await pw.chromium.launch({ headless: true });
    const checks: ViewportVisualCheck[] = [];

    try {
      const fullDoc = /<html[\s>]/i.test(html)
        ? html
        : `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0">${html}</body></html>`;

      for (const vp of STANDARD_VIEWPORTS) {
        const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
        await page.setContent(fullDoc, { waitUntil: 'domcontentloaded' });
        const metrics = await page.evaluate(() => {
          const docEl = document.documentElement;
          const header = document.querySelector('header');
          return {
            overflow: docEl.scrollWidth > window.innerWidth + 2,
            headerH: header ? Math.round(header.getBoundingClientRect().height) : undefined,
          };
        });
        const buf = await page.screenshot({ type: 'png' });
        checks.push({
          viewportWidth: vp.width,
          viewportHeight: vp.height,
          label: vp.label,
          hasHorizontalOverflow: metrics.overflow,
          headerHeightPx: metrics.headerH,
          screenshotBase64: buf.toString('base64'),
          passed: !metrics.overflow,
        });
        await page.close();
      }
    } finally {
      await browser.close();
    }

    return { mode: 'playwright', checks };
  } catch (err) {
    return {
      mode: 'unavailable',
      reason: err instanceof Error ? err.message : 'Playwright browser runtime not installed',
      checks: [],
    };
  }
}
