# POPOI V2 — Complete Architecture Audit

> **Scope:** Full-stack audit of `Aardha.ai/src` covering Document Ingestion, PRD Planning, AI Model & Provider Orchestration, Context Management, Shared Design System, Screen Generation, Preview Rendering, Persistence, and QA/Testing.

---

## 1. Existing Architecture & Generation Flow

```
User Input (Prompt / PRDImportModal / WebsiteImportModal / CodeImportModal)
   │
   ├─► PRDImportModal.tsx
   │      ├─ Client-side mammoth (DOCX) / pdfjs-dist (PDF) / FileReader (TXT/MD)
   │      ├─ Artificial delays (1500ms + 1000ms) for fake "analyzing" / "designing"
   │      └─ Raw full text concatenated into single prompt -> POST /api/generate
   │
   ├─► BottomPrompt.tsx
   │      ├─ Intent check (chat vs generate vs website clone)
   │      └─ POST /api/chat or /api/generate or /api/fetch-website
   │
   ▼
POST /api/generate
   ├─ Phase 1: Single LLM call (`STRUCTURE_SYSTEM`) -> JSON screens[]
   ├─ Phase 2: Batched concurrent HTML generation (`buildScreenHtmlPrompt`)
   │           (each screen generated independently without shared design tokens or shell)
   └─ Fallback: On Phase 1/2 failure, silently returns hardcoded mock HTML
   │
   ▼
useStore.ts (Zustand + localStorage `stitch-ai-storage`)
   ├─ Screens + Connections + Chat History + Provider Keys (plaintext in localStorage)
   └─ Preview: previewSession.ts (localStorage + IndexedDB + BroadcastChannel) -> /preview
```

---

## 2. Confirmed Problems & Root Causes

| # | Area | Confirmed Problem | Root Cause in Code | Risk |
|---|------|-------------------|-------------------|------|
| 1 | **PRD Parsing & Ingestion** | `PRDImportModal.tsx` flattens all PDF/DOCX pages into one giant raw string (`fullText`), drops tables/headings/page references, and uses fake `setTimeout` delays (`1500ms`, `1000ms`) instead of real backend stages. | `PRDImportModal.tsx` lines 37–88 | **Critical** |
| 2 | **PRD Context Loss & Truncation** | Sending the entire 24-page PRD into a single prompt overflows smaller context windows; Phase 2 repeats a summary without structured requirement IDs or traceability. | `PRDImportModal.tsx` + `generate/route.ts` | **Critical** |
| 3 | **Missing Planning Pipeline** | POPOI jumps straight from raw PRD text to `STRUCTURE_SYSTEM` screen names without Product Understanding, Role-Based Information Architecture, User Flows, Screen Inventory, or Screen Specifications. | `generate/route.ts` lines 70–106 | **Critical** |
| 4 | **No Shared Design System or Portal Shells** | Every screen invents its own inline CSS, spacing, colors, header, and sidebar independently; role-specific portals (Buyer / Supplier / Admin) are not separated. | `generate/route.ts` `buildScreenHtmlPrompt` | **High** |
| 5 | **Silent Fallback Masking** | On Phase 1 or Phase 2 LLM errors, `generate/route.ts` catches the exception and returns hardcoded mock screens (`Aardha Dashboard` / `generateMockHtml`) marked as a successful build. | `generate/route.ts` `catch` blocks | **High** |
| 6 | **Provider & Billing Governance** | `gemini.ts` falls back across Gemini keys/models and even local `qwenChat` without explicit user approval; `providerKeys` are stored in plaintext in `localStorage` (`useStore.ts`); `Cloudflare Workers AI` has model listing in `/api/providers/models` but no execution adapter in `gemini.ts`. | `gemini.ts`, `useStore.ts`, `providers/models/route.ts` | **High** |
| 7 | **Estimated vs. Measured Usage** | `BottomPrompt.tsx` estimates tokens via `chars / 4` instead of using provider-reported `usage` metadata when available, and does not track `accessMode` (`managed` vs `byok`) or `requestId`. | `BottomPrompt.tsx`, `useStore.ts` | **Medium** |
| 8 | **No Visual/Structural Design QA Loop** | Screens are accepted immediately after generation without verifying header/sidebar consistency, overflow, broken `data-screen` links, or role navigation separation. | Missing `design-qa` service | **High** |
| 9 | **No Resumable Stage Persistence** | If any stage fails mid-way during a 24-page PRD build, the user loses progress and must restart from scratch. | `PRDImportModal.tsx`, `useStore.ts` | **Medium** |

---

## 3. Files Requiring Changes & New Services

### New Services & Modules
- `src/services/document-intelligence/` — Hierarchical document parser (DOCX, PDF, TXT, MD), outline builder, section-by-section requirement extractor, deduplication, coverage validator, and schema validation.
- `src/services/planning/` — 5-stage Design Planning Pipeline (`ProductUnderstanding`, `InformationArchitecture`, `UserFlows`, `ScreenInventory`, `ScreenSpecifications`).
- `src/services/design-system/` — Shared `design-system.json` generator, spacing/typography/color tokens, reusable component primitives, and role-based portal shells (`PublicLayout`, `BuyerLayout`, `SupplierLayout`, `AdminLayout`, etc.).
- `src/services/context-manager/` — Per-screen context assembler (relevant requirements, role, portal, IA, flow, spec, design system, traceability).
- `src/services/design-qa/` — Structural & functional HTML/DOM validator + bounded auto-correction loop + explicit screen generation status (`passed`, `needs_correction`, `failed`, `fallback_generated`).
- `src/services/model-gateway/` — Unified `ModelRequest` gateway, provider adapters (including Cloudflare Workers AI), capability validation, BYOK/managed fallback guardrails, and redaction.

### Modified Existing Files
- `src/types/index.ts` & `src/types/pipeline.ts` — Pipeline artifact types, screen status, requirement traceability.
- `src/store/useStore.ts` — Project Memory (`prdProjectMemory`) persisting requirements, IA, flows, specs, design system, and stage checkpoints.
- `src/app/api/prd-pipeline/route.ts` — Multi-stage resumable backend API executing real stages (no artificial delays).
- `src/app/api/generate/route.ts` — Dependency-aware generation using shared design system, portal shells, context manager, and Design QA (preserving backward compatibility for quick prompts).
- `src/components/modals/PRDImportModal.tsx` — Real 8-step reviewable PRD workflow (Upload → Analysis → Structure → Flows → Design System → Specs → Generate → Design QA) with retry/resume.

---

## 4. Recommended Architecture & Backward Compatibility

- **Backward Compatibility:** Existing `Screen`, `Connection`, `Project`, `WorkPlaceDashboard`, `TestRunModal`, `CodeWorkspace`, `/preview`, and quick natural-language prompts in `BottomPrompt.tsx` remain 100% functional.
- **Additive Persistence:** `useStore.ts` adds optional `projectMemory` fields so existing saved `localStorage` projects load without migration breakage.
- **Incremental Rollout:** All new services live under `src/services/*` with clean TypeScript interfaces and schema validation, tested via an automated test suite after each phase.
