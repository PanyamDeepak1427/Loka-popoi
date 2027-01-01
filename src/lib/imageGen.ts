import { executeModelRequest, type AccessMode } from '@/services/model-gateway';

export interface ImageGenOptions {
  apiKey?: string;
  credentialRef?: string;
  accessMode?: AccessMode;
  modelId?: string;
  maxImages?: number;
  userId?: string;
}

/**
 * Generates an image data URL via the centralized Model Gateway (Google AI Studio).
 * Returns null if no credential is available or the model fails, so callers can fail open.
 */
export async function generateImageDataUrl(
  prompt: string,
  opts: ImageGenOptions = {}
): Promise<string | null> {
  if (!prompt.trim()) return null;

  const rawModel = (opts.modelId || 'gemini-2.5-flash-image').replace(/^models\//, '');
  const primaryModel = rawModel.toLowerCase().includes('nano') && rawModel.includes(' ')
    ? 'nano-banana-pro-preview'
    : rawModel;
  const hasByok = Boolean(opts.credentialRef || opts.apiKey?.trim());
  const accessMode: AccessMode = opts.accessMode || (hasByok ? 'byok' : 'managed');

  try {
    const resp = await executeModelRequest({
      userId: opts.userId,
      providerId: 'Google AI Studio',
      modelId: primaryModel,
      accessMode,
      apiKey: opts.apiKey,
      credentialRef: opts.credentialRef,
      taskType: 'image-generation',
      messages: [{ role: 'user', content: prompt }],
      responseModalities: ['TEXT', 'IMAGE'],
      backupModelIds: ['gemini-2.5-flash-image'].filter((m) => m !== primaryModel),
    });
    const img = resp.inlineImages?.[0];
    if (img?.data) {
      return `data:${img.mimeType};base64,${img.data}`;
    }
    return null;
  } catch (err) {
    console.warn('[ImageGen] Gateway image generation failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

function buildSvgFallbackDataUrl(label: string): string {
  const safeLabel = (label || 'Product Visual').replace(/[<>&"']/g, '').slice(0, 34);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f5f3ff"/>
        <stop offset="50%" stop-color="#eff6ff"/>
        <stop offset="100%" stop-color="#ecfeff"/>
      </linearGradient>
    </defs>
    <rect width="480" height="320" rx="16" fill="url(#bg)"/>
    <circle cx="240" cy="130" r="46" fill="#7c3aed" fill-opacity="0.12"/>
    <rect x="214" y="104" width="52" height="52" rx="12" fill="none" stroke="#7c3aed" stroke-width="3"/>
    <circle cx="231" cy="121" r="5" fill="#7c3aed"/>
    <path d="M218 148l14-14 10 10 8-8 12 12" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="240" y="212" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-size="14" font-weight="600" fill="#334155">${safeLabel}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function isIconPromptOrSmallElement(fullTag: string, promptText: string): boolean {
  const combined = `${fullTag} ${promptText}`.toLowerCase();
  if (/\b(icon|badge|emoji|symbol|glyph|favicon|line icon)\b/.test(combined)) {
    return true;
  }
  const sizeMatch = fullTag.match(/(?:width|height)\s*[:=]\s*["']?(\d{1,2})px/i);
  if (sizeMatch && Number(sizeMatch[1]) <= 64) {
    return true;
  }
  return false;
}

function buildLinedIconSvg(): string {
  return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:middle;flex-shrink:0;"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 9h6v6H9z"/></svg>';
}

/**
 * Finds <img ... data-ai-prompt="..." ...> elements in generated HTML,
 * replaces any icon-like placeholders with crisp lined SVGs (never AI-generated icons),
 * generates large editorial/product images in parallel (up to maxImages), and populates their src attribute.
 */
export async function enrichHtmlWithGeneratedImages(
  html: string,
  opts: ImageGenOptions = {}
): Promise<string> {
  if (!html || !html.includes('data-ai-prompt')) return html;

  const maxImages = opts.maxImages ?? 3;
  const imgRegex = /<img\b([^>]*?)data-ai-prompt=["']([^"']+)["']([^>]*?)>/gi;

  // Never generate AI images for icons/small UI graphics — replace with lined SVG icons
  let sanitizedHtml = html.replace(imgRegex, (fullTag, _a, promptText) => {
    if (isIconPromptOrSmallElement(fullTag, promptText)) {
      return buildLinedIconSvg();
    }
    return fullTag;
  });

  const matches = Array.from(sanitizedHtml.matchAll(imgRegex)).slice(0, maxImages);
  if (matches.length === 0) return sanitizedHtml;

  const generated = await Promise.all(
    matches.map((m) => generateImageDataUrl(m[2], opts))
  );

  let result = sanitizedHtml;
  matches.forEach((m, idx) => {
    const fullTag = m[0];
    const altMatch = fullTag.match(/alt=["']([^"']*)["']/i);
    const label = altMatch?.[1] || m[2];
    const dataUrl = generated[idx] || buildSvgFallbackDataUrl(label);
    const withoutSrc = fullTag.replace(/\ssrc=["'][^"']*["']/gi, '');
    const updatedTag = withoutSrc.replace(/<img\b/i, `<img src="${dataUrl}"`);
    result = result.replace(fullTag, updatedTag);
  });

  // Also ensure any remaining un-enriched <img data-ai-prompt="..."> beyond maxImages gets a clean fallback src
  result = result.replace(imgRegex, (fullTag, _a, promptText) => {
    if (/\ssrc=["'][^"']+["']/i.test(fullTag)) return fullTag;
    const altMatch = fullTag.match(/alt=["']([^"']*)["']/i);
    const fallbackUrl = buildSvgFallbackDataUrl(altMatch?.[1] || promptText);
    const withoutSrc = fullTag.replace(/\ssrc=["'][^"']*["']/gi, '');
    return withoutSrc.replace(/<img\b/i, `<img src="${fallbackUrl}"`);
  });

  return result;
}
