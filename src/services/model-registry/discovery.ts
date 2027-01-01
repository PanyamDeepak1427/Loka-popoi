import type { DiscoveryResult, DiscoveredModel } from './types';

type JsonRecord = Record<string, unknown>;
const timeout = () => AbortSignal.timeout(15_000);

async function getJson(url: string, headers: Record<string, string>): Promise<JsonRecord> {
  const response = await fetch(url, { headers, signal: timeout() });
  if (!response.ok) throw new Error(`Provider discovery failed (${response.status}).`);
  return (await response.json()) as JsonRecord;
}

function rows(data: JsonRecord): JsonRecord[] {
  return Array.isArray(data.data) ? data.data as JsonRecord[] : [];
}

function openAiModels(data: JsonRecord, limit = 100): DiscoveredModel[] {
  return rows(data).slice(0, limit).flatMap((item) => {
    if (typeof item.id !== 'string' || !item.id.trim()) return [];
    return [{ id: item.id, name: typeof item.name === 'string' ? item.name : item.id, metadata: item }];
  });
}

async function discoverOpenAiCompatible(url: string, key: string): Promise<DiscoveredModel[]> {
  const all: DiscoveredModel[] = [];
  let after = '';
  for (let page = 0; page < 10; page++) {
    const pageUrl = new URL(url);
    pageUrl.searchParams.set('limit', '100');
    if (after) pageUrl.searchParams.set('after', after);
    const data = await getJson(pageUrl.toString(), { Authorization: `Bearer ${key}` });
    all.push(...openAiModels(data));
    const lastId = data.last_id;
    if (data.has_more !== true || typeof lastId !== 'string' || !lastId) break;
    after = lastId;
  }
  return all;
}

/** Provider-specific authenticated discovery. It only returns catalogue metadata; it does not activate models. */
export async function discoverProviderModels(provider: string, apiKey: string): Promise<DiscoveryResult> {
  const key = apiKey.trim();
  if (!key) throw new Error('A provider API key is required.');
  let models: DiscoveredModel[];
  let source: DiscoveryResult['source'] = 'provider-api';
  const bearer = { Authorization: `Bearer ${key}` };

  switch (provider) {
    case 'OpenRouter': {
      const auth = await fetch('https://openrouter.ai/api/v1/auth/key', { headers: bearer, signal: timeout() });
      if (!auth.ok) throw new Error('Invalid OpenRouter API key.');
      const data = await getJson('https://openrouter.ai/api/v1/models', bearer);
      const all = rows(data).flatMap((item): DiscoveredModel[] => typeof item.id === 'string'
        ? [{ id: `openrouter:${item.id}`, name: typeof item.name === 'string' ? item.name : item.id, metadata: item }]
        : []);
      models = [...all.filter((m) => m.id.endsWith(':free') || m.id === 'openrouter:openrouter/free'), ...all.filter((m) => !m.id.endsWith(':free') && m.id !== 'openrouter:openrouter/free')].slice(0, 100);
      break;
    }
    case 'Google AI Studio': {
      const all: DiscoveredModel[] = [];
      let pageToken = '';
      for (let page = 0; page < 10; page++) {
        const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
        url.searchParams.set('pageSize', '100');
        if (pageToken) url.searchParams.set('pageToken', pageToken);
        const data = await getJson(url.toString(), { 'x-goog-api-key': key });
        const items = Array.isArray(data.models) ? data.models as JsonRecord[] : [];
        for (const item of items) {
          if (typeof item.name !== 'string') continue;
          all.push({ id: item.name.replace(/^models\//, ''), name: typeof item.displayName === 'string' ? item.displayName : item.name.replace(/^models\//, ''), metadata: item });
        }
        if (typeof data.nextPageToken !== 'string' || !data.nextPageToken) break;
        pageToken = data.nextPageToken;
      }
      models = all.filter((m) => {
        const methods = m.metadata?.supportedGenerationMethods;
        return !Array.isArray(methods) || methods.includes('generateContent');
      });
      break;
    }
    case 'Groq': models = await discoverOpenAiCompatible('https://api.groq.com/openai/v1/models', key); break;
    case 'Cerebras': models = await discoverOpenAiCompatible('https://api.cerebras.ai/v1/models', key); break;
    case 'NVIDIA NIM': models = await discoverOpenAiCompatible('https://integrate.api.nvidia.com/v1/models', key); break;
    case 'SambaNova': models = await discoverOpenAiCompatible('https://api.sambanova.ai/v1/models', key); break;
    case 'OpenAI': models = (await discoverOpenAiCompatible('https://api.openai.com/v1/models', key)).filter((m) => /gpt|o1|o3|o4/i.test(m.id)); break;
    case 'DeepSeek': models = await discoverOpenAiCompatible('https://api.deepseek.com/models', key); break;
    case 'Mistral AI': models = await discoverOpenAiCompatible('https://api.mistral.ai/v1/models', key); break;
    case 'Anthropic (Claude)': {
      const data = await getJson('https://api.anthropic.com/v1/models', { 'x-api-key': key, 'anthropic-version': '2023-06-01' });
      models = rows(data).flatMap((item): DiscoveredModel[] => typeof item.id === 'string'
        ? [{ id: item.id, name: typeof item.display_name === 'string' ? item.display_name : item.id, metadata: item }]
        : []);
      break;
    }
    case 'Cloudflare Workers AI': {
      const verify = await fetch('https://api.cloudflare.com/client/v4/user/tokens/verify', { headers: bearer, signal: timeout() });
      if (!verify.ok) throw new Error('Invalid Cloudflare Workers AI API token.');
      // Cloudflare's account-scoped catalogue requires an account ID. Keep the established administrator catalogue fallback.
      source = 'provider-catalogue';
      models = [
        { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', name: 'Llama 3.3 70B Fast' },
        { id: '@cf/meta/llama-3.1-8b-instruct', name: 'Llama 3.1 8B Instruct' },
        { id: '@cf/qwen/qwen2.5-coder-32b-instruct', name: 'Qwen 2.5 Coder 32B' },
      ];
      break;
    }
    default: throw new Error(`Unsupported provider: ${provider}`);
  }

  if (models.length === 0) throw new Error(`No models returned by ${provider}; the existing catalogue was left unchanged.`);
  return { provider, models, discoveredAt: new Date().toISOString(), source };
}
