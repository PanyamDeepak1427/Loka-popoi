import { ALL_PROVIDERS } from './providers';

export type EngineeringTask =
  | 'Design'
  | 'Development'
  | 'Testing'
  | 'Chat & Planning'
  | 'Code Review'
  | 'Deployment';

export interface ModelCapabilityProfile {
  modelId: string;
  modelName: string;
  provider: string;
  tier: 'free' | 'paid';
  qualityScore: number; // 1 - 100
  speedScore: number; // 1 - 100
  speedLabel: 'Instant' | 'Fast' | 'Balanced' | 'Deep';
  costTier: 'Free' | '$' | '$$' | '$$$';
  costPer1MTokens: number; // USD blended estimate, 0 for free
  contextWindow: string;
  capabilities: string[];
  bestFor: EngineeringTask[];
  summary: string;
}

const KNOWN_PROFILES: Record<string, Omit<ModelCapabilityProfile, 'modelId' | 'modelName' | 'provider' | 'tier'>> = {
  'openrouter:z-ai/glm-5.3:free': {
    qualityScore: 89,
    speedScore: 84,
    speedLabel: 'Fast',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['UI Design', 'Full-Stack Code', 'Structured JSON'],
    bestFor: ['Design', 'Development'],
    summary: 'Strong layout & component synthesis at zero cost.',
  },
  'openrouter:meta/muse-ember-1.1:free': {
    qualityScore: 82,
    speedScore: 95,
    speedLabel: 'Instant',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['Fast Chat', 'Rapid Prototyping', 'Copywriting'],
    bestFor: ['Chat & Planning', 'Design'],
    summary: 'Ultra-fast conversational planning and rapid UI drafts.',
  },
  'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free': {
    qualityScore: 93,
    speedScore: 76,
    speedLabel: 'Balanced',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '256K',
    capabilities: ['Deep Reasoning', 'Architecture', 'Complex Code', 'QA'],
    bestFor: ['Development', 'Code Review', 'Testing'],
    summary: 'Flagship 550B reasoning model for complex engineering & debugging.',
  },
  'openrouter:nvidia/nemotron-3.5-super-vl:free': {
    qualityScore: 90,
    speedScore: 82,
    speedLabel: 'Fast',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['Vision / Multimodal', 'UI Inspection', 'Design QA'],
    bestFor: ['Design', 'Testing'],
    summary: 'Multimodal vision-language model ideal for UI/visual design checks.',
  },
  'openrouter:perplexity/pplx-decider-v1.3:free': {
    qualityScore: 88,
    speedScore: 86,
    speedLabel: 'Fast',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['Evaluation', 'Code Review', 'Test Generation'],
    bestFor: ['Testing', 'Code Review', 'Deployment'],
    summary: 'Specialized evaluation and verification model for QA & reviews.',
  },
  'gemini-4-hydrogen': {
    qualityScore: 95,
    speedScore: 86,
    speedLabel: 'Fast',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '1M',
    capabilities: ['1M Context', 'Full-Stack Code', 'UI Design', 'Architecture'],
    bestFor: ['Design', 'Development', 'Chat & Planning'],
    summary: 'Massive 1M context window for multi-screen apps and whole-repo edits.',
  },
  'gemini-3-flash-preview': {
    qualityScore: 88,
    speedScore: 94,
    speedLabel: 'Instant',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '1M',
    capabilities: ['Fast Iteration', 'UI Generation', 'Chat'],
    bestFor: ['Design', 'Chat & Planning'],
    summary: 'Low-latency Gemini model for fast UI iterations and chat.',
  },
  'gemini-3.5-flash-lite': {
    qualityScore: 83,
    speedScore: 97,
    speedLabel: 'Instant',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '512K',
    capabilities: ['Instant Replies', 'Lightweight Edits'],
    bestFor: ['Chat & Planning', 'Deployment'],
    summary: 'Lightweight ultra-fast responses for quick edits and status checks.',
  },
  'gemini-3.1-flash-lite': {
    qualityScore: 81,
    speedScore: 96,
    speedLabel: 'Instant',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '512K',
    capabilities: ['Instant Chat', 'Quick Fixes'],
    bestFor: ['Chat & Planning'],
    summary: 'Fast, efficient model for quick Q&A and minor tweaks.',
  },
  'llama-3.3-70b-versatile': {
    qualityScore: 88,
    speedScore: 96,
    speedLabel: 'Instant',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['High-Speed Code', 'General Engineering'],
    bestFor: ['Development', 'Chat & Planning'],
    summary: 'Groq-accelerated 70B model with near-instant token throughput.',
  },
  'llama-3.1-8b-instant': {
    qualityScore: 76,
    speedScore: 99,
    speedLabel: 'Instant',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['Sub-second Chat', 'Classification'],
    bestFor: ['Chat & Planning'],
    summary: 'Fastest instant model for simple queries and routing.',
  },
  'mixtral-8x7b-32768': {
    qualityScore: 82,
    speedScore: 91,
    speedLabel: 'Fast',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '32K',
    capabilities: ['MoE Coding', 'Code Review'],
    bestFor: ['Code Review', 'Development'],
    summary: 'Balanced mixture-of-experts model for code review and scripts.',
  },
  'nvidia/nemotron-3-ultra-550b-a55b': {
    qualityScore: 94,
    speedScore: 78,
    speedLabel: 'Balanced',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '256K',
    capabilities: ['Deep Reasoning', 'System Architecture', 'Complex Refactors'],
    bestFor: ['Development', 'Code Review', 'Testing'],
    summary: 'NVIDIA NIM flagship for deep architectural & multi-file reasoning.',
  },
  'nvidia/nemotron-3.5-lightning': {
    qualityScore: 87,
    speedScore: 95,
    speedLabel: 'Instant',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['Fast Testing', 'Rapid Codegen', 'Chat'],
    bestFor: ['Testing', 'Chat & Planning'],
    summary: 'High-speed Nemotron variant tuned for rapid test & chat loops.',
  },
  'nvidia/nemotron-3.5-super-vl': {
    qualityScore: 90,
    speedScore: 83,
    speedLabel: 'Fast',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['Vision / UI Audit', 'Design Fidelity'],
    bestFor: ['Design', 'Testing'],
    summary: 'Vision-capable Nemotron model for design inspection and visual QA.',
  },
  '@cf/qwen/qwen2.5-coder-32b-instruct': {
    qualityScore: 90,
    speedScore: 88,
    speedLabel: 'Fast',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['Dedicated Coding', 'TypeScript', 'Refactoring'],
    bestFor: ['Development', 'Code Review'],
    summary: 'Purpose-built coding model for TypeScript, React, and bug fixes.',
  },
  'DeepSeek-R1': {
    qualityScore: 94,
    speedScore: 72,
    speedLabel: 'Deep',
    costTier: 'Free',
    costPer1MTokens: 0,
    contextWindow: '128K',
    capabilities: ['Step-by-Step Reasoning', 'Root Cause Analysis'],
    bestFor: ['Code Review', 'Testing', 'Development'],
    summary: 'Deep reasoning model suited for root-cause debugging and QA.',
  },
  'gpt-4o': {
    qualityScore: 95,
    speedScore: 86,
    speedLabel: 'Fast',
    costTier: '$$',
    costPer1MTokens: 5.0,
    contextWindow: '128K',
    capabilities: ['Multimodal', 'Full-Stack Code', 'UI Design'],
    bestFor: ['Design', 'Development', 'Chat & Planning'],
    summary: 'Versatile flagship model with strong UI and code generation.',
  },
  'gpt-4o-mini': {
    qualityScore: 85,
    speedScore: 95,
    speedLabel: 'Instant',
    costTier: '$',
    costPer1MTokens: 0.3,
    contextWindow: '128K',
    capabilities: ['Cost-Effective', 'Fast Chat', 'Simple Edits'],
    bestFor: ['Chat & Planning', 'Deployment'],
    summary: 'Low-cost, high-speed model for routine tasks and deployment checks.',
  },
  'o3-mini': {
    qualityScore: 93,
    speedScore: 79,
    speedLabel: 'Balanced',
    costTier: '$$',
    costPer1MTokens: 2.2,
    contextWindow: '200K',
    capabilities: ['STEM Reasoning', 'Algorithmic Code', 'Testing'],
    bestFor: ['Testing', 'Code Review', 'Development'],
    summary: 'Focused reasoning model for complex logic and test verification.',
  },
  'claude-3-7-sonnet-latest': {
    qualityScore: 98,
    speedScore: 84,
    speedLabel: 'Fast',
    costTier: '$$$',
    costPer1MTokens: 7.5,
    contextWindow: '200K',
    capabilities: ['Best-in-Class Coding', 'UI Craft', 'Large Refactors'],
    bestFor: ['Development', 'Design', 'Code Review'],
    summary: 'Top-tier software engineering and clean UI architecture model.',
  },
  'claude-3-5-haiku-latest': {
    qualityScore: 86,
    speedScore: 95,
    speedLabel: 'Instant',
    costTier: '$',
    costPer1MTokens: 1.0,
    contextWindow: '200K',
    capabilities: ['Fast Code Edits', 'Quick Reviews'],
    bestFor: ['Chat & Planning', 'Testing'],
    summary: 'Fast, economical Claude model for rapid iteration.',
  },
  'deepseek-chat': {
    qualityScore: 92,
    speedScore: 88,
    speedLabel: 'Fast',
    costTier: '$',
    costPer1MTokens: 0.55,
    contextWindow: '128K',
    capabilities: ['High-Value Coding', 'API & Backend'],
    bestFor: ['Development', 'Deployment'],
    summary: 'High code quality at very low token cost.',
  },
  'deepseek-reasoner': {
    qualityScore: 95,
    speedScore: 74,
    speedLabel: 'Deep',
    costTier: '$',
    costPer1MTokens: 1.1,
    contextWindow: '128K',
    capabilities: ['Deep Reasoning', 'Security & Logic Audit'],
    bestFor: ['Code Review', 'Testing'],
    summary: 'Deep reasoning at low cost for security, logic, and bug analysis.',
  },
  'mistral-large-latest': {
    qualityScore: 90,
    speedScore: 84,
    speedLabel: 'Fast',
    costTier: '$$',
    costPer1MTokens: 4.0,
    contextWindow: '128K',
    capabilities: ['Multilingual', 'Enterprise Logic', 'Structured Output'],
    bestFor: ['Development', 'Deployment'],
    summary: 'Reliable enterprise model for structured APIs and deployment.',
  },
  'codestral-latest': {
    qualityScore: 91,
    speedScore: 90,
    speedLabel: 'Fast',
    costTier: '$',
    costPer1MTokens: 0.9,
    contextWindow: '256K',
    capabilities: ['Dedicated Coding', '256K Context', 'Autocomplete'],
    bestFor: ['Development', 'Code Review'],
    summary: 'Specialized coding model with 256K repository context.',
  },
};

