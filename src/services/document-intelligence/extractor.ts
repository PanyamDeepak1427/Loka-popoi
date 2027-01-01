import { z } from 'zod';
import { parseDocumentIntoSections, type ParsedDocumentInput } from './parser';
import {
  DocumentIntelligenceOutputSchema,
  StructuredRequirementSchema,
  type DocumentIntelligenceOutput,
  type DocumentSection,
  type StructuredRequirement,
} from './schema';

export type SectionExtractorFn = (
  section: DocumentSection,
  outlineSummary: string
) => Promise<StructuredRequirement[]>;

function inferRoleFromText(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(admin|super\s*admin|administrator|moderator)\b/.test(lower)) return 'Admin';
  if (/\b(supplier|seller|vendor|manufacturer|merchant)\b/.test(lower)) return 'Supplier';
  if (/\b(buyer|customer|purchaser|contractor|client)\b/.test(lower)) return 'Buyer';
  if (/\b(driver|logistics|carrier|delivery\s*partner)\b/.test(lower)) return 'Logistics';
  if (/\b(guest|public|visitor)\b/.test(lower)) return 'Public';
  return 'User';
}

function inferPriorityFromText(text: string): StructuredRequirement['priority'] {
  const lower = text.toLowerCase();
  if (/\b(must|critical|mandatory|p0|essential|required)\b/.test(lower)) return 'critical';
  if (/\b(should|high|important|p1)\b/.test(lower)) return 'high';
  if (/\b(nice to have|optional|low|p3)\b/.test(lower)) return 'low';
  return 'medium';
}

function inferTypeFromText(text: string): StructuredRequirement['type'] {
  const lower = text.toLowerCase();
  if (/\b(auth|rbac|permission|encrypt|security|jwt|oauth)\b/.test(lower)) return 'security';
  if (/\b(api|webhook|erp|stripe|payment\s*gateway|integration|third-party)\b/.test(lower)) return 'integration';
  if (/\b(latency|performance|uptime|scalability|sla|load\s*time)\b/.test(lower)) return 'non_functional';
  if (/\b(workflow|journey|step\s*\d|flow|transition)\b/.test(lower)) return 'workflow';
  if (/\b(rule|policy|commission|tax|gst|minimum\s*order)\b/.test(lower)) return 'business_rule';
  return 'functional';
}

/**
 * Deterministic fallback extractor used when a section yields no AI items or
 * when running offline/unit tests without a live LLM credential.
 */
export function extractRequirementsDeterministically(section: DocumentSection, indexOffset: number): StructuredRequirement[] {
  const candidates = section.lists.length > 0
    ? section.lists.slice(0, 12)
    : section.content
        .split(/\n+/)
        .map((l) => l.trim())
        .filter((l) => l.length > 20)
        .slice(0, 8);

  if (candidates.length === 0 && section.content.trim()) {
    candidates.push(section.content.trim().slice(0, 300));
  }

  const pageRef =
    section.pageStart && section.pageEnd
      ? section.pageStart === section.pageEnd
        ? `p.${section.pageStart}`
        : `p.${section.pageStart}-${section.pageEnd}`
      : undefined;

  return candidates.map((line, idx) => {
    const cleanLine = line.replace(/^(?:[-*•]|\d+[.)])\s+/, '').trim();
    const role = section.labels['Role'] || section.labels['User Role'] || inferRoleFromText(`${section.heading} ${cleanLine}`);
    const mod = section.labels['Module'] || section.heading.replace(/^\d+(?:\.\d+)*\s*/, '').slice(0, 40) || 'Core';
    const rawReq = {
      id: `REQ-${String(indexOffset + idx + 1).padStart(3, '0')}`,
      title: cleanLine.split(/[:.—–-]/)[0].trim().slice(0, 80) || section.heading,
      description: cleanLine,
      type: inferTypeFromText(`${section.heading} ${cleanLine}`),
      businessModule: mod,
      userRole: role,
      priority: inferPriorityFromText(cleanLine),
      preconditions: [],
      mainWorkflow: [cleanLine],
      alternativeWorkflow: [],
      businessRules: [],
      validationRules: [],
      acceptanceCriteria: [`Verify "${cleanLine.slice(0, 70)}" works end-to-end.`],
      dependencies: [],
      sourceSection: section.heading,
      sourcePageRef: pageRef,
    };
    return StructuredRequirementSchema.parse(rawReq);
  });
}

