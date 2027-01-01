import { type DocumentIntelligenceOutput } from '../document-intelligence/schema';
import {
  InformationArchitectureSchema,
  ProductClassificationSchema,
  ProductUnderstandingSchema,
  ScreenInventoryOutputSchema,
  ScreenSpecificationSchema,
  UserFlowsOutputSchema,
  type ClassifiedExperienceType,
  type ClassifiedProductType,
  type IAScreenNodeSchema,
  type InformationArchitecture,
  type ProductClassification,
  type ProductUnderstanding,
  type ScreenInventoryItem,
  type ScreenInventoryOutput,
  type ScreenSpecification,
  type UserFlowsOutput,
} from './schemas';
import { z } from 'zod';

export type PlanningJsonCaller = <T>(
  stageName: string,
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>
) => Promise<T | null>;

export type ProductType = 'ecommerce' | 'website' | 'saas';

export type ExperienceType =
  | 'public'
  | 'authentication'
  | 'customer_portal'
  | 'admin'
  | 'workspace';

function getProductText(
  docIntel: DocumentIntelligenceOutput,
  understanding?: ProductUnderstanding
): string {
  return [
    docIntel.fileName,
    understanding?.productName || '',
    understanding?.purpose || '',
    understanding?.businessModel || '',
    ...(understanding?.functionalScope || []),
    ...(understanding?.userRoles || []).map(
      (r) => `${r.role} ${r.description} ${r.portalName}`
    ),
    ...docIntel.modules,
    ...docIntel.requirements.map(
      (r) => `${r.title} ${r.description} ${r.businessModule} ${r.userRole}`
    ),
  ]
    .join(' ')
    .toLowerCase();
}

export function classifyProductFromText(rawText: string): ProductClassification {
  const text = rawText.toLowerCase();
  const count = (patterns: RegExp[]) =>
    patterns.reduce((n, p) => n + (p.test(text) ? 1 : 0), 0);

  const ecommerceScore = count([
    /\be-?commerce\b/,
    /\bonline store\b/,
    /\bonline shopping\b/,
    /\bstorefront\b/,
    /\bshopping cart\b/,
    /\badd to cart\b/,
    /\bcheckout\b/,
    /\bproduct catalog(?:ue)?\b/,
    /\bwishlist\b/,
    /\bsku\b/,
    /\border tracking\b/,
  ]);
  const marketplaceScore = count([
    /\bmarketplace\b/,
    /\bmulti-?vendor\b/,
    /\bbuyer\b.*\bsupplier\b/,
    /\bseller\b.*\bbuyer\b/,
    /\brfq\b/,
  ]);
  const adminScore = count([
    /\badmin dashboard\b/,
    /\badmin panel\b/,
    /\bback.?office\b/,
    /\binternal tool\b/,
    /\boperations portal\b/,
    /\bmoderation\b/,
    /\buser management\b/,
  ]);
  const websiteScore = count([
    /\bwebsite\b/,
    /\bweb site\b/,
    /\bmarketing site\b/,
    /\bcorporate site\b/,
    /\bcompany site\b/,
    /\blanding page\b/,
    /\bportfolio\b/,
    /\bblog\b/,
    /\babout us\b/,
    /\bcontact us\b/,
    /\bagency\b/,
    /\bbrochure\b/,
  ]);
  const saasScore = count([
    /\bsaas\b/,
    /\bsoftware as a service\b/,
    /\bworkspace\b/,
    /\bworkflow management\b/,
    /\bcrm\b/,
    /\berp\b/,
    /\bproject management\b/,
    /\banalytics platform\b/,
    /\bsubscription\b/,
  ]);
  const portalScore = count([
    /\bcustomer portal\b/,
    /\bclient portal\b/,
    /\bpatient portal\b/,
    /\bstudent portal\b/,
    /\bappointment\b/,
    /\bbooking\b/,
  ]);
  const mobileScore = count([
    /\bmobile app\b/,
    /\bios app\b/,
    /\bandroid app\b/,
    /\breact native\b/,
    /\bflutter\b/,
  ]);
  const enterpriseScore = count([
    /\benterprise\b/,
    /\bmulti-?tenant\b/,
    /\brbac\b/,
    /\baudit log\b/,
    /\bcompliance\b/,
  ]);

  let productType: ClassifiedProductType = 'custom';
  if (marketplaceScore >= 2) productType = 'marketplace';
  else if (ecommerceScore >= 2 && ecommerceScore >= websiteScore) productType = 'ecommerce';
  else if (mobileScore >= 1 && saasScore === 0 && websiteScore === 0) productType = 'mobile_application';
  else if (adminScore >= 1 && websiteScore === 0 && ecommerceScore === 0) productType = 'admin_dashboard';
  else if (portalScore >= 2 && adminScore === 0) productType = 'customer_portal';
  else if (websiteScore > saasScore && websiteScore > 0 && adminScore === 0) productType = 'public_website';
  else if (enterpriseScore >= 2) productType = 'enterprise_application';
  else if (saasScore > 0) productType = 'saas_application';
  else if (/\b(build|create|design|develop)\b.{0,40}\b(website|web site|webpage|web page|landing)\b/.test(text)) {
    productType = 'public_website';
  } else if (/\b(dashboard|analytics|crm|erp|admin)\b/.test(text)) {
    productType = 'saas_application';
  }

  const requiresAuth =
    productType !== 'public_website' &&
    (productType !== 'custom' || /\b(login|sign in|account|auth|dashboard|portal|booking)\b/.test(text));

  const requiresDashboard =
    ['saas_application', 'admin_dashboard', 'enterprise_application'].includes(productType) ||
    /\b(dashboard|kpi|analytics overview|operations overview)\b/.test(text);

  let experienceType: ClassifiedExperienceType = 'public';
  if (productType === 'public_website') {
    experienceType = /\b(login|portal|booking|account)\b/.test(text) ? 'hybrid' : 'public';
  } else if (productType === 'admin_dashboard') {
    experienceType = 'internal';
  } else if (['ecommerce', 'marketplace', 'customer_portal'].includes(productType)) {
    experienceType = 'hybrid';
  } else if (['saas_application', 'enterprise_application', 'mobile_application'].includes(productType)) {
    experienceType = 'authenticated';
  } else {
    experienceType = requiresAuth ? 'authenticated' : 'public';
  }

  const requiresSidebar =
    experienceType === 'internal' ||
    (experienceType === 'authenticated' && productType !== 'mobile_application') ||
    (productType === 'enterprise_application');

  return ProductClassificationSchema.parse({
    productType,
    experienceType,
    requiresDashboard,
    requiresAuth,
    requiresSidebar,
  });
}

