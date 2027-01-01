import { executeModelRequest, type AccessMode } from '@/services/model-gateway';

export interface PerplexityResearchInput {
  source: 'prd' | 'prompt';
  title?: string;
  content: string;
  apiKey?: string;
  credentialRef?: string;
  userId?: string;
  fallbackProviderId?: string;
  fallbackModelId?: string;
  fallbackApiKey?: string;
}

const RESEARCH_SYSTEM_PROMPT = `You are a Principal Product Researcher using Perplexity.
Analyze the user's product requirements, specifications, or PRD excerpt BEFORE any UI/code generation starts.
Provide a concise, actionable Research Brief covering:
1. Product Domain Classification: explicitly classify as website (marketing/landing), ecommerce (storefront/catalog/checkout), saas (dashboard/analytics/operations), workspace (project/collaboration/detail), or form/tool.
2. Target Users & Core Jobs-to-be-Done.
3. Essential Screens, Information Architecture & Navigation Patterns for this domain.
4. Key Functional Requirements, Edge Cases & Industry Best-Practice UX Controls.

Keep the response concise (under 350 words), structured, and directly usable by downstream product architects.`;

/**
 * Runs a pre-generation research step using Perplexity (via OpenRouter).
 * Fails open (returns null) if OpenRouter is unconfigured or times out so it never blocks builds.
 */
export async function runPerplexityResearch(
  input: PerplexityResearchInput
): Promise<string | null> {
  const trimmed = input.content.trim();
  if (!trimmed) return null;

  const accessMode: AccessMode = input.credentialRef || input.apiKey ? 'byok' : 'managed';
  try {
    const resp = await executeModelRequest({
      userId: input.userId,
      providerId: 'OpenRouter',
      modelId: 'perplexity/pplx-decider-v1.3:free',
      accessMode,
      apiKey: input.apiKey,
      credentialRef: input.credentialRef,
      taskType: 'research',
      messages: [
        { role: 'system', content: RESEARCH_SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Source: ${input.source.toUpperCase()}${input.title ? `\nTitle: ${input.title}` : ''}\n\nRequirements / Context:\n${trimmed.slice(0, 6000)}`,
        },
      ],
      maxOutputTokens: 900,
    });

    const cleaned = (resp.text || '')
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/<think>[\s\S]*/gi, '')
      .trim();

    return cleaned || null;
  } catch (err) {
    if (input.fallbackProviderId && input.fallbackModelId && input.fallbackApiKey) {
      try {
        const fbResp = await executeModelRequest({
          userId: input.userId,
          providerId: input.fallbackProviderId,
          modelId: input.fallbackModelId,
          accessMode: 'byok',
          apiKey: input.fallbackApiKey,
          taskType: 'research',
          messages: [
            { role: 'system', content: RESEARCH_SYSTEM_PROMPT },
            {
              role: 'user',
              content: `Source: ${input.source.toUpperCase()}${input.title ? `\nTitle: ${input.title}` : ''}\n\nRequirements / Context:\n${trimmed.slice(0, 6000)}`,
            },
          ],
          maxOutputTokens: 900,
        });
        const cleaned = (fbResp.text || '')
          .replace(/<think>[\s\S]*?<\/think>/gi, '')
          .replace(/<think>[\s\S]*/gi, '')
          .trim();
        if (cleaned) return cleaned;
      } catch (fbErr) {
        console.warn('[PerplexityResearch] Fallback research failed:', fbErr instanceof Error ? fbErr.message : fbErr);
      }
    }
    console.warn('[PerplexityResearch] Pre-build research skipped:', err instanceof Error ? err.message : err);
    return null;
  }
}
