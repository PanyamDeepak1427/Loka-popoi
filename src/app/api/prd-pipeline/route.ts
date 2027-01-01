import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { runDocumentIntelligence, SectionExtractorResponseSchema } from '@/services/document-intelligence/extractor';
import { type DocumentIntelligenceOutput, type DocumentSection } from '@/services/document-intelligence/schema';
import {
  runStageAProductUnderstanding,
  runStageBInformationArchitecture,
  runStageCUserFlows,
  runStageDScreenInventory,
  runStageEScreenSpecifications,
  detectProductType,
  type ProductType,
  type PlanningJsonCaller,
} from '@/services/planning/pipeline';
import {
  type InformationArchitecture,
  type ProductUnderstanding,
  type ScreenInventoryOutput,
  type ScreenSpecification,
  type UserFlowsOutput,
} from '@/services/planning/schemas';
import { generateSharedDesignSystem, wrapInSharedPortalShell } from '@/services/design-system/generator';
import { type DesignSystem } from '@/services/design-system/schema';
import { assembleScreenContext, findAffectedScreensByRequirementChange } from '@/services/context-manager';
import { executeModelRequest, type AccessMode } from '@/services/model-gateway';
import { runDesignQACorrection, type DesignQAResult } from '@/services/design-qa';
import { parseJSON } from '@/lib/groq';
import { resolveProviderAndModelId } from '@/lib/gemini';
import { runPerplexityResearch } from '@/lib/perplexityResearch';
import { enrichHtmlWithGeneratedImages } from '@/lib/imageGen';
import { UI_SCREEN_SYSTEM_PROMPT } from '@/services/prompts/uiScreenSystemPrompt';
import { authenticateRequest } from '@/services/auth/session';

function createGatewayJsonCaller(opts: {
  userId: string;
  providerId: string;
  modelId: string;
  accessMode: AccessMode;
  apiKey?: string;
  credentialRef?: string;
}): PlanningJsonCaller {
  return async <T>(
    stageName: string,
    systemPrompt: string,
    userPrompt: string,
    schema: z.ZodType<T>
  ): Promise<T | null> => {
    try {
      const resp = await executeModelRequest({
        userId: opts.userId,
        providerId: opts.providerId,
        modelId: opts.modelId,
        accessMode: opts.accessMode,
        apiKey: opts.apiKey,
        credentialRef: opts.credentialRef,
        taskType: stageName,
        messages: [
          { role: 'system', content: `${systemPrompt}\nReturn ONLY valid JSON.` },
          { role: 'user', content: userPrompt },
        ],
        jsonMode: true,
        maxOutputTokens: 4096,
      });
      const parsed = parseJSON<unknown>(resp.text);
      const checked = schema.safeParse(parsed);
      return checked.success ? checked.data : null;
    } catch {
      return null;
    }
  };
}

