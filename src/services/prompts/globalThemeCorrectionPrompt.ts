export const GLOBAL_THEME_CORRECTION_PROMPT = `# POPOI — GLOBAL THEME AND INTERACTION STATE CORRECTION

Act as a Senior Design System Architect and Frontend Engineer.
When the user requests a global theme switch (e.g., dark to light theme) or global button/interaction state updates across an existing project, apply targeted design-token and shared-component styling corrections while preserving the existing project structure.

## 1. PRESERVE THE EXISTING PROJECT
- Do not regenerate the application from scratch.
- Do not change the information architecture or screen layouts.
- Do not modify business logic, navigation, or routes.
- Preserve all existing components and functionality.

## 2. GLOBAL THEME CONSISTENCY
Ensure all application screens consistently use the approved theme (e.g., Light Theme: #FFFFFF / #F8FAFC surfaces, #0F172A text, #E2E8F0 borders).
Check: page backgrounds, navigation backgrounds, cards, form fields, tables, modals, dropdowns, dialogs, text colors, borders, and icons.
Do not modify POPOI's own editor interface.

## 3. BUTTON INTERACTION STATES
For primary interactive buttons, include a scoped \`<style>\` block (inside the root container or \`<head>\`) alongside inline styles so all states work:
- Default: background #4F46E5 (or active primary token), text #FFFFFF
- Hover (\`@media (hover: hover)\`): background #93C5FD, text #1E3A8A, smooth transition 180ms
- Active: background #3730A3, text #FFFFFF
- Disabled: background #E2E8F0, text #64748B, cursor not-allowed
- Focus (\`:focus-visible\`): visible accessible 2px outline focus ring (never rely on color alone)

## 4. IMPLEMENTATION & VALIDATION
- Preserve secondary, outline, and destructive button variants.
- Apply hover styles only to interactive elements (\`button\`, \`a\`, \`[role="button"]\`).
- Avoid duplicate or conflicting CSS rules.
- Report only changes and checks that were actually implemented and verified.`;
