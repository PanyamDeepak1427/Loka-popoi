import { type InformationArchitecture, type ProductUnderstanding } from '../planning/schemas';
import { DesignSystemSchema, type DesignSystem, type PortalLayoutConfig } from './schema';

function inferDomainPalette(
  understanding: ProductUnderstanding,
  themeMode: 'dark' | 'light'
): { primary: string; primaryHover: string; secondary: string } {
  const text = `${understanding.productName} ${understanding.purpose} ${understanding.businessModel} ${understanding.functionalScope.join(' ')}`.toLowerCase();
  if (/\b(health|clinic|medical|doctor|patient|wellness|hospital)\b/.test(text)) {
    return { primary: '#0284c7', primaryHover: '#0369a1', secondary: '#10b981' };
  }
  if (/\b(fintech|bank|finance|payment|accounting|invoice|wealth|crypto)\b/.test(text)) {
    return { primary: '#4f46e5', primaryHover: '#4338ca', secondary: '#06b6d4' };
  }
  if (/\b(food|restaurant|cafe|travel|hotel|hospitality|fitness)\b/.test(text)) {
    return { primary: '#ea580c', primaryHover: '#c2410c', secondary: '#f59e0b' };
  }
  if (/\b(shop|store|ecommerce|e-commerce|retail|fashion|marketplace)\b/.test(text)) {
    return { primary: '#4f46e5', primaryHover: '#4338ca', secondary: '#f59e0b' };
  }
  if (/\b(creative|agency|studio|design|portfolio|media|music)\b/.test(text)) {
    return { primary: '#7c3aed', primaryHover: '#6d28d9', secondary: '#ec4899' };
  }
  return themeMode === 'dark'
    ? { primary: '#6366f1', primaryHover: '#4f46e5', secondary: '#06b6d4' }
    : { primary: '#4f46e5', primaryHover: '#4338ca', secondary: '#0ea5e9' };
}