export function inferModelProfile(
  modelId: string,
  modelName: string,
  provider: string,
  tier: 'free' | 'paid'
): ModelCapabilityProfile {
  const known = KNOWN_PROFILES[modelId];
  if (known) {
    return { modelId, modelName, provider, tier, ...known };
  }

  const lower = `${modelId} ${modelName}`.toLowerCase();
  const isCoder = /coder|codestral|code|sonnet|dev/.test(lower);
  const isVision = /vl|vision|multimodal|4o|gemini/.test(lower);
  const isFast = /flash|lite|mini|haiku|instant|lightning|8b|fast/.test(lower);
  const isReasoner = /r1|reason|ultra|550b|o3|o1|decider/.test(lower);

  const capabilities: string[] = [];
  if (isCoder) capabilities.push('Full-Stack Code');
  if (isVision) capabilities.push('Vision / UI');
  if (isFast) capabilities.push('Low Latency');
  if (isReasoner) capabilities.push('Deep Reasoning');
  if (capabilities.length === 0) capabilities.push('General Engineering');

  const bestFor: EngineeringTask[] = [];
  if (isVision || /design|ui/.test(lower)) bestFor.push('Design');
  if (isCoder || isReasoner) bestFor.push('Development', 'Code Review');
  if (isReasoner || /test|eval/.test(lower)) bestFor.push('Testing');
  if (isFast) bestFor.push('Chat & Planning');
  if (bestFor.length === 0) bestFor.push('Development', 'Chat & Planning');

  return {
    modelId,
    modelName,
    provider,
    tier,
    qualityScore: isReasoner ? 91 : isCoder ? 89 : isFast ? 83 : 85,
    speedScore: isFast ? 94 : isReasoner ? 76 : 84,
    speedLabel: isFast ? 'Instant' : isReasoner ? 'Deep' : 'Fast',
    costTier: tier === 'free' ? 'Free' : isFast ? '$' : '$$',
    costPer1MTokens: tier === 'free' ? 0 : isFast ? 0.8 : 3.5,
    contextWindow: lower.includes('gemini') ? '1M' : '128K',
    capabilities,
    bestFor: Array.from(new Set(bestFor)),
    summary: `${provider} ${tier === 'free' ? 'free-tier' : 'pro'} model suited for ${bestFor.slice(0, 2).join(' & ')}.`,
  };
}

