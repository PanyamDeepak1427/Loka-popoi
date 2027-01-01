import type { DesignSystem } from '@/services/design-system/schema';

function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function darkenHex(hex: string, factor = 0.85): string {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return hex;
  return toHex(
    parseInt(m[1], 16) * factor,
    parseInt(m[2], 16) * factor,
    parseInt(m[3], 16) * factor
  );
}

function saturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  if (max === min) return 0;
  const l = (max + min) / 2;
  return (max - min) / (1 - Math.abs(2 * l - 1));
}

function luminance(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export async function extractPaletteFromImageFile(file: File): Promise<{
  dataUrl: string;
  swatches: string[];
  primary: string;
  primaryHover: string;
  secondary: string;
  suggestedTheme: 'dark' | 'light';
}> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const size = 64;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      dataUrl,
      swatches: ['#7c3aed', '#0ea5e9'],
      primary: '#7c3aed',
      primaryHover: '#6d28d9',
      secondary: '#0ea5e9',
      suggestedTheme: 'dark',
    };
  }

  ctx.drawImage(img, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size).data;

  // Quantize RGB into 24-unit buckets to find dominant distinct colors
  const buckets = new Map<string, { r: number; g: number; b: number; count: number; sat: number; lum: number }>();
  let totalLum = 0;
  let visibleCount = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3];
    if (a < 128) continue;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const lum = luminance(r, g, b);
    totalLum += lum;
    visibleCount++;

    const qr = Math.round(r / 24) * 24;
    const qg = Math.round(g / 24) * 24;
    const qb = Math.round(b / 24) * 24;
    const key = `${qr},${qg},${qb}`;
    const prev = buckets.get(key);
    if (prev) {
      prev.count++;
    } else {
      buckets.set(key, { r: qr, g: qg, b: qb, count: 1, sat: saturation(qr, qg, qb), lum });
    }
  }

  const allBuckets = Array.from(buckets.values());
  const vibrant = allBuckets
    .filter((c) => c.sat > 0.22 && c.lum > 0.12 && c.lum < 0.88)
    .sort((a, b) => b.count * (0.5 + b.sat) - a.count * (0.5 + a.sat));

  const fallbackSorted = allBuckets.sort((a, b) => b.count - a.count);
  const primaryBucket = vibrant[0] || fallbackSorted[0] || { r: 124, g: 58, b: 237 };
  const secondaryBucket =
    vibrant.find(
      (c) =>
        Math.abs(c.r - primaryBucket.r) + Math.abs(c.g - primaryBucket.g) + Math.abs(c.b - primaryBucket.b) > 90
    ) ||
    fallbackSorted[1] ||
    { r: 14, g: 165, b: 233 };

  const primary = toHex(primaryBucket.r, primaryBucket.g, primaryBucket.b);
  const secondary = toHex(secondaryBucket.r, secondaryBucket.g, secondaryBucket.b);
  const swatches = Array.from(
    new Set([...vibrant, ...fallbackSorted].slice(0, 6).map((c) => toHex(c.r, c.g, c.b)))
  );

  const avgLum = visibleCount > 0 ? totalLum / visibleCount : 0.2;
  return {
    dataUrl,
    swatches,
    primary,
    primaryHover: darkenHex(primary, 0.84),
    secondary,
    suggestedTheme: avgLum > 0.65 ? 'light' : 'dark',
  };
}

export function rebuildDesignSystemWithColors(
  ds: DesignSystem,
  nextColors: DesignSystem['tokens']['colors'],
  nextThemeMode?: 'dark' | 'light'
): DesignSystem {
  const mode = nextThemeMode ?? ds.themeMode;
  const isDark = mode === 'dark';
  const t = {
    ...ds.tokens,
    shadows: {
      sm: isDark ? '0 1px 2px rgba(0,0,0,0.4)' : '0 1px 2px rgba(15,23,42,0.06)',
      md: isDark ? '0 8px 24px rgba(0,0,0,0.5)' : '0 8px 24px rgba(15,23,42,0.08)',
    },
    colors: nextColors,
  };
  const d = t.layoutDimensions;
  return {
    ...ds,
    themeMode: mode,
    tokens: t,
    components: {
      ...ds.components,
      buttonPrimary: `height:${d.buttonHeight};padding:0 16px;border-radius:${t.borderRadius.md};background:${nextColors.primary};color:#fff;font-size:${t.typography.sizes.sm};font-weight:600;border:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;`,
      buttonSecondary: `height:${d.buttonHeight};padding:0 16px;border-radius:${t.borderRadius.md};background:${nextColors.surfaceElevated};color:${nextColors.textPrimary};font-size:${t.typography.sizes.sm};font-weight:500;border:1px solid ${nextColors.border};display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;`,
      input: `height:${d.inputHeight};padding:0 12px;border-radius:${t.borderRadius.md};background:${nextColors.background};color:${nextColors.textPrimary};border:1px solid ${nextColors.border};font-size:${t.typography.sizes.sm};width:100%;box-sizing:border-box;`,
      select: `height:${d.inputHeight};padding:0 12px;border-radius:${t.borderRadius.md};background:${nextColors.background};color:${nextColors.textPrimary};border:1px solid ${nextColors.border};font-size:${t.typography.sizes.sm};`,
      searchBar: `height:${d.inputHeight};padding:0 14px;border-radius:${t.borderRadius.md};background:${nextColors.surface};color:${nextColors.textPrimary};border:1px solid ${nextColors.border};font-size:${t.typography.sizes.sm};min-width:240px;`,
      card: `background:${nextColors.surface};border:1px solid ${nextColors.border};border-radius:${t.borderRadius.lg};padding:${d.cardPadding};box-shadow:${t.shadows.sm};`,
      table: `width:100%;border-collapse:collapse;font-size:${t.typography.sizes.sm};background:${nextColors.surface};border:1px solid ${nextColors.border};border-radius:${t.borderRadius.lg};overflow:hidden;`,
      modal: `background:${nextColors.surface};border:1px solid ${nextColors.border};border-radius:${t.borderRadius.xl};padding:24px;box-shadow:${t.shadows.md};`,
      tabs: `display:flex;gap:8px;border-bottom:1px solid ${nextColors.border};padding-bottom:8px;`,
      badge: `display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:${t.typography.sizes.xs};font-weight:600;border:1px solid ${nextColors.border};background:${nextColors.surfaceElevated};color:${nextColors.textSecondary};`,
      alert: `padding:12px 16px;border-radius:${t.borderRadius.md};border:1px solid ${nextColors.border};background:${nextColors.surfaceElevated};font-size:${t.typography.sizes.sm};`,
      emptyState: `padding:40px 24px;text-align:center;border:1px dashed ${nextColors.border};border-radius:${t.borderRadius.lg};color:${nextColors.textMuted};`,
    },
  };
}

export function switchDesignSystemTheme(
  ds: DesignSystem,
  targetTheme: 'dark' | 'light'
): DesignSystem {
  const isDark = targetTheme === 'dark';
  const nextColors: DesignSystem['tokens']['colors'] = {
    ...ds.tokens.colors,
    background: isDark ? '#09090b' : '#f8fafc',
    surface: isDark ? '#111116' : '#ffffff',
    surfaceElevated: isDark ? '#181820' : '#f1f5f9',
    textPrimary: isDark ? '#f8fafc' : '#0f172a',
    textSecondary: isDark ? '#cbd5e1' : '#334155',
    textMuted: isDark ? '#71717a' : '#64748b',
    border: isDark ? '#27272f' : '#e2e8f0',
  };
  return rebuildDesignSystemWithColors(ds, nextColors, targetTheme);
}
