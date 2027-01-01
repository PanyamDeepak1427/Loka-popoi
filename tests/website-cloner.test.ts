import assert from 'node:assert/strict';
import {
  buildAssetManifest,
  buildWebsiteBlueprint,
  extractSections,
} from '../src/services/website-cloner/extractor';
import {
  extractInternalPageLinks,
  extractNavigationLinks,
  normalizeWebsiteUrl,
  parseSitemapLocations,
} from '../src/services/website-cloner/discovery';
import { verifyClonedScreens } from '../src/services/website-cloner/qa';
import { verifyWebsiteScreens } from '../src/services/website-cloner/verification';

function testUrlAndRouteDiscovery() {
  const base = 'https://example.test/';
  assert.equal(normalizeWebsiteUrl('/products/?utm_source=test&category=books#hero', base), 'https://example.test/products?category=books');
  assert.equal(normalizeWebsiteUrl('javascript:alert(1)', base), null);

  const html = `<!doctype html><head><link rel="canonical" href="/canonical-page"></head><header><nav>
    <a href="/solutions">Solutions</a>
    <a href="/solutions/?utm_campaign=menu">Duplicate route</a>
    <a href="/products?category=books">Books</a>
    <a href="#pricing">Pricing section</a>
    <a href="https://outside.test/page">External</a>
    <a href="/assets/photo.webp">Image</a>
  </nav></header><main><a href="/company/about">About</a></main><footer><a href="/legal/privacy">Privacy</a></footer>`;
  const nav = extractNavigationLinks(html, base);
  const routes = extractInternalPageLinks(html, base);
  assert.deepEqual(nav.map((link) => link.text), ['Solutions', 'Books']);
  assert.ok(routes.some((link) => link.href === 'https://example.test/company/about'));
  assert.ok(routes.some((link) => link.href === 'https://example.test/canonical-page'));
  assert.ok(routes.some((link) => link.href === 'https://example.test/legal/privacy'));
  assert.equal(routes.filter((link) => link.href === 'https://example.test/solutions').length, 1);
  assert.ok(!routes.some((link) => link.href.includes('outside.test') || link.href.endsWith('photo.webp')));
}

function testSitemapAndLongPages() {
  const xml = `<urlset><url><loc>https://example.test/a/?utm_source=x</loc></url><url><loc>https://example.test/b?filter=active</loc></url><url><loc>https://other.test/private</loc></url></urlset>`;
  assert.deepEqual(parseSitemapLocations(xml, 'https://example.test/', 50), [
    'https://example.test/a',
    'https://example.test/b?filter=active',
  ]);

  const longPage = `<main>${Array.from({ length: 45 }, (_, index) => `<div class="content-section"><h2>Section ${index + 1}</h2><p>Content for section ${index + 1} contains enough text to be inventoried.</p></div>`).join('')}</main>`;
  const sections = extractSections(longPage, 'https://example.test/');
  assert.equal(sections.length, 45, 'The div-layout fallback should inventory a long page without throwing or truncating at 35 sections.');
  assert.equal(sections[0].tag, 'div');
}

function testAssetsAndVerification() {
  const sourceUrl = 'https://example.test/';
  const html = `<!doctype html><html><head><title>Example</title><link rel="preload" href="/fonts/site.woff2"></head><body>
    <header><nav><a href="/products">Products</a><button aria-haspopup="true">Solutions</button></nav></header>
    <main><section><h1>Build better products</h1><picture><source srcset="/images/hero-small.webp 480w, /images/hero.webp 1200w"><img data-src="/images/lazy.webp" alt="Product hero" width="1200" height="600"></picture>
    <video poster="/images/video-cover.jpg"></video><div data-background-image="/images/background.jpg"></div></section></main>
    <footer><a href="/privacy">Privacy</a></footer></body></html>`;
  const css = '.hero { background-image: url("/images/css-background.svg"); }';
  const sections = extractSections(html, sourceUrl);
  const manifest = buildAssetManifest(html, css, sourceUrl, sections);
  const urls = new Set(manifest.map((asset) => asset.originalUrl));
  for (const path of [
    '/images/hero-small.webp', '/images/hero.webp', '/images/lazy.webp', '/images/video-cover.jpg',
    '/images/background.jpg', '/images/css-background.svg', '/fonts/site.woff2',
  ]) assert.ok(urls.has(`https://example.test${path}`), `Missing discovered asset ${path}`);
  assert.ok(manifest.every((asset) => asset.status === 'discovered' && asset.loadStatus === 'pending'));

  const blueprint = buildWebsiteBlueprint({
    url: sourceUrl,
    finalUrl: sourceUrl,
    html,
    cssText: css,
    title: 'Example',
    colors: [],
    fontFamilies: [],
    navLinks: [{ text: 'Products', href: 'https://example.test/products' }],
    primaryNavLinks: [{ text: 'Products', href: 'https://example.test/products' }],
    viewportWidth: 1440,
    viewportHeight: 900,
    deviceType: 'desktop',
  });
  const report = verifyClonedScreens(blueprint, [{ id: 's1', name: 'Home', html: '<main><h1>Build better products</h1></main>' }]);
  assert.equal(report.verified, false);
  assert.ok(report.perScreen[0].issues.some((issue) => issue.includes('Products')));
  assert.ok(report.perScreen[0].issues.some((issue) => issue.includes('images')));
}

async function testIndependentBrowserVerification() {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px sans-serif}.menu{display:none}.wrap{max-width:1100px;margin:auto;padding:24px}</style></head><body><header class="wrap"><nav><button aria-haspopup="true" aria-expanded="false" aria-controls="products-menu" onclick="var m=document.getElementById('products-menu');var o=this.getAttribute('aria-expanded')==='true';this.setAttribute('aria-expanded',String(!o));m.style.display=o?'none':'block'">Products</button><ul id="products-menu" class="menu"><li><a href="/products">Products</a></li></ul></nav></header><main class="wrap"><h1>Example responsive website</h1><p>Content remains within the viewport on desktop and mobile.</p></main></body></html>`;
  const result = await verifyWebsiteScreens([
    { id: 's1', name: 'Home', html, sourceHtml: html, sourceUrl: 'https://example.test/', sourceAvailable: true, screenNames: ['Home'] },
  ], async () => undefined, 1);
  assert.equal(result.mode, 'playwright', result.reason);
  assert.equal(result.checks.length, 2);
  assert.ok(result.checks.every((check) => check.status === 'verified'));
  assert.ok(result.checks.every((check) => check.dropdownsTested === 1 && check.dropdownsOpened === 1));
}

async function main() {
  testUrlAndRouteDiscovery();
  testSitemapAndLongPages();
  testAssetsAndVerification();
  await testIndependentBrowserVerification();
  console.log('WEBSITE_CLONER_TESTS_PASSED', { suites: 4 });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
