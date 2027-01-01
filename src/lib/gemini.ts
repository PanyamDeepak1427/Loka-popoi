import { nvidiaChat, nvidiaChatHistory } from './nvidia';
import { openrouterChat, openrouterChatHistory } from './openrouter';
import { ALL_PROVIDERS } from './providers';
import { executeModelRequest, type AccessMode } from '@/services/model-gateway';
import type { AuthorizedCandidate } from '@/services/model-gateway/taskIntelligence';
import { executeLocalModelRequest } from '@/services/local-models/adapter';

const OPENAI_COMPAT_ENDPOINTS: Record<string, string> = {
  OpenRouter: 'https://openrouter.ai/api/v1/chat/completions',
  'NVIDIA NIM': 'https://integrate.api.nvidia.com/v1/chat/completions',
  Groq: 'https://api.groq.com/openai/v1/chat/completions',
  Cerebras: 'https://api.cerebras.ai/v1/chat/completions',
  SambaNova: 'https://api.sambanova.ai/v1/chat/completions',
  OpenAI: 'https://api.openai.com/v1/chat/completions',
  DeepSeek: 'https://api.deepseek.com/v1/chat/completions',
  'Mistral AI': 'https://api.mistral.ai/v1/chat/completions',
};

export interface ProviderOverride {
  provider?: string;
  apiKey?: string;
  credentialRef?: string;
  accessMode?: AccessMode;
  modelId?: string;
  userId?: string;
  autoRoute?: boolean;
  authorizedCandidates?: AuthorizedCandidate[];
  taskType?: string;
}

export function resolveProviderAndModelId(
  modelName?: string,
  selectedProvider?: string,
  explicitModelId?: string
): { provider: string; modelId: string } {
  const cleanName = (modelName || '').trim();
  const cleanLower = cleanName.toLowerCase();

  if (cleanLower.includes('perplexity') || selectedProvider === 'Perplexity') {
    return {
      provider: 'OpenRouter',
      modelId: 'perplexity/pplx-decider-v1.3:free',
    };
  }

  // If caller explicitly specified a provider (e.g. Groq, OpenRouter, NVIDIA NIM), honour it!
  if (selectedProvider && selectedProvider !== 'Providers' && selectedProvider !== 'My List') {
    const provDef = ALL_PROVIDERS.find((p) => p.name === selectedProvider);
    if (provDef) {
      const found = provDef.defaultModels.find(
        (m) => m.name.toLowerCase() === cleanLower || m.id.toLowerCase() === cleanLower
      );
      if (found) {
        return {
          provider: provDef.name,
          modelId: found.id.startsWith('openrouter:') ? found.id.slice('openrouter:'.length) : found.id,
        };
      }
    }
    const belongsToAnotherProvider = ALL_PROVIDERS.some(
      (p) =>
        p.name !== selectedProvider &&
        p.defaultModels.some(
          (m) =>
            m.name.toLowerCase() === cleanLower ||
            m.id.toLowerCase() === cleanLower ||
            m.id.replace(/^openrouter:/i, '').toLowerCase() === cleanLower
        )
    );
    const isGeminiModel = /gemini|imagen/i.test(cleanLower);
    const candidateId =
      belongsToAnotherProvider || (isGeminiModel && selectedProvider !== 'Google AI Studio')
        ? provDef?.defaultModels[0]?.id || ''
        : explicitModelId || cleanName || provDef?.defaultModels[0]?.id || '';
    const rawId = candidateId.replace(/^openrouter:/i, '');
    return {
      provider: selectedProvider,
      modelId: rawId || provDef?.defaultModels[0]?.id || 'gemini-3-flash-preview',
    };
  }

  // Search all providers when no explicit provider was given
  for (const prov of ALL_PROVIDERS) {
    const found = prov.defaultModels.find(
      (m) => m.name.toLowerCase() === cleanLower || m.id.toLowerCase() === cleanLower
    );
    if (found) {
      return {
        provider: prov.name,
        modelId: found.id.startsWith('openrouter:') ? found.id.slice('openrouter:'.length) : found.id,
      };
    }
  }

  const mapped = mapSelectedModel(modelName);
  if (mapped.startsWith('openrouter:')) {
    return { provider: 'OpenRouter', modelId: mapped.slice('openrouter:'.length) };
  }
  if (mapped.startsWith('nvidia/')) {
    return { provider: 'NVIDIA NIM', modelId: mapped };
  }
  return { provider: 'Google AI Studio', modelId: mapped };
}