export function generateSharedDesignSystem(
  understanding: ProductUnderstanding,
  ia: InformationArchitecture,
  themeMode: 'dark' | 'light' = 'dark',
  brandPalette?: { primary?: string; primaryHover?: string; secondary?: string }
): DesignSystem {
  const isDark = themeMode === 'dark';
  const inferred = inferDomainPalette(understanding, themeMode);
  const primary = brandPalette?.primary || inferred.primary;
  const primaryHover = brandPalette?.primaryHover || inferred.primaryHover;
  const secondary = brandPalette?.secondary || inferred.secondary;

  const tokens = {
    colors: {
      primary,
      primaryHover,
      secondary,
      background: isDark ? '#09090b' : '#f8fafc',
      surface: isDark ? '#111116' : '#ffffff',
      surfaceElevated: isDark ? '#181820' : '#f1f5f9',
      textPrimary: isDark ? '#f8fafc' : '#0f172a',
      textSecondary: isDark ? '#cbd5e1' : '#334155',
      textMuted: isDark ? '#71717a' : '#64748b',
      border: isDark ? '#27272f' : '#e2e8f0',
      success: '#10b981',
      warning: '#f59e0b',
      error: '#ef4444',
      info: '#38bdf8',
    },
    typography: {
      fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      monoFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      sizes: {
        xs: '11px',
        sm: '12px',
        base: '14px',
        lg: '16px',
        xl: '20px',
        h1: '24px',
        h2: '18px',
      },
      weights: {
        regular: 400,
        medium: 500,
        semibold: 600,
        bold: 700,
      },
      lineHeights: {
        tight: '1.25',
        normal: '1.5',
        relaxed: '1.65',
      },
    },
    spacingScale: ['4px', '8px', '12px', '16px', '20px', '24px', '32px', '40px', '48px'],
    borderRadius: {
      sm: '6px',
      md: '8px',
      lg: '12px',
      xl: '16px',
    },
    shadows: {
      sm: isDark ? '0 1px 2px rgba(0,0,0,0.4)' : '0 1px 2px rgba(15,23,42,0.06)',
      md: isDark ? '0 8px 24px rgba(0,0,0,0.5)' : '0 8px 24px rgba(15,23,42,0.08)',
    },
    zIndex: {
      sidebar: 20,
      header: 30,
      dropdown: 40,
      modal: 50,
      toast: 60,
    },
    breakpoints: {
      mobile: '390px',
      tablet: '768px',
      desktop: '1280px',
      wide: '1440px',
    },
    layoutDimensions: {
      headerHeight: '60px',
      sidebarWidth: '240px',
      containerMaxWidth: '1440px',
      contentPadding: '24px',
      cardPadding: '20px',
      inputHeight: '40px',
      buttonHeight: '38px',
    },
  };

  const portalLayouts: PortalLayoutConfig[] = ia.portals.map((portal) => {
    const portalNavScreens = ia.screens.filter(
      (s) => s.portal === portal.portalName && (portal.layoutType === 'public' || s.showInSidebar)
    );
    return {
      layoutName:
        portal.layoutType === 'public'
          ? 'PublicLayout'
          : portal.layoutType === 'auth'
            ? 'AuthLayout'
            : `${portal.userRole.replace(/[^A-Za-z0-9]/g, '')}Layout`,
      portalName: portal.portalName,
      userRole: portal.userRole,
      layoutType: portal.layoutType,
      navItems: portalNavScreens.map((s) => ({
        screenId: s.screenId,
        label: s.name,
        route: s.route,
      })),
    };
  });

  const components: Record<string, string> = {
    buttonPrimary: `height:${tokens.layoutDimensions.buttonHeight};padding:0 16px;border-radius:${tokens.borderRadius.md};background:${tokens.colors.primary};color:#fff;font-size:${tokens.typography.sizes.sm};font-weight:600;border:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;`,
    buttonSecondary: `height:${tokens.layoutDimensions.buttonHeight};padding:0 16px;border-radius:${tokens.borderRadius.md};background:${tokens.colors.surfaceElevated};color:${tokens.colors.textPrimary};font-size:${tokens.typography.sizes.sm};font-weight:500;border:1px solid ${tokens.colors.border};display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;`,
    input: `height:${tokens.layoutDimensions.inputHeight};padding:0 12px;border-radius:${tokens.borderRadius.md};background:${tokens.colors.background};color:${tokens.colors.textPrimary};border:1px solid ${tokens.colors.border};font-size:${tokens.typography.sizes.sm};width:100%;box-sizing:border-box;`,
    select: `height:${tokens.layoutDimensions.inputHeight};padding:0 12px;border-radius:${tokens.borderRadius.md};background:${tokens.colors.background};color:${tokens.colors.textPrimary};border:1px solid ${tokens.colors.border};font-size:${tokens.typography.sizes.sm};`,
    searchBar: `height:${tokens.layoutDimensions.inputHeight};padding:0 14px;border-radius:${tokens.borderRadius.md};background:${tokens.colors.surface};color:${tokens.colors.textPrimary};border:1px solid ${tokens.colors.border};font-size:${tokens.typography.sizes.sm};min-width:240px;`,
    card: `background:${tokens.colors.surface};border:1px solid ${tokens.colors.border};border-radius:${tokens.borderRadius.lg};padding:${tokens.layoutDimensions.cardPadding};box-shadow:${tokens.shadows.sm};`,
    table: `width:100%;border-collapse:collapse;font-size:${tokens.typography.sizes.sm};background:${tokens.colors.surface};border:1px solid ${tokens.colors.border};border-radius:${tokens.borderRadius.lg};overflow:hidden;`,
    modal: `background:${tokens.colors.surface};border:1px solid ${tokens.colors.border};border-radius:${tokens.borderRadius.xl};padding:24px;box-shadow:${tokens.shadows.md};`,
    tabs: `display:flex;gap:8px;border-bottom:1px solid ${tokens.colors.border};padding-bottom:8px;`,
    badge: `display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:${tokens.typography.sizes.xs};font-weight:600;border:1px solid ${tokens.colors.border};background:${tokens.colors.surfaceElevated};color:${tokens.colors.textSecondary};`,
    alert: `padding:12px 16px;border-radius:${tokens.borderRadius.md};border:1px solid ${tokens.colors.border};background:${tokens.colors.surfaceElevated};font-size:${tokens.typography.sizes.sm};`,
    emptyState: `padding:40px 24px;text-align:center;border:1px dashed ${tokens.colors.border};border-radius:${tokens.borderRadius.lg};color:${tokens.colors.textMuted};`,
  };

  return DesignSystemSchema.parse({
    name: `${understanding.productName} Design System`,
    themeMode,
    tokens,
    components,
    portalLayouts,
  });
}

