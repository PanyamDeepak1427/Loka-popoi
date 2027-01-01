import { ALL_PROVIDERS } from '@/lib/providers';
import { inferModelProfile } from '@/lib/modelIntelligence';
import { resolveDecryptedCredential } from '@/services/credentials/vault';
import { executeLocalModelRequest } from '@/services/local-models/adapter';
import { estimateCostUsd } from '@/lib/modelIntelligence';
import {
  getModelCooldownMs,
  getModelHealth,
  isCredentialUnavailable,
  markCredentialUnavailable,
  recordModelFailure,
  recordModelSuccess,
  recordRoutingEvent,
  type RoutingEvent,
} from './health';
import {
  classifyTaskType,
  rankModelsForTask,
  type AuthorizedCandidate,
  type SmartTaskType,
} from './taskIntelligence';

export type AccessMode = 'managed' | 'byok' | 'local';

export interface GatewayMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  inlineFiles?: { type: string; data: string }[];
}

export interface ModelRequest {
  requestId?: string;
  userId?: string;
  projectId?: string;
  engine?: string;
  providerId: string;
  modelId: string;
  accessMode: AccessMode;
  apiKey?: string;
  credentialRef?: string;
  cloudflareAccountId?: string;
  taskType: string;
  messages: GatewayMessage[];
  maxOutputTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
  requiresVision?: boolean;
  allowPaidFallback?: boolean;
  responseModalities?: ('TEXT' | 'IMAGE')[];
  backupModelIds?: string[];
  autoRoute?: boolean;
  authorizedCandidates?: AuthorizedCandidate[];
  totalTimeoutMs?: number;
}

export interface ModelResponse {
  requestId: string;
  providerId: string;
  modelId: string;
  actualModelId: string;
  accessMode: AccessMode;
  credentialRef?: string;
  text: string;
  inlineImages?: { mimeType: string; data: string }[];
  finishReason?: string;
  truncated?: boolean;
  httpStatus: number;
  latencyMs: number;
  retryCount: number;
  fallbackUsed: boolean;
  retryAfterMs?: number;
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    measured: boolean;
    costUsd?: number;
  };
  routing?: {
    taskType: SmartTaskType;
    autoRouted: boolean;
    selectionReason: string;
    backupCount: number;
    attempts: { providerId: string; modelId: string; status: number; error?: string }[];
    events: RoutingEvent[];
    statusMessage: string;
  };
}

export interface ProviderCallResult {
  text: string;
  inlineImages?: { mimeType: string; data: string }[];
  finishReason?: string;
  truncated?: boolean;
  usage: { inputTokens: number; outputTokens: number; measured: boolean };
}

export type ProviderTransport = (req: ModelRequest, apiKey: string) => Promise<ProviderCallResult>;

let customTransport: ProviderTransport | null = null;
export function setModelTransportForTests(transport: ProviderTransport | null): void {
  customTransport = transport;
}

const OPENAI_COMPAT_URLS: Record<string, string> = {
  OpenRouter: 'https://openrouter.ai/api/v1/chat/completions',
  'NVIDIA NIM': 'https://integrate.api.nvidia.com/v1/chat/completions',
  Groq: 'https://api.groq.com/openai/v1/chat/completions',
  Cerebras: 'https://api.cerebras.ai/v1/chat/completions',
  SambaNova: 'https://api.sambanova.ai/v1/chat/completions',
  OpenAI: 'https://api.openai.com/v1/chat/completions',
  DeepSeek: 'https://api.deepseek.com/v1/chat/completions',
  'Mistral AI': 'https://api.mistral.ai/v1/chat/completions',
};

export function redactSecrets(text: string): string {
  return text
    .replace(/sk-[A-Za-z0-9\-_]{12,}/g, 'sk-***REDACTED***')
    .replace(/nvapi-[A-Za-z0-9\-_]{12,}/g, 'nvapi-***REDACTED***')
    .replace(/AIza[A-Za-z0-9\-_]{12,}/g, 'AIza***REDACTED***')
    .replace(/Bearer\s+[A-Za-z0-9\-_.]{12,}/gi, 'Bearer ***REDACTED***');
}

