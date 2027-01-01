import Groq from 'groq-sdk';

// Lazy Groq client — avoid throwing at module load time when GROQ_API_KEY is unset
let _groqClient: Groq | null = null;
let _groqClientKey: string | undefined;

export function getGroqClient(): Groq {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GROQ_API_KEY is missing. Create a .env.local file and add: GROQ_API_KEY=gsk_...'
    );
  }
  if (!_groqClient || _groqClientKey !== apiKey) {
    _groqClient = new Groq({ apiKey });
    _groqClientKey = apiKey;
  }
  return _groqClient;
}

// Best free Groq model for structured JSON output + long context
export const GROQ_MODEL = 'llama-3.3-70b-versatile';

// Smaller/faster model for chat
export const GROQ_CHAT_MODEL = 'llama-3.1-8b-instant';

/**
 * Call Groq and return the raw text response.
 * Handles common errors with friendly messages.
 */
export async function groqChat(
  systemPrompt: string,
  userMessage: string,
  model = GROQ_MODEL,
  maxTokens = 8000
): Promise<string> {
  if (!process.env.GROQ_API_KEY) {
    throw new Error(
      'GROQ_API_KEY is missing. Create a .env.local file and add: GROQ_API_KEY=gsk_...'
    );
  }

  const response = await getGroqClient().chat.completions.create({
    model,
    max_tokens: maxTokens,
    temperature: 0.7,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
  });

  return response.choices[0]?.message?.content || '';
}



/**
 * Call Groq with a full message history (for multi-turn chat).
 */
export async function groqChatHistory(
  systemPrompt: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  model = GROQ_CHAT_MODEL,
  maxTokens = 1500
): Promise<string> {
  if (!process.env.GROQ_API_KEY) {
    throw new Error(
      'GROQ_API_KEY is missing. Create a .env.local file and add: GROQ_API_KEY=gsk_...'
    );
  }

  const response = await getGroqClient().chat.completions.create({
    model,
    max_tokens: maxTokens,
    temperature: 0.7,
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages,
    ],
  });

  return response.choices[0]?.message?.content || '';
}

/**
 * Parse JSON safely from model output —
 * strips markdown fences and extracts the first JSON object.
 */
export function parseJSON<T>(raw: string): T {
  // Strip markdown code fences
  const cleaned = raw
    .replace(/^```(?:json)?\s*/im, '')
    .replace(/```\s*$/im, '')
    .trim();

  // Use bracket-counting to find the FIRST complete { } block
  // (greedy regex would grab everything including duplicated model output)
  const start = cleaned.indexOf('{');
  if (start === -1) throw new Error('No JSON object found in model response');

  let depth = 0;
  let end = -1;
  for (let i = start; i < cleaned.length; i++) {
    if (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }

  if (end === -1) throw new Error('Unterminated JSON in model response');

  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('Failed to parse JSON:', errorMsg);
    console.error('Raw response snippet:', cleaned.slice(start, start + 400));
    throw new Error(`Model returned malformed JSON. Please try again.`);
  }
}

/**
 * Friendly error messages for common Groq API errors.
 */
export function handleGroqError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);

  if (msg.includes('401') || msg.toLowerCase().includes('invalid api key') || msg.toLowerCase().includes('authentication')) {
    return 'Invalid Groq API key. Check your .env.local file — it should be: GROQ_API_KEY=gsk_...';
  }
  if (msg.includes('429') || msg.toLowerCase().includes('rate limit')) {
    return 'Groq rate limit reached. Wait a few seconds and try again (free tier: ~30 req/min).';
  }
  if (msg.includes('503') || msg.toLowerCase().includes('unavailable')) {
    return 'Groq API is temporarily unavailable. Please try again in a moment.';
  }
  if (msg.toLowerCase().includes('missing') && msg.toLowerCase().includes('groq_api_key')) {
    return msg; // already friendly
  }
  return msg || 'Something went wrong. Please try again.';
}