export function generateGlobalStylesCss(designSystem: DesignSystem): string {
  const c = designSystem.tokens.colors;
  const d = designSystem.tokens.layoutDimensions;
  const t = designSystem.tokens.typography;
  return `:root {
  --popoi-primary: ${c.primary};
  --popoi-primary-hover: ${c.primaryHover};
  --popoi-secondary: ${c.secondary};
  --popoi-bg: ${c.background};
  --popoi-surface: ${c.surface};
  --popoi-surface-elevated: ${c.surfaceElevated};
  --popoi-text: ${c.textPrimary};
  --popoi-text-secondary: ${c.textSecondary};
  --popoi-text-muted: ${c.textMuted};
  --popoi-border: ${c.border};
  --popoi-header-height: ${d.headerHeight};
  --popoi-sidebar-width: ${d.sidebarWidth};
  --popoi-content-padding: ${d.contentPadding};
  --popoi-radius-md: ${designSystem.tokens.borderRadius.md};
  --popoi-radius-lg: ${designSystem.tokens.borderRadius.lg};
  --popoi-font-family: ${t.fontFamily};
}`;
}

export function generatePortalStylesCss(): string {
  return `.popoi-shell { width:100%;min-height:100vh;background:var(--popoi-bg);color:var(--popoi-text);font-family:var(--popoi-font-family);display:flex;flex-direction:column;box-sizing:border-box; }
.popoi-header { height:var(--popoi-header-height);padding:0 var(--popoi-content-padding);background:var(--popoi-surface);border-bottom:1px solid var(--popoi-border);display:flex;align-items:center;justify-content:space-between;gap:16px;flex-shrink:0; }
.popoi-body { display:flex;flex:1;min-height:0; }
.popoi-sidebar { width:var(--popoi-sidebar-width);background:var(--popoi-surface);border-right:1px solid var(--popoi-border);padding:16px 12px;display:flex;flex-direction:column;gap:6px;flex-shrink:0;box-sizing:border-box; }
.popoi-nav-btn { width:100%;text-align:left;height:38px;padding:0 12px;border-radius:var(--popoi-radius-md);border:1px solid transparent;background:transparent;color:var(--popoi-text-secondary);font-size:12px;font-weight:500;display:flex;align-items:center;justify-content:space-between;cursor:pointer; }
.popoi-nav-btn.is-active { border-color:var(--popoi-primary);background:rgba(124,58,237,0.16);color:#ffffff;font-weight:600; }
.popoi-main { flex:1;padding:var(--popoi-content-padding);overflow-y:auto;box-sizing:border-box; }`;
}

/**
 * Wraps generated screen inner content inside a consistent, role-specific portal shell
 * (shared header, shared sidebar, consistent breadcrumbs, and unified spacing/typography).
 */
