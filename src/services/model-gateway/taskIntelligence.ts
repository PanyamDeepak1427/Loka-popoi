import { ALL_PROVIDERS } from '@/lib/providers';
import { inferModelProfile, type ModelCapabilityProfile } from '@/lib/modelIntelligence';
import { getModelCooldownMs, getModelHealth } from './health';

export type SmartTaskType =
  | 'prd_analysis'
  | 'application_planning'
  | 'ui_generation'
  | 'small_ui_repair'
  | 'code_generation'
  | 'code_modification'
  | 'debugging'
  | 'website_analysis'
  | 'image_generation'
  | 'general_conversation'
  | 'structured_data_extraction';

export interface AuthorizedCandidate {
  providerId: string;
  modelId: string;
  accessMode: 'managed' | 'byok' | 'local';
  credentialRef?: string;
  apiKey?: string;
}

export interface RankedCandidate extends AuthorizedCandidate {
  profile: ModelCapabilityProfile;
  score: number;
  cooldownRemainingMs: number;
  successRate: number;
  avgLatencyMs: number;
  reason: string;
}

export interface SmartSelectionPlan {
  taskType: SmartTaskType;
  selected: RankedCandidate | null;
  backups: RankedCandidate[];
  allRanked: RankedCandidate[];
  selectionReason: string;
  filteredOutReasons: string[];
}

export function classifyTaskType(
  prompt: string,
  opts?: {
    isCode?: boolean;
    isChatOnly?: boolean;
    jsonMode?: boolean;
    requiresVision?: boolean;
    responseModalities?: ('TEXT' | 'IMAGE')[];
    hasUrl?: boolean;
    explicitTaskType?: string;
  }
): SmartTaskType {
  const explicit = (opts?.explicitTaskType || '').toLowerCase();
  const p = (prompt || '').toLowerCase();

  if (explicit === 'small_ui_repair') return 'small_ui_repair';
  if (explicit === 'website_analysis') return 'website_analysis';
  if (explicit === 'ui_generation') return 'ui_generation';

  if (opts?.responseModalities?.includes('IMAGE') || /\b(generate\s+image|create\s+image|illustration|logo\s+image|banner\s+image)\b/.test(p)) {
    return 'image_generation';
  }
  if (explicit === 'prd' || /\b(prd|product\s+requirements|requirements\s+document|user\s+stories|acceptance\s+criteria)\b/.test(p)) {
    return 'prd_analysis';
  }
  if (opts?.hasUrl || /\b(clone\s+website|scrape|website\s+analysis|analyze\s+url|https?:\/\/)\b/.test(p)) {
    return 'website_analysis';
  }
  if (explicit === 'planning' || /\b(architecture|plan\s+the\s+app|information\s+architecture|roadmap|database\s+schema|system\s+design)\b/.test(p)) {
    return 'application_planning';
  }
  if (/\b(debug|fix\s+bug|stack\s*trace|error|exception|typescript\s+error|failing\s+test|broken)\b/.test(p)) {
    return 'debugging';
  }
  if (opts?.jsonMode && /\b(extract|parse|schema|json|structured)\b/.test(p)) {
    return 'structured_data_extraction';
  }
  if (opts?.isCode && /\b(modify|edit|update|refactor|change|fix|add\s+function)\b/.test(p)) {
    return 'code_modification';
  }
  if (opts?.isCode || /\b(api|endpoint|backend|frontend|component|typescript|python|sql|write\s+code|implement)\b/.test(p)) {
    return 'code_generation';
  }
  if (opts?.isChatOnly || /\b(explain|what\s+is|how\s+does|hello|hi|help\s+me\s+understand)\b/.test(p)) {
    return 'general_conversation';
  }
  return 'ui_generation';
}

function parseContextTokens(ctx: string): number {
  const m = ctx.toUpperCase().match(/^(\d+(?:\.\d+)?)(K|M)?$/);
  if (!m) return 128_000;
  const num = Number(m[1]);
  if (m[2] === 'M') return num * 1_000_000;
  if (m[2] === 'K') return num * 1_000;
  return num;
}

