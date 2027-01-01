export interface ProviderDefinition {
  name: string;
  tier: 'free' | 'paid';
  url: string;
  defaultModels: { id: string; name: string; badge?: string }[];
}

export const FREE_PROVIDERS: ProviderDefinition[] = [
  {
    name: 'OpenRouter',
    tier: 'free',
    url: 'https://openrouter.ai/models?variant=free',
    defaultModels: [
      { id: 'openrouter:z-ai/glm-5.3:free', name: 'GLM 5.3 (Free)', badge: 'Free' },
      { id: 'openrouter:meta/muse-ember-1.1:free', name: 'Muse Ember 1.1 (Free)', badge: 'Fast' },
      { id: 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free', name: 'Nemotron 3 Ultra (Free)', badge: 'Free' },
      { id: 'openrouter:nvidia/nemotron-3.5-super-vl:free', name: 'Nemotron 3.5 Super VL (Free)', badge: 'Vision' },
      { id: 'openrouter:perplexity/pplx-decider-v1.3:free', name: 'Decider V1.3 (Free)', badge: 'Eval' },
    ],
  },
  {
    name: 'Google AI Studio',
    tier: 'free',
    url: 'https://aistudio.google.com/',
    defaultModels: [
      { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen' },
      { id: 'gemini-3-flash-preview', name: 'Gemini 3 Flash Preview', badge: 'Fast' },
      { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash Lite', badge: 'Fast' },
      { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', badge: 'Fast' },
    ],
  },
  {
    name: 'Groq',
    tier: 'free',
    url: 'https://console.groq.com/keys',
    defaultModels: [
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B Versatile', badge: 'Fast' },
      { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant', badge: 'Fast' },
      { id: 'mixtral-8x7b-32768', name: 'Mixtral 8x7B' },
    ],
  },
  {
    name: 'Cerebras',
    tier: 'free',
    url: 'https://cloud.cerebras.ai/',
    defaultModels: [
      { id: 'llama-3.3-70b', name: 'Llama 3.3 70B', badge: 'Fast' },
      { id: 'llama3.1-8b', name: 'Llama 3.1 8B', badge: 'Fast' },
    ],
  },
  {
    name: 'NVIDIA NIM',
    tier: 'free',
    url: 'https://build.nvidia.com/explore/discover',
    defaultModels: [
      { id: 'nvidia/nemotron-3-ultra-550b-a55b', name: 'Nemotron 3 Ultra 550B' },
      { id: 'nvidia/nemotron-3.5-lightning', name: 'Nemotron 3.5 Lightning', badge: 'Fast' },
      { id: 'nvidia/nemotron-3.5-super-vl', name: 'Nemotron 3.5 Super VL', badge: 'Vision' },
    ],
  },
  {
    name: 'Cloudflare Workers AI',
    tier: 'free',
    url: 'https://dash.cloudflare.com/?to=/:account/ai/workers-ai',
    defaultModels: [
      { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', name: 'Llama 3.3 70B Fast', badge: 'Fast' },
      { id: '@cf/meta/llama-3.1-8b-instruct', name: 'Llama 3.1 8B Instruct' },
      { id: '@cf/qwen/qwen2.5-coder-32b-instruct', name: 'Qwen 2.5 Coder 32B' },
    ],
  },
  {
    name: 'SambaNova',
    tier: 'free',
    url: 'https://cloud.sambanova.ai/',
    defaultModels: [
      { id: 'Meta-Llama-3.3-70B-Instruct', name: 'Llama 3.3 70B Instruct', badge: 'Fast' },
      { id: 'DeepSeek-R1', name: 'DeepSeek R1' },
    ],
  },
];

export const PAID_PROVIDERS: ProviderDefinition[] = [
  {
    name: 'OpenAI',
    tier: 'paid',
    url: 'https://platform.openai.com/api-keys',
    defaultModels: [
      { id: 'gpt-4o', name: 'GPT-4o' },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', badge: 'Fast' },
      { id: 'o3-mini', name: 'o3-mini' },
    ],
  },
  {
    name: 'Anthropic (Claude)',
    tier: 'paid',
    url: 'https://console.anthropic.com/settings/keys',
    defaultModels: [
      { id: 'claude-3-7-sonnet-latest', name: 'Claude 3.7 Sonnet' },
      { id: 'claude-3-5-haiku-latest', name: 'Claude 3.5 Haiku', badge: 'Fast' },
    ],
  },
  {
    name: 'DeepSeek',
    tier: 'paid',
    url: 'https://platform.deepseek.com/api_keys',
    defaultModels: [
      { id: 'deepseek-chat', name: 'DeepSeek V3 (Chat)' },
      { id: 'deepseek-reasoner', name: 'DeepSeek R1 (Reasoner)' },
    ],
  },
  {
    name: 'Mistral AI',
    tier: 'paid',
    url: 'https://console.mistral.ai/api-keys/',
    defaultModels: [
      { id: 'mistral-large-latest', name: 'Mistral Large' },
      { id: 'codestral-latest', name: 'Codestral' },
    ],
  },
  {
    name: 'Moonshot (Kimi)',
    tier: 'paid',
    url: 'https://platform.kimi.ai/console/projects/proj-b5926468a597479c919854b276a7c474/api-keys',
    defaultModels: [],
  },
];

export const ALL_PROVIDERS: ProviderDefinition[] = [...FREE_PROVIDERS, ...PAID_PROVIDERS];