export function detectProductType(
  docIntel: DocumentIntelligenceOutput,
  understanding?: ProductUnderstanding
): ProductType {
  const classified = classifyProductFromText(getProductText(docIntel, understanding));
  if (classified.productType === 'ecommerce' || classified.productType === 'marketplace') {
    return 'ecommerce';
  }
  if (classified.productType === 'public_website') {
    return 'website';
  }
  return 'saas';
}

function slugify(input: string): string {
  return (
    '/' +
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  );
}

function inferScreenType(
  name: string,
  module = '',
  route = '',
  purpose = ''
): ScreenInventoryItem['screenType'] {
  const n = `${name} ${module} ${route} ${purpose}`.toLowerCase();

  if (/\b(login|sign in|sign up|register|authentication|verify|forgot password|reset password)\b/.test(n)) {
    return 'auth';
  }

  if (/\b(dashboard|overview|home dashboard)\b/.test(n)) {
    return 'dashboard';
  }

  if (/\b(checkout|cart|payment|billing summary)\b/.test(n)) {
    return 'checkout';
  }

  if (/\b(profile|account details|my account)\b/.test(n)) {
    return 'profile';
  }

  if (/\b(landing|homepage|home page|public home|storefront)\b/.test(n)) {
    return 'landing';
  }

  if (/\b(about|contact|services|service page|blog|news|faq|help|documentation|careers|team|pricing|plans|features|solutions)\b/.test(n)) {
    return 'marketing';
  }

  if (/\b(create|new |edit|submit|application form|registration form|request form|booking|appointment|schedule|confirm)\b/.test(n)) {
    return 'form';
  }

  if (/\b(detail|details|view|invoice|tracking|track order|product detail|order detail|confirmation)\b/.test(n)) {
    return 'detail';
  }

  if (/\b(setting|configuration|preference|account security)\b/.test(n)) {
    return 'settings';
  }

  if (/\b(report|analytics|metric|performance|insights)\b/.test(n)) {
    return 'reports';
  }

  if (/\b(product catalog|catalogue|shop|wishlist|products|listing|directory|browse)\b/.test(n)) {
    return 'listing';
  }

  return 'custom';
}

export async function runStageAProductUnderstanding(
  docIntel: DocumentIntelligenceOutput,
  aiCaller?: PlanningJsonCaller
): Promise<ProductUnderstanding> {
  if (aiCaller) {
    const reqSummary = docIntel.requirements
      .slice(0, 45)
      .map((r) => `[${r.id}] (${r.userRole} / ${r.businessModule}) ${r.title}: ${r.description}`)
      .join('\n');
    const aiResult = await aiCaller(
      'product-understanding',
      'You are a Principal Product Architect. Extract structured product understanding JSON matching the schema.',
      `Document: ${docIntel.fileName} (${docIntel.totalPages} pages)\nRoles detected: ${docIntel.roles.join(', ')}\nModules detected: ${docIntel.modules.join(', ')}\nRequirements:\n${reqSummary}`,
      ProductUnderstandingSchema
    );
    if (aiResult) return aiResult;
  }

  const roles = docIntel.roles.length > 0 ? docIntel.roles : ['Visitor'];
  const classified = classifyProductFromText(getProductText(docIntel));
  const nonFunc = docIntel.requirements
    .filter((r) => r.type === 'non_functional' || r.type === 'security')
    .map((r) => r.title);
  const integrations = docIntel.requirements
    .filter((r) => r.type === 'integration')
    .map((r) => r.title);

  const inferredBusinessModel =
    classified.productType === 'marketplace'
      ? 'Multi-sided Marketplace'
      : classified.productType === 'ecommerce'
        ? 'E-Commerce Storefront'
        : classified.productType === 'public_website'
          ? 'Public Website'
          : classified.productType === 'customer_portal'
            ? 'Customer Service & Booking Portal'
            : classified.productType === 'admin_dashboard'
              ? 'Internal Operations Platform'
              : classified.productType === 'saas_application'
                ? 'SaaS Platform'
                : 'Custom Web Application';

  return ProductUnderstandingSchema.parse({
    productName:
      docIntel.fileName
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\b(enterprise\s+prd|prd|product\s+requirements?\s+document|specification|v\d+)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim() || 'Popoi App',
    purpose: docIntel.outline[0]?.heading
      ? `Platform derived from ${docIntel.fileName} covering ${docIntel.modules.slice(0, 5).join(', ')}.`
      : 'Application generated from product requirements.',
    businessModel: inferredBusinessModel,
    targetUsers: roles,
    userRoles: roles.map((r) => ({
      role: r,
      description: `${r} workflows and interactions`,
      portalName:
        r === 'Public' || r === 'Visitor' || classified.experienceType === 'public'
          ? 'Public Website'
          : `${r} Portal`,
    })),
    businessObjectives: docIntel.requirements.slice(0, 6).map((r) => r.title),
    functionalScope: docIntel.modules,
    nonFunctionalRequirements: nonFunc.length > 0 ? nonFunc : ['Role-based access control', 'Responsive desktop and mobile layout'],
    constraints: ['Consistent shared design system across all portals'],
    externalIntegrations: integrations,
  });
}

