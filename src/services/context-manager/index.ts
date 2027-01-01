import { type DesignSystem, type PortalLayoutConfig } from '../design-system/schema';
import { type StructuredRequirement } from '../document-intelligence/schema';
import {
  type InformationArchitecture,
  type ProductUnderstanding,
  type ScreenInventoryItem,
  type ScreenSpecification,
  type UserFlowsOutput,
} from '../planning/schemas';

export interface AssembledScreenContext {
  screen: ScreenInventoryItem;
  productUnderstanding: ProductUnderstanding;
  relevantRequirements: StructuredRequirement[];
  suppliedRequirementIds: string[];
  portalLayout: PortalLayoutConfig;
  spec: ScreenSpecification;
  relevantFlows: UserFlowsOutput['flows'];
  designSystem: DesignSystem;
  relatedRoutes: { screenId: string; screenName: string; route: string }[];
  missingContextWarnings: string[];
}

export function assembleScreenContext(opts: {
  screen: ScreenInventoryItem;
  understanding: ProductUnderstanding;
  requirements: StructuredRequirement[];
  ia: InformationArchitecture;
  flows: UserFlowsOutput;
  spec: ScreenSpecification;
  designSystem: DesignSystem;
}): AssembledScreenContext {
  const { screen, understanding, requirements, ia, flows, spec, designSystem } = opts;
  const missingContextWarnings: string[] = [];

  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const directReqs = spec.requirementIds
    .map((id) => reqById.get(id))
    .filter((r): r is StructuredRequirement => Boolean(r));

  // Add semantically relevant requirements matching same role + module without bloating context
  const semanticReqs = requirements.filter(
    (r) =>
      !spec.requirementIds.includes(r.id) &&
      r.userRole.toLowerCase() === screen.userRole.toLowerCase() &&
      r.businessModule.toLowerCase() === screen.module.toLowerCase()
  );

  const relevantRequirements = [...directReqs, ...semanticReqs].slice(0, 12);
  if (relevantRequirements.length === 0 && screen.screenType !== 'public' && screen.screenType !== 'auth') {
    missingContextWarnings.push(`No PRD requirements linked directly to "${screen.screenName}" (${screen.module}).`);
  }

  const portalLayout =
    designSystem.portalLayouts.find((p) => p.portalName === screen.portal) ||
    designSystem.portalLayouts[0];

  if (!portalLayout) {
    missingContextWarnings.push(`Missing portal layout for "${screen.portal}".`);
  }

  const relevantFlows = flows.flows.filter(
    (f) =>
      f.userRole.toLowerCase() === screen.userRole.toLowerCase() ||
      f.steps.some((st) => st.screenId === screen.screenId)
  );

  const relatedRoutes = ia.screens
    .filter((s) => s.portal === screen.portal || s.parentScreenId === screen.screenId || s.screenId === screen.navigationParentId)
    .map((s) => ({ screenId: s.screenId, screenName: s.name, route: s.route }));

  return {
    screen,
    productUnderstanding: understanding,
    relevantRequirements,
    suppliedRequirementIds: relevantRequirements.map((r) => r.id),
    portalLayout,
    spec,
    relevantFlows,
    designSystem,
    relatedRoutes,
    missingContextWarnings,
  };
}

/**
 * Identifies only the screens & flows affected when specific requirements change,
 * preventing unnecessary regeneration of unrelated screens.
 */
export function findAffectedScreensByRequirementChange(opts: {
  changedRequirementIds: string[];
  inventory: ScreenInventoryItem[];
  specs: ScreenSpecification[];
  flows: UserFlowsOutput;
}): { affectedScreenIds: string[]; affectedFlowIds: string[] } {
  const changed = new Set(opts.changedRequirementIds.map((id) => id.toUpperCase()));
  const affectedScreenSet = new Set<string>();

  for (const item of opts.inventory) {
    if (item.requirementIds.some((id) => changed.has(id.toUpperCase()))) {
      affectedScreenSet.add(item.screenId);
    }
  }
  for (const sp of opts.specs) {
    if (sp.requirementIds.some((id) => changed.has(id.toUpperCase()))) {
      affectedScreenSet.add(sp.screenId);
    }
  }

  const affectedFlowIds = opts.flows.flows
    .filter((f) => f.steps.some((st) => affectedScreenSet.has(st.screenId)))
    .map((f) => f.flowId);

  return {
    affectedScreenIds: Array.from(affectedScreenSet),
    affectedFlowIds,
  };
}