async function callExternalOpenAICompat(opts: {
  provider: string;
  modelId: string;
  apiKey?: string;
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  jsonMode?: boolean;
  maxTokens?: number;
}): Promise<string> {
  const endpoint = OPENAI_COMPAT_ENDPOINTS[opts.provider];
  if (!endpoint) {
    throw new Error(`Unsupported provider endpoint: ${opts.provider}`);
  }
  const key = (opts.apiKey || '').trim();
  if (!key) {
    throw new Error(`Missing API key for ${opts.provider}. Connect your ${opts.provider} key in Profile → Provider Settings.`);
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
  if (opts.provider === 'OpenRouter') {
    headers['HTTP-Referer'] = 'https://popoi.ai';
    headers['X-Title'] = 'POPOI';
  }

  const body: Record<string, unknown> = {
    model: opts.modelId,
    messages: opts.messages,
    max_tokens: opts.maxTokens || 4096,
    temperature: 0.4,
  };
  if (opts.jsonMode && (opts.provider === 'OpenAI' || opts.provider === 'Groq' || opts.provider === 'DeepSeek')) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`${opts.provider} API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content || '';
}

async function callAnthropicChat(opts: {
  modelId: string;
  apiKey?: string;
  systemPrompt: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  maxTokens?: number;
}): Promise<string> {
  const key = (opts.apiKey || '').trim();
  if (!key) {
    throw new Error('Missing API key for Anthropic (Claude). Connect your key in Profile → Provider Settings.');
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: opts.modelId,
      max_tokens: opts.maxTokens || 4096,
      system: opts.systemPrompt,
      messages: opts.messages,
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Anthropic API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  return data?.content?.[0]?.text || '';
}

export function mapSelectedModel(modelName?: string): string {
  if (!modelName) return 'gemini-3-flash-preview';
  const name = modelName.toLowerCase();
  if (name.includes('flint')) {
    return 'openrouter:recursive/flint-v1.1:free';
  }
  if (name.includes('lightning')) {
    return 'openrouter:nvidia/nemotron-3.5-lightning:free';
  }
  if (name.includes('nano') || name.includes('omni')) {
    return 'openrouter:nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free';
  }
  if (name.includes('raven')) {
    return 'openrouter:langchain/raven-1:free';
  }
  if (name.includes('openrouter')) {
    if (name.includes('glm')) return 'openrouter:z-ai/glm-5.3:free';
    if (name.includes('muse') || name.includes('ember')) return 'openrouter:meta/muse-ember-1.1:free';
    if (name.includes('super')) return 'openrouter:nvidia/nemotron-3.5-super-vl:free';
    if (name.includes('decider') || name.includes('perplexity')) return 'openrouter:perplexity/pplx-decider-v1.3:free';
    if (name.includes('nemotron')) return 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free';
    if (name.startsWith('openrouter:') && !name.includes(' ')) return modelName.trim();
    return 'openrouter:openrouter/free';
  }
  if (name.includes('nemotron') || name.includes('nvidia')) {
    return 'nvidia/nemotron-3-ultra-550b-a55b';
  }
  if (name.includes('4') || name.includes('hydrogen')) {
    return 'gemini-4-hydrogen';
  }
  if (name.includes('3.5')) {
    return 'gemini-3.5-flash-lite';
  }
  if (name.includes('3.1')) {
    return 'gemini-3.1-flash-lite';
  }
  return 'gemini-3-flash-preview';
}

/**
 * Call local Qwen3-Coder model using Docker/local endpoints.
 */
export async function qwenChat(
  systemPrompt: string,
  userMessage: string,
  jsonMode = false
): Promise<string> {
  const modelName = 'hf.co/Qwen/Qwen3-Coder-480B-A35B-Instruct';
  const payload: Record<string, any> = {
    model: modelName,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage }
    ],
    temperature: 0.7,
    top_p: 0.8,
    top_k: 20,
    repetition_penalty: 1.05,
  };

  if (jsonMode) {
    payload.response_format = { type: 'json_object' };
  }

  // Try standard vLLM / Ollama local API endpoints
  const endpoints = [
    'http://localhost:8000/v1/chat/completions',
    'http://localhost:11434/v1/chat/completions'
  ];

  let lastError: any = null;

  for (const endpoint of endpoints) {
    try {
      console.log(`[qwenChat] Sending request to local Qwen3 container at ${endpoint}...`);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(45000), // 45 seconds timeout
      });

      if (response.ok) {
        const data = await response.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          console.log(`[qwenChat] Successfully retrieved content from Qwen3.`);
          return text;
        }
      }
      const errText = await response.text().catch(() => 'No details');
      lastError = new Error(`Status ${response.status}: ${errText}`);
    } catch (e: any) {
      console.warn(`[qwenChat] Failed to reach endpoint ${endpoint}:`, e.message || e);
      lastError = e;
    }
  }

  throw new Error(`Local Qwen3 container at localhost:8000 or localhost:11434 is unreachable. (Last error: ${lastError?.message || lastError}). Make sure the docker container is running with: docker model run hf.co/Qwen/Qwen3-Coder-480B-A35B-Instruct`);
}

/**
 * Route single-turn AI chat through the centralized Model Gateway (with local Qwen3 container support).
 */
export async function geminiChat(
  systemPrompt: string,
  userMessage: string,
  files?: { name?: string; type: string; data: string }[],
  jsonMode = false,
  maxTokens = 8192,
  model = 'gemini-3-flash-preview',
  providerOverride?: ProviderOverride
): Promise<string> {
  if (model === 'qwen3-coder') {
    const localResp = await executeLocalModelRequest({
      modelId: 'qwen3-coder',
      systemPrompt,
      userMessage,
      jsonMode,
      explicitLocalConsent: true,
    });
    return localResp.text;
  }
  const resolved = resolveProviderAndModelId(
    model,
    providerOverride?.provider,
    providerOverride?.modelId
  );
  const hasByok = Boolean(providerOverride?.credentialRef || providerOverride?.apiKey?.trim());
  const accessMode: AccessMode = providerOverride?.accessMode || (hasByok ? 'byok' : 'managed');
  const backupModelIds = providerOverride?.autoRoute
    ? resolved.provider === 'Google AI Studio'
      ? ['gemini-3-flash-preview', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'].filter(
          (m) => m !== resolved.modelId
        )
      : (ALL_PROVIDERS.find((p) => p.name === resolved.provider)?.defaultModels || [])
          .map((m) => m.id.replace(/^openrouter:/i, ''))
          .filter((m) => m !== resolved.modelId)
    : undefined;

  const resp = await executeModelRequest({
    userId: providerOverride?.userId,
    providerId: resolved.provider,
    modelId: resolved.modelId,
    accessMode,
    apiKey: providerOverride?.apiKey,
    credentialRef: providerOverride?.credentialRef,
    autoRoute: providerOverride?.autoRoute,
    authorizedCandidates: providerOverride?.authorizedCandidates,
    taskType: providerOverride?.taskType || (jsonMode ? 'planning' : 'generation'),
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: userMessage,
        inlineFiles: files?.map((f) => ({ type: f.type, data: f.data })),
      },
    ],
    maxOutputTokens: maxTokens,
    jsonMode,
    requiresVision: Boolean(files && files.length > 0),
    backupModelIds,
  });
  return resp.text;
}

/**
 * Route multi-turn conversation history through the centralized Model Gateway.
 */
export async function geminiChatHistory(
  systemPrompt: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  maxTokens = 2048,
  model = 'gemini-3-flash-preview',
  providerOverride?: ProviderOverride
): Promise<string> {
  if (model === 'qwen3-coder') {
    const localResp = await executeLocalModelRequest({
      modelId: 'qwen3-coder',
      systemPrompt,
      userMessage: messages[messages.length - 1]?.content || '',
      jsonMode: false,
      explicitLocalConsent: true,
    });
    return localResp.text;
  }
  const resolved = resolveProviderAndModelId(
    model,
    providerOverride?.provider,
    providerOverride?.modelId
  );
  const hasByok = Boolean(providerOverride?.credentialRef || providerOverride?.apiKey?.trim());
  const accessMode: AccessMode = providerOverride?.accessMode || (hasByok ? 'byok' : 'managed');
  const backupModelIds = providerOverride?.autoRoute
    ? resolved.provider === 'Google AI Studio'
      ? ['gemini-3-flash-preview', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'].filter(
          (m) => m !== resolved.modelId
        )
      : (ALL_PROVIDERS.find((p) => p.name === resolved.provider)?.defaultModels || [])
          .map((m) => m.id.replace(/^openrouter:/i, ''))
          .filter((m) => m !== resolved.modelId)
    : undefined;

  const resp = await executeModelRequest({
    userId: providerOverride?.userId,
    providerId: resolved.provider,
    modelId: resolved.modelId,
    accessMode,
    apiKey: providerOverride?.apiKey,
    credentialRef: providerOverride?.credentialRef,
    autoRoute: providerOverride?.autoRoute,
    authorizedCandidates: providerOverride?.authorizedCandidates,
    taskType: 'chat',
    messages: [{ role: 'system', content: systemPrompt }, ...messages],
    maxOutputTokens: maxTokens,
    temperature: 0.7,
    backupModelIds,
  });
  return resp.text;
}
