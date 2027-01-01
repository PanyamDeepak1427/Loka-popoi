export interface LocalModelRequest {
  modelId?: string;
  systemPrompt: string;
  userMessage: string;
  jsonMode?: boolean;
  explicitLocalConsent?: boolean;
}

export interface LocalModelResponse {
  providerId: 'Local Inference';
  modelId: string;
  accessMode: 'local';
  text: string;
  endpointUsed: string;
  latencyMs: number;
}

/**
 * Local-only inference adapter for desktop / local Docker or Ollama runtimes.
 * Never transmits local project data to cloud providers.
 */
export async function executeLocalModelRequest(
  req: LocalModelRequest
): Promise<LocalModelResponse> {
  if (req.explicitLocalConsent === false) {
    throw new Error('Local model execution was not explicitly authorized.');
  }

  const startedAt = Date.now();
  const payload: Record<string, unknown> = {
    model: req.modelId || 'qwen3-coder',
    messages: [
      { role: 'system', content: req.systemPrompt },
      { role: 'user', content: req.userMessage },
    ],
    temperature: 0.3,
    max_tokens: 8192,
  };
  if (req.jsonMode) {
    payload.response_format = { type: 'json_object' };
  }

  const endpoints = [
    process.env.QWEN_API_URL?.trim(),
    'http://localhost:8000/v1/chat/completions',
    'http://localhost:11434/v1/chat/completions',
  ].filter((e): e is string => Boolean(e));

  let lastError: unknown = null;
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(45000),
      });
      if (response.ok) {
        const data = await response.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          return {
            providerId: 'Local Inference',
            modelId: req.modelId || 'qwen3-coder',
            accessMode: 'local',
            text,
            endpointUsed: endpoint,
            latencyMs: Date.now() - startedAt,
          };
        }
      }
      const errText = await response.text().catch(() => 'No details');
      lastError = new Error(`Status ${response.status}: ${errText}`);
    } catch (e) {
      lastError = e;
    }
  }

  throw new Error(
    `Local model runtime at localhost:8000 or localhost:11434 is unreachable. (${lastError instanceof Error ? lastError.message : String(lastError)})`
  );
}
