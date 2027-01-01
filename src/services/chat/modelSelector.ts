import { ALL_PROVIDERS } from '@/lib/providers';
import { inferModelProfile } from '@/lib/modelIntelligence';
import { listCredentialMetadata } from '@/services/credentials/vault';
import {
  getModelCooldownMs,
  getModelHealth,
  isCredentialUnavailable,
} from '@/services/model-gateway/health';
import type { AccessMode } from '@/services/model-gateway';

export interface DiscoveredProvider {
  providerId: string;
  accessMode: AccessMode;
  credentialRef?: string;
  masked?: string;
  connected: boolean;
  models: {
    modelId: string;
    modelName: string;
    toolCalling: boolean;
    contextWindow: string;
    costTier: string;
    healthStatus: 'healthy' | 'degraded' | 'cooldown';
    cooldownRemainingMs: number;
  }[];
}

export interface ChatModelCandidate {
  providerId: string;
  modelId: string;
  modelName: string;
  accessMode: AccessMode;
  credentialRef?: string;
  apiKey?: string;
  score: number;
  reason: string;
}

export interface ChatModelSelectionResult {
  selected: ChatModelCandidate | null;
  backups: ChatModelCandidate[];
  discoveredProviders: DiscoveredProvider[];
  reason: string;
}

const TOOL_CALLING_PATTERNS =
  /\b(gpt-4o|gpt-4\.1|o3|claude-3|claude-sonnet|claude-opus|gemini|llama-3\.3|llama-3\.1-70b|nemotron|glm-5|deepseek|mistral-large|codestral|qwen)\b/i;

function supportsToolCalling(modelId: string): boolean {
  return TOOL_CALLING_PATTERNS.test(modelId);
}

function parseContextTokens(ctx: string): number {
  const m = ctx.toUpperCase().match(/^(\d+(?:\.\d+)?)(K|M)?$/);
  if (!m) return 128_000;
  const num = Number(m[1]);
  if (m[2] === 'M') return num * 1_000_000;
  if (m[2] === 'K') return num * 1_000;
  return num;
}

function hasServerManagedKey(providerId: string): boolean {
  if (providerId === 'OpenAI') return Boolean(process.env.POPOI_CHAT_OPENAI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim());
  if (providerId === 'Google AI Studio') {
    return Boolean(
      process.env.GEMINI_API_KEY?.trim() ||
        process.env.GEMINI_API_KEYS?.trim() ||
        process.env.GOOGLE_API_KEY?.trim()
    );
  }
  if (providerId === 'Groq') return Boolean(process.env.GROQ_API_KEY?.trim());
  if (providerId === 'OpenRouter') return Boolean(process.env.OPENROUTER_API_KEY?.trim());
  if (providerId === 'NVIDIA NIM') return Boolean(process.env.NVIDIA_API_KEY?.trim());
  return false;
}

export interface ClientProviderHint {
  providerId: string;
  credentialRef?: string;
  apiKey?: string;
  models?: { id: string; name: string }[];
}