function buildDeterministicScreenInnerHtml(opts: {
  screenName: string;
  screenType?: string;
  productType?: ProductType;
  objective: string;
  portal: string;
  module: string;
  role: string;
  requirements: { id: string; title: string; priority: string }[];
  actions: { label: string; targetScreenName?: string }[];
  designSystem: DesignSystem;
}): string {
  const { designSystem, requirements, actions, screenType = 'list', productType = 'saas' } = opts;
  const c = designSystem.tokens.colors;

  const iconSvg = (pathD: string, color = c.primary) =>
    `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${pathD}</svg>`;

  // Consumer E-Commerce Storefront Layouts (Home, Shop, Product Details, Cart, Checkout, Wishlist)
  if (productType === 'ecommerce' && opts.portal === 'Public Website') {
    const sLower = opts.screenName.toLowerCase();
    const fallbackTarget = actions[0]?.targetScreenName || opts.screenName;
    const shopTarget = actions.find((a) => /shop|catalog/i.test(a.targetScreenName || ''))?.targetScreenName || fallbackTarget;
    const detailTarget = actions.find((a) => /product|detail/i.test(a.targetScreenName || ''))?.targetScreenName || fallbackTarget;
    const cartTarget = actions.find((a) => /cart/i.test(a.targetScreenName || ''))?.targetScreenName || fallbackTarget;
    const checkoutTarget = actions.find((a) => /checkout/i.test(a.targetScreenName || ''))?.targetScreenName || fallbackTarget;

    const sampleProducts = [
      { name: 'Wireless Noise-Canceling Earbuds', price: '$29.99', oldPrice: '$49.99', rating: '4.9', reviews: '128', cat: 'Electronics', tint: '#eff6ff', accent: '#2563eb', icon: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>' },
      { name: 'Smart Fitness Watch Pro', price: '$49.99', oldPrice: '$79.99', rating: '4.8', reviews: '96', cat: 'Wearables', tint: '#f5f3ff', accent: '#7c3aed', icon: '<circle cx="12" cy="12" r="6"/><polyline points="12 10 12 12 13 13"/><path d="m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05"/><path d="m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05"/>' },
      { name: 'Minimalist Laptop Backpack', price: '$39.99', oldPrice: '$54.99', rating: '4.7', reviews: '78', cat: 'Fashion', tint: '#fff7ed', accent: '#ea580c', icon: '<path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M8 21v-5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v5"/>' },
      { name: 'Lightweight Running Shoes', price: '$59.99', oldPrice: '$89.99', rating: '4.8', reviews: '64', cat: 'Sports', tint: '#ecfdf5', accent: '#059669', icon: '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/>' },
      { name: '4K Mirrorless Digital Camera', price: '$199.99', oldPrice: '$249.99', rating: '4.9', reviews: '112', cat: 'Electronics', tint: '#f0f9ff', accent: '#0284c7', icon: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>' },
    ];

    const productCardHtml = (p: (typeof sampleProducts)[number]) => `
      <div style="${designSystem.components.card};padding:14px;display:flex;flex-direction:column;gap:10px;justify-content:space-between;">
        <button type="button" data-screen="${detailTarget}" style="background:${designSystem.themeMode === 'light' ? p.tint : c.surfaceElevated};border:1px solid ${c.border};border-radius:10px;height:140px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;cursor:pointer;width:100%;color:${p.accent};overflow:hidden;padding:0;position:relative;">
          <img data-ai-prompt="Clean studio product photography of ${p.name} on a soft minimalist ${p.cat.toLowerCase()} background, high resolution ecommerce photo" src="" alt="${p.name}" style="width:100%;height:100%;object-fit:cover;display:block;" />
        </button>
        <div>
          <button type="button" data-screen="${detailTarget}" style="background:none;border:none;padding:0;text-align:left;font-size:13px;font-weight:600;color:${c.textPrimary};cursor:pointer;line-height:1.35;">${p.name}</button>
          <div style="font-size:11px;color:${c.warning};margin-top:4px;">★★★★★ <span style="color:${c.textMuted};">(${p.reviews})</span></div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:4px;">
          <div>
            <span style="font-size:15px;font-weight:700;color:${c.textPrimary};font-variant-numeric:tabular-nums;">${p.price}</span>
            <span style="font-size:11px;color:${c.textMuted};text-decoration:line-through;margin-left:4px;">${p.oldPrice}</span>
          </div>
          <button type="button" data-screen="${cartTarget}" style="height:32px;padding:0 10px;border-radius:8px;background:${c.surfaceElevated};border:1px solid ${c.border};color:${c.primary};display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;cursor:pointer;">+ Cart</button>
        </div>
      </div>`;

    if (sLower.includes('cart')) {
      return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:20px;width:100%;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <h1 style="margin:0;font-size:22px;font-weight:700;color:${c.textPrimary};">Shopping Cart (2 Items)</h1>
          <button type="button" data-screen="${shopTarget}" style="${designSystem.components.buttonSecondary}">Continue Shopping</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:20px;align-items:start;">
          <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:14px;">
            ${sampleProducts.slice(0, 2).map((p) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding-bottom:14px;border-bottom:1px solid ${c.border};">
                <div style="display:flex;align-items:center;gap:12px;">
                  <div style="width:64px;height:64px;border-radius:10px;background:${c.surfaceElevated};border:1px solid ${c.border};display:flex;align-items:center;justify-content:center;color:${c.primary};flex-shrink:0;">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/></svg>
                  </div>
                  <div>
                    <div style="font-size:14px;font-weight:600;color:${c.textPrimary};">${p.name}</div>
                    <div style="font-size:12px;color:${c.textMuted};margin-top:2px;">${p.cat} • In Stock</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:16px;">
                  <span style="padding:4px 12px;border-radius:8px;border:1px solid ${c.border};background:${c.surfaceElevated};font-size:12px;font-weight:600;color:${c.textPrimary};">Qty: 1</span>
                  <span style="font-size:15px;font-weight:700;color:${c.textPrimary};font-variant-numeric:tabular-nums;">${p.price}</span>
                </div>
              </div>
            `).join('')}
          </div>
          <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:14px;">
            <div style="font-size:16px;font-weight:700;color:${c.textPrimary};">Order Summary</div>
            <div style="display:flex;justify-content:space-between;font-size:13px;color:${c.textSecondary};"><span>Subtotal</span><span style="font-weight:600;color:${c.textPrimary};">$79.98</span></div>
            <div style="display:flex;justify-content:space-between;font-size:13px;color:${c.textSecondary};"><span>Shipping</span><span style="font-weight:600;color:${c.success};">Free</span></div>
            <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:700;color:${c.textPrimary};padding-top:12px;border-top:1px solid ${c.border};"><span>Total</span><span>$79.98</span></div>
            <button type="button" data-screen="${checkoutTarget}" style="${designSystem.components.buttonPrimary};width:100%;height:42px;">Proceed to Checkout</button>
          </div>
        </div>
      </div>`;
    }

    if (sLower.includes('checkout')) {
      return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:20px;width:100%;">
        <h1 style="margin:0;font-size:22px;font-weight:700;color:${c.textPrimary};">Secure Checkout</h1>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:20px;align-items:start;">
          <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:16px;">
            <div style="font-size:14px;font-weight:600;color:${c.textPrimary};">Shipping Address</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div><label style="display:block;font-size:12px;color:${c.textSecondary};margin-bottom:4px;">Full Name</label><input type="text" placeholder="Alex Morgan" style="${designSystem.components.input}" /></div>
              <div><label style="display:block;font-size:12px;color:${c.textSecondary};margin-bottom:4px;">Phone</label><input type="text" placeholder="+1 (555) 234-5678" style="${designSystem.components.input}" /></div>
            </div>
            <div><label style="display:block;font-size:12px;color:${c.textSecondary};margin-bottom:4px;">Street Address</label><input type="text" placeholder="742 Evergreen Terrace, Apt 4B" style="${designSystem.components.input}" /></div>
            <div style="font-size:14px;font-weight:600;color:${c.textPrimary};padding-top:8px;">Payment Method</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <div style="padding:12px;border-radius:10px;border:1px solid ${c.primary};background:${c.surfaceElevated};font-size:12px;font-weight:600;color:${c.textPrimary};">Credit / Debit Card</div>
              <div style="padding:12px;border-radius:10px;border:1px solid ${c.border};background:${c.surface};font-size:12px;font-weight:500;color:${c.textSecondary};">UPI / Digital Wallet</div>
            </div>
            <button type="button" data-screen="Track Order" style="${designSystem.components.buttonPrimary};height:42px;">Place Order ($79.98)</button>
          </div>
          <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:12px;">
            <div style="font-size:15px;font-weight:700;color:${c.textPrimary};">In Your Bag (2)</div>
            ${sampleProducts.slice(0, 2).map((p) => `<div style="display:flex;justify-content:space-between;font-size:13px;color:${c.textSecondary};"><span>${p.name}</span><span style="font-weight:600;color:${c.textPrimary};">${p.price}</span></div>`).join('')}
            <div style="display:flex;justify-content:space-between;font-size:15px;font-weight:700;color:${c.textPrimary};padding-top:10px;border-top:1px solid ${c.border};"><span>Order Total</span><span>$79.98</span></div>
          </div>
        </div>
      </div>`;
    }

    if (screenType === 'detail' && !sLower.includes('track')) {
      const p = sampleProducts[0];
      return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:20px;width:100%;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px;">
          <div style="${designSystem.components.card};height:320px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:${c.surfaceElevated};">
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="${c.primary}" stroke-width="1.4"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
            <span style="font-size:12px;color:${c.textMuted};">High-Resolution Product Gallery</span>
          </div>
          <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:14px;">
            <div style="font-size:12px;font-weight:600;color:${c.primary};text-transform:uppercase;">${p.cat}</div>
            <h1 style="margin:0;font-size:22px;font-weight:700;color:${c.textPrimary};">${p.name}</h1>
            <div style="font-size:13px;color:${c.warning};">★★★★★ <span style="color:${c.textMuted};">${p.rating} (${p.reviews} verified reviews)</span></div>
            <div style="display:flex;align-items:baseline;gap:10px;">
              <span style="font-size:26px;font-weight:800;color:${c.textPrimary};">${p.price}</span>
              <span style="font-size:14px;color:${c.textMuted};text-decoration:line-through;">${p.oldPrice}</span>
              <span style="padding:2px 8px;border-radius:999px;background:rgba(16,185,129,0.14);color:${c.success};font-size:11px;font-weight:600;">In Stock</span>
            </div>
            <p style="margin:0;font-size:13px;color:${c.textSecondary};line-height:1.55;">Engineered for crisp everyday performance with fast delivery, 30-day easy returns, and 1-year warranty protection.</p>
            <div style="display:flex;gap:10px;padding-top:8px;">
              <button type="button" data-screen="${cartTarget}" style="${designSystem.components.buttonPrimary};flex:1;height:42px;">Add to Cart</button>
              <button type="button" data-screen="${checkoutTarget}" style="${designSystem.components.buttonSecondary};flex:1;height:42px;">Buy Now</button>
            </div>
          </div>
        </div>
      </div>`;
    }

    if (screenType === 'public' || sLower === 'home') {
      const categories = ['Mobiles', 'Electronics', 'Fashion', 'Home & Kitchen', 'Appliances', 'Beauty & Care', 'Sports', 'Books', 'Today\'s Deals'];
      const dealBoxes = [
        {
          heading: 'Up to 60% off | Electronics & Audio',
          linkText: 'See all offers',
          items: [
            { label: 'Wireless Earbuds', tag: '45% OFF', tint: '#eff6ff', accent: '#2563eb' },
            { label: 'Smartwatches', tag: 'From $49', tint: '#f5f3ff', accent: '#7c3aed' },
            { label: '4K Cameras', tag: 'Best Seller', tint: '#f0f9ff', accent: '#0284c7' },
            { label: 'Bluetooth Speakers', tag: 'Under $39', tint: '#ecfdf5', accent: '#059669' },
          ],
        },
        {
          heading: 'Trending Styles | Fashion & Footwear',
          linkText: 'Explore fashion',
          items: [
            { label: 'Running Shoes', tag: 'Min 40% OFF', tint: '#ecfdf5', accent: '#059669' },
            { label: 'Laptop Backpacks', tag: 'Top Rated', tint: '#fff7ed', accent: '#ea580c' },
            { label: 'Casual Jackets', tag: 'New Arrival', tint: '#fef2f2', accent: '#dc2626' },
            { label: 'Analog Watches', tag: 'Save $25', tint: '#f5f3ff', accent: '#7c3aed' },
          ],
        },
        {
          heading: 'Revamp Your Home & Kitchen',
          linkText: 'Shop home',
          items: [
            { label: 'Espresso Makers', tag: '30% OFF', tint: '#fff7ed', accent: '#ea580c' },
            { label: 'Air Purifiers', tag: 'Top Pick', tint: '#f0f9ff', accent: '#0284c7' },
            { label: 'Smart LED Lamps', tag: 'Under $25', tint: '#fefce8', accent: '#ca8a04' },
            { label: 'Cookware Sets', tag: 'Combo Deal', tint: '#ecfdf5', accent: '#059669' },
          ],
        },
        {
          heading: 'Pick Up Where You Left Off',
          linkText: 'View more',
          items: [
            { label: 'Mechanical Keyboards', tag: 'In Stock', tint: '#f5f3ff', accent: '#7c3aed' },
            { label: 'Ergonomic Mice', tag: '25% OFF', tint: '#eff6ff', accent: '#2563eb' },
            { label: 'USB-C Hubs', tag: 'Fast Ship', tint: '#ecfdf5', accent: '#059669' },
            { label: 'Desk Organizers', tag: '4.8 ★', tint: '#fff7ed', accent: '#ea580c' },
          ],
        },
      ];

      const moreProducts = [
        { name: 'Mechanical Gaming Keyboard RGB', price: '$69.99', oldPrice: '$99.99', rating: '4.9', reviews: '214', cat: 'Electronics', tint: '#f5f3ff', accent: '#7c3aed', icon: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>' },
        { name: 'Stainless Steel Espresso Machine', price: '$149.99', oldPrice: '$219.99', rating: '4.8', reviews: '156', cat: 'Home & Kitchen', tint: '#fff7ed', accent: '#ea580c', icon: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/>' },
        { name: 'Polarized Classic Sunglasses', price: '$24.99', oldPrice: '$39.99', rating: '4.7', reviews: '89', cat: 'Fashion', tint: '#fefce8', accent: '#ca8a04', icon: '<circle cx="6" cy="14" r="4"/><circle cx="18" cy="14" r="4"/><path d="M10 14h4"/>' },
        { name: 'Insulated Sports Water Bottle 1L', price: '$19.99', oldPrice: '$29.99', rating: '4.9', reviews: '342', cat: 'Sports', tint: '#ecfdf5', accent: '#059669', icon: '<path d="M10 2h4"/><path d="M12 2v3"/><rect x="8" y="5" width="8" height="16" rx="2"/>' },
        { name: 'Portable SSD 1TB USB-C', price: '$89.99', oldPrice: '$119.99', rating: '4.9', reviews: '410', cat: 'Accessories', tint: '#eff6ff', accent: '#2563eb', icon: '<rect x="4" y="4" width="16" height="16" rx="2"/><line x1="8" y1="16" x2="16" y2="16"/>' },
      ];

      return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:20px;width:100%;">
        <div style="display:flex;align-items:center;gap:8px;overflow-x:auto;padding:8px 12px;border-radius:10px;background:${c.surface};border:1px solid ${c.border};">
          ${categories.map((cat) => `<button type="button" data-screen="${shopTarget}" style="padding:6px 12px;border-radius:999px;border:1px solid ${c.border};background:${c.surfaceElevated};color:${c.textPrimary};font-size:12px;font-weight:600;white-space:nowrap;cursor:pointer;">${cat}</button>`).join('')}
        </div>

        <div style="${designSystem.components.card};padding:28px 32px;display:grid;grid-template-columns:1.25fr 1fr;gap:24px;align-items:center;background:linear-gradient(135deg, ${c.primary}18 0%, ${c.surfaceElevated} 60%, ${c.surface} 100%);">
          <div style="display:flex;flex-direction:column;justify-content:center;gap:12px;">
            <span style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${c.primary};">GREAT DEALS FESTIVAL · UP TO 60% OFF</span>
            <h1 style="margin:0;font-size:30px;font-weight:800;color:${c.textPrimary};line-height:1.15;letter-spacing:-0.02em;">Shop Millions of Products Across Every Category.</h1>
            <p style="margin:0;font-size:14px;color:${c.textSecondary};max-width:480px;">Click any item below to view full product details, compare prices, or add directly to your cart with free fast delivery.</p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;padding-top:4px;">
              <button type="button" data-screen="${shopTarget}" style="${designSystem.components.buttonPrimary};height:40px;padding:0 20px;">Browse All Products</button>
              <button type="button" data-screen="${cartTarget}" style="${designSystem.components.buttonSecondary};height:40px;padding:0 18px;">Go to Cart</button>
            </div>
          </div>
          <div style="height:210px;border-radius:12px;overflow:hidden;border:1px solid ${c.border};background:${c.surfaceElevated};">
            <img data-ai-prompt="Modern ecommerce website hero banner showcasing sleek wireless headphones, smartwatch, smartphone, and lifestyle accessories on a clean bright studio backdrop" src="" alt="Featured Storefront Collection" style="width:100%;height:100%;object-fit:cover;display:block;" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;">
          ${dealBoxes.map((box) => `
            <div style="${designSystem.components.card};padding:16px;display:flex;flex-direction:column;gap:12px;justify-content:space-between;">
              <div style="font-size:15px;font-weight:700;color:${c.textPrimary};line-height:1.3;">${box.heading}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                ${box.items.map((it) => `
                  <button type="button" data-screen="${detailTarget}" style="background:${designSystem.themeMode === 'light' ? it.tint : c.surfaceElevated};border:1px solid ${c.border};border-radius:8px;padding:10px 8px;display:flex;flex-direction:column;align-items:flex-start;gap:4px;cursor:pointer;text-align:left;">
                    <span style="font-size:10px;font-weight:700;color:${it.accent};background:${it.accent}18;padding:2px 6px;border-radius:999px;">${it.tag}</span>
                    <span style="font-size:12px;font-weight:600;color:${c.textPrimary};line-height:1.25;">${it.label}</span>
                  </button>
                `).join('')}
              </div>
              <button type="button" data-screen="${shopTarget}" style="background:none;border:none;padding:0;text-align:left;color:${c.primary};font-size:12px;font-weight:600;cursor:pointer;">${box.linkText} →</button>
            </div>
          `).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <h2 style="margin:0;font-size:18px;font-weight:700;color:${c.textPrimary};">Today's Blockbuster Deals</h2>
            <button type="button" data-screen="${shopTarget}" style="background:none;border:none;color:${c.primary};font-size:12px;font-weight:600;cursor:pointer;">See all deals →</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;">
            ${sampleProducts.map(productCardHtml).join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <h2 style="margin:0;font-size:18px;font-weight:700;color:${c.textPrimary};">Best Sellers &amp; Recommended for You</h2>
            <button type="button" data-screen="${shopTarget}" style="background:none;border:none;color:${c.primary};font-size:12px;font-weight:600;cursor:pointer;">Explore more →</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;">
            ${moreProducts.map(productCardHtml).join('')}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;">
          ${[
            ['Free Shipping', 'On orders over $50'],
            ['Secure Payments', '100% protected checkout'],
            ['Easy Returns', '30-day return policy'],
            ['24/7 Support', 'Always here to help'],
          ].map(([t, sub]) => `<div style="${designSystem.components.card};padding:14px 16px;display:flex;align-items:center;gap:12px;"><span style="width:34px;height:34px;border-radius:8px;background:${c.surfaceElevated};display:inline-flex;align-items:center;justify-content:center;color:${c.primary};">${iconSvg('<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>', c.primary)}</span><div><div style="font-size:12px;font-weight:700;color:${c.textPrimary};">${t}</div><div style="font-size:11px;color:${c.textMuted};">${sub}</div></div></div>`).join('')}
        </div>
      </div>`;
    }

    // Shop / Catalog / Wishlist product grid
    return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:18px;width:100%;">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div>
          <h1 style="margin:0;font-size:22px;font-weight:700;color:${c.textPrimary};">${opts.screenName}</h1>
          <div style="font-size:12px;color:${c.textMuted};margin-top:2px;">${opts.objective}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <span style="padding:7px 12px;border-radius:8px;background:${c.surface};border:1px solid ${c.border};font-size:12px;color:${c.textSecondary};">Sort: Best Selling</span>
          <button type="button" data-screen="${cartTarget}" style="${designSystem.components.buttonPrimary}">View Cart</button>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px;">
        ${sampleProducts.map(productCardHtml).join('')}
      </div>
    </div>`;
  }

  const actionBtns = actions
    .slice(0, 4)
    .map((a, idx) =>
      a.targetScreenName
        ? `<button type="button" data-screen="${a.targetScreenName.replace(/"/g, '&quot;')}" style="${idx === 0 ? designSystem.components.buttonPrimary : designSystem.components.buttonSecondary}">${a.label}</button>`
        : `<button type="button" style="${idx === 0 ? designSystem.components.buttonPrimary : designSystem.components.buttonSecondary}">${a.label}</button>`
    )
    .join('');

  const rowsSource =
    requirements.length > 0
      ? requirements.slice(0, 6)
      : [
          { id: '1', title: `${opts.module} Primary Workflow`, priority: 'high' },
          { id: '2', title: `${opts.role} Verification & Approval`, priority: 'medium' },
          { id: '3', title: `${opts.module} Fulfillment & Status Sync`, priority: 'medium' },
        ];

  const statusPill = (idx: number, priority: string) => {
    const isSuccess = idx === 0 || idx === 3;
    const isWarn = priority === 'high' && !isSuccess;
    const dotColor = isSuccess ? c.success : isWarn ? c.warning : c.secondary;
    const bg = isSuccess
      ? 'rgba(16,185,129,0.12)'
      : isWarn
        ? 'rgba(245,158,11,0.12)'
        : 'rgba(14,165,233,0.12)';
    const label = isSuccess ? 'Active' : isWarn ? 'In Review' : 'Scheduled';
    return `<span style="display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:600;background:${bg};color:${dotColor};border:1px solid ${dotColor}33;"><span style="width:6px;height:6px;border-radius:999px;background:${dotColor};"></span>${label}</span>`;
  };

  if (screenType === 'form' || screenType === 'auth') {
    return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:20px;width:100%;">
      <div style="${designSystem.components.card};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div>
          <div style="font-size:14px;font-weight:600;color:${c.textPrimary};">${opts.screenName}</div>
          <div style="font-size:12px;color:${c.textMuted};margin-top:2px;">${opts.objective}</div>
        </div>
        <div style="display:flex;gap:8px;">${actionBtns}</div>
      </div>
      <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:18px;">
        <div style="font-size:13px;font-weight:600;color:${c.textPrimary};padding-bottom:10px;border-bottom:1px solid ${c.border};">General Information</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;">
          <div>
            <label style="display:block;font-size:12px;font-weight:500;color:${c.textSecondary};margin-bottom:6px;">${opts.module} Title</label>
            <input type="text" placeholder="Enter ${opts.module.toLowerCase()} name..." style="${designSystem.components.input}" />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:500;color:${c.textSecondary};margin-bottom:6px;">Category / Priority</label>
            <select style="${designSystem.components.select};width:100%;">
              <option>Standard</option><option>High Priority</option><option>Urgent</option>
            </select>
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:500;color:${c.textSecondary};margin-bottom:6px;">Assigned Owner</label>
            <input type="text" value="${opts.role} Lead" style="${designSystem.components.input}" />
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:500;color:${c.textSecondary};margin-bottom:6px;">Target Completion Date</label>
            <input type="text" placeholder="YYYY-MM-DD" style="${designSystem.components.input}" />
          </div>
        </div>
        <div>
          <label style="display:block;font-size:12px;font-weight:500;color:${c.textSecondary};margin-bottom:6px;">Specifications &amp; Notes</label>
          <textarea rows="4" placeholder="Provide details for ${opts.module}..." style="${designSystem.components.input};height:auto;padding:10px 12px;"></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:12px;border-top:1px solid ${c.border};">
          <button type="button" style="${designSystem.components.buttonSecondary}">Save Draft</button>
          <button type="button" style="${designSystem.components.buttonPrimary}">Submit ${opts.module}</button>
        </div>
      </div>
    </div>`;
  }

  if (screenType === 'settings') {
    const toggleRow = (title: string, desc: string, enabled: boolean) => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:1px solid ${c.border};">
        <div>
          <div style="font-size:13px;font-weight:600;color:${c.textPrimary};">${title}</div>
          <div style="font-size:12px;color:${c.textMuted};margin-top:2px;">${desc}</div>
        </div>
        <span style="width:42px;height:24px;border-radius:999px;background:${enabled ? c.primary : c.surfaceElevated};border:1px solid ${enabled ? c.primary : c.border};display:inline-flex;align-items:center;padding:2px;box-sizing:border-box;justify-content:${enabled ? 'flex-end' : 'flex-start'};flex-shrink:0;">
          <span style="width:18px;height:18px;border-radius:999px;background:#fff;"></span>
        </span>
      </div>`;

    return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:20px;width:100%;">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <span style="padding:7px 14px;border-radius:8px;background:rgba(124,58,237,0.16);border:1px solid ${c.primary};color:#fff;font-size:12px;font-weight:600;">General</span>
          <span style="padding:7px 14px;border-radius:8px;background:${c.surface};border:1px solid ${c.border};color:${c.textSecondary};font-size:12px;font-weight:500;">Roles &amp; Access</span>
          <span style="padding:7px 14px;border-radius:8px;background:${c.surface};border:1px solid ${c.border};color:${c.textSecondary};font-size:12px;font-weight:500;">Notifications</span>
          <span style="padding:7px 14px;border-radius:8px;background:${c.surface};border:1px solid ${c.border};color:${c.textSecondary};font-size:12px;font-weight:500;">Audit &amp; Security</span>
        </div>
        <div style="display:flex;gap:8px;">${actionBtns}</div>
      </div>
      <div style="${designSystem.components.card};display:flex;flex-direction:column;">
        <div style="font-size:14px;font-weight:600;color:${c.textPrimary};margin-bottom:4px;">${opts.module} Preferences</div>
        <div style="font-size:12px;color:${c.textMuted};margin-bottom:12px;">${opts.objective}</div>
        ${toggleRow(`Automated ${opts.module} Routing`, `Automatically route new ${opts.module.toLowerCase()} requests to ${opts.role} reviewers.`, true)}
        ${toggleRow('Real-Time SLA Alerts', 'Send instant notifications when approval thresholds approach SLA limits.', true)}
        ${toggleRow('Strict Validation Enforcement', 'Require mandatory compliance fields before status transitions.', false)}
        <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:16px;">
          <button type="button" style="${designSystem.components.buttonSecondary}">Reset Defaults</button>
          <button type="button" style="${designSystem.components.buttonPrimary}">Save Configuration</button>
        </div>
      </div>
    </div>`;
  }

  if (screenType === 'detail') {
    const steps = ['Created', 'In Review', 'Approved', 'Active'];
    const stepperHtml = steps
      .map(
        (st, i) => `<div style="display:flex;align-items:center;gap:8px;flex:1;">
          <span style="width:24px;height:24px;border-radius:999px;background:${i <= 2 ? c.primary : c.surfaceElevated};border:1px solid ${i <= 2 ? c.primary : c.border};color:${i <= 2 ? '#fff' : c.textMuted};font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${i + 1}</span>
          <span style="font-size:12px;font-weight:${i === 2 ? 700 : 500};color:${i <= 2 ? c.textPrimary : c.textMuted};white-space:nowrap;">${st}</span>
          ${i < steps.length - 1 ? `<span style="flex:1;height:2px;background:${i < 2 ? c.primary : c.border};min-width:16px;"></span>` : ''}
        </div>`
      )
      .join('');

    return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:20px;width:100%;">
      <div style="${designSystem.components.card};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <span style="width:40px;height:40px;border-radius:10px;background:linear-gradient(135deg, ${c.primary}, ${c.secondary});color:#fff;font-weight:700;font-size:15px;display:inline-flex;align-items:center;justify-content:center;">${opts.module.slice(0, 2).toUpperCase()}</span>
          <div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:15px;font-weight:700;color:${c.textPrimary};">${opts.screenName}</span>
              ${statusPill(0, 'high')}
            </div>
            <div style="font-size:12px;color:${c.textMuted};margin-top:2px;">${opts.objective}</div>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">${actionBtns}</div>
      </div>

      <div style="${designSystem.components.card};display:flex;align-items:center;gap:12px;overflow-x:auto;">${stepperHtml}</div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;">
        <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:14px;">
          <div style="font-size:14px;font-weight:600;color:${c.textPrimary};">Key Specifications</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div style="padding:12px;border-radius:8px;background:${c.surfaceElevated};border:1px solid ${c.border};">
              <div style="font-size:11px;color:${c.textMuted};">Module</div>
              <div style="font-size:13px;font-weight:600;color:${c.textPrimary};margin-top:4px;">${opts.module}</div>
            </div>
            <div style="padding:12px;border-radius:8px;background:${c.surfaceElevated};border:1px solid ${c.border};">
              <div style="font-size:11px;color:${c.textMuted};">Assigned Role</div>
              <div style="font-size:13px;font-weight:600;color:${c.textPrimary};margin-top:4px;">${opts.role}</div>
            </div>
            <div style="padding:12px;border-radius:8px;background:${c.surfaceElevated};border:1px solid ${c.border};">
              <div style="font-size:11px;color:${c.textMuted};">SLA Target</div>
              <div style="font-size:13px;font-weight:600;color:${c.success};margin-top:4px;font-variant-numeric:tabular-nums;">99.4% On-Time</div>
            </div>
            <div style="padding:12px;border-radius:8px;background:${c.surfaceElevated};border:1px solid ${c.border};">
              <div style="font-size:11px;color:${c.textMuted};">Portal</div>
              <div style="font-size:13px;font-weight:600;color:${c.textPrimary};margin-top:4px;">${opts.portal}</div>
            </div>
          </div>
        </div>

        <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:12px;">
          <div style="font-size:14px;font-weight:600;color:${c.textPrimary};">Activity Timeline</div>
          ${rowsSource
            .slice(0, 3)
            .map(
              (r, i) => `<div style="display:flex;gap:10px;align-items:flex-start;">
                <span style="width:8px;height:8px;border-radius:999px;background:${i === 0 ? c.success : c.primary};margin-top:5px;flex-shrink:0;"></span>
                <div style="flex:1;">
                  <div style="font-size:12px;font-weight:600;color:${c.textPrimary};">${r.title}</div>
                  <div style="font-size:11px;color:${c.textMuted};">${opts.role} • ${i === 0 ? 'Just now' : `${i * 2}h ago`}</div>
                </div>
              </div>`
            )
            .join('')}
        </div>
      </div>
    </div>`;
  }

  const rowsHtml = rowsSource
    .map(
      (r, idx) => `<tr style="border-top:1px solid ${c.border};">
        <td style="padding:12px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="width:28px;height:28px;border-radius:8px;background:rgba(124,58,237,0.14);border:1px solid rgba(124,58,237,0.28);color:${c.primary};font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">#${idx + 1}</span>
            <span style="font-weight:600;color:${c.textPrimary};">${r.title}</span>
          </div>
        </td>
        <td style="padding:12px;color:${c.textSecondary};">${opts.module}</td>
        <td style="padding:12px;color:${c.textMuted};">${opts.role}</td>
        <td style="padding:12px;">${statusPill(idx, r.priority)}</td>
        <td style="padding:12px;text-align:right;">${actions[0]?.targetScreenName ? `<button type="button" data-screen="${actions[0].targetScreenName.replace(/"/g, '&quot;')}" style="${designSystem.components.buttonSecondary};height:30px;padding:0 12px;font-size:11px;">Open</button>` : `<span style="color:${c.textMuted};font-size:11px;">Ready</span>`}</td>
      </tr>`
    )
    .join('');

  // Website / Public Landing Page Layout (when productType is website or screenType is public)
  if (productType === 'website' || screenType === 'public' || opts.portal === 'Public Website') {
    const primaryTarget = actions[0]?.targetScreenName || '';
    const secondaryTarget = actions[1]?.targetScreenName || '';
    const featureCards = (requirements.length > 0
      ? requirements.slice(0, 3).map((r) => ({ title: r.title, desc: `Priority: ${r.priority} — designed for ${opts.screenName}.` }))
      : [
          { title: 'Fast & Modern Experience', desc: `Built for ${opts.objective || opts.screenName} with clean responsive layouts.` },
          { title: 'Clear Customer Journey', desc: 'Intuitive navigation, clear value propositions, and conversion-focused CTAs.' },
          { title: 'Trusted & Reliable', desc: 'Enterprise-grade performance, accessibility, and seamless user flows.' },
        ]
    )
      .map(
        (f) => `<div style="${designSystem.components.card};padding:20px;display:flex;flex-direction:column;gap:10px;">
          <span style="width:36px;height:36px;border-radius:10px;background:${c.primary}1a;border:1px solid ${c.primary}33;display:inline-flex;align-items:center;justify-content:center;">${iconSvg('<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>', c.primary)}</span>
          <div style="font-size:15px;font-weight:700;color:${c.textPrimary};">${f.title}</div>
          <div style="font-size:13px;color:${c.textSecondary};line-height:1.55;">${f.desc}</div>
        </div>`
      )
      .join('');

    return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:24px;width:100%;">
      <section style="${designSystem.components.card};padding:40px 32px;background:linear-gradient(135deg, ${c.primary}18 0%, ${c.surfaceElevated} 65%, ${c.secondary}14 100%);display:flex;flex-direction:column;gap:16px;align-items:flex-start;">
        <span style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${c.primary};background:${c.primary}18;padding:4px 10px;border-radius:999px;">${opts.module || 'Welcome'}</span>
        <h1 style="margin:0;font-size:32px;font-weight:800;line-height:1.18;color:${c.textPrimary};max-width:720px;">${opts.screenName}</h1>
        <p style="margin:0;font-size:15px;line-height:1.6;color:${c.textSecondary};max-width:640px;">${opts.objective || 'Explore our products, services, and solutions designed to help you move faster.'}</p>
        <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:6px;">
          <button type="button" ${primaryTarget ? `data-screen="${primaryTarget.replace(/"/g, '&quot;')}"` : ''} style="${designSystem.components.buttonPrimary};height:42px;padding:0 20px;font-size:13px;">${actions[0]?.label || 'Get Started'}</button>
          <button type="button" ${secondaryTarget ? `data-screen="${secondaryTarget.replace(/"/g, '&quot;')}"` : ''} style="${designSystem.components.buttonSecondary};height:42px;padding:0 20px;font-size:13px;">${actions[1]?.label || 'Learn More'}</button>
        </div>
      </section>

      <section style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;">
        ${featureCards}
      </section>

      <section style="${designSystem.components.card};padding:24px 28px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;">
        <div>
          <div style="font-size:18px;font-weight:700;color:${c.textPrimary};">Ready to get started?</div>
          <div style="font-size:13px;color:${c.textSecondary};margin-top:4px;">Explore our full offerings or reach out to our team.</div>
        </div>
        <button type="button" ${primaryTarget ? `data-screen="${primaryTarget.replace(/"/g, '&quot;')}"` : ''} style="${designSystem.components.buttonPrimary};height:40px;padding:0 18px;font-size:13px;">${actions[0]?.label || 'Explore Now'}</button>
      </section>
    </div>`;
  }

  if (screenType !== 'dashboard' && screenType !== 'analytics') {
    // Clean List / Management Screen (distinct from Dashboard)
    return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:18px;width:100%;">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;">
        <div style="${designSystem.components.card};padding:14px 18px;display:flex;align-items:center;justify-content:space-between;">
          <div><div style="font-size:11px;color:${c.textMuted};">Total ${opts.module}</div><div style="font-size:20px;font-weight:700;color:${c.textPrimary};font-variant-numeric:tabular-nums;margin-top:2px;">${Math.max(12, rowsSource.length * 8)}</div></div>
          <span style="width:32px;height:32px;border-radius:8px;background:rgba(124,58,237,0.14);display:inline-flex;align-items:center;justify-content:center;">${iconSvg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/>', c.primary)}</span>
        </div>
        <div style="${designSystem.components.card};padding:14px 18px;display:flex;align-items:center;justify-content:space-between;">
          <div><div style="font-size:11px;color:${c.textMuted};">Active Items</div><div style="font-size:20px;font-weight:700;color:${c.success};font-variant-numeric:tabular-nums;margin-top:2px;">${Math.max(6, rowsSource.length * 5)}</div></div>
          <span style="width:32px;height:32px;border-radius:8px;background:rgba(16,185,129,0.14);display:inline-flex;align-items:center;justify-content:center;">${iconSvg('<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>', c.success)}</span>
        </div>
        <div style="${designSystem.components.card};padding:14px 18px;display:flex;align-items:center;justify-content:space-between;">
          <div><div style="font-size:11px;color:${c.textMuted};">Pending Review</div><div style="font-size:20px;font-weight:700;color:${c.warning};font-variant-numeric:tabular-nums;margin-top:2px;">4</div></div>
          <span style="width:32px;height:32px;border-radius:8px;background:rgba(245,158,11,0.14);display:inline-flex;align-items:center;justify-content:center;">${iconSvg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', c.warning)}</span>
        </div>
      </div>

      <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input type="text" placeholder="Search ${opts.module.toLowerCase()}..." style="${designSystem.components.searchBar}" />
            <span style="padding:6px 12px;border-radius:8px;background:rgba(124,58,237,0.14);border:1px solid ${c.primary};color:#fff;font-size:11px;font-weight:600;">All</span>
            <span style="padding:6px 12px;border-radius:8px;background:${c.surfaceElevated};border:1px solid ${c.border};color:${c.textSecondary};font-size:11px;font-weight:500;">Active</span>
            <span style="padding:6px 12px;border-radius:8px;background:${c.surfaceElevated};border:1px solid ${c.border};color:${c.textSecondary};font-size:11px;font-weight:500;">In Review</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">${actionBtns}</div>
        </div>
        <table style="${designSystem.components.table}">
          <thead>
            <tr style="text-align:left;color:${c.textMuted};font-size:11px;background:${c.surfaceElevated};">
              <th style="padding:10px 12px;">Item</th>
              <th style="padding:10px 12px;">Module</th>
              <th style="padding:10px 12px;">Owner</th>
              <th style="padding:10px 12px;">Status</th>
              <th style="padding:10px 12px;text-align:right;">Action</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>`;
  }

  // Flagship Dashboard / Analytics Screen with sparklines, multi-series area chart, donut chart & bar chart
  const kpiCards = [
    { label: `Active ${opts.module}`, val: '128', delta: '+14.2%', spark: '0,22 20,18 40,20 60,12 80,14 100,6 120,4', icon: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>', color: c.primary },
    { label: 'Pending Review', val: '19', delta: '4 urgent', spark: '0,14 20,16 40,12 60,18 80,10 100,14 120,8', icon: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', color: c.warning },
    { label: 'Completed Today', val: '42', delta: '98.4% SLA', spark: '0,24 20,20 40,16 60,15 80,10 100,7 120,3', icon: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>', color: c.success },
    { label: `${opts.role} Actions`, val: String(Math.max(8, requirements.length * 3)), delta: 'Live sync', spark: '0,18 20,14 40,19 60,11 80,9 100,12 120,5', icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>', color: c.secondary },
  ]
    .map(
      (k) => `<div style="${designSystem.components.card};display:flex;flex-direction:column;gap:10px;position:relative;overflow:hidden;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:12px;color:${c.textMuted};font-weight:500;">${k.label}</span>
          <span style="width:32px;height:32px;border-radius:8px;background:${k.color}1f;border:1px solid ${k.color}44;display:inline-flex;align-items:center;justify-content:center;">${iconSvg(k.icon, k.color)}</span>
        </div>
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;">
          <span style="font-size:24px;font-weight:700;color:${c.textPrimary};font-variant-numeric:tabular-nums;">${k.val}</span>
          <span style="font-size:11px;font-weight:600;color:${k.color};background:${k.color}18;padding:2px 8px;border-radius:999px;">${k.delta}</span>
        </div>
        <svg viewBox="0 0 120 28" style="width:100%;height:26px;overflow:visible;">
          <polyline fill="none" stroke="${k.color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${k.spark}" />
        </svg>
      </div>`
    )
    .join('');

  return `<div data-screen-root="true" style="display:flex;flex-direction:column;gap:20px;width:100%;">
    <div style="${designSystem.components.card};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;background:linear-gradient(135deg, ${c.surface} 0%, ${c.surfaceElevated} 100%);">
      <div>
        <div style="font-size:14px;font-weight:600;color:${c.textPrimary};">${opts.module} Overview</div>
        <div style="font-size:12px;color:${c.textMuted};margin-top:2px;">${opts.objective}</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
        <span style="padding:7px 12px;border-radius:8px;background:${c.background};border:1px solid ${c.border};font-size:11px;color:${c.textSecondary};font-weight:500;">Last 30 Days</span>
        ${actionBtns}
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:16px;">${kpiCards}</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;">
      <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div style="font-size:14px;font-weight:600;color:${c.textPrimary};">${opts.module} Performance Trend</div>
            <div style="font-size:11px;color:${c.textMuted};">Weekly throughput &amp; completion velocity</div>
          </div>
          <span style="padding:3px 10px;border-radius:999px;background:rgba(16,185,129,0.14);color:${c.success};font-size:11px;font-weight:600;">+18.4%</span>
        </div>
        <svg viewBox="0 0 460 155" style="width:100%;height:150px;overflow:visible;">
          <defs>
            <linearGradient id="popoiAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${c.primary}" stop-opacity="0.38" />
              <stop offset="100%" stop-color="${c.primary}" stop-opacity="0.0" />
            </linearGradient>
          </defs>
          <line x1="28" y1="25" x2="450" y2="25" stroke="${c.border}" stroke-dasharray="3 3" />
          <line x1="28" y1="65" x2="450" y2="65" stroke="${c.border}" stroke-dasharray="3 3" />
          <line x1="28" y1="105" x2="450" y2="105" stroke="${c.border}" stroke-dasharray="3 3" />
          <text x="0" y="29" fill="${c.textMuted}" font-size="10">100</text>
          <text x="6" y="69" fill="${c.textMuted}" font-size="10">60</text>
          <text x="6" y="109" fill="${c.textMuted}" font-size="10">20</text>
          <polygon points="28,125 28,92 98,74 168,82 238,48 308,58 378,28 450,18 450,125" fill="url(#popoiAreaGrad)" />
          <polyline fill="none" stroke="${c.secondary}" stroke-width="1.75" stroke-dasharray="4 4" points="28,104 98,94 168,96 238,76 308,72 378,56 450,48" />
          <polyline fill="none" stroke="${c.primary}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="28,92 98,74 168,82 238,48 308,58 378,28 450,18" />
          <circle cx="238" cy="48" r="3.5" fill="${c.primary}" />
          <circle cx="378" cy="28" r="3.5" fill="${c.primary}" />
          <circle cx="450" cy="18" r="4" fill="${c.secondary}" />
          <text x="28" y="146" fill="${c.textMuted}" font-size="10">Mon</text>
          <text x="98" y="146" fill="${c.textMuted}" font-size="10">Tue</text>
          <text x="168" y="146" fill="${c.textMuted}" font-size="10">Wed</text>
          <text x="238" y="146" fill="${c.textMuted}" font-size="10">Thu</text>
          <text x="308" y="146" fill="${c.textMuted}" font-size="10">Fri</text>
          <text x="378" y="146" fill="${c.textMuted}" font-size="10">Sat</text>
          <text x="432" y="146" fill="${c.textMuted}" font-size="10">Sun</text>
        </svg>
      </div>
      <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:12px;">
        <div style="font-size:14px;font-weight:600;color:${c.textPrimary};">Status Distribution</div>
        <div style="display:flex;align-items:center;gap:20px;flex:1;">
          <svg viewBox="0 0 110 110" style="width:104px;height:104px;transform:rotate(-90deg);flex-shrink:0;">
            <circle cx="55" cy="55" r="40" fill="none" stroke="${c.surfaceElevated}" stroke-width="14" />
            <circle cx="55" cy="55" r="40" fill="none" stroke="${c.primary}" stroke-width="14" stroke-dasharray="145 251" />
            <circle cx="55" cy="55" r="40" fill="none" stroke="${c.secondary}" stroke-width="14" stroke-dasharray="68 251" stroke-dashoffset="-145" />
            <circle cx="55" cy="55" r="40" fill="none" stroke="${c.success}" stroke-width="14" stroke-dasharray="38 251" stroke-dashoffset="-213" />
          </svg>
          <div style="display:flex;flex-direction:column;gap:10px;font-size:12px;flex:1;">
            <div style="display:flex;justify-content:space-between;align-items:center;"><span style="display:flex;align-items:center;gap:6px;color:${c.textSecondary};"><span style="width:8px;height:8px;border-radius:999px;background:${c.primary};"></span>Completed</span><span style="color:${c.textPrimary};font-weight:700;font-variant-numeric:tabular-nums;">58%</span></div>
            <div style="display:flex;justify-content:space-between;align-items:center;"><span style="display:flex;align-items:center;gap:6px;color:${c.textSecondary};"><span style="width:8px;height:8px;border-radius:999px;background:${c.secondary};"></span>In Progress</span><span style="color:${c.textPrimary};font-weight:700;font-variant-numeric:tabular-nums;">27%</span></div>
            <div style="display:flex;justify-content:space-between;align-items:center;"><span style="display:flex;align-items:center;gap:6px;color:${c.textSecondary};"><span style="width:8px;height:8px;border-radius:999px;background:${c.success};"></span>Pending</span><span style="color:${c.textPrimary};font-weight:700;font-variant-numeric:tabular-nums;">15%</span></div>
          </div>
        </div>
      </div>
    </div>
    <div style="${designSystem.components.card};display:flex;flex-direction:column;gap:14px;">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;color:${c.textPrimary};">
          ${iconSvg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/>', c.primary)}
          <span>Recent ${opts.module} Activity</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="text" placeholder="Search ${opts.module.toLowerCase()}..." style="${designSystem.components.searchBar}" />
        </div>
      </div>
      <table style="${designSystem.components.table}">
        <thead>
          <tr style="text-align:left;color:${c.textMuted};font-size:11px;background:${c.surfaceElevated};">
            <th style="padding:10px 12px;">Item</th>
            <th style="padding:10px 12px;">Module</th>
            <th style="padding:10px 12px;">Owner</th>
            <th style="padding:10px 12px;">Status</th>
            <th style="padding:10px 12px;text-align:right;">Action</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  </div>`;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await req.json();
    const stage = String(body.stage || 'analyze');
    const selectedModel = String(body.selectedModel || 'Gemini 3 Flash Preview');
    const selectedProvider = body.selectedProvider ? String(body.selectedProvider) : undefined;
    const apiKey = body.providerApiKey ? String(body.providerApiKey) : undefined;
    const credentialRef = body.credentialRef ? String(body.credentialRef) : undefined;
    const accessMode: AccessMode = apiKey || credentialRef ? 'byok' : 'managed';
    const resolved = resolveProviderAndModelId(selectedModel, selectedProvider, body.selectedModelId);
    const aiJsonCaller = createGatewayJsonCaller({
      userId: auth.userId,
      providerId: resolved.provider,
      modelId: resolved.modelId,
      accessMode,
      apiKey,
      credentialRef,
    });

    if (stage === 'analyze') {
      const fileName = String(body.fileName || 'PRD.txt');
      const format = (body.format || 'txt') as 'pdf' | 'docx' | 'txt' | 'md' | 'json';
      const pages = Array.isArray(body.pages) ? body.pages : undefined;
      const rawText =
        String(body.rawText || '').trim() ||
        (pages ? pages.map((p: { text?: string }) => p.text || '').join('\n') : '');

      if (!rawText.trim()) {
        return NextResponse.json({ error: 'PRD document text is empty.' }, { status: 400 });
      }

      // Fast, deterministic hierarchical parsing & extraction across all pages
      // (avoids 30-50 sequential LLM timeouts on 24-page PRDs)
      const docIntel = await runDocumentIntelligence({ fileName, format, rawText, pages });
      return NextResponse.json({ stage: 'analyze', docIntel });
    }

    if (stage === 'plan') {
      const docIntel = body.docIntel as DocumentIntelligenceOutput;
      if (!docIntel?.requirements) {
        return NextResponse.json({ error: 'docIntel is required for planning stage.' }, { status: 400 });
      }

      const usePerplexityResearch = body.usePerplexityResearch !== false;
      const openRouterApiKey = body.openRouterApiKey ? String(body.openRouterApiKey) : (selectedProvider === 'OpenRouter' ? apiKey : undefined);
      let researchBrief: string | null = null;
      if (usePerplexityResearch) {
        const reqSummary = docIntel.requirements
          .slice(0, 30)
          .map((r) => `- ${r.title}: ${r.description}`)
          .join('\n');
        const sectionSummary = docIntel.sections
          .slice(0, 8)
          .map((s) => `${s.heading}\n${s.content}`)
          .join('\n\n');
        researchBrief = await runPerplexityResearch({
          source: 'prd',
          title: docIntel.fileName,
          content: `${reqSummary}\n\n${sectionSummary.slice(0, 3000)}`,
          apiKey: openRouterApiKey,
          userId: auth.userId,
          fallbackProviderId: resolved.provider,
          fallbackModelId: resolved.modelId,
          fallbackApiKey: apiKey,
        });
      }

      const enrichedDocIntel: DocumentIntelligenceOutput = researchBrief
        ? {
            ...docIntel,
            sections: [
              {
                id: 'perplexity-research',
                heading: 'Perplexity Research Brief',
                level: 1,
                parentSectionId: null,
                tables: [],
                lists: [],
                labels: {},
                content: researchBrief,
              },
              ...docIntel.sections,
            ],
          }
        : docIntel;

      const understanding = await runStageAProductUnderstanding(enrichedDocIntel, aiJsonCaller);
      const productType = detectProductType(enrichedDocIntel, understanding);
      const themeMode: 'dark' | 'light' =
        body.theme === 'light' || body.theme === 'dark'
          ? body.theme
          : productType === 'ecommerce' || productType === 'website'
            ? 'light'
            : 'dark';
      const ia = await runStageBInformationArchitecture(understanding, enrichedDocIntel, aiJsonCaller);
      const flows = await runStageCUserFlows(ia, enrichedDocIntel, aiJsonCaller);
      const inventory = runStageDScreenInventory(ia, enrichedDocIntel);
      const specs = runStageEScreenSpecifications(inventory, ia, flows, enrichedDocIntel);
      const designSystem = generateSharedDesignSystem(understanding, ia, themeMode);

      return NextResponse.json({
        stage: 'plan',
        researchBrief,
        understanding,
        ia,
        flows,
        inventory,
        specs,
        designSystem,
      });
    }

    if (stage === 'generate') {
      const {
        docIntel,
        understanding,
        ia,
        flows,
        inventory,
        specs,
        designSystem,
        techStack = 'Next.js',
        targetPlatform = 'web',
      } = body as {
        docIntel: DocumentIntelligenceOutput;
        understanding: ProductUnderstanding;
        ia: InformationArchitecture;
        flows: UserFlowsOutput;
        inventory: ScreenInventoryOutput;
        specs: ScreenSpecification[];
        designSystem: DesignSystem;
        techStack?: string;
        targetPlatform?: 'web' | 'mobile' | 'all';
      };

      const productType = detectProductType(docIntel, understanding);
      const specById = new Map(specs.map((s) => [s.screenId, s]));
      const totalScreens = inventory.screens.length;
      const batchSize = 4;
      const generatedScreens: any[] = [];
      const qaResults: DesignQAResult[] = [];
      const traceMap: Record<string, string[]> = {};

      for (let start = 0; start < totalScreens; start += batchSize) {
        const batch = inventory.screens.slice(start, start + batchSize);
        const batchOut = await Promise.all(
          batch.map(async (item) => {
            const spec = specById.get(item.screenId) || specs[0];
            const ctx = assembleScreenContext({
              screen: item,
              understanding,
              requirements: docIntel.requirements,
              ia,
              flows,
              spec,
              designSystem,
            });
            traceMap[item.screenId] = ctx.suppliedRequirementIds;

            let innerHtml = '';
            let isFallback = false;

            try {
              const resp = await executeModelRequest({
                  userId: auth.userId,
                  providerId: resolved.provider,
                  modelId: resolved.modelId,
                  accessMode,
                  apiKey,
                  credentialRef,
                  taskType: 'ui-generation',
                  messages: [
                    {
                      role: 'system',
                      content: UI_SCREEN_SYSTEM_PROMPT,
                    },
                    {
                      role: 'user',
                      content: JSON.stringify({
                        productType,
                        screenId: item.screenId,
                        screenName: item.screenName,
                        screenType: item.screenType,
                        objective: spec.screenObjective,
                        portal: item.portal,
                        role: item.userRole,
                        layout: spec.mainContentLayout,
                        sections: spec.contentSections,
                        actions: spec.buttonsAndActions,
                        navigationDestinations: spec.navigationDestinations,
                        requirements: ctx.relevantRequirements.map((r) => ({
                          id: r.id,
                          title: r.title,
                          rules: r.businessRules,
                        })),
                        tokens: designSystem.tokens.colors,
                        themeMode: designSystem.themeMode,
                        paletteSpecification: designSystem.paletteDescription || '',
                      }),
                    },
                  ],
                  maxOutputTokens: 8192,
                });
                if (resp.truncated) {
                  console.warn(`[prd-pipeline] Truncated HTML (finishReason=${resp.finishReason}) for "${item.screenName}"`);
                }
                const cleaned = resp.text
                  .replace(/<think>[\s\S]*?<\/think>/gi, '')
                  .replace(/<think>[\s\S]*/gi, '')
                  .replace(/^```(?:html)?\s*/i, '')
                  .replace(/```\s*$/i, '')
                  .trim();
                const firstDiv = cleaned.search(/<div\b/i);
                const lastDiv = cleaned.toLowerCase().lastIndexOf('</div>');
                const normalized =
                  firstDiv >= 0 && lastDiv > firstDiv
                    ? cleaned.slice(firstDiv, lastDiv + 6)
                    : cleaned;
                const openDivs = (normalized.match(/<div\b/gi) || []).length;
                const closeDivs = (normalized.match(/<\/div>/gi) || []).length;
                if (!resp.truncated && normalized.startsWith('<div') && normalized.length >= 250 && openDivs === closeDivs) {
                  innerHtml = normalized;
                }
            } catch {
              // Explicit fallback flagged below
            }

            if (!innerHtml) {
              isFallback = true;
              innerHtml = buildDeterministicScreenInnerHtml({
                screenName: item.screenName,
                screenType: item.screenType,
                productType,
                objective: spec.screenObjective,
                portal: item.portal,
                module: item.module,
                role: item.userRole,
                requirements: ctx.relevantRequirements,
                actions: spec.buttonsAndActions,
                designSystem,
              });
            }

            innerHtml = await enrichHtmlWithGeneratedImages(innerHtml, {
              apiKey:
                (body.googleApiKey ? String(body.googleApiKey) : '') ||
                (resolved.provider === 'Google AI Studio' ? apiKey : undefined),
              modelId: body.imageModelId ? String(body.imageModelId) : undefined,
              userId: auth.userId,
              maxImages: 3,
            });

            const fullHtml = wrapInSharedPortalShell({
              designSystem,
              portalLayout: ctx.portalLayout,
              screenName: item.screenName,
              breadcrumb: spec.breadcrumbHierarchy,
              innerHtml,
              productName: understanding.productName,
            });

            const qa = runDesignQACorrection({
              screen: item,
              html: fullHtml,
              ia,
              isFallback,
            });

            return {
              screen: {
                id: item.screenId,
                name: item.screenName,
                tech: techStack,
                description: spec.screenObjective,
                x: 0,
                y: 0,
                viewportWidth: targetPlatform === 'mobile' ? 390 : 1440,
                viewportHeight:
                  targetPlatform === 'mobile'
                    ? 844
                    : productType === 'website' || productType === 'ecommerce'
                      ? item.screenType === 'public' || item.portal === 'Public Website' && /home|landing/i.test(item.screenName)
                        ? 1800
                        : 1400
                      : 1080,
                connectsTo: spec.navigationDestinations
                  .map((d) => d.screenId)
                  .filter((id) => id !== item.screenId),
                color: '#7c3aed',
                html: qa.correctedHtml || fullHtml,
                notes: `${item.route} | Role:${item.userRole} | Reqs:${ctx.suppliedRequirementIds.join(',')}`,
                generationStatus: qa.status,
                createdAt: new Date().toISOString(),
              },
              qa,
            };
          })
        );

        for (const r of batchOut) {
          generatedScreens.push(r.screen);
          qaResults.push(r.qa);
        }
      }

      const connections = generatedScreens.flatMap((sc) =>
        (sc.connectsTo || []).map((target: string, idx: number) => ({
          id: `c-${sc.id}-${target}-${idx}`,
          source: sc.id,
          target,
        }))
      );

      return NextResponse.json({
        stage: 'generate',
        projectName: understanding.productName,
        description: understanding.purpose,
        screens: generatedScreens,
        connections,
        qaResults,
        traceMap,
      });
    }

    if (stage === 'regenerate_affected') {
      const {
        changedRequirementIds = [],
        inventory,
        specs,
        flows,
      } = body as {
        changedRequirementIds: string[];
        inventory: ScreenInventoryOutput;
        specs: ScreenSpecification[];
        flows: UserFlowsOutput;
      };
      const impact = findAffectedScreensByRequirementChange({
        changedRequirementIds,
        inventory: inventory.screens,
        specs,
        flows,
      });
      return NextResponse.json({
        stage: 'regenerate_affected',
        ...impact,
      });
    }

    return NextResponse.json({ error: `Unknown stage "${stage}".` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'PRD pipeline failed.' },
      { status: 500 }
    );
  }
}
