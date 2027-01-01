import { NextRequest, NextResponse } from 'next/server';
import { geminiChat } from '@/lib/gemini';
import { authenticateRequest } from '@/services/auth/session';
import { parseJSON } from '@/lib/groq';

interface CodeFileInput {
  path: string;
  content: string;
}

interface RawScreen {
  id?: string;
  name?: string;
  tech?: string;
  description?: string;
  sourceFiles?: string[];
  connectsTo?: string[];
  color?: string;
}

interface CodePlan {
  projectName?: string;
  description?: string;
  detectedTech?: string;
  screens?: RawScreen[];
}

function mapModelToGemini(modelName?: string): string {
  if (!modelName) return 'gemini-3-flash-preview';
  const name = modelName.toLowerCase();
  if (name.includes('qwen')) return 'qwen3-coder';
  if (name.includes('nemotron') || name.includes('nvidia')) return 'nvidia/nemotron-3-ultra-550b-a55b';
  if (name.includes('4') || name.includes('hydrogen')) return 'gemini-4-hydrogen';
  if (name.includes('3.5')) return 'gemini-3.5-flash-lite';
  if (name.includes('3.1')) return 'gemini-3.1-flash-lite';
  return 'gemini-3-flash-preview';
}

function buildCodebaseBundle(files: CodeFileInput[], maxTotalChars = 55000): string {
  // Prioritize package.json, routes/pages, layout, components, styles
  const priorityScore = (p: string) => {
    const l = p.toLowerCase();
    if (l.endsWith('package.json')) return 0;
    if (/(page|route|app|index|main|home)\.(tsx|ts|jsx|js|html|vue|svelte)$/.test(l)) return 1;
    if (/(layout|nav|header|sidebar|footer)\.(tsx|ts|jsx|js)$/.test(l)) return 2;
    if (/\.(css|scss)$/.test(l)) return 3;
    return 4;
  };

  const sorted = [...files].sort((a, b) => priorityScore(a.path) - priorityScore(b.path));
  let total = 0;
  const parts: string[] = [];

  for (const f of sorted) {
    if (total >= maxTotalChars) break;
    const snippet = f.content.slice(0, 6000);
    const block = `\n=== FILE: ${f.path} ===\n${snippet}\n`;
    parts.push(block);
    total += block.length;
  }

  return parts.join('');
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { files, instructions, techStack, targetPlatform, selectedModel, selectedProvider, selectedModelId, providerApiKey, theme } = await req.json();
    const providerOverride = {
      provider: selectedProvider,
      apiKey: providerApiKey,
      modelId: selectedModelId,
      userId: auth.userId,
    };

    if (!Array.isArray(files) || files.length === 0) {
      return NextResponse.json({ error: 'At least one code file is required.' }, { status: 400 });
    }

    const platform: 'web' | 'mobile' | 'all' = targetPlatform ?? 'web';
    const VIEWPORT_W = platform === 'mobile' ? 375 : 1440;
    const VIEWPORT_H = platform === 'mobile' ? 812 : 900;
    const geminiModel = mapModelToGemini(selectedModel);
    const isLight = theme === 'light';

    const fileListSummary = (files as CodeFileInput[]).map(f => `- ${f.path} (${f.content.length} chars)`).join('\n');
    const codebaseBundle = buildCodebaseBundle(files as CodeFileInput[]);

    // ── Phase 1: Analyze uploaded codebase end-to-end & plan complete screens ──
    const structureSystem = `You are a Principal Full-Stack & UI/UX Architect.
The user uploaded code files from a project (which may be a complete app or a half-developed project).
Read ALL uploaded files end-to-end, understand the existing pages, components, styles, data models, and any incomplete/TODO features, and plan the complete multi-screen application to implement on the visual canvas.

Return ONLY valid JSON — no markdown, no code fences:
{
  "projectName": "Project Name",
  "description": "What the product does and what was completed",
  "detectedTech": "Next.js",
  "screens": [
    {
      "id": "s1",
      "name": "Screen Name",
      "tech": "Next.js",
      "description": "Detailed UI/functional spec based on the uploaded code (and any completed features)",
      "sourceFiles": ["src/app/page.tsx"],
      "connectsTo": ["s2", "s3"],
      "color": "#3b82f6"
    }
  ]
}

Rules:
- Preserve every existing page/route found in the uploaded code AND add/complete any missing screens needed to finish the half-developed product (typically 4–10 screens).
- Organize screens as a clean directed user-flow tree via connectsTo (Main Home Page > Subpages > Nested Subpages).
- colors: vary from #3b82f6 #8b5cf6 #10b981 #f59e0b #ef4444 #06b6d4.`;

    const structureUser = `UPLOADED FILES (${files.length}):
${fileListSummary}

USER INSTRUCTIONS: ${instructions?.trim() || 'Read the uploaded code end-to-end, implement every existing screen faithfully, and complete any half-developed features/pages.'}
TARGET PLATFORM: ${platform} (${VIEWPORT_W}x${VIEWPORT_H})
PREFERRED TECH: ${techStack || 'Auto-detect from code'}

CODEBASE CONTENTS:
${codebaseBundle}`;

    const structureRaw = await geminiChat(structureSystem, structureUser, undefined, true, 4096, geminiModel, providerOverride);
    const plan = parseJSON<CodePlan>(structureRaw);

    if (!plan.screens?.length) {
      throw new Error('Could not extract any screens from the uploaded code.');
    }

    // ── Phase 2: Generate complete HTML UI for each planned screen ────────────
    const allScreenNames = plan.screens.map(s => s.name || 'Screen');
    const screens: any[] = [];

    for (let i = 0; i < plan.screens.length; i++) {
      const s = plan.screens[i];
      const screenId = s.id || `s${i + 1}`;
      const isAuth = /\b(login|log\s*in|sign\s*in|sign\s*up|signup|register|onboarding|welcome|auth)\b/i.test(s.name || '');

      // Pull relevant source file contents for this screen
      const matchedSourceBlocks = (s.sourceFiles || [])
        .map(sp => (files as CodeFileInput[]).find(f => f.path === sp || f.path.endsWith(sp)))
        .filter(Boolean)
        .map(f => `=== ${f!.path} ===\n${f!.content.slice(0, 7000)}`)
        .join('\n');

      const navRule = isAuth
        ? 'Do NOT include any bottom navbar or sidebar on this Login/Sign Up/Onboarding screen.'
        : platform === 'mobile'
        ? `Include a fixed mobile bottom tab navigation bar for the main app screens (${allScreenNames.join(', ')}) with data-screen="<Screen Name>" attributes and padding-bottom: 84px on the main container.`
        : `Include the app's navbar/sidebar with links for: ${allScreenNames.join(', ')} (with data-screen="<Screen Name>" attributes).`;

      const htmlPrompt = `Implement the complete, production-ready HTML UI for the "${s.name}" screen based on the user's uploaded codebase.

PROJECT: ${plan.projectName || 'Uploaded Project'}
SCREEN: ${s.name}
DESCRIPTION: ${s.description || ''}
PLATFORM: ${platform} (${VIEWPORT_W}x${VIEWPORT_H})
THEME: ${isLight ? 'Light' : 'Match uploaded code theme (default dark #0f0f0f if unspecified)'}
USER INSTRUCTIONS: ${instructions?.trim() || 'Implement faithfully and complete any half-developed UI/features.'}

RELEVANT UPLOADED CODE FOR THIS SCREEN:
${matchedSourceBlocks || codebaseBundle.slice(0, 12000)}

RULES:
1. Output a self-contained <div> fragment (NO <!DOCTYPE>, NO <html>, NO <head>, NO <body>).
2. ALL styles must be INLINE — no <style> blocks, no external CSS.
3. Match the exact branding, copy, layout, colors, and data structures from the uploaded code.
4. ${navRule}
5. Use clean inline SVG Line Icons only (fill="none" stroke="currentColor" stroke-width="1.75") — NEVER use Unicode emojis for UI icons.
6. Add data-screen="<Target Screen Name>" on navigation buttons/links.
7. Output ONLY the raw HTML fragment starting with <div. No markdown, no explanation.`;

      let html = '';
      try {
        const raw = await geminiChat(
          'You are an expert frontend developer. Convert and complete the uploaded codebase screen into a self-contained inline-styled <div> HTML fragment. Output ONLY raw HTML starting with <div.',
          htmlPrompt,
          undefined,
          false,
          8192,
          geminiModel,
          providerOverride
        );
        const match = raw.match(/```(?:html)?\s*([\s\S]*?)```/i);
        html = (match ? match[1] : raw).trim();
        if (!html.startsWith('<')) html = `<div>${html}</div>`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        html = `<div style="width:100%;min-height:100%;display:flex;align-items:center;justify-content:center;background:#0f0f0f;color:#ccc;font-family:system-ui;padding:32px;text-align:center;"><div><h3 style="margin:0 0 8px 0;">${s.name}</h3><p style="margin:0;font-size:12px;color:#888;">${msg}</p></div></div>`;
      }

      screens.push({
        id: screenId,
        name: s.name || `Screen ${i + 1}`,
        tech: s.tech || plan.detectedTech || techStack || 'Next.js',
        description: s.description || '',
        x: 0,
        y: 0,
        viewportWidth: VIEWPORT_W,
        viewportHeight: VIEWPORT_H,
        connectsTo: s.connectsTo || [],
        color: s.color || '#3b82f6',
        html,
        notes: s.sourceFiles?.length ? `From: ${s.sourceFiles.join(', ')}` : 'Imported from code',
        createdAt: new Date().toISOString(),
        source: 'ai' as const,
      });

      if (i < plan.screens.length - 1) {
        await new Promise(r => setTimeout(r, 800));
      }
    }

    const connections: { id: string; source: string; target: string }[] = [];
    screens.forEach(s => {
      (s.connectsTo || []).forEach((targetId: string) => {
        if (screens.find(sc => sc.id === targetId)) {
          connections.push({ id: `${s.id}-${targetId}`, source: s.id, target: targetId });
        }
      });
    });

    return NextResponse.json({
      projectName: plan.projectName || 'Imported Code Project',
      description: plan.description || 'Implemented from uploaded code files',
      screens,
      connections,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[/api/import-code]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
