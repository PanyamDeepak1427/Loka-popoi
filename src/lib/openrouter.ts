const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENROUTER_DEFAULT_MODEL = 'openrouter/free';

async function callOpenRouterStream(
  messages: { role: string; content: string }[],
  temperature: number,
  maxTokens: number,
  model: string
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is missing in .env.local');
  }

  console.log(`[openrouter] Calling ${model} via OpenRouter (stream: true)...`);

  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      'X-Title': 'POPOI',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: true,
    }),
    signal: AbortSignal.timeout(180000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`OpenRouter API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  if (!response.body) {
    throw new Error('OpenRouter returned no response body.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload);
        const delta = parsed.choices?.[0]?.delta?.content;
        if (typeof delta === 'string') {
          fullContent += delta;
        }
      } catch {
        // ignore partial JSON chunks
      }
    }
  }

  const cleaned = fullContent
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*/gi, '')
    .trim();

  if (!cleaned) {
    throw new Error('OpenRouter returned an empty response.');
  }
  console.log(`[openrouter] Completed ${model} (${cleaned.length} chars).`);
  return cleaned;
}

export async function openrouterChat(
  systemPrompt: string,
  userMessage: string,
  jsonMode = false,
  maxTokens = 4096,
  model = OPENROUTER_DEFAULT_MODEL
): Promise<string> {
  const finalSystem = jsonMode
    ? `${systemPrompt}\n\nIMPORTANT: Return ONLY valid JSON with no markdown fences or extra text.`
    : systemPrompt;

  return callOpenRouterStream(
    [
      { role: 'system', content: finalSystem },
      { role: 'user', content: userMessage },
    ],
    jsonMode ? 0.3 : 0.7,
    maxTokens,
    model
  );
}

export async function openrouterChatHistory(
  systemPrompt: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  maxTokens = 4096,
  model = OPENROUTER_DEFAULT_MODEL
): Promise<string> {
  return callOpenRouterStream(
    [
      { role: 'system', content: systemPrompt },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    0.7,
    maxTokens,
    model
  );
}
