import { z } from 'zod';

export const ClassifiedProductTypeSchema = z.enum([
  'public_website',
  'saas_application',
  'admin_dashboard',
  'ecommerce',
  'marketplace',
  'customer_portal',
  'enterprise_application',
  'mobile_application',
  'custom',
]);
export type ClassifiedProductType = z.infer<typeof ClassifiedProductTypeSchema>;

export const ClassifiedExperienceTypeSchema = z.enum([
  'public',
  'authenticated',
  'internal',
  'hybrid',
]);
export type ClassifiedExperienceType = z.infer<typeof ClassifiedExperienceTypeSchema>;

export const ProductClassificationSchema = z.object({
  productType: ClassifiedProductTypeSchema,
  experienceType: ClassifiedExperienceTypeSchema,
  customProductLabel: z.string().optional(),
  requiresDashboard: z.boolean(),
  requiresAuth: z.boolean(),
  requiresSidebar: z.boolean(),
});
export type ProductClassification = z.infer<typeof ProductClassificationSchema>;

// Stage A: product-understanding.json
export const ProductUnderstandingSchema = z.object({
  productName: z.string().min(1),
  purpose: z.string().min(1),
  businessModel: z.string().min(1),
  targetUsers: z.array(z.string()).min(1),
  userRoles: z.array(
    z.object({
      role: z.string().min(1),
      description: z.string().min(1),
      portalName: z.string().min(1),
    })
  ).min(1),
  businessObjectives: z.array(z.string()),
  functionalScope: z.array(z.string()),
  nonFunctionalRequirements: z.array(z.string()),
  constraints: z.array(z.string()),
  externalIntegrations: z.array(z.string()),
});
export type ProductUnderstanding = z.infer<typeof ProductUnderstandingSchema>;

// Stage B: information-architecture.json
export const IAScreenNodeSchema = z.object({
  screenId: z.string().min(1),
  name: z.string().min(1),
  route: z.string().min(1),
  parentScreenId: z.string().nullable(),
  module: z.string().min(1),
  submodule: z.string().optional(),
  portal: z.string().min(1),
  allowedRoles: z.array(z.string()).min(1),
  showInSidebar: z.boolean().default(true),
  requirementIds: z.array(z.string()).default([]),
});

export const IAPortalSchema = z.object({
  portalId: z.string().min(1),
  portalName: z.string().min(1),
  userRole: z.string().min(1),
  layoutType: z.enum(['public', 'portal_sidebar', 'auth']),
  baseRoute: z.string().min(1),
  modules: z.array(
    z.object({
      moduleName: z.string().min(1),
      submodules: z.array(z.string()).default([]),
      screenIds: z.array(z.string()),
    })
  ),
});

export const InformationArchitectureSchema = z.object({
  portals: z.array(IAPortalSchema).min(1),
  screens: z.array(IAScreenNodeSchema).min(1),
});
export type InformationArchitecture = z.infer<typeof InformationArchitectureSchema>;

// Stage C: user-flows.json
export const UserFlowStepSchema = z.object({
  stepNumber: z.number().int().min(1),
  screenId: z.string().min(1),
  screenName: z.string().min(1),
  userAction: z.string().min(1),
  systemResponse: z.string().min(1),
  decisionPoints: z.array(z.string()).default([]),
  validation: z.array(z.string()).default([]),
  successState: z.string().min(1),
  failureState: z.string().min(1),
  nextScreenId: z.string().nullable(),
  exitPath: z.string().optional(),
});

export const UserFlowSchema = z.object({
  flowId: z.string().min(1),
  flowName: z.string().min(1),
  userRole: z.string().min(1),
  startingScreenId: z.string().min(1),
  steps: z.array(UserFlowStepSchema).min(1),
});

export const UserFlowsOutputSchema = z.object({
  flows: z.array(UserFlowSchema).min(1),
});
export type UserFlowsOutput = z.infer<typeof UserFlowsOutputSchema>;

// Stage D: screen-inventory.json
export const ScreenInventoryItemSchema = z.object({
  screenId: z.string().min(1),
  screenName: z.string().min(1),
  userRole: z.string().min(1),
  portal: z.string().min(1),
  module: z.string().min(1),
  route: z.string().min(1),
  purpose: z.string().min(1),
  requirementIds: z.array(z.string()),
  dependencies: z.array(z.string()),
  navigationParentId: z.string().nullable(),
  priority: z.enum(['critical', 'high', 'medium', 'low']),
  screenType: z.enum([
    'public',
    'landing',
    'marketing',
    'auth',
    'dashboard',
    'list',
    'listing',
    'detail',
    'form',
    'settings',
    'analytics',
    'reports',
    'checkout',
    'profile',
    'custom',
  ]),
});

export const ScreenInventoryOutputSchema = z.object({
  screens: z.array(ScreenInventoryItemSchema).min(1),
});
export type ScreenInventoryItem = z.infer<typeof ScreenInventoryItemSchema>;
export type ScreenInventoryOutput = z.infer<typeof ScreenInventoryOutputSchema>;

// Stage E: screen-specifications/
export const ScreenSpecificationSchema = z.object({
  screenId: z.string().min(1),
  screenName: z.string().min(1),
  screenObjective: z.string().min(1),
  targetUser: z.string().min(1),
  applicationShell: z.string().min(1),
  headerStructure: z.string().min(1),
  sidebarStructure: z.string().min(1),
  breadcrumbHierarchy: z.array(z.string()),
  mainContentLayout: z.string().min(1),
  contentSections: z.array(z.string()).min(1),
  componentHierarchy: z.array(z.string()).min(1),
  dataRequirements: z.array(z.string()),
  buttonsAndActions: z.array(
    z.object({
      label: z.string(),
      actionType: z.enum(['navigate', 'submit', 'modal', 'filter', 'export']),
      targetScreenId: z.string().optional(),
      targetScreenName: z.string().optional(),
    })
  ),
  formsAndFields: z.array(
    z.object({
      formName: z.string(),
      fields: z.array(z.string()),
    })
  ),
  validationRules: z.array(z.string()),
  loadingStates: z.string().min(1),
  emptyStates: z.string().min(1),
  errorStates: z.string().min(1),
  successStates: z.string().min(1),
  responsiveBehaviour: z.string().min(1),
  navigationDestinations: z.array(
    z.object({
      label: z.string(),
      screenId: z.string(),
      screenName: z.string(),
      route: z.string(),
    })
  ),
  requirementIds: z.array(z.string()),
});
export type ScreenSpecification = z.infer<typeof ScreenSpecificationSchema>;