/**
 * Hierarchical Document Intelligence pipeline:
 * 1. Parse full document into sections + outline
 * 2. Extract requirements section-by-section (batched)
 * 3. Consolidate, deduplicate, detect contradictions, and validate coverage
 */
export async function runDocumentIntelligence(
  input: ParsedDocumentInput,
  aiSectionExtractor?: SectionExtractorFn
): Promise<DocumentIntelligenceOutput> {
  const parsed = parseDocumentIntoSections(input);
  const outlineSummary = parsed.outline
    .map((o) => `${o.id}: ${o.heading}${o.pageRef ? ` (${o.pageRef})` : ''}`)
    .join('\n');

  const rawRequirements: StructuredRequirement[] = [];
  const uncoveredSectionIds: string[] = [];

  for (const section of parsed.sections) {
    let extracted: StructuredRequirement[] = [];
    if (aiSectionExtractor) {
      try {
        const aiItems = await aiSectionExtractor(section, outlineSummary);
        const valid = aiItems
          .map((item) => StructuredRequirementSchema.safeParse(item))
          .filter((r): r is { success: true; data: StructuredRequirement } => r.success)
          .map((r) => r.data);
        extracted = valid;
      } catch {
        // Fall through to deterministic section extraction so no section is silently dropped
      }
    }

    if (extracted.length === 0) {
      extracted = extractRequirementsDeterministically(section, rawRequirements.length);
    }

    if (extracted.length === 0) {
      uncoveredSectionIds.push(section.id);
    } else {
      rawRequirements.push(...extracted);
    }
  }

  // Deduplicate by normalized title + businessModule
  const seenKeys = new Set<string>();
  const consolidated: StructuredRequirement[] = [];
  let duplicatesRemoved = 0;

  for (const req of rawRequirements) {
    const key = `${req.businessModule.toLowerCase()}::${req.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
    if (seenKeys.has(key)) {
      duplicatesRemoved++;
      continue;
    }
    seenKeys.add(key);
    consolidated.push({
      ...req,
      id: `REQ-${String(consolidated.length + 1).padStart(3, '0')}`,
    });
  }

  // Simple contradiction check (e.g. same module/title with conflicting must vs optional)
  const contradictions: string[] = [];
  const byTitle = new Map<string, StructuredRequirement[]>();
  for (const r of consolidated) {
    const k = r.title.toLowerCase().trim();
    byTitle.set(k, [...(byTitle.get(k) || []), r]);
  }
  for (const [title, group] of byTitle.entries()) {
    const priorities = new Set(group.map((g) => g.priority));
    if (priorities.has('critical') && priorities.has('low')) {
      contradictions.push(`Conflicting priority for "${title}" across sections: ${group.map((g) => g.sourceSection).join(', ')}`);
    }
  }

  const totalSections = parsed.sections.length;
  const coveredSections = Math.max(0, totalSections - uncoveredSectionIds.length);
  const coveragePercent = totalSections > 0 ? Math.round((coveredSections / totalSections) * 100) : 100;
  const isComplete = uncoveredSectionIds.length === 0 && consolidated.length > 0;

  const roles = Array.from(new Set(consolidated.map((r) => r.userRole))).filter(Boolean);
  const modules = Array.from(new Set(consolidated.map((r) => r.businessModule))).filter(Boolean);

  const output = {
    fileName: input.fileName,
    format: input.format,
    totalPages: parsed.totalPages,
    totalCharacters: parsed.totalCharacters,
    outline: parsed.outline,
    sections: parsed.sections,
    requirements: consolidated,
    roles: roles.length > 0 ? roles : ['User'],
    modules: modules.length > 0 ? modules : ['Core'],
    coverage: {
      totalSections,
      coveredSections,
      coveragePercent,
      uncoveredSectionIds,
      duplicatesRemoved,
      contradictions,
      isComplete,
      warning: isComplete
        ? undefined
        : `${uncoveredSectionIds.length} section(s) yielded incomplete extraction: ${uncoveredSectionIds.join(', ')}`,
    },
  };

  return DocumentIntelligenceOutputSchema.parse(output);
}

export const SectionExtractorResponseSchema = z.object({
  requirements: z.array(StructuredRequirementSchema),
});
