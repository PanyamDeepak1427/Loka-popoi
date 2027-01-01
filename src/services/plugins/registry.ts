export interface PopoiPluginSkill {
  id: string;
  name: string;
  appliesTo: ('ui' | 'code' | 'chat')[];
  instructions: string;
}

export interface PopoiPlugin {
  id: string;
  name: string;
  displayName: string;
  category: 'design' | 'security' | 'development' | 'testing';
  description: string;
  author: string;
  defaultEnabled: boolean;
  hasHooks?: boolean;
  skills: PopoiPluginSkill[];
}

export const BUILTIN_POPOI_PLUGINS: PopoiPlugin[] = [
  {
    id: 'frontend-design',
    name: 'frontend-design',
    displayName: 'Frontend Design Studio',
    category: 'design',
    description:
      'Distinctive, domain-grounded visual design with deliberate color/type tokens and zero generic AI template clichés.',
    author: 'POPOI / Anthropic Plugin Spec',
    defaultEnabled: true,
    skills: [
      {
        id: 'frontend-design:craft',
        name: 'frontend-design',
        appliesTo: ['ui'],
        instructions: [
          'Ground every visual choice in the product subject matter and audience rather than generic SaaS defaults.',
          'Define a compact, intentional 4–6 hex token palette and clear typographic hierarchy (< 80ch line length, distinct display vs body weights).',
          'Avoid AI clichés: no unnecessary ALL-CAPS eyebrows above every heading, no identical rounded-card grids everywhere, no decorative numbered markers unless content is truly sequential.',
          'Exercise restraint: spend visual boldness on one memorable focal point and keep supporting chrome quiet and disciplined.',
        ].join(' '),
      },
    ],
  },
  {
    id: 'security-guidance',
    name: 'security-guidance',
    displayName: 'Security Guidance & Secret Guard',
    category: 'security',
    description:
      'Scans generated code and HTML for leaked API keys, hardcoded credentials, eval/XSS risks, and unsafe patterns.',
    author: 'POPOI / Anthropic Plugin Spec',
    defaultEnabled: true,
    hasHooks: true,
    skills: [
      {
        id: 'security-guidance:secure-code',
        name: 'security-guidance',
        appliesTo: ['code', 'ui', 'chat'],
        instructions: [
          'Never embed API keys, tokens, or secrets in client-side code or HTML.',
          'Avoid eval(), new Function(), unescaped innerHTML assignment, and unsanitized shell/SQL string interpolation.',
          'Validate user inputs and enforce authorization checks on server endpoints.',
        ].join(' '),
      },
    ],
  },
  {
    id: 'code-review',
    name: 'code-review',
    displayName: 'Automated Code Review',
    category: 'development',
    description:
      'Reviews generated and modified code for correctness, edge cases, shallow nesting, and clean TypeScript types.',
    author: 'POPOI / Anthropic Plugin Spec',
    defaultEnabled: true,
    skills: [
      {
        id: 'code-review:standards',
        name: 'code-review',
        appliesTo: ['code', 'chat'],
        instructions: [
          'Check for null/undefined edge cases, proper async error handling, and strict TypeScript types.',
          'Reuse existing helpers instead of duplicating logic across components or routes.',
        ].join(' '),
      },
    ],
  },
  {
    id: 'code-simplifier',
    name: 'code-simplifier',
    displayName: 'Code Simplifier',
    category: 'development',
    description:
      'Simplifies overly complex code into small, single-purpose functions with early returns while preserving behavior.',
    author: 'POPOI / Anthropic Plugin Spec',
    defaultEnabled: false,
    skills: [
      {
        id: 'code-simplifier:refactor',
        name: 'code-simplifier',
        appliesTo: ['code'],
        instructions: [
          'Prefer shallow nesting, early returns, and concise single-purpose helpers without changing external behavior.',
        ].join(' '),
      },
    ],
  },
  {
    id: 'pr-review-toolkit',
    name: 'pr-review-toolkit',
    displayName: 'Verification & QA Toolkit',
    category: 'testing',
    description:
      'Enforces post-edit verification, regression checks, and accurate reporting of test coverage.',
    author: 'POPOI / Anthropic Plugin Spec',
    defaultEnabled: false,
    skills: [
      {
        id: 'pr-review-toolkit:verify',
        name: 'pr-review-toolkit',
        appliesTo: ['code', 'chat'],
        instructions: [
          'Verify modified files compile cleanly and never claim a test or workflow passed without actual execution.',
        ].join(' '),
      },
    ],
  },
];

export const DEFAULT_ENABLED_PLUGIN_IDS = BUILTIN_POPOI_PLUGINS
  .filter((p) => p.defaultEnabled)
  .map((p) => p.id);

export function getBuiltinPlugins(): PopoiPlugin[] {
  return BUILTIN_POPOI_PLUGINS;
}

export function buildActiveSkillPrompt(
  enabledPluginIds: string[] | undefined,
  context: 'ui' | 'code' | 'chat'
): string {
  const activeSet = new Set(
    enabledPluginIds && enabledPluginIds.length > 0 ? enabledPluginIds : DEFAULT_ENABLED_PLUGIN_IDS
  );
  const blocks: string[] = [];
  for (const plugin of BUILTIN_POPOI_PLUGINS) {
    if (!activeSet.has(plugin.id)) continue;
    for (const skill of plugin.skills) {
      if (skill.appliesTo.includes(context)) {
        blocks.push(`- [${plugin.displayName} / ${skill.name}]: ${skill.instructions}`);
      }
    }
  }
  if (blocks.length === 0) return '';
  return `\n\nACTIVE POPOI PLUGIN SKILLS:\n${blocks.join('\n')}`;
}
