# POPOI Website-vs-Dashboard Generation Audit

## Root causes found

1. `src/app/api/generate/route.ts`
   - The HTML system prompt described the target as an `ENTERPRISE SAAS UI` regardless of the user's requested product.
   - Desktop web navigation was mandatory as a sidebar or application navbar, which encouraged workspace/dashboard chrome on public websites.
   - The screen-layout instruction prescribed SaaS patterns (KPI grids, stat strips, tables) too broadly.
   - The deterministic fallback (`generateMockHtml`) returned a generic application shell with a left sidebar and a settings form for most non-dashboard screens. If model HTML generation failed twice, a normal website page therefore became a dashboard-like screen.

2. `src/services/planning/pipeline.ts`
   - `detectProductType()` only recognized a narrow set of marketing website phrases. Generic requests such as "build a website" could fall through to `saas`.
   - The deterministic information-architecture builder created a `<Role> Dashboard` for every non-public role, including generic `User`/`Customer` roles, even for public websites.
   - The AI information-architecture prompt had a specific ecommerce rule but no equivalent public-website rule.

3. `src/services/prompts/uiScreenSystemPrompt.ts`
   - The system prompt began with an enterprise SaaS/dashboard-kit bias.
   - List/catalogue screens were instructed to include a three-stat strip even when metrics were not relevant.

4. `src/services/design-system/generator.ts`
   - Shared portal navigation used display labels as `data-screen` targets. The preview renderer can resolve names, but stable screen IDs are safer and avoid ambiguity when names repeat.

## Changes made

- Added public-website intent classification to the standard `/api/generate` path.
- Added a public website-specific HTML generation instruction: horizontal website navigation, no default admin sidebar, KPI cards, charts or data tables.
- Updated the structure-planning prompt so public websites default to website pages, not dashboards.
- Added a deterministic public-website fallback with a website navbar, hero/content sections and footer instead of the old admin sidebar/settings-form fallback.
- Updated PRD product-type detection for broader website wording.
- Updated PRD information-architecture instructions for public websites.
- Prevented generic User/Customer/Visitor dashboards from being created for public websites unless actual authenticated workspace requirements exist.
- Removed the automatic KPI/stat strip instruction from generic list/catalogue screens.
- Changed shared-shell navigation targets to stable screen IDs.

## Important scope note

The classification is intentionally heuristic. Hybrid products can contain both a public website and authenticated SaaS/admin portals. The PRD should explicitly describe those separate experiences. The classifier must not remove a real admin/customer workspace when the requirements justify it.

## Validation performed

- Reviewed the project source and traced both the standard prompt-to-screen path and the PRD pipeline.
- Ran the globally available TypeScript compiler in no-emit mode. A full project type-check/build could not be completed because this extracted project does not include `node_modules`; imports such as `next/server`, `zod`, React and Node typings are therefore unavailable in this environment.
- The compiler output contained dependency/type-resolution errors and existing type errors; no TypeScript parser/syntax diagnostics were reported for the edited files.
- Run `npm ci`, `npm run build`, and the PRD pipeline regression tests in the actual development environment before replacing the working project.

## Files changed

- `src/app/api/generate/route.ts`
- `src/services/planning/pipeline.ts`
- `src/services/prompts/uiScreenSystemPrompt.ts`
- `src/services/design-system/generator.ts`

## Security / packaging

The supplied archive contained `Aardha.ai/.env.local`. It has deliberately been excluded from the fixed archive so private API credentials are not redistributed. Restore environment variables locally using `.env.example`; if any real keys in the original file were shared or exposed, rotate them.