export function validateModelCapabilities(req: ModelRequest): { ok: boolean; reason?: string } {
  const prov = ALL_PROVIDERS.find((p) => p.name === req.providerId);
  const profile = inferModelProfile(
    req.modelId,
    req.modelId,
    req.providerId,
    prov?.tier || 'free'
  );
  const modelLower = req.modelId.toLowerCase();
  const knownVisionCapable =
    req.providerId === 'Google AI Studio' ||
    /\b(gemini|gpt-4o|gpt-4-turbo|gpt-4\.1|claude-3|claude-sonnet-4|claude-opus-4|vision|vl|omni)\b/i.test(
      modelLower
    );
  if (
    req.requiresVision &&
    !knownVisionCapable &&
    !profile.capabilities.some((c) => /vision|multimodal/i.test(c))
  ) {
    return {
      ok: false,
      reason: `Model ${req.modelId} (${req.providerId}) does not advertise vision capability.`,
    };
  }
  return { ok: true };
}

export function getModelCooldownRemainingMs(providerId: string, modelId: string): number {
  return getModelCooldownMs(providerId, modelId);
}

function parseRetryAfterMs(headerVal: string | null, errText: string): number {
  if (headerVal) {
    const secs = Number(headerVal);
    if (!Number.isNaN(secs) && secs > 0) return Math.min(secs * 1000, 120_000);
  }
  const match = errText.match(/retry in\s+([0-9.]+)s/i);
  if (match) {
    const secs = Number(match[1]);
    if (!Number.isNaN(secs) && secs > 0) return Math.min(secs * 1000, 120_000);
  }
  return 60_000;
}

function resolveManagedKeyPool(providerId: string): string[] {
  if (providerId === 'OpenRouter') {
    return [process.env.OPENROUTER_API_KEY?.trim() || ''].filter(Boolean);
  }
  if (providerId === 'NVIDIA NIM') {
    return [process.env.NVIDIA_API_KEY?.trim() || ''].filter(Boolean);
  }
  if (providerId === 'Groq') {
    return [process.env.GROQ_API_KEY?.trim() || ''].filter(Boolean);
  }
  if (providerId === 'Google AI Studio') {
    const envList = process.env.GEMINI_API_KEYS
      ? process.env.GEMINI_API_KEYS.split(',').map((k) => k.trim()).filter(Boolean)
      : [];
    return Array.from(
      new Set(
        [
          process.env.GEMINI_API_KEY,
          process.env.GEMINI_API_KEY_2,
          process.env.GEMINI_API_KEY_3,
          ...envList,
          process.env.GEMINI_FALLBACK_API_KEY,
          process.env.GOOGLE_API_KEY,
        ]
          .map((k) => (k || '').trim())
          .filter(Boolean)
      )
    );
  }
  return [];
}

function extractHttpStatus(msg: string): number {
  const m = msg.match(/\((\d{3})\)/);
  if (m) return Number(m[1]);
  if (/timeout|timed out|abort/i.test(msg)) return 504;
  if (/network|fetch failed|econnrefused|enotfound/i.test(msg)) return 503;
  return 500;
}

function validateModelResponseOutput(
  req: ModelRequest,
  res: ProviderCallResult
): { ok: boolean; reason?: string } {
  const hasImages = Boolean(res.inlineImages && res.inlineImages.length > 0);
  if (!hasImages && (!res.text || !res.text.trim())) {
    return { ok: false, reason: 'Model returned an empty response.' };
  }
  if (req.jsonMode) {
    const trimmed = res.text.trim();
    const cleaned = trimmed.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    try {
      JSON.parse(cleaned);
    } catch {
      const objMatch = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
      if (!objMatch) {
        return { ok: false, reason: 'Model returned malformed JSON in jsonMode.' };
      }
      try {
        JSON.parse(objMatch[1]);
      } catch {
        return { ok: false, reason: 'Model returned unparseable JSON in jsonMode.' };
      }
    }
  }
  return { ok: true };
}