export function getAllModelCapabilities(
  providerModels: Record<string, { id: string; name: string }[]> = {}
): ModelCapabilityProfile[] {
  const seen = new Set<string>();
  const profiles: ModelCapabilityProfile[] = [];

  for (const prov of ALL_PROVIDERS) {
    const customList = providerModels[prov.name];
    const models = customList?.length ? customList : prov.defaultModels;
    for (const m of models) {
      const key = `${prov.name}::${m.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      profiles.push(inferModelProfile(m.id, m.name, prov.name, prov.tier));
    }
  }

  return profiles;
}

export function classifyEngineeringTask(prompt: string, isCode: boolean, isChatOnly: boolean): EngineeringTask {
  const p = prompt.toLowerCase();
  if (isChatOnly) return 'Chat & Planning';
  if (/test|qa|bug|audit|seo|accessibility|security|playwright|lighthouse|regression/.test(p)) {
    return 'Testing';
  }
  if (/review|refactor|clean|optimize|lint|typecheck|quality/.test(p)) {
    return 'Code Review';
  }
  if (/deploy|build|docker|ci|cd|vercel|cloudflare|publish|release/.test(p)) {
    return 'Deployment';
  }
  if (isCode || /api|backend|database|auth|endpoint|function|state|store|logic|typescript/.test(p)) {
    return 'Development';
  }
  return 'Design';
}

export interface ModelRecommendation {
  task: EngineeringTask;
  recommended: ModelCapabilityProfile;
  runnerUp?: ModelCapabilityProfile;
  fastestFree?: ModelCapabilityProfile;
  reason: string;
}

export function recommendModelForTask(opts: {
  task: EngineeringTask;
  providerModels?: Record<string, { id: string; name: string }[]>;
  connectedProviders?: string[];
  preferFree?: boolean;
}): ModelRecommendation {
  const all = getAllModelCapabilities(opts.providerModels);
  const connected = new Set(opts.connectedProviders || []);
  const connectedPool = connected.size > 0 ? all.filter((m) => connected.has(m.provider)) : [];
  const candidates = connectedPool.length > 0 ? connectedPool : all;

  const scored = candidates
    .map((m) => {
      let score = m.qualityScore * 0.65 + m.speedScore * 0.2;
      if (m.bestFor.includes(opts.task)) score += 16;
      if (connected.has(m.provider)) score += 8;
      if (opts.preferFree && m.tier === 'free') score += 10;
      if (m.tier === 'free') score += 2;
      return { profile: m, score };
    })
    .sort((a, b) => b.score - a.score);

  const recommended = scored[0]?.profile || candidates[0];
  const runnerUp = scored.find((s) => s.profile.modelId !== recommended.modelId)?.profile;
  const fastestFree = candidates
    .filter((m) => m.tier === 'free' && m.bestFor.includes(opts.task))
    .sort((a, b) => b.speedScore - a.speedScore)[0] ||
    candidates.filter((m) => m.tier === 'free').sort((a, b) => b.speedScore - a.speedScore)[0];

  const reason = `Best for ${opts.task}: ${recommended.modelName} (${recommended.qualityScore}/100 quality, ${recommended.speedLabel.toLowerCase()} speed, ${recommended.costTier} cost).`;

  return { task: opts.task, recommended, runnerUp, fastestFree, reason };
}

export function estimateCostUsd(modelId: string, inputTokens: number, outputTokens: number): number {
  const known = KNOWN_PROFILES[modelId];
  const rate = known ? known.costPer1MTokens : 0;
  if (!rate) return 0;
  return ((inputTokens + outputTokens) / 1_000_000) * rate;
}
