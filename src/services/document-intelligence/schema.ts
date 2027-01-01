import { z } from 'zod';

export const RequirementTypeSchema = z.enum([
  'functional',
  'non_functional',
  'business_rule',
  'workflow',
  'integration',
  'security',
  'ui_ux',
]);

export const RequirementPrioritySchema = z.enum(['critical', 'high', 'medium', 'low']);

export const StructuredRequirementSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  type: RequirementTypeSchema.default('functional'),
  businessModule: z.string().min(1).default('Core'),
  userRole: z.string().min(1).default('User'),
  priority: RequirementPrioritySchema.default('medium'),
  preconditions: z.array(z.string()).default([]),
  mainWorkflow: z.array(z.string()).default([]),
  alternativeWorkflow: z.array(z.string()).default([]),
  businessRules: z.array(z.string()).default([]),
  validationRules: z.array(z.string()).default([]),
  acceptanceCriteria: z.array(z.string()).default([]),
  dependencies: z.array(z.string()).default([]),
  sourceSection: z.string().min(1),
  sourcePageRef: z.string().optional(),
});

export type StructuredRequirement = z.infer<typeof StructuredRequirementSchema>;

export const DocumentSectionSchema = z.object({
  id: z.string().min(1),
  heading: z.string().min(1),
  level: z.number().int().min(1).max(6),
  parentSectionId: z.string().nullable(),
  pageStart: z.number().int().min(1).optional(),
  pageEnd: z.number().int().min(1).optional(),
  tables: z.array(z.string()).default([]),
  lists: z.array(z.string()).default([]),
  labels: z.record(z.string(), z.string()).default({}),
  content: z.string(),
});

export type DocumentSection = z.infer<typeof DocumentSectionSchema>;

export const DocumentCoverageSchema = z.object({
  totalSections: z.number().int().min(0),
  coveredSections: z.number().int().min(0),
  coveragePercent: z.number().min(0).max(100),
  uncoveredSectionIds: z.array(z.string()),
  duplicatesRemoved: z.number().int().min(0),
  contradictions: z.array(z.string()),
  isComplete: z.boolean(),
  warning: z.string().optional(),
});

export type DocumentCoverage = z.infer<typeof DocumentCoverageSchema>;

export const DocumentIntelligenceOutputSchema = z.object({
  fileName: z.string().min(1),
  format: z.enum(['pdf', 'docx', 'txt', 'md', 'json']),
  totalPages: z.number().int().min(1),
  totalCharacters: z.number().int().min(0),
  outline: z.array(
    z.object({
      id: z.string(),
      heading: z.string(),
      level: z.number(),
      pageRef: z.string().optional(),
    })
  ),
  sections: z.array(DocumentSectionSchema),
  requirements: z.array(StructuredRequirementSchema),
  roles: z.array(z.string()),
  modules: z.array(z.string()),
  coverage: DocumentCoverageSchema,
});

export type DocumentIntelligenceOutput = z.infer<typeof DocumentIntelligenceOutputSchema>;