function scoreCandidateForTask(
  candidate: AuthorizedCandidate,
  profile: ModelCapabilityProfile,
  taskType: SmartTaskType,
  opts?: { requiresVision?: boolean; requiresImageOutput?: boolean; jsonMode?: boolean; estimatedInputTokens?: number }
): { eligible: boolean; excludeReason?: string; score: number; reason: string } {
  const lowerId = candidate.modelId.toLowerCase();

  if (
    !opts?.requiresImageOutput &&
    /\b(tts|whisper|embedding|embed|aqa|moderation|guard|prompt-guard|audio|realtime|transcribe|imagen)\b/i.test(lowerId)
  ) {
    return { eligible: false, excludeReason: `${candidate.modelId} is a specialized non-text/TTS/embedding model`, score: 0, reason: '' };
  }
  const isVisionCapable =
    candidate.providerId === 'Google AI Studio' ||
    /\b(gemini|gpt-4o|gpt-4-turbo|gpt-4\.1|claude-3|claude-sonnet-4|claude-opus-4|vision|vl|omni)\b/i.test(lowerId) ||
    profile.capabilities.some((c) => /vision|multimodal/i.test(c));

  if (opts?.requiresVision && !isVisionCapable) {
    return { eligible: false, excludeReason: `${candidate.modelId} lacks vision capability`, score: 0, reason: '' };
  }

  if (opts?.requiresImageOutput && candidate.providerId !== 'Google AI Studio' && !/image|imagen|flash-image/i.test(lowerId)) {
    return { eligible: false, excludeReason: `${candidate.modelId} does not support image output`, score: 0, reason: '' };
  }

  const ctxTokens = parseContextTokens(profile.contextWindow);
  if (opts?.estimatedInputTokens && opts.estimatedInputTokens > ctxTokens * 0.9) {
    return {
      eligible: false,
      excludeReason: `${candidate.modelId} context (${profile.contextWindow}) too small for input`,
      score: 0,
      reason: '',
    };
  }

  const cooldownMs = getModelCooldownMs(candidate.providerId, candidate.modelId);
  if (cooldownMs > 0) {
    return {
      eligible: false,
      excludeReason: `${candidate.modelId} in cooldown (${Math.ceil(cooldownMs / 1000)}s remaining)`,
      score: 0,
      reason: '',
    };
  }

  const health = getModelHealth(candidate.providerId, candidate.modelId);
  let score = 0;

  // Task capability weighting
  switch (taskType) {
    case 'prd_analysis':
    case 'application_planning':
      score += profile.qualityScore * 0.65 + (ctxTokens >= 256_000 ? 15 : 5) + profile.speedScore * 0.15;
      if (profile.bestFor.includes('Chat & Planning') || profile.bestFor.includes('Development')) score += 10;
      break;
    case 'ui_generation':
    case 'website_analysis':
      score += profile.qualityScore * 0.6 + profile.speedScore * 0.25 + (isVisionCapable ? 8 : 0);
      if (profile.bestFor.includes('Design')) score += 12;
      break;
    case 'small_ui_repair':
      score += profile.speedScore * 0.55 + profile.qualityScore * 0.45;
      if (profile.bestFor.includes('Design') || profile.bestFor.includes('Development')) score += 8;
      break;
    case 'code_generation':
    case 'code_modification':
    case 'debugging':
      score += profile.qualityScore * 0.7 + profile.speedScore * 0.15;
      if (profile.bestFor.includes('Development') || profile.bestFor.includes('Code Review')) score += 14;
      if (/coder|codestral|sonnet|ultra|r1|deepseek|gpt-4o|hydrogen/i.test(lowerId)) score += 8;
      break;
    case 'structured_data_extraction':
      score += profile.qualityScore * 0.55 + profile.speedScore * 0.3;
      if (profile.capabilities.some((c) => /json|structured/i.test(c))) score += 12;
      break;
    case 'image_generation':
      score += /image|flash-image/i.test(lowerId) ? 100 : 50;
      break;
    case 'general_conversation':
    default:
      score += profile.speedScore * 0.55 + profile.qualityScore * 0.35;
      if (profile.bestFor.includes('Chat & Planning')) score += 10;
      break;
  }

  // Cost & reliability weighting (free is preferred when capability is comparable, never blindly first)
  if (profile.tier === 'free') score += 4;
  else score -= Math.min(8, profile.costPer1MTokens * 0.5);

  // Health & latency adjustments
  if (health.successCount + health.failureCount > 0) {
    score += (health.successRate - 0.5) * 20;
    if (health.avgLatencyMs > 15_000) score -= 6;
    else if (health.avgLatencyMs > 0 && health.avgLatencyMs < 3_000) score += 4;
  }

  const reason = `Selected for ${taskType.replace(/_/g, ' ')} (${profile.qualityScore}/100 quality, ${Math.round(health.successRate * 100)}% reliability, ${profile.costTier} cost)`;
  return { eligible: true, score, reason };
}

export function rankModelsForTask(opts: {
  taskType: SmartTaskType;
  candidates: AuthorizedCandidate[];
  requiresVision?: boolean;
  requiresImageOutput?: boolean;
  jsonMode?: boolean;
  estimatedInputTokens?: number;
}): SmartSelectionPlan {
  const filteredOutReasons: string[] = [];
  const ranked: RankedCandidate[] = [];

  for (const c of opts.candidates) {
    const prov = ALL_PROVIDERS.find((p) => p.name === c.providerId);
    const profile = inferModelProfile(c.modelId, c.modelId, c.providerId, prov?.tier || 'free');
    const evaluation = scoreCandidateForTask(c, profile, opts.taskType, opts);
    if (!evaluation.eligible) {
      if (evaluation.excludeReason) filteredOutReasons.push(evaluation.excludeReason);
      continue;
    }
    const health = getModelHealth(c.providerId, c.modelId);
    ranked.push({
      ...c,
      profile,
      score: evaluation.score,
      cooldownRemainingMs: getModelCooldownMs(c.providerId, c.modelId),
      successRate: health.successRate,
      avgLatencyMs: health.avgLatencyMs,
      reason: evaluation.reason,
    });
  }

  ranked.sort((a, b) => b.score - a.score);
  const selected = ranked[0] || null;
  const backups = ranked.slice(1);
  const selectionReason = selected
    ? selected.reason
    : `No eligible models available for ${opts.taskType.replace(/_/g, ' ')}.`;

  return {
    taskType: opts.taskType,
    selected,
    backups,
    allRanked: ranked,
    selectionReason,
    filteredOutReasons,
  };
}