export function discoverUserChatProviders(opts: {
  userId: string;
  accessModePreference?: AccessMode;
  clientProviders?: ClientProviderHint[];
  allowManagedFallback?: boolean;
}): DiscoveredProvider[] {
  const vaultEntries = listCredentialMetadata(opts.userId);
  const discovered: DiscoveredProvider[] = [];
  const seenProviderModes = new Set<string>();

  // 1. User's server-side encrypted vault credentials (BYOK)
  for (const entry of vaultEntries) {
    if (entry.revokedAt) continue;
    if (isCredentialUnavailable(entry.provider, entry.credentialRef)) continue;
    const provDef = ALL_PROVIDERS.find((p) => p.name === entry.provider);
    const clientMatch = opts.clientProviders?.find((c) => c.providerId === entry.provider);
    const rawModels = clientMatch?.models?.length
      ? clientMatch.models
      : provDef?.defaultModels || [];

    const models = rawModels.map((m) => {
      const cleanId = entry.provider === 'OpenRouter' ? m.id.replace(/^openrouter:/i, '') : m.id;
      const profile = inferModelProfile(m.id, m.name, entry.provider, provDef?.tier || 'free');
      const health = getModelHealth(entry.provider, cleanId);
      const cooldownRemainingMs = getModelCooldownMs(entry.provider, cleanId);
      return {
        modelId: cleanId,
        modelName: m.name,
        toolCalling: supportsToolCalling(cleanId),
        contextWindow: profile.contextWindow,
        costTier: profile.costTier,
        healthStatus: health.status,
        cooldownRemainingMs,
      };
    });

    seenProviderModes.add(`${entry.provider}:byok`);
    discovered.push({
      providerId: entry.provider,
      accessMode: 'byok',
      credentialRef: entry.credentialRef,
      masked: entry.masked,
      connected: true,
      models,
    });
  }

  // 2. Client-supplied in-session BYOK hints (when not yet vaulted, never crosses to managed)
  if (opts.accessModePreference !== 'managed') {
    for (const cp of opts.clientProviders || []) {
      if (!cp.apiKey?.trim() && !cp.credentialRef) continue;
      const key = `${cp.providerId}:byok`;
      if (seenProviderModes.has(key)) continue;
      if (isCredentialUnavailable(cp.providerId, cp.credentialRef || cp.apiKey || '')) continue;

      const provDef = ALL_PROVIDERS.find((p) => p.name === cp.providerId);
      const rawModels = cp.models?.length ? cp.models : provDef?.defaultModels || [];
      const models = rawModels.map((m) => {
        const cleanId = cp.providerId === 'OpenRouter' ? m.id.replace(/^openrouter:/i, '') : m.id;
        const profile = inferModelProfile(m.id, m.name, cp.providerId, provDef?.tier || 'free');
        const health = getModelHealth(cp.providerId, cleanId);
        const cooldownRemainingMs = getModelCooldownMs(cp.providerId, cleanId);
        return {
          modelId: cleanId,
          modelName: m.name,
          toolCalling: supportsToolCalling(cleanId),
          contextWindow: profile.contextWindow,
          costTier: profile.costTier,
          healthStatus: health.status,
          cooldownRemainingMs,
        };
      });

      seenProviderModes.add(key);
      discovered.push({
        providerId: cp.providerId,
        accessMode: 'byok',
        credentialRef: cp.credentialRef,
        connected: true,
        models,
      });
    }
  }

  // 3. Managed server providers ONLY when accessModePreference === 'managed' OR (allowManagedFallback && no BYOK connected)
  const hasAnyByok = discovered.some((d) => d.accessMode === 'byok');
  const includeManaged =
    opts.accessModePreference === 'managed' ||
    (opts.allowManagedFallback && !hasAnyByok && opts.accessModePreference !== 'byok');

  if (includeManaged) {
    for (const provDef of ALL_PROVIDERS) {
      if (!hasServerManagedKey(provDef.name)) continue;
      const key = `${provDef.name}:managed`;
      if (seenProviderModes.has(key)) continue;

      const models = provDef.defaultModels.map((m) => {
        const cleanId = provDef.name === 'OpenRouter' ? m.id.replace(/^openrouter:/i, '') : m.id;
        const profile = inferModelProfile(m.id, m.name, provDef.name, provDef.tier);
        const health = getModelHealth(provDef.name, cleanId);
        const cooldownRemainingMs = getModelCooldownMs(provDef.name, cleanId);
        return {
          modelId: cleanId,
          modelName: m.name,
          toolCalling: supportsToolCalling(cleanId),
          contextWindow: profile.contextWindow,
          costTier: profile.costTier,
          healthStatus: health.status,
          cooldownRemainingMs,
        };
      });

      seenProviderModes.add(key);
      discovered.push({
        providerId: provDef.name,
        accessMode: 'managed',
        connected: true,
        models,
      });
    }
  }

  return discovered;
}

export function selectDefaultChatModel(opts: {
  userId: string;
  accessModePreference?: AccessMode;
  clientProviders?: ClientProviderHint[];
  allowManagedFallback?: boolean;
  excludeModels?: Set<string>;
}): ChatModelSelectionResult {
  const discovered = discoverUserChatProviders(opts);
  const candidates: ChatModelCandidate[] = [];

  for (const prov of discovered) {
    const clientMatch = opts.clientProviders?.find((c) => c.providerId === prov.providerId);
    const provDef = ALL_PROVIDERS.find((p) => p.name === prov.providerId);

    for (const m of prov.models) {
      if (/\b(tts|whisper|embedding|embed|aqa|moderation|guard|prompt-guard|audio|imagen)\b/i.test(m.modelId)) {
        continue;
      }
      if (m.cooldownRemainingMs > 0) continue;
      if (opts.excludeModels?.has(`${prov.providerId}:${m.modelId}`)) continue;

      const profile = inferModelProfile(m.modelId, m.modelName, prov.providerId, provDef?.tier || 'free');
      const health = getModelHealth(prov.providerId, m.modelId);
      const ctxTokens = parseContextTokens(m.contextWindow);

      let score = profile.qualityScore * 0.45 + profile.speedScore * 0.3;
      if (m.toolCalling) score += 12;
      if (profile.bestFor.includes('Chat & Planning')) score += 10;
      if (ctxTokens >= 128_000) score += 6;
      if (profile.tier === 'free') score += 5;
      else if (profile.costPer1MTokens <= 1.0) score += 3;
      else score -= Math.min(8, profile.costPer1MTokens * 0.5);

      if (health.successCount + health.failureCount > 0) {
        score += (health.successRate - 0.5) * 20;
      }

      // Slight preference for reliable, economical chat models
      if (/gpt-4o-mini|gemini-3-flash|llama-3\.3-70b|claude-3-5-haiku|glm-5\.3/i.test(m.modelId)) {
        score += 6;
      }

      const reason = `Auto-selected ${m.modelName} (${prov.providerId}) for chat (${Math.round(health.successRate * 100)}% reliability, ${m.contextWindow} ctx, ${m.costTier} cost)`;
      candidates.push({
        providerId: prov.providerId,
        modelId: m.modelId,
        modelName: m.modelName,
        accessMode: prov.accessMode,
        credentialRef: prov.credentialRef,
        apiKey: prov.accessMode === 'byok' ? clientMatch?.apiKey : undefined,
        score,
        reason,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const selected = candidates[0] || null;
  const backups = candidates.slice(1);

  return {
    selected,
    backups,
    discoveredProviders: discovered,
    reason: selected
      ? selected.reason
      : 'No connected or eligible AI provider available. Please connect a provider in Profile → Provider Settings.',
  };
}