async function resolveKeysForCandidate(
  candidate: AuthorizedCandidate,
  userId?: string
): Promise<string[]> {
  if (candidate.accessMode === 'local') {
    return ['local'];
  }
  if (candidate.accessMode === 'byok') {
    const decrypted = candidate.credentialRef
      ? (await resolveDecryptedCredential(candidate.credentialRef, userId)) || ''
      : '';
    const raw = decrypted || (candidate.apiKey || '').trim();
    if (!raw || isCredentialUnavailable(candidate.providerId, candidate.credentialRef || raw)) {
      return [];
    }
    return [raw];
  }
  // Managed mode: ONLY server-side managed key pool, never BYOK
  return resolveManagedKeyPool(candidate.providerId).filter(
    (k) => !isCredentialUnavailable(candidate.providerId, k)
  );
}

/**
 * Common Model Gateway enforcing:
 * - Smart task classification & multi-provider capability ranking when autoRoute=true
 * - Strict Manual Mode preservation when autoRoute is false
 * - Strict BYOK vs Managed vs Local isolation (never silently switches access modes)
 * - Bounded retries, exponential backoff, Retry-After cooldowns & automatic failover
 * - Model health intelligence (success rate, latency, half-open recovery) & response validation
 */
export async function executeModelRequest(req: ModelRequest): Promise<ModelResponse> {
  const requestId = req.requestId || `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const startedAt = Date.now();
  const promptPreview = req.messages[req.messages.length - 1]?.content || '';
  const taskType = classifyTaskType(promptPreview, {
    jsonMode: req.jsonMode,
    requiresVision: req.requiresVision,
    responseModalities: req.responseModalities,
    explicitTaskType: req.taskType,
  });

  // 1. Strict Local Mode isolation: never fall back to cloud providers
  if (req.accessMode === 'local' || req.modelId === 'qwen3-coder') {
    const sys = req.messages.find((m) => m.role === 'system')?.content || '';
    const userMsg = req.messages.filter((m) => m.role !== 'system').map((m) => m.content).join('\n');
    const localResp = await executeLocalModelRequest({
      modelId: req.modelId || 'qwen3-coder',
      systemPrompt: sys,
      userMessage: userMsg,
      jsonMode: Boolean(req.jsonMode),
      explicitLocalConsent: true,
    });
    const latencyMs = Date.now() - startedAt;
    recordModelSuccess({ providerId: 'Local', modelId: localResp.modelId, latencyMs });
    return {
      requestId,
      providerId: 'Local',
      modelId: req.modelId,
      actualModelId: localResp.modelId,
      accessMode: 'local',
      text: localResp.text,
      httpStatus: 200,
      latencyMs,
      retryCount: 0,
      fallbackUsed: false,
      usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, measured: false, costUsd: 0 },
      routing: {
        taskType,
        autoRouted: false,
        selectionReason: 'Local model mode active (cloud fallback disabled).',
        backupCount: 0,
        attempts: [{ providerId: 'Local', modelId: localResp.modelId, status: 200 }],
        events: [],
        statusMessage: `Local model active: ${localResp.modelId}`,
      },
    };
  }

  // 2. Build candidate list respecting AccessMode & Auto vs Manual mode
  let orderedCandidates: AuthorizedCandidate[] = [];
  let selectionReason = `Manual selection: ${req.modelId} (${req.providerId})`;
  const events: RoutingEvent[] = [];

  if (req.autoRoute) {
    // Enforce strict accessMode boundary: never mix BYOK & Managed
    const rawPool: AuthorizedCandidate[] = (req.authorizedCandidates?.length
      ? req.authorizedCandidates
      : [
          {
            providerId: req.providerId,
            modelId: req.modelId,
            accessMode: req.accessMode,
            credentialRef: req.credentialRef,
            apiKey: req.apiKey,
          },
          ...(req.backupModelIds || []).map((m) => ({
            providerId: req.providerId,
            modelId: m,
            accessMode: req.accessMode,
            credentialRef: req.credentialRef,
            apiKey: req.apiKey,
          })),
        ]
    ).filter((c) => c.accessMode === req.accessMode);

    const estimatedInputTokens = Math.ceil(
      req.messages.reduce((sum, m) => sum + (m.content?.length || 0), 0) / 4
    );
    const plan = rankModelsForTask({
      taskType,
      candidates: rawPool,
      requiresVision: req.requiresVision,
      requiresImageOutput: Boolean(req.responseModalities?.includes('IMAGE')),
      jsonMode: req.jsonMode,
      estimatedInputTokens,
    });
    orderedCandidates = plan.allRanked;
    selectionReason = plan.selectionReason;

    if (plan.selected) {
      events.push(
        recordRoutingEvent({
          type: 'auto_selected',
          providerId: plan.selected.providerId,
          modelId: plan.selected.modelId,
          taskType,
          reason: plan.selectionReason,
        })
      );
    }
  } else {
    // Manual Mode: strictly respect selected provider + model (plus explicit same-mode backups if provided)
    const cap = validateModelCapabilities(req);
    if (!cap.ok) {
      throw new Error(cap.reason);
    }
    orderedCandidates = [
      {
        providerId: req.providerId,
        modelId: req.modelId,
        accessMode: req.accessMode,
        credentialRef: req.credentialRef,
        apiKey: req.apiKey,
      },
      ...(req.backupModelIds || []).map((m) => ({
        providerId: req.providerId,
        modelId: m,
        accessMode: req.accessMode,
        credentialRef: req.credentialRef,
        apiKey: req.apiKey,
      })),
    ];
    events.push(
      recordRoutingEvent({
        type: 'manual_selected',
        providerId: req.providerId,
        modelId: req.modelId,
        taskType,
        reason: selectionReason,
      })
    );
  }

  if (orderedCandidates.length === 0) {
    events.push(
      recordRoutingEvent({
        type: 'all_failed',
        providerId: req.providerId,
        modelId: req.modelId,
        taskType,
        reason: 'No eligible authorized models available (all filtered out or in cooldown).',
      })
    );
    throw new Error(`[${requestId}] All eligible models failed or are in cooldown for ${taskType}.`);
  }

  const primaryCandidate = orderedCandidates[0];
  // Cap failover chain to top 5 candidates and enforce an overall deadline so requests never hang for 10+ minutes
  const boundedCandidates = orderedCandidates.slice(0, 5);
  const overallDeadlineAt = startedAt + (req.totalTimeoutMs || 65_000);
  const backupCount = Math.max(0, boundedCandidates.length - 1);
  const attempts: { providerId: string; modelId: string; status: number; error?: string }[] = [];
  let retryCount = 0;
  let lastErr: Error | null = null;
  let anyKeyFound = false;

  for (let cIdx = 0; cIdx < boundedCandidates.length; cIdx++) {
    if (Date.now() >= overallDeadlineAt) {
      lastErr = lastErr || new Error(`[${requestId}] Request timed out after ${Math.round((Date.now() - startedAt) / 1000)}s across fallback candidates.`);
      break;
    }
    const candidate = boundedCandidates[cIdx];
    const keysToTry = await resolveKeysForCandidate(candidate, req.userId);
    if (keysToTry.length === 0) {
      attempts.push({
        providerId: candidate.providerId,
        modelId: candidate.modelId,
        status: 401,
        error: `No valid ${candidate.accessMode.toUpperCase()} credential available for ${candidate.providerId}`,
      });
      continue;
    }
    anyKeyFound = true;

    if (cIdx > 0) {
      events.push(
        recordRoutingEvent({
          type: 'switching_to_backup',
          providerId: candidate.providerId,
          modelId: candidate.modelId,
          taskType,
          reason: `Model unavailable; switching to backup ${candidate.modelId} (${candidate.providerId})`,
        })
      );
    }

    for (const effectiveKey of keysToTry) {
      const maxRetries = 1;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const callStart = Date.now();
        try {
          const candidateReq: ModelRequest = {
            ...req,
            providerId: candidate.providerId,
            modelId: candidate.modelId,
            accessMode: candidate.accessMode,
            credentialRef: candidate.credentialRef,
          };
          const transport = customTransport || dispatchProviderCall;
          const result = await transport(candidateReq, effectiveKey);

          const validation = validateModelResponseOutput(candidateReq, result);
          if (!validation.ok) {
            throw new Error(`Invalid model response (422): ${validation.reason}`);
          }

          const totalLatency = Date.now() - startedAt;
          const callLatency = Date.now() - callStart;
          const totalTokens = result.usage.inputTokens + result.usage.outputTokens;
          const costUsd = estimateCostUsd(candidate.modelId, result.usage.inputTokens, result.usage.outputTokens);

          recordModelSuccess({
            providerId: candidate.providerId,
            modelId: candidate.modelId,
            latencyMs: callLatency,
            totalTokens,
            costUsd,
          });
          attempts.push({ providerId: candidate.providerId, modelId: candidate.modelId, status: 200 });

          const fallbackUsed =
            candidate.modelId !== primaryCandidate.modelId ||
            candidate.providerId !== primaryCandidate.providerId;

          if (fallbackUsed) {
            events.push(
              recordRoutingEvent({
                type: 'backup_selected',
                providerId: candidate.providerId,
                modelId: candidate.modelId,
                taskType,
                reason: `Backup model selected: ${candidate.modelId} (${candidate.providerId})`,
              })
            );
          }

          const statusMessage = fallbackUsed
            ? `Backup model selected: ${candidate.modelId} (${candidate.providerId})`
            : req.autoRoute
              ? `Auto-selected model: ${candidate.modelId} (${candidate.providerId})`
              : `Using selected model: ${candidate.modelId} (${candidate.providerId})`;

          return {
            requestId,
            providerId: candidate.providerId,
            modelId: req.modelId,
            actualModelId: candidate.modelId,
            accessMode: candidate.accessMode,
            credentialRef: candidate.credentialRef,
            text: result.text,
            inlineImages: result.inlineImages,
            finishReason: result.finishReason,
            truncated: result.truncated,
            httpStatus: 200,
            latencyMs: totalLatency,
            retryCount,
            fallbackUsed,
            usage: {
              ...result.usage,
              totalTokens,
              costUsd,
            },
            routing: {
              taskType,
              autoRouted: Boolean(req.autoRoute),
              selectionReason,
              backupCount,
              attempts,
              events,
              statusMessage,
            },
          };
        } catch (err) {
          const rawMsg = err instanceof Error ? err.message : String(err);
          const msg = redactSecrets(rawMsg);
          const httpStatus = extractHttpStatus(msg);
          lastErr = new Error(`[${requestId}] ${msg}`);
          attempts.push({
            providerId: candidate.providerId,
            modelId: candidate.modelId,
            status: httpStatus,
            error: msg.slice(0, 160),
          });

          const isAuthErr = httpStatus === 401 || httpStatus === 403 || /\(401\)|\(403\)|invalid.*key|unauthorized|permission/i.test(msg);
          const isQuotaErr = httpStatus === 429 || /\(429\)|resource_exhausted|quota|rate.?limit/i.test(msg);
          const isContextErr = /context.?length|max.?context|too many tokens|token limit/i.test(msg);
          const maxTokensMatch = msg.match(/max_tokens.*?(?:less than or equal to|<=|maximum(?: of)?)\s*`?(\d+)`?/i);
          const isMaxTokensCap = Boolean(maxTokensMatch);
          const isModelUnavailable =
            httpStatus === 404 ||
            /model.*not.*found|model.*unavailable|degraded function cannot be invoked|function.*degraded|modalities.*not supported|not supported by the model/i.test(msg);
          const isInvalidReq = httpStatus === 400 && !isContextErr && !isModelUnavailable && !isMaxTokensCap;
          const isTransient =
            httpStatus === 500 ||
            httpStatus === 502 ||
            httpStatus === 503 ||
            httpStatus === 504 ||
            httpStatus === 422 ||
            /timeout|network|econnrefused|503|502|500|504/i.test(msg);

          if (isMaxTokensCap && maxTokensMatch) {
            const cap = Number(maxTokensMatch[1]);
            if (cap >= 1024 && attempt < maxRetries) {
              req.maxOutputTokens = cap;
              retryCount++;
              continue;
            }
            recordModelFailure({
              providerId: candidate.providerId,
              modelId: candidate.modelId,
              httpStatus,
              error: msg,
            });
            break; // Fail over to a model supporting higher max_tokens
          }

          if (isAuthErr) {
            markCredentialUnavailable(candidate.providerId, candidate.credentialRef || effectiveKey);
            recordModelFailure({
              providerId: candidate.providerId,
              modelId: candidate.modelId,
              httpStatus,
              error: msg,
            });
            break; // Never retry invalid credentials repeatedly
          }

          if (isQuotaErr) {
            const retryAfter = parseRetryAfterMs(null, rawMsg);
            recordModelFailure({
              providerId: candidate.providerId,
              modelId: candidate.modelId,
              httpStatus: 429,
              error: msg,
              cooldownMs: Math.min(retryAfter, 60_000),
            });
            break; // Try next key or backup model
          }

          if (isModelUnavailable || isContextErr) {
            recordModelFailure({
              providerId: candidate.providerId,
              modelId: candidate.modelId,
              httpStatus,
              error: msg,
              cooldownMs: isModelUnavailable ? 60_000 : 0,
            });
            break; // Fail over to next model
          }

          if (isInvalidReq) {
            recordModelFailure({
              providerId: candidate.providerId,
              modelId: candidate.modelId,
              httpStatus: 400,
              error: msg,
            });
            throw lastErr; // Do not blindly retry invalid requests across every model
          }

          if (!isTransient || attempt >= maxRetries) {
            recordModelFailure({
              providerId: candidate.providerId,
              modelId: candidate.modelId,
              httpStatus,
              error: msg,
              cooldownMs: httpStatus === 503 ? 30_000 : 0,
            });
            break;
          }

          retryCount++;
          await new Promise((r) => setTimeout(r, 800 * Math.pow(2, retryCount - 1)));
        }
      }
    }
  }

  events.push(
    recordRoutingEvent({
      type: 'all_failed',
      providerId: primaryCandidate.providerId,
      modelId: primaryCandidate.modelId,
      taskType,
      reason: 'All eligible models failed.',
    })
  );

  if (!anyKeyFound) {
    throw new Error(
      req.accessMode === 'byok'
        ? `BYOK key missing or invalid for ${req.providerId}. Fallback to POPOI-managed keys is blocked to protect billing boundaries.`
        : `No managed credential configured on server for ${req.providerId}. Connect your BYOK key in Profile → Provider Settings.`
    );
  }

  throw lastErr || new Error(`[${requestId}] All eligible models failed.`);
}

async function dispatchProviderCall(
  req: ModelRequest,
  apiKey: string
): Promise<ProviderCallResult> {
  const maxTokens = req.maxOutputTokens || 4096;
  const temperature = req.temperature ?? (req.jsonMode ? 0.3 : 0.6);

  if (req.providerId === 'Google AI Studio') {
    const sys = req.messages.find((m) => m.role === 'system')?.content || '';
    const contents = req.messages
      .filter((m) => m.role !== 'system')
      .map((m) => {
        const parts: any[] = [{ text: m.content }];
        if (m.inlineFiles?.length) {
          for (const f of m.inlineFiles) {
            const base64Data = f.data.includes(',') ? f.data.split(',')[1] : f.data;
            parts.push({ inlineData: { mimeType: f.type || 'image/jpeg', data: base64Data } });
          }
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts,
        };
      });
    const cleanModel = req.modelId.replace(/^models\//, '');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: sys ? { parts: [{ text: sys }] } : undefined,
        contents,
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
          ...(req.responseModalities ? { responseModalities: req.responseModalities } : {}),
        },
      }),
      signal: AbortSignal.timeout(35000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Google AI Studio (${res.status}): ${errText.slice(0, 220)}`);
    }
    const data = await res.json();
    const resParts = data.candidates?.[0]?.content?.parts || [];
    const text = resParts.find((p: any) => typeof p?.text === 'string')?.text || '';
    const inlineImages = resParts
      .map((p: any) => p?.inlineData || p?.inline_data)
      .filter((inline: any) => Boolean(inline?.data))
      .map((inline: any) => ({
        mimeType: inline.mimeType || inline.mime_type || 'image/png',
        data: inline.data as string,
      }));
    const meta = data.usageMetadata;
    const finishReason = data.candidates?.[0]?.finishReason;
    return {
      text,
      inlineImages: inlineImages.length > 0 ? inlineImages : undefined,
      finishReason,
      truncated: finishReason === 'MAX_TOKENS',
      usage: {
        inputTokens: meta?.promptTokenCount ?? 0,
        outputTokens: meta?.candidatesTokenCount ?? 0,
        measured: Boolean(meta),
      },
    };
  }

  if (req.providerId === 'Anthropic (Claude)') {
    const sys = req.messages.find((m) => m.role === 'system')?.content || '';
    const msgs = req.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role, content: m.content }));
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: req.modelId,
        max_tokens: maxTokens,
        system: sys,
        messages: msgs,
      }),
      signal: AbortSignal.timeout(35000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Anthropic (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    const finishReason = data.stop_reason;
    return {
      text: data.content?.[0]?.text || '',
      finishReason,
      truncated: finishReason === 'max_tokens',
      usage: {
        inputTokens: data.usage?.input_tokens ?? 0,
        outputTokens: data.usage?.output_tokens ?? 0,
        measured: Boolean(data.usage),
      },
    };
  }

  if (req.providerId === 'Cloudflare Workers AI') {
    const accountId = (req.cloudflareAccountId || process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    if (!accountId) {
      throw new Error('Cloudflare Workers AI requires CLOUDFLARE_ACCOUNT_ID or account ID configuration.');
    }
    const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${req.modelId}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messages: req.messages, max_tokens: maxTokens }),
      signal: AbortSignal.timeout(35000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Cloudflare Workers AI (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    return {
      text: data?.result?.response || '',
      usage: { inputTokens: 0, outputTokens: 0, measured: false },
    };
  }

  const endpoint = OPENAI_COMPAT_URLS[req.providerId];
  if (!endpoint) {
    throw new Error(`No execution adapter implemented for provider "${req.providerId}".`);
  }

  const cleanModel = req.modelId.replace(/^openrouter:/i, '');
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  if (req.providerId === 'OpenRouter') {
    headers['HTTP-Referer'] = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    headers['X-Title'] = 'POPOI';
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cleanModel,
      messages: req.messages,
      max_tokens: maxTokens,
      temperature,
      ...(req.jsonMode && ['OpenAI', 'Groq', 'DeepSeek'].includes(req.providerId)
        ? { response_format: { type: 'json_object' } }
        : {}),
    }),
    signal: AbortSignal.timeout(40000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`${req.providerId} (${res.status}): ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const usage = data.usage;
  const finishReason = data.choices?.[0]?.finish_reason;
  return {
    text: data.choices?.[0]?.message?.content || '',
    finishReason,
    truncated: finishReason === 'length',
    usage: {
      inputTokens: usage?.prompt_tokens ?? 0,
      outputTokens: usage?.completion_tokens ?? 0,
      measured: Boolean(usage),
    },
  };
}
