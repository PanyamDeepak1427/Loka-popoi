import { ALL_PROVIDERS } from '@/lib/providers';

export interface MyModelEntry {
  provider: string;
  modelName: string;
  modelId: string;
  assignedWork: string;
}

export interface ActiveProviderCreds {
  effectiveModel: string;
  selectedProvider?: string;
  selectedModelId?: string;
  providerApiKey: string;
  credentialRef?: string;
}

const isNonCodeModel = (name: string, work = '') =>
  work.toLowerCase() === 'image generation' ||
  /\b(nano\s*banana|imagen)\b/i.test(name) ||
  name.toLowerCase().includes('perplexity');

/**
 * Resolves the active text/code generation model and its BYOK provider credentials
 * across My Models, dynamically loaded provider models, and the static provider catalog.
 */
export function resolveActiveProviderCredentials(params: {
  selectedModel: string;
  myModels: MyModelEntry[];
  providerModels: Record<string, { id: string; name: string }[]>;
  providerKeys: Record<string, string>;
  providerCredentialRefs?: Record<string, { credentialRef: string; masked: string }>;
}): ActiveProviderCreds {
  const { selectedModel, myModels, providerModels, providerKeys, providerCredentialRefs = {} } = params;

  const fallbackTextModel =
    myModels.find((m) => !isNonCodeModel(m.modelName, m.assignedWork))?.modelName ||
    'Gemini 3 Flash Preview';

  const effectiveModel = isNonCodeModel(selectedModel) ? fallbackTextModel : selectedModel;
  const target = effectiveModel.trim().toLowerCase();

  const fromMyModels = myModels.find((m) => m.modelName.toLowerCase() === target);
  if (fromMyModels) {
    return {
      effectiveModel,
      selectedProvider: fromMyModels.provider,
      selectedModelId: fromMyModels.modelId,
      providerApiKey: providerKeys[fromMyModels.provider] || '',
      credentialRef: providerCredentialRefs[fromMyModels.provider]?.credentialRef,
    };
  }

  for (const [provName, list] of Object.entries(providerModels)) {
    const hit = (list || []).find(
      (m) => m.name.toLowerCase() === target || m.id.toLowerCase() === target
    );
    if (hit) {
      return {
        effectiveModel,
        selectedProvider: provName,
        selectedModelId: hit.id,
        providerApiKey: providerKeys[provName] || '',
        credentialRef: providerCredentialRefs[provName]?.credentialRef,
      };
    }
  }

  for (const prov of ALL_PROVIDERS) {
    const hit = prov.defaultModels.find(
      (m) => m.name.toLowerCase() === target || m.id.toLowerCase() === target
    );
    if (hit) {
      return {
        effectiveModel,
        selectedProvider: prov.name,
        selectedModelId: hit.id,
        providerApiKey: providerKeys[prov.name] || '',
        credentialRef: providerCredentialRefs[prov.name]?.credentialRef,
      };
    }
  }

  return {
    effectiveModel,
    providerApiKey: '',
  };
}
