export const UI_REFINEMENT_AUDIT_PROMPT = `# POPOI — UI Refinement and Quality Audit

Act as a Senior Product Designer, UX Architect and Frontend Quality Engineer.

Review all currently generated screens against the original PRD or user prompt.

**Do not regenerate the entire application.** Improve the existing screens while preserving the current visual identity, design system, components and overall layout.

### 1. Navigation Audit
- Verify every navigation button and destination (\`data-screen\` targets must match real screens).
- Ensure primary onboarding / entry flows (e.g., Login → Signup → Onboarding → Home/Dashboard) work correctly.
- Ensure all core app screens are accessible from navigation.
- Remove incorrect or duplicate navigation connections.
- Ensure back navigation works correctly.

### 2. Workflow Audit
- Verify create, edit, and delete workflows work end-to-end.
- Verify category/item creation and selection controls.
- Verify that summary totals and metrics update when records change.
- Verify that reports/analytics reflect actual data.
- Ensure form validation and error states are implemented.

### 3. Data Consistency
- Use consistent dates throughout the application.
- Use the currency specified in the PRD or user settings.
- Ensure calculations and metrics are consistent across all screens.
- Remove inconsistent placeholder data.

### 4. UI Quality
- Preserve the existing visual identity and requested theme (light or dark).
- Maintain consistent spacing, typography, border radius and shadows.
- Check alignment of cards, buttons, icons and navigation elements.
- Avoid unnecessary visual elements.
- Ensure text is readable and does not overflow.

### 5. Responsive Testing
Ensure layouts work cleanly at:
- Desktop: 1440px
- Laptop: 1280px
- Tablet: 768px
- Mobile: 390px

Ensure no overlapping, clipping, horizontal scrolling or broken navigation.

### 6. Final Validation
Produce or verify quality across:
- Issues identified and fixed.
- Navigation, workflow, and responsive checks.
- **Important:** Do not claim that an interaction or test works unless it has actually been implemented and verified. Preserve all existing working functionality.`;