export async function runStageBInformationArchitecture(
  understanding: ProductUnderstanding,
  docIntel: DocumentIntelligenceOutput,
  aiCaller?: PlanningJsonCaller
): Promise<InformationArchitecture> {
  const productType = detectProductType(docIntel, understanding);

  // Filter out non-UI PRD documentation headings & consolidate into meaningful portal modules
  const isNonUiDocSection = (name: string) =>
    /^(?:fr|req|nfr|us|epic)[-\s]?\d+\b/i.test(name.trim()) ||
    /\b(introduction|overview|assumption|dependenc|glossary|appendix|non[-\s]?functional|functional\s*requirement|constraint|objective|goal|success\s*metric|proposed\s*metric|open\s*question|information\s*architecture|navigation\s*requirement|user\s*persona|persona|wireframe|roadmap|milestone|timeline|risk|reference|scope|revision|table\s*of\s*contents|stakeholder|background|executive\s*summary|product\s*requirement|at\s*a\s*glance|vision|mission|problem\s*statement|proposed\s*solution|document\s*control|version\s*history|january|february|march|april|may|june|july|august|september|october|november|december|202\d)\b/i.test(
      name
    );

  if (aiCaller) {
    const reqSummary = docIntel.requirements
      .map((r) => `${r.id} | Role:${r.userRole} | Module:${r.businessModule} | ${r.title}`)
      .join('\n');
    const aiResult = await aiCaller(
      'information-architecture',
      `You are an Information Architect. Detected product type: ${productType.toUpperCase()}.
- If ECOMMERCE: put customer shopping screens (Home, Shop/Catalog, Product Details, Cart, Checkout, Wishlist, Track Order) inside the "Public Website" storefront portal (layoutType: "public"), NOT inside a "User Dashboard" or "Buyer Dashboard". Only create an Admin/Seller portal if the PRD explicitly requires backend management.
- If WEBSITE: create a public-facing website experience with pages justified by the PRD (for example Home, About, Services, Pricing, Contact, Blog). Do NOT create a generic User/Customer/Visitor Dashboard or an application sidebar. Create authenticated/admin portals only when the PRD explicitly describes logged-in workflows, permissions or back-office operations.
- If SAAS: create role-specific application workspaces. A dashboard is appropriate only when the role or requirements call for an overview/operations landing page; do not add one automatically for every role.
- Never convert PRD document headings (Product Requirements Document, Goals, Assumptions, Open Questions, Information Architecture, Proposed Metrics, User Personas, Navigation Requirements, Vision, Glossary) into screens.
- Build role-specific portals, modules, routes, and parent-child screen hierarchy.`,
      `Product: ${understanding.productName}\nRoles: ${understanding.userRoles.map((u) => `${u.role} (${u.portalName})`).join(', ')}\nRequirements:\n${reqSummary}`,
      InformationArchitectureSchema
    );
    if (aiResult) {
      const validScreens = aiResult.screens.filter((s) => {
        if (isNonUiDocSection(s.name) || isNonUiDocSection(s.module)) return false;
        // Public websites should not inherit a generic customer/user dashboard
        // unless the PRD defines an authenticated workspace for that role.
        if (
          productType === 'website' &&
          /^(user|customer|visitor|guest|consumer)\s+dashboard$/i.test(s.name.trim())
        ) {
          const role = s.allowedRoles[0] || '';
          const roleHasWorkspace = docIntel.requirements.some((r) =>
            r.userRole.toLowerCase() === role.toLowerCase() &&
            /\b(account|profile|order|booking|subscription|workspace|project|invoice|payment|saved|wishlist|notification|manage)\b/i.test(
              `${r.businessModule} ${r.title} ${r.description}`
            )
          );
          if (!roleHasWorkspace) return false;
        }
        return true;
      });
      if (validScreens.length >= 3) {
        const screensOut = [...validScreens];
        const portalsOut = aiResult.portals.map((p) => ({
          ...p,
          modules: p.modules.map((m) => ({ ...m, screenIds: [...m.screenIds] })),
        }));

        // Ensure ecommerce Public Website always has multi-page storefront navigation (Home -> Shop -> Product Details -> Cart -> Checkout)
        if (productType === 'ecommerce') {
          let publicPortal = portalsOut.find((p) => p.layoutType === 'public' || p.portalName === 'Public Website');
          if (!publicPortal) {
            publicPortal = {
              portalId: 'portal-public',
              portalName: 'Public Website',
              userRole: 'Public',
              layoutType: 'public',
              baseRoute: '/',
              modules: [{ moduleName: 'Storefront', submodules: [], screenIds: [] }],
            };
            portalsOut.unshift(publicPortal);
          }
          const publicScreens = screensOut.filter((s) => s.portal === publicPortal!.portalName);
          const homeScreen = publicScreens[0];
          const homeId = homeScreen?.screenId || null;
          const requiredStorefrontPages = [
            { match: /shop|catalog|categor/i, name: 'Shop & Categories', route: '/shop', module: 'Storefront' },
            { match: /product\s*detail|item\s*detail/i, name: 'Product Details', route: '/product', module: 'Storefront' },
            { match: /cart|bag/i, name: 'Shopping Cart', route: '/cart', module: 'Cart & Checkout' },
            { match: /checkout|payment/i, name: 'Checkout', route: '/checkout', module: 'Cart & Checkout' },
          ];
          let nextSeq = screensOut.length + 10;
          for (const page of requiredStorefrontPages) {
            if (!publicScreens.some((s) => page.match.test(s.name))) {
              const newId = `s_store_${nextSeq++}`;
              screensOut.push({
                screenId: newId,
                name: page.name,
                route: page.route,
                parentScreenId: homeId,
                module: page.module,
                portal: publicPortal.portalName,
                allowedRoles: ['Public'],
                showInSidebar: false,
                requirementIds: [],
              });
              if (publicPortal.modules.length === 0) {
                publicPortal.modules.push({ moduleName: 'Storefront', submodules: [], screenIds: [] });
              }
              publicPortal.modules[0].screenIds.push(newId);
            }
          }
        }

        const validIds = new Set(screensOut.map((s) => s.screenId));
        return {
          ...aiResult,
          screens: screensOut,
          portals: portalsOut
            .map((p) => ({
              ...p,
              modules: p.modules
                .map((m) => ({
                  ...m,
                  screenIds: m.screenIds.filter((id) => validIds.has(id)),
                }))
                .filter((m) => m.screenIds.length > 0),
            }))
            .filter((p) => p.modules.length > 0),
        };
      }
    }
  }

  // Deterministic role-segregated IA builder ensuring every module & requirement is mapped cleanly
  const screens: z.infer<typeof IAScreenNodeSchema>[] = [];
  const portals: InformationArchitecture['portals'] = [];
  let seq = 1;
  const nextId = () => `s${seq++}`;

  // Public & Auth entry portal
  const homeId = nextId();
  const loginId = nextId();
  const isConsumerEcommerce = productType === 'ecommerce';

  const publicScreenIds: string[] = [homeId, loginId];
  screens.push(
    {
      screenId: homeId,
      name: isConsumerEcommerce ? 'Home' : `${understanding.productName} Home`,
      route: '/',
      parentScreenId: null,
      module: 'Public Landing',
      portal: 'Public Website',
      allowedRoles: ['Public', ...understanding.userRoles.map((u) => u.role)],
      showInSidebar: false,
      requirementIds: docIntel.requirements
        .filter((r) => /\b(home|landing|hero|overview)\b/i.test(`${r.businessModule} ${r.title}`))
        .map((r) => r.id),
    },
    {
      screenId: loginId,
      name: 'Sign In & Account',
      route: '/login',
      parentScreenId: homeId,
      module: 'Authentication',
      portal: 'Authentication',
      allowedRoles: ['Public', ...understanding.userRoles.map((u) => u.role)],
      showInSidebar: false,
      requirementIds: docIntel.requirements
        .filter((r) => r.type === 'security')
        .map((r) => r.id),
    }
  );

  if (isConsumerEcommerce) {
    const shopId = nextId();
    const detailId = nextId();
    const cartId = nextId();
    const checkoutId = nextId();
    const wishlistId = nextId();
    const trackId = nextId();
    const ecomReqs = docIntel.requirements.slice(0, 6).map((r) => r.id);

    screens.push(
      {
        screenId: shopId,
        name: 'Shop & Categories',
        route: '/shop',
        parentScreenId: homeId,
        module: 'Product Catalog',
        portal: 'Public Website',
        allowedRoles: ['Public', ...understanding.userRoles.map((u) => u.role)],
        showInSidebar: false,
        requirementIds: ecomReqs,
      },
      {
        screenId: detailId,
        name: 'Product Details',
        route: '/product',
        parentScreenId: shopId,
        module: 'Product Catalog',
        portal: 'Public Website',
        allowedRoles: ['Public', ...understanding.userRoles.map((u) => u.role)],
        showInSidebar: false,
        requirementIds: ecomReqs,
      },
      {
        screenId: wishlistId,
        name: 'Wishlist',
        route: '/wishlist',
        parentScreenId: homeId,
        module: 'Wishlist',
        portal: 'Public Website',
        allowedRoles: ['Public', ...understanding.userRoles.map((u) => u.role)],
        showInSidebar: false,
        requirementIds: ecomReqs,
      },
      {
        screenId: cartId,
        name: 'Shopping Cart',
        route: '/cart',
        parentScreenId: detailId,
        module: 'Cart & Checkout',
        portal: 'Public Website',
        allowedRoles: ['Public', ...understanding.userRoles.map((u) => u.role)],
        showInSidebar: false,
        requirementIds: ecomReqs,
      },
      {
        screenId: checkoutId,
        name: 'Checkout',
        route: '/checkout',
        parentScreenId: cartId,
        module: 'Cart & Checkout',
        portal: 'Public Website',
        allowedRoles: ['Public', ...understanding.userRoles.map((u) => u.role)],
        showInSidebar: false,
        requirementIds: ecomReqs,
      },
      {
        screenId: trackId,
        name: 'Track Order',
        route: '/track-order',
        parentScreenId: homeId,
        module: 'Order Tracking',
        portal: 'Public Website',
        allowedRoles: ['Public', ...understanding.userRoles.map((u) => u.role)],
        showInSidebar: false,
        requirementIds: ecomReqs,
      }
    );
    publicScreenIds.push(shopId, detailId, wishlistId, cartId, checkoutId, trackId);
  } else if (productType === 'website') {
    const websiteModules = new Map<string, string[]>();
    for (const r of docIntel.requirements) {
      if (isNonUiDocSection(r.businessModule)) continue;
      if (/\b(home|landing|hero)\b/i.test(r.businessModule)) {
        const homeScreen = screens.find((s) => s.screenId === homeId);
        if (homeScreen && !homeScreen.requirementIds.includes(r.id)) {
          homeScreen.requirementIds.push(r.id);
        }
        continue;
      }
      const modName = (r.businessModule || 'Features').trim().slice(0, 36);
      const list = websiteModules.get(modName) || [];
      list.push(r.id);
      websiteModules.set(modName, list);
    }

    for (const [modName, reqIds] of Array.from(websiteModules.entries()).slice(0, 7)) {
      const pageId = nextId();
      screens.push({
        screenId: pageId,
        name: modName,
        route: slugify(modName),
        parentScreenId: homeId,
        module: modName,
        portal: 'Public Website',
        allowedRoles: ['Public', ...understanding.userRoles.map((u) => u.role)],
        showInSidebar: false,
        requirementIds: reqIds,
      });
      publicScreenIds.push(pageId);
    }
  }

  portals.push(
    {
      portalId: 'portal-public',
      portalName: 'Public Website',
      userRole: 'Public',
      layoutType: 'public',
      baseRoute: '/',
      modules: [{ moduleName: isConsumerEcommerce ? 'Storefront' : 'Public Landing', submodules: [], screenIds: publicScreenIds.filter((id) => id !== loginId) }],
    },
    {
      portalId: 'portal-auth',
      portalName: 'Authentication',
      userRole: 'Public',
      layoutType: 'auth',
      baseRoute: '/login',
      modules: [{ moduleName: 'Authentication', submodules: [], screenIds: [loginId] }],
    }
  );

  // Normalize & consolidate into meaningful portal modules

  const normalizeModuleName = (rawMod: string, roleName: string): string => {
    let cleaned = rawMod
      .replace(new RegExp(`^${roleName}\\s*(?:portal)?\\s*[—–\\-:]?\\s*`, 'i'), '')
      .replace(/^(?:module|section|feature|epic)\s*\d*\s*[—–\-:]?\s*/i, '')
      .replace(/\s*\(part\s*\d+\)$/i, '')
      .trim();
    if (!cleaned || /^module\s*\d+$/i.test(cleaned)) {
      cleaned = 'Operations';
    }
    return cleaned.slice(0, 36);
  };

  const needsDetailScreen = (modName: string) =>
    /\b(order|rfq|quote|product|catalog|catalogue|inventory|user|supplier|vendor|invoice|deliver|shipment|payment|ticket|project|listing)\b/i.test(
      modName
    );

  // Group requirements by Role -> Consolidated Business Module (max 6 functional modules per portal)
  for (const roleDef of understanding.userRoles.filter((u) => {
    if (u.role === 'Public') return false;
    if (isConsumerEcommerce && /^(user|customer|shopper|guest)$/i.test(u.role)) return false;
    return true;
  })) {
    const roleReqs = docIntel.requirements.filter(
      (r) => r.userRole.toLowerCase() === roleDef.role.toLowerCase()
    );

    // A public marketing website does not automatically need a logged-in
    // workspace for generic roles. Previously every role (including the
    // fallback "User" role) received a Dashboard + sidebar, creating the
    // dashboard-heavy screens reported by POPOI users.
    const genericWebsiteRole = /^(user|customer|visitor|guest|public|consumer)$/i.test(roleDef.role);
    const hasWorkspaceFeatures = roleReqs.some((r) =>
      /\b(account|profile|order|booking|subscription|workspace|project|invoice|payment|saved|wishlist|notification|manage|approval|admin|report|analytics)\b/i.test(
        `${r.businessModule} ${r.title} ${r.description}`
      )
    );
    if (productType === 'website' && genericWebsiteRole && !hasWorkspaceFeatures) continue;
    if (productType === 'website' && roleReqs.length === 0) continue;
    const modulesMap = new Map<string, string[]>();
    for (const r of roleReqs) {
      if (isNonUiDocSection(r.businessModule)) continue;
      const m = normalizeModuleName(r.businessModule || 'Operations', roleDef.role);
      if (modulesMap.has(m)) {
        modulesMap.get(m)!.push(r.id);
      } else if (modulesMap.size < 6) {
        modulesMap.set(m, [r.id]);
      } else {
        // Merge overflow requirements into the last functional module instead of spawning 100+ screens
        const lastKey = Array.from(modulesMap.keys())[modulesMap.size - 1];
        modulesMap.get(lastKey)!.push(r.id);
      }
    }
    // Do not invent a dashboard when the PRD has no functional modules.
    if (modulesMap.size === 0) {
      continue;
    }

    const portalSlug = slugify(roleDef.role);

    // A dashboard is created only when explicitly justified by the PRD.
    const explicitlyNeedsDashboard =
      roleReqs.some((r) =>
        /\b(dashboard|overview|analytics overview|performance summary)\b/i.test(
          `${r.title} ${r.description} ${r.businessModule}`
        )
      ) ||
      modulesMap.has('Dashboard');

    let portalRootId = homeId;
    const portalModules: InformationArchitecture['portals'][number]['modules'] = [];

    if (explicitlyNeedsDashboard) {
      const dashId = nextId();

      screens.push({
        screenId: dashId,
        name: `${roleDef.role} Dashboard`,
        route: `${portalSlug}/dashboard`,
        parentScreenId: null,
        module: 'Dashboard',
        portal: roleDef.portalName,
        allowedRoles: [roleDef.role],
        showInSidebar: true,
        requirementIds: roleReqs
          .filter((r) =>
            /\b(dashboard|overview|analytics overview|performance summary)\b/i.test(
              `${r.title} ${r.description} ${r.businessModule}`
            )
          )
          .map((r) => r.id),
      });

      portalRootId = dashId;

      portalModules.push({
        moduleName: 'Dashboard',
        submodules: [],
        screenIds: [dashId],
      });
    }

    for (const [modName, reqIds] of modulesMap.entries()) {
      if (modName.toLowerCase() === 'dashboard') continue;
      const listId = nextId();
      const modSlug = slugify(modName);
      const listScreenName = modName;
      screens.push({
        screenId: listId,
        name: listScreenName,
        route: `${portalSlug}${modSlug}`,
        parentScreenId: explicitlyNeedsDashboard ? portalRootId : null,
        module: modName,
        portal: roleDef.portalName,
        allowedRoles: [roleDef.role],
        showInSidebar: true,
        requirementIds: reqIds,
      });

      const modScreenIds = [listId];
      if (needsDetailScreen(modName)) {
        const detailId = nextId();
        screens.push({
          screenId: detailId,
          name: `${modName} Details`,
          route: `${portalSlug}${modSlug}/detail`,
          parentScreenId: listId,
          module: modName,
          submodule: 'Detail & Actions',
          portal: roleDef.portalName,
          allowedRoles: [roleDef.role],
          showInSidebar: false,
          requirementIds: reqIds,
        });
        modScreenIds.push(detailId);
      }

      portalModules.push({
        moduleName: modName,
        submodules: modScreenIds.length > 1 ? ['Detail & Actions'] : [],
        screenIds: modScreenIds,
      });
    }

    portals.push({
      portalId: `portal-${roleDef.role.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      portalName: roleDef.portalName,
      userRole: roleDef.role,
      layoutType: 'portal_sidebar',
      baseRoute: portalSlug,
      modules: portalModules,
    });
  }

  return InformationArchitectureSchema.parse({ portals, screens });
}

export async function runStageCUserFlows(
  ia: InformationArchitecture,
  docIntel: DocumentIntelligenceOutput,
  aiCaller?: PlanningJsonCaller
): Promise<UserFlowsOutput> {
  if (aiCaller) {
    const screenList = ia.screens
      .map((s) => `${s.screenId}: ${s.name} (${s.portal}, route=${s.route})`)
      .join('\n');
    const aiResult = await aiCaller(
      'user-flows',
      'You are a Product Flow Architect. Define end-to-end user flows referencing ONLY valid screenIds from the Information Architecture.',
      `Screens:\n${screenList}\nSample workflows:\n${docIntel.requirements.slice(0, 20).map((r) => `${r.id}: ${r.mainWorkflow.join(' -> ')}`).join('\n')}`,
      UserFlowsOutputSchema
    );
    if (aiResult) return aiResult;
  }

  const flows: UserFlowsOutput['flows'] = ia.portals
    .filter((p) => p.layoutType === 'portal_sidebar')
    .map((portal, idx) => {
      const portalScreens = ia.screens.filter((s) => s.portal === portal.portalName);
      const start = portalScreens[0] || ia.screens[0];
      const steps = portalScreens.slice(0, 6).map((sc, sIdx, arr) => ({
        stepNumber: sIdx + 1,
        screenId: sc.screenId,
        screenName: sc.name,
        userAction: sIdx === 0 ? `Open ${portal.portalName} and select a module` : `Review or submit action on ${sc.name}`,
        systemResponse: `Loads ${sc.name} data for role ${portal.userRole} and validates permissions`,
        decisionPoints: ['Confirm required fields are valid'],
        validation: ['Verify role authorization and required inputs'],
        successState: `${sc.name} updated and transition ready`,
        failureState: `Validation error banner shown on ${sc.name}`,
        nextScreenId: arr[sIdx + 1]?.screenId || null,
        exitPath: `Return to ${start.name}`,
      }));

      return {
        flowId: `flow-${idx + 1}`,
        flowName: `${portal.userRole} Core Journey`,
        userRole: portal.userRole,
        startingScreenId: start.screenId,
        steps,
      };
    });

  if (flows.length === 0) {
    const first = ia.screens[0];
    flows.push({
      flowId: 'flow-1',
      flowName: 'Primary User Flow',
      userRole: 'User',
      startingScreenId: first.screenId,
      steps: [
        {
          stepNumber: 1,
          screenId: first.screenId,
          screenName: first.name,
          userAction: 'Open application home',
          systemResponse: 'Render home screen',
          decisionPoints: [],
          validation: [],
          successState: 'Home loaded',
          failureState: 'Retry load',
          nextScreenId: ia.screens[1]?.screenId || null,
        },
      ],
    });
  }

  return UserFlowsOutputSchema.parse({ flows });
}

export function runStageDScreenInventory(
  ia: InformationArchitecture,
  docIntel: DocumentIntelligenceOutput
): ScreenInventoryOutput {
  const reqMap = new Map(docIntel.requirements.map((r) => [r.id, r]));

  const items: ScreenInventoryItem[] = ia.screens.map((sc) => {
    const linkedReqs = sc.requirementIds
      .map((id) => reqMap.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
    const purpose =
      linkedReqs.length > 0
        ? linkedReqs.map((r) => r.title).slice(0, 3).join('; ')
        : `${sc.module} workspace for ${sc.portal}`;

    const hasCritical = linkedReqs.some((r) => r.priority === 'critical');
    return {
      screenId: sc.screenId,
      screenName: sc.name,
      userRole: sc.allowedRoles[0] || 'User',
      portal: sc.portal,
      module: sc.module,
      route: sc.route,
      purpose,
      requirementIds: sc.requirementIds,
      dependencies: sc.parentScreenId ? [sc.parentScreenId] : [],
      navigationParentId: sc.parentScreenId,
      priority: hasCritical ? 'critical' : sc.showInSidebar ? 'high' : 'medium',
      screenType: inferScreenType(
        sc.name,
        sc.module,
        sc.route,
        purpose
      ),
    };
  });

  return ScreenInventoryOutputSchema.parse({ screens: items });
}

export function runStageEScreenSpecifications(
  inventory: ScreenInventoryOutput,
  ia: InformationArchitecture,
  flows: UserFlowsOutput,
  docIntel: DocumentIntelligenceOutput
): ScreenSpecification[] {
  const reqMap = new Map(docIntel.requirements.map((r) => [r.id, r]));
  const screenById = new Map(ia.screens.map((s) => [s.screenId, s]));

  return inventory.screens.map((item) => {
    const iaNode = screenById.get(item.screenId);
    const portalScreens = ia.screens.filter((s) => s.portal === item.portal && s.showInSidebar);
    const childScreens = ia.screens.filter((s) => s.parentScreenId === item.screenId);
    const parentScreen = item.navigationParentId ? screenById.get(item.navigationParentId) : undefined;
    const relatedReqs = item.requirementIds
      .map((id) => reqMap.get(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    const isPublic = item.portal === 'Public Website';
    const isAuth = item.portal === 'Authentication';

    const navigationScreens = isPublic
      ? ia.screens.filter(
          (s) => s.portal === 'Public Website' && s.screenId !== item.screenId
        )
      : isAuth
        ? ia.screens.filter(
            (s) => s.portal === 'Authentication' && s.screenId !== item.screenId
          )
        : portalScreens.filter((s) => s.screenId !== item.screenId);

    const navDestinations = [
      ...navigationScreens,
      ...childScreens,
      ...(parentScreen ? [parentScreen] : []),
    ]
      .filter(
        (screen, index, arr) =>
          arr.findIndex((candidate) => candidate.screenId === screen.screenId) === index
      )
      .map((screen) => ({
        label: screen.name,
        screenId: screen.screenId,
        screenName: screen.name,
        route: screen.route,
      }));

    const flowSteps = flows.flows
      .flatMap((f) => f.steps)
      .filter((st) => st.screenId === item.screenId);

    const isDashboard = item.screenType === 'dashboard';
    const isForm = item.screenType === 'form';
    const isDetail = item.screenType === 'detail';
    const isSettings = item.screenType === 'settings';
    const isAnalytics = item.screenType === 'analytics';

    const applicationShell = isPublic
      ? 'PublicLayout'
      : isAuth
        ? 'AuthLayout'
        : `${item.userRole}Layout`;

    const headerStructure = isPublic
      ? 'Public website header with brand identity and horizontal navigation'
      : isAuth
        ? 'Minimal authentication header with brand identity'
        : 'Application header with workspace identity and relevant actions';

    const sidebarStructure = isPublic || isAuth
      ? 'No application sidebar. Use appropriate public website or authentication navigation.'
      : `Role-specific ${item.portal} navigation using these screens: ${portalScreens
          .map((s) => s.name)
          .join(', ')}`;

    const mainContentLayout = isPublic
      ? 'Design a public-facing page based on its specific purpose, content and requirements. Choose the appropriate editorial, marketing, catalogue, landing or content layout. Do not use an admin dashboard template.'
      : isAuth
        ? 'Focused authentication experience with appropriate form fields, clear instructions and validation.'
        : isDashboard
          ? 'Create an overview using only relevant metrics, operational information and actions justified by the requirements. Do not add arbitrary charts or KPI cards.'
          : isForm
            ? 'Create a structured form with logical field groups, labels, validation guidance and clear submission actions.'
            : isDetail
              ? 'Create a detailed information view with relevant metadata, related records, status and contextual actions.'
              : isSettings
                ? 'Create a categorized configuration interface with appropriate controls and save actions.'
                : isAnalytics
                  ? 'Create an analytical reporting interface with relevant filters, data visualizations and explanatory context.'
                  : `Create a ${item.screenType} screen appropriate to the objective: ${item.purpose}. Choose the most useful layout based on the actual requirements. Do not automatically use a data table or dashboard structure.`;

    const contentSections = isPublic
      ? ['Page introduction and primary content', 'Relevant product or service information', 'Supporting content and contextual actions']
      : isAuth
        ? ['Authentication introduction', 'Credential or verification fields', 'Authentication actions']
        : isDashboard
          ? ['Relevant operational overview', 'Important activity or performance information', 'Contextual actions']
          : isForm
            ? ['Form introduction', 'Required input sections', 'Validation and submission actions']
            : isDetail
              ? ['Primary entity information', 'Related information and status', 'Available contextual actions']
              : isSettings
                ? ['Configuration categories', 'Preference controls', 'Save and reset actions']
                : isAnalytics
                  ? ['Report introduction and filters', 'Relevant data visualizations', 'Detailed analytical information']
                  : ['Screen introduction and primary content', 'Relevant domain-specific information', 'Contextual actions'];

    const componentHierarchy = isPublic
      ? ['PublicNavigation', 'PageContent', 'RelevantContentSections', 'PublicFooter']
      : isAuth
        ? ['AuthContainer', 'AuthForm', 'AuthActions']
        : isDashboard
          ? ['WorkspaceShell', 'PageHeading', 'RelevantMetrics', 'OperationalContent']
          : isForm
            ? ['WorkspaceShell', 'PageHeading', 'FormSections', 'FormActions']
            : isDetail
              ? ['WorkspaceShell', 'PageHeading', 'EntitySummary', 'RelatedInformation', 'ContextualActions']
              : isSettings
                ? ['WorkspaceShell', 'PageHeading', 'SettingsNavigation', 'SettingsSections']
                : isAnalytics
                  ? ['WorkspaceShell', 'PageHeading', 'ReportFilters', 'DataVisualizations', 'ReportDetails']
                  : ['WorkspaceShell', 'PageHeading', 'PrimaryContent', 'ContextualActions'];

    const spec: ScreenSpecification = {
      screenId: item.screenId,
      screenName: item.screenName,
      screenObjective: item.purpose,
      targetUser: item.userRole,
      applicationShell,
      headerStructure,
      sidebarStructure,
      breadcrumbHierarchy: isPublic || isAuth
        ? []
        : parentScreen
          ? [item.portal, parentScreen.name, item.screenName]
          : [item.portal, item.screenName],
      mainContentLayout,
      contentSections,
      componentHierarchy,
      dataRequirements: relatedReqs.map((r) => `${r.id}: ${r.title}`),
      buttonsAndActions: [
        ...childScreens.map((c) => ({
          label: `Open ${c.name}`,
          actionType: 'navigate' as const,
          targetScreenId: c.screenId,
          targetScreenName: c.name,
        })),
      ],
      formsAndFields:
        isForm || isAuth
          ? [{
              formName: `${item.screenName} Form`,
              fields: relatedReqs.flatMap((r) => r.validationRules).slice(0, 10),
            }]
          : [],
      validationRules: relatedReqs.flatMap((r) => r.validationRules).slice(0, 6),
      loadingStates: 'Use loading indicators appropriate to the actual content and component dimensions.',
      emptyStates: `Show a meaningful empty state for ${item.screenName} when no relevant data exists.`,
      errorStates: 'Show clear contextual error messages with appropriate recovery actions.',
      successStates: flowSteps[0]?.successState || `${item.screenName} action completed confirmation.`,
      responsiveBehaviour: 'Responsive layout with adaptive navigation, grids and content sizing for desktop, tablet and mobile.',
      navigationDestinations: navDestinations,
      requirementIds: item.requirementIds,
    };

    return ScreenSpecificationSchema.parse(spec);
  });
}

export interface JourneyValidationReport {
  valid: boolean;
  brokenScreenRefs: string[];
  brokenFlowTransitions: string[];
  orphanScreens: string[];
}

export function validateInformationArchitectureJourneys(
  ia: InformationArchitecture,
  flows: UserFlowsOutput
): JourneyValidationReport {
  const screenIds = new Set(ia.screens.map((s) => s.screenId));
  const brokenScreenRefs: string[] = [];
  const brokenFlowTransitions: string[] = [];
  const reachable = new Set<string>();

  for (const portal of ia.portals) {
    for (const mod of portal.modules) {
      for (const sid of mod.screenIds) {
        if (!screenIds.has(sid)) {
          brokenScreenRefs.push(`${portal.portalName}/${mod.moduleName}:${sid}`);
        } else {
          reachable.add(sid);
        }
      }
    }
  }

  for (const flow of flows.flows) {
    if (!screenIds.has(flow.startingScreenId)) {
      brokenFlowTransitions.push(`${flow.flowId}:start:${flow.startingScreenId}`);
    } else {
      reachable.add(flow.startingScreenId);
    }
    for (const step of flow.steps) {
      if (!screenIds.has(step.screenId)) {
        brokenFlowTransitions.push(`${flow.flowId}:step${step.stepNumber}:${step.screenId}`);
      } else {
        reachable.add(step.screenId);
      }
      if (step.nextScreenId && !screenIds.has(step.nextScreenId)) {
        brokenFlowTransitions.push(`${flow.flowId}:step${step.stepNumber}->${step.nextScreenId}`);
      }
    }
  }

  const orphanScreens = ia.screens
    .filter((s) => !reachable.has(s.screenId) && !s.showInSidebar)
    .map((s) => s.screenId);

  return {
    valid: brokenScreenRefs.length === 0 && brokenFlowTransitions.length === 0,
    brokenScreenRefs,
    brokenFlowTransitions,
    orphanScreens,
  };
}
