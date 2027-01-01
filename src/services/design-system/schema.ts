import { z } from 'zod';

export const DesignTokensSchema = z.object({
  colors: z.object({
    primary: z.string(),
    primaryHover: z.string(),
    secondary: z.string(),
    background: z.string(),
    surface: z.string(),
    surfaceElevated: z.string(),
    textPrimary: z.string(),
    textSecondary: z.string(),
    textMuted: z.string(),
    border: z.string(),
    success: z.string(),
    warning: z.string(),
    error: z.string(),
    info: z.string(),
  }),
  typography: z.object({
    fontFamily: z.string(),
    monoFamily: z.string(),
    sizes: z.object({
      xs: z.string(),
      sm: z.string(),
      base: z.string(),
      lg: z.string(),
      xl: z.string(),
      h1: z.string(),
      h2: z.string(),
    }),
    weights: z.object({
      regular: z.number(),
      medium: z.number(),
      semibold: z.number(),
      bold: z.number(),
    }),
    lineHeights: z.object({
      tight: z.string(),
      normal: z.string(),
      relaxed: z.string(),
    }),
  }),
  spacingScale: z.array(z.string()), // 4px / 8px increments
  borderRadius: z.object({
    sm: z.string(),
    md: z.string(),
    lg: z.string(),
    xl: z.string(),
  }),
  shadows: z.object({
    sm: z.string(),
    md: z.string(),
  }),
  zIndex: z.object({
    sidebar: z.number(),
    header: z.number(),
    dropdown: z.number(),
    modal: z.number(),
    toast: z.number(),
  }),
  breakpoints: z.object({
    mobile: z.string(),
    tablet: z.string(),
    desktop: z.string(),
    wide: z.string(),
  }),
  layoutDimensions: z.object({
    headerHeight: z.string(),
    sidebarWidth: z.string(),
    containerMaxWidth: z.string(),
    contentPadding: z.string(),
    cardPadding: z.string(),
    inputHeight: z.string(),
    buttonHeight: z.string(),
  }),
});

export const PortalLayoutConfigSchema = z.object({
  layoutName: z.string(),
  portalName: z.string(),
  userRole: z.string(),
  layoutType: z.enum(['public', 'portal_sidebar', 'auth']),
  navItems: z.array(
    z.object({
      screenId: z.string(),
      label: z.string(),
      route: z.string(),
    })
  ),
});

export const DesignSystemSchema = z.object({
  name: z.string(),
  themeMode: z.enum(['dark', 'light']),
  paletteDescription: z.string().optional(),
  tokens: DesignTokensSchema,
  components: z.record(z.string(), z.string()),
  portalLayouts: z.array(PortalLayoutConfigSchema),
});

export type DesignSystem = z.infer<typeof DesignSystemSchema>;
export type PortalLayoutConfig = z.infer<typeof PortalLayoutConfigSchema>;