export function wrapInSharedPortalShell(opts: {
  designSystem: DesignSystem;
  portalLayout: PortalLayoutConfig;
  screenName: string;
  breadcrumb: string[];
  innerHtml: string;
  productName: string;
}): string {
  const { designSystem, portalLayout, screenName, breadcrumb, innerHtml, productName } = opts;
  const t = designSystem.tokens;
  const c = t.colors;

  if (portalLayout.layoutType === 'auth') {
    return `<div data-shell="${portalLayout.layoutName}" style="width:100%;min-height:100vh;background:${c.background};color:${c.textPrimary};font-family:${t.typography.fontFamily};display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;">
      <div style="width:100%;max-width:460px;${designSystem.components.card}">${innerHtml}</div>
    </div>`;
  }

  const isDarkShell = designSystem.themeMode === 'dark';
  const navIconFor = (label: string, active: boolean) => {
    const l = label.toLowerCase();
    const stroke = active ? (isDarkShell ? '#ffffff' : c.primary) : c.textMuted;
    let d = '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>';
    if (l.includes('analytic') || l.includes('report') || l.includes('metric')) {
      d = '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>';
    } else if (l.includes('order') || l.includes('rfq') || l.includes('invoice') || l.includes('bill') || l.includes('payment')) {
      d = '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>';
    } else if (l.includes('user') || l.includes('supplier') || l.includes('buyer') || l.includes('vendor') || l.includes('team')) {
      d = '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>';
    } else if (l.includes('setting') || l.includes('config') || l.includes('admin')) {
      d = '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>';
    } else if (l.includes('deliver') || l.includes('logist') || l.includes('track') || l.includes('fleet')) {
      d = '<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>';
    } else if (l.includes('product') || l.includes('catalog') || l.includes('invent')) {
      d = '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>';
    }
    return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;">${d}</svg>`;
  };

  const navButtons = portalLayout.navItems
    .map((item) => {
      const isActive = item.label.toLowerCase() === screenName.toLowerCase();
      return `<button type="button" data-screen="${item.screenId.replace(/"/g, '&quot;')}" style="width:100%;text-align:left;height:38px;padding:0 12px;border-radius:${t.borderRadius.md};border:1px solid ${isActive ? c.primary : 'transparent'};background:${isActive ? (isDarkShell ? 'rgba(124,58,237,0.22)' : 'rgba(79,70,229,0.10)') : 'transparent'};color:${isActive ? (isDarkShell ? '#ffffff' : c.primary) : c.textSecondary};font-size:${t.typography.sizes.sm};font-weight:${isActive ? 600 : 500};display:flex;align-items:center;gap:10px;cursor:pointer;box-sizing:border-box;">
        ${navIconFor(item.label, isActive)}
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">${item.label}</span>
        ${isActive ? `<span style="width:6px;height:6px;border-radius:999px;background:${c.primary};flex-shrink:0;"></span>` : ''}
      </button>`;
    })
    .join('');

  if (portalLayout.layoutType === 'public') {
    const isStorefront = portalLayout.navItems.some((n) =>
      /\b(shop|cart|wishlist|checkout|product|store)\b/i.test(n.label)
    );
    const homeTarget = portalLayout.navItems[0]?.screenId || 'Home';
    const shopTarget = portalLayout.navItems.find((n) => /shop|catalog/i.test(n.label))?.screenId || homeTarget;
    const wishlistTarget = portalLayout.navItems.find((n) => /wishlist/i.test(n.label))?.screenId || shopTarget;
    const cartTarget = portalLayout.navItems.find((n) => /cart/i.test(n.label))?.screenId || shopTarget;
    const accountTarget = portalLayout.navItems.find((n) => /sign in|account|login/i.test(n.label))?.screenId || homeTarget;

    const topLinks = portalLayout.navItems
      .filter((n) => !/sign in|login/i.test(n.label))
      .slice(0, 7)
      .map((item) => {
        const isActive = item.label.toLowerCase() === screenName.toLowerCase();
        return `<button type="button" data-screen="${item.screenId.replace(/"/g, '&quot;')}" style="background:none;border:none;border-bottom:2px solid ${isActive ? c.primary : 'transparent'};padding:8px 4px;color:${isActive ? c.primary : c.textSecondary};font-size:13px;font-weight:${isActive ? 700 : 500};cursor:pointer;">${item.label}</button>`;
      })
      .join('');

    if (isStorefront) {
      return `<div data-shell="PublicLayout" style="width:100%;min-height:100vh;background:${c.background};color:${c.textPrimary};font-family:${t.typography.fontFamily};display:flex;flex-direction:column;box-sizing:border-box;">
        <header style="background:${c.surface};border-bottom:1px solid ${c.border};flex-shrink:0;">
          <div style="max-width:${t.layoutDimensions.containerMaxWidth};margin:0 auto;padding:12px ${t.layoutDimensions.contentPadding};display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap;">
            <button type="button" data-screen="${homeTarget.replace(/"/g, '&quot;')}" style="background:none;border:none;padding:0;display:flex;align-items:center;gap:10px;cursor:pointer;">
              <span style="width:32px;height:32px;border-radius:8px;background:linear-gradient(135deg, ${c.primary}, ${c.secondary});display:inline-flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:15px;">${productName.slice(0, 1).toUpperCase()}</span>
              <span style="font-size:20px;font-weight:800;color:${c.primary};letter-spacing:-0.02em;">${productName}</span>
            </button>
            <div style="flex:1;min-width:240px;max-width:520px;display:flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:10px;background:${c.surfaceElevated};border:1px solid ${c.border};color:${c.textMuted};font-size:13px;">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <span>Search for products, brands, and categories...</span>
            </div>
            <div style="display:flex;align-items:center;gap:16px;">
              <button type="button" data-screen="${accountTarget.replace(/"/g, '&quot;')}" style="background:none;border:none;display:flex;flex-direction:column;align-items:center;gap:2px;color:${c.textSecondary};font-size:11px;cursor:pointer;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                <span>Account</span>
              </button>
              <button type="button" data-screen="${wishlistTarget.replace(/"/g, '&quot;')}" style="background:none;border:none;display:flex;flex-direction:column;align-items:center;gap:2px;color:${c.textSecondary};font-size:11px;cursor:pointer;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
                <span>Wishlist</span>
              </button>
              <button type="button" data-screen="${cartTarget.replace(/"/g, '&quot;')}" style="background:none;border:none;display:flex;flex-direction:column;align-items:center;gap:2px;color:${c.textPrimary};font-size:11px;font-weight:600;cursor:pointer;position:relative;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
                <span>Cart (2)</span>
              </button>
            </div>
          </div>
          <div style="max-width:${t.layoutDimensions.containerMaxWidth};margin:0 auto;padding:0 ${t.layoutDimensions.contentPadding} 6px;display:flex;align-items:center;gap:22px;flex-wrap:wrap;border-top:1px solid ${c.border};">
            <button type="button" data-screen="${shopTarget.replace(/"/g, '&quot;')}" style="height:34px;padding:0 14px;border-radius:8px;background:${c.primary};color:#fff;font-size:12px;font-weight:600;border:none;display:inline-flex;align-items:center;gap:8px;cursor:pointer;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
              <span>Browse Categories</span>
            </button>
            <nav style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">${topLinks}</nav>
          </div>
        </header>
        <main style="flex:1;padding:${t.layoutDimensions.contentPadding};max-width:${t.layoutDimensions.containerMaxWidth};width:100%;margin:0 auto;box-sizing:border-box;">
          ${innerHtml}
        </main>
        <footer style="background:${c.surface};border-top:1px solid ${c.border};padding:20px ${t.layoutDimensions.contentPadding};margin-top:24px;">
          <div style="max-width:${t.layoutDimensions.containerMaxWidth};margin:0 auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;font-size:12px;color:${c.textMuted};">
            <span>© ${new Date().getFullYear()} ${productName}. All rights reserved.</span>
            <div style="display:flex;gap:16px;"><span>Free Shipping</span><span>Secure Payments</span><span>30-Day Returns</span><span>24/7 Support</span></div>
          </div>
        </footer>
      </div>`;
    }

    return `<div data-shell="PublicLayout" style="width:100%;min-height:100vh;background:${c.background};color:${c.textPrimary};font-family:${t.typography.fontFamily};display:flex;flex-direction:column;box-sizing:border-box;">
      <header style="height:${t.layoutDimensions.headerHeight};padding:0 ${t.layoutDimensions.contentPadding};background:${c.surface};border-bottom:1px solid ${c.border};display:flex;align-items:center;justify-content:space-between;gap:16px;flex-shrink:0;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:28px;height:28px;border-radius:8px;background:linear-gradient(135deg, ${c.primary}, ${c.secondary});display:inline-flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px;">${productName.slice(0, 1).toUpperCase()}</span>
          <span style="font-size:${t.typography.sizes.lg};font-weight:700;color:${c.textPrimary};">${productName}</span>
        </div>
        <nav style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">${topLinks}</nav>
      </header>
      <main style="flex:1;padding:${t.layoutDimensions.contentPadding};max-width:${t.layoutDimensions.containerMaxWidth};width:100%;margin:0 auto;box-sizing:border-box;">
        ${innerHtml}
      </main>
    </div>`;
  }

  const portalHomeId = portalLayout.navItems[0]?.screenId || ''; 
  const roleInitials = portalLayout.userRole
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'U';
  const breadcrumbHtml = breadcrumb
    .map((b, idx) => {
      if (idx === breadcrumb.length - 1) {
        return `<span style="color:${c.textPrimary};font-weight:600;">${b}</span>`;
      }
      const targetScreen = idx === 0 ? portalHomeId : (portalLayout.navItems.find((item) => item.label === b)?.screenId || b);
      return `<button type="button" data-screen="${targetScreen.replace(/"/g, '&quot;')}" style="background:none;border:none;padding:0;margin:0;color:${c.textMuted};font-size:inherit;font-family:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px;">${b}</button><span style="color:${c.textMuted};margin:0 6px;">/</span>`;
    })
    .join('');

  return `<div data-shell="${portalLayout.layoutName}" style="width:100%;min-height:100vh;background:${c.background};color:${c.textPrimary};font-family:${t.typography.fontFamily};display:flex;flex-direction:column;box-sizing:border-box;">
    <header style="height:${t.layoutDimensions.headerHeight};padding:0 ${t.layoutDimensions.contentPadding};background:${c.surface};border-bottom:1px solid ${c.border};display:flex;align-items:center;justify-content:space-between;gap:16px;flex-shrink:0;">
      <div style="display:flex;align-items:center;gap:12px;">
        <span style="width:30px;height:30px;border-radius:8px;background:linear-gradient(135deg, ${c.primary}, ${c.secondary});display:inline-flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px;box-shadow:0 2px 10px rgba(124,58,237,0.35);">${productName.slice(0, 1).toUpperCase()}</span>
        <span style="font-size:${t.typography.sizes.lg};font-weight:700;color:${c.textPrimary};letter-spacing:-0.01em;">${productName}</span>
        <span style="${designSystem.components.badge};border-color:rgba(124,58,237,0.35);color:${c.textPrimary};background:rgba(124,58,237,0.12);">${portalLayout.portalName}</span>
      </div>
      <div style="display:flex;align-items:center;gap:12px;">
        <div style="display:flex;align-items:center;gap:8px;height:34px;padding:0 12px;border-radius:8px;background:${c.background};border:1px solid ${c.border};color:${c.textMuted};font-size:12px;min-width:200px;">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <span>Search ${portalLayout.portalName.toLowerCase()}...</span>
        </div>
        <span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.28);font-size:11px;font-weight:600;color:${c.success};">
          <span style="width:6px;height:6px;border-radius:999px;background:${c.success};"></span>Live
        </span>
        <span style="width:32px;height:32px;border-radius:8px;background:${c.surfaceElevated};border:1px solid ${c.border};display:inline-flex;align-items:center;justify-content:center;color:${c.textSecondary};position:relative;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
          <span style="position:absolute;top:6px;right:7px;width:6px;height:6px;border-radius:999px;background:${c.primary};"></span>
        </span>
        <div style="display:flex;align-items:center;gap:8px;padding:3px 10px 3px 4px;border-radius:999px;background:${c.surfaceElevated};border:1px solid ${c.border};">
          <span style="width:24px;height:24px;border-radius:999px;background:linear-gradient(135deg, ${c.primary}, ${c.secondary});color:#fff;font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;">${roleInitials}</span>
          <span style="font-size:11px;font-weight:600;color:${c.textPrimary};">${portalLayout.userRole}</span>
        </div>
      </div>
    </header>
    <div style="display:flex;flex:1;min-height:0;">
      <aside style="width:${t.layoutDimensions.sidebarWidth};background:${c.surface};border-right:1px solid ${c.border};padding:16px 12px;display:flex;flex-direction:column;justify-content:space-between;gap:16px;flex-shrink:0;box-sizing:border-box;">
        <div style="display:flex;flex-direction:column;gap:4px;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${c.textMuted};padding:4px 12px 8px;">${portalLayout.portalName}</div>
          ${navButtons}
        </div>
        <div style="padding:12px;border-radius:${t.borderRadius.lg};background:${c.surfaceElevated};border:1px solid ${c.border};display:flex;flex-direction:column;gap:6px;">
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:600;color:${c.textPrimary};">
            <span>Workspace Status</span>
            <span style="color:${c.success};">99.9%</span>
          </div>
          <div style="height:5px;border-radius:999px;background:${c.background};overflow:hidden;">
            <div style="width:84%;height:100%;border-radius:999px;background:linear-gradient(90deg, ${c.primary}, ${c.secondary});"></div>
          </div>
          <div style="font-size:10px;color:${c.textMuted};">${portalLayout.userRole} Access Active</div>
        </div>
      </aside>
      <main style="flex:1;padding:${t.layoutDimensions.contentPadding};overflow-y:auto;box-sizing:border-box;">
        <div style="margin-bottom:20px;padding-bottom:14px;border-bottom:1px solid ${c.border};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div style="font-size:${t.typography.sizes.xs};margin-bottom:4px;">${breadcrumbHtml}</div>
            <h1 style="margin:0;font-size:${t.typography.sizes.h1};font-weight:700;color:${c.textPrimary};line-height:${t.typography.lineHeights.tight};letter-spacing:-0.015em;">${screenName}</h1>
          </div>
        </div>
        ${innerHtml}
      </main>
    </div>
  </div>`;
}
