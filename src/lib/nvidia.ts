const NVIDIA_NIM_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
export const NVIDIA_NEMOTRON_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';

async function callNvidiaStream(
  messages: { role: string; content: string }[],
  temperature: number,
  maxTokens: number,
  model: string
): Promise<string> {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('NVIDIA_API_KEY is missing in .env.local');
  }

  console.log(`[nvidia] Calling ${model} via NVIDIA NIM (stream: true)...`);

  const response = await fetch(NVIDIA_NIM_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      top_p: 0.95,
      max_tokens: maxTokens,
      stream: true,
    }),
    signal: AbortSignal.timeout(180000), // 3 min timeout for 550B model
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`NVIDIA NIM API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  if (!response.body) {
    throw new Error('NVIDIA NIM returned no response body.');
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

  // Strip any <think>...</think> (or unclosed <think>...) reasoning block if emitted
  const cleaned = fullContent
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*/gi, '')
    .trim();
  if (!cleaned) {
    throw new Error('NVIDIA NIM returned an empty response.');
  }
  console.log(`[nvidia] Completed ${model} (${cleaned.length} chars).`);
  return cleaned;
}

export async function nvidiaChat(
  systemPrompt: string,
  userMessage: string,
  jsonMode = false,
  maxTokens = 4096,
  model = NVIDIA_NEMOTRON_MODEL
): Promise<string> {
  const finalSystem = jsonMode
    ? `${systemPrompt}\n\nIMPORTANT: Return ONLY valid JSON with no markdown fences or extra text.`
    : systemPrompt;

  return callNvidiaStream(
    [
      { role: 'system', content: finalSystem },
      { role: 'user', content: userMessage },
    ],
    0.4,
    maxTokens,
    model
  );
}

export async function nvidiaChatHistory(
  systemPrompt: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  maxTokens = 4096,
  model = NVIDIA_NEMOTRON_MODEL
): Promise<string> {
  return callNvidiaStream(
    [
      { role: 'system', content: systemPrompt },
      ...messages,
    ],
    0.6,
    maxTokens,
    model
  );
}
