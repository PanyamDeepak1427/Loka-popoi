import { NextRequest, NextResponse } from 'next/server';
import { geminiChat, mapSelectedModel } from '@/lib/gemini';
import { authenticateRequest } from '@/services/auth/session';

// Parse a Figma URL and extract the file key and optional node id
function parseFigmaUrl(url: string): { fileKey: string; nodeId?: string } | null {
  try {
    const u = new URL(url);
    // Matches: figma.com/file/KEY/..., figma.com/design/KEY/..., or figma.com/proto/KEY/...
    const match = u.pathname.match(/\/(file|design|proto)\/([a-zA-Z0-9]+)/);
    if (!match) return null;
    const fileKey = match[2];
    const nodeIdRaw = u.searchParams.get('node-id');
    const nodeId = nodeIdRaw ? nodeIdRaw.replace(/-/g, ':') : undefined;
    return { fileKey, nodeId };
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { figmaUrl, accessToken, techStack, description, selectedModel, selectedProvider, selectedModelId, providerApiKey } = await req.json();
    const geminiModel = mapSelectedModel(selectedModel);
    const providerOverride = {
      provider: selectedProvider,
      apiKey: providerApiKey,
      modelId: selectedModelId,
      userId: auth.userId,
    };

    if (!figmaUrl?.trim()) {
      return NextResponse.json({ error: 'Figma URL is required' }, { status: 400 });
    }
    if (!accessToken?.trim()) {
      return NextResponse.json({ error: 'Figma access token is required' }, { status: 400 });
    }

    const parsed = parseFigmaUrl(figmaUrl);
    if (!parsed) {
      return NextResponse.json({
        error: 'Invalid Figma URL. Expected format: https://www.figma.com/file/KEY/name, https://www.figma.com/design/KEY/name, or https://www.figma.com/proto/KEY/name'
      }, { status: 400 });
    }

    const { fileKey, nodeId } = parsed;
    const headers = { 'X-Figma-Token': accessToken };

    console.log(`[/api/figma] Starting import for file: ${fileKey}, nodeId: ${nodeId || 'none'}`);
    const startTime = Date.now();

    // ── Step 1: Fetch the file structure ──────────────────────────────────
    let fileData: any;
    let projectName = 'Figma Import';

    if (nodeId) {
      const nodeRes = await fetch(`https://api.figma.com/v1/files/${fileKey}/nodes?ids=${nodeId}`, { headers });
      if (!nodeRes.ok) {
        if (nodeRes.status === 403) return NextResponse.json({ error: 'Access denied to this specific node.' }, { status: 403 });
        return NextResponse.json({ error: `Figma API error (node): ${nodeRes.status}` }, { status: 500 });
      }
      const nodeData = await nodeRes.json();
      const actualNodeId = Object.keys(nodeData.nodes)[0];
      const nodeInfo = nodeData.nodes[actualNodeId];
      projectName = nodeInfo.document.name || 'Figma Import';
      
      fileData = {
        name: projectName,
        document: {
          children: [{ name: 'Selected Node', children: [nodeInfo.document] }]
        }
      };
    } else {
      const fileRes = await fetch(`https://api.figma.com/v1/files/${fileKey}?depth=4`, { headers });
      if (!fileRes.ok) {
        return NextResponse.json({ error: `Figma API error: ${fileRes.status}` }, { status: 500 });
      }
      fileData = await fileRes.json();
      projectName = fileData.name || 'Figma Import';
    }

    // ── Step 2: Collect top-level frames ──────────────────────────────────
    type FigmaNode = { id: string; name: string; type: string; children?: FigmaNode[]; };
    const allFrames: { id: string; name: string; node: FigmaNode }[] = [];
    const doc = fileData.document;

    function extractFrames(node: FigmaNode) {
      if (!node) return;
      if (node.type === 'FRAME' || node.type === 'COMPONENT' || node.type === 'INSTANCE') {
        allFrames.push({ id: node.id, name: node.name, node });
        return; // Don't recurse into the frame, we just want the parent screen
      }
      if (node.children) {
        node.children.forEach(child => extractFrames(child));
      }
    }

    if (doc?.children) {
      doc.children.forEach((page: FigmaNode) => {
        if (page.children) {
          page.children.forEach(child => extractFrames(child));
        }
      });
    }

    if (allFrames.length === 0) return NextResponse.json({ error: 'No frames found.' }, { status: 400 });

    // Limit frames based on whether AI generation is requested
    const maxFrames = description ? 10 : 20;
    const limitedFrames = allFrames.slice(0, maxFrames);
    const frameIdMap = new Set(limitedFrames.map(f => f.id));

    const findConnections = (node: any, sourceId: string, conns: any[]) => {
      if (!node) return;
      if (node.transitionNodeID && frameIdMap.has(node.transitionNodeID)) {
        conns.push({ 
          source: sourceId, 
          target: node.transitionNodeID,
          animationType: node.transitionType || 'DISSOLVE',
          animationDuration: node.transitionDuration || 300,
          animationEasing: node.transitionEasing || 'EASE_IN_OUT'
        });
      }
      if (node.interactions) {
        node.interactions.forEach((inter: any) => {
          if (inter?.action?.type === 'NODE' && inter.action.destinationId && frameIdMap.has(inter.action.destinationId)) {
            conns.push({ 
              source: sourceId, 
              target: inter.action.destinationId,
              animationType: inter.action.transition?.type || 'DISSOLVE',
              animationDuration: inter.action.transition?.duration || 300,
              animationEasing: inter.action.transition?.easing || 'EASE_IN_OUT'
            });
          }
        });
      }
      if (node.children) node.children.forEach((child: any) => findConnections(child, sourceId, conns));
    };

    // ── Step 3: Export frames as PNG images ───────────────────────────────
    const ids = limitedFrames.map((f) => f.id).join(',');
    const imgRes = await fetch(`https://api.figma.com/v1/images/${fileKey}?ids=${encodeURIComponent(ids)}&format=png&scale=1.5`, { headers });
    if (!imgRes.ok) return NextResponse.json({ error: 'Failed to export images' }, { status: 500 });
    const imgData = await imgRes.json();
    const imageMap: Record<string, string> = imgData.images || {};

    // ── Step 4: Build screen objects (with optional AI modification) ───────
    const CARD_W = 280; const CARD_H = 180; const GAP_X = 60; const GAP_Y = 60;
    const COLS = Math.min(4, Math.ceil(Math.sqrt(limitedFrames.length)));
    const rawConnections: {source: string, target: string}[] = [];
    const screens: any[] = [];

    const systemPrompt = `You are an expert frontend developer. You are importing a design from Figma.
You will be provided with an image of a Figma frame and user instructions for modifications.
Rules:
1. Generate a complete, realistic HTML UI that matches the design in the image but incorporates user modifications.
2. Output a self-contained <div> fragment. ALL styles must be INLINE.
3. Root style="width:100%;min-height:100vh;background:#0f0f0f;color:#e5e5e5;font-family:system-ui;box-sizing:border-box;"
4. Build REALISTIC UI with real data. No markdown. Output ONLY the HTML fragment starting with <div.`;

    for (let i = 0; i < limitedFrames.length; i++) {
      const frame = limitedFrames[i];
      const col = i % COLS; const row = Math.floor(i / COLS);
      const imageUrl = imageMap[frame.id] || imageMap[frame.id.replace('-', ':')] || '';
      
      const node = frame.node as any;
      const width = node.absoluteBoundingBox?.width || node.size?.x || 1440;
      const height = node.absoluteBoundingBox?.height || node.size?.y || 900;
      findConnections(frame.node, frame.id, rawConnections);

      let html = imageUrl
        ? `<div style="width:100%;height:100%;background:#0d0d0d;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;overflow-x:hidden">
             <img src="${imageUrl}" alt="${frame.name}" style="width:100%;height:auto;display:block;image-rendering:high-quality" />
           </div>`
        : `<div style="width:100%;height:100%;background:#1a1a1a;display:flex;align-items:center;justify-content:center;font-family:system-ui;color:#555;font-size:10px;text-align:center;padding:16px">${frame.name}</div>`;

      // APPLY AI MODIFICATIONS IF DESCRIPTION PROVIDED
      if (description && imageUrl) {
        try {
          console.log(`[/api/figma] Applying AI modifications for screen: ${frame.name}`);
          const imgArrayBuffer = await fetch(imageUrl).then(r => r.arrayBuffer());
          const base64 = Buffer.from(imgArrayBuffer).toString('base64');
          const userMsg = `User Instructions: ${description}\nScreen: ${frame.name}\nTech: ${techStack || 'Next.js'}`;
          
          const raw = await geminiChat(
            systemPrompt,
            userMsg,
            [{ name: frame.name, type: 'image/png', data: `data:image/png;base64,${base64}` }],
            false,
            8192,
            geminiModel,
            providerOverride
          );
          const generatedHtml = raw.replace(/^```(?:html)?\s*/im, '').replace(/```\s*$/im, '').trim();
          if (generatedHtml.startsWith('<')) html = generatedHtml;
        } catch (e) {
          console.error(`[/api/figma] AI generation failed for ${frame.name}:`, e);
        }
      }

      screens.push({
        id: `figma-${frame.id.replace(/[^a-zA-Z0-9]/g, '-')}`,
        name: frame.name,
        tech: techStack || 'Next.js',
        description: `Imported from Figma: ${frame.name}`,
        x: 80 + col * (CARD_W + GAP_X),
        y: 80 + row * (CARD_H + GAP_Y),
        viewportWidth: width,
        viewportHeight: height,
        connectsTo: [],
        figmaNodeId: frame.id,
        figmaImageUrl: imageUrl,
        source: 'figma' as const,
        color: description ? '#10b981' : '#a855f7',
        html,
        createdAt: new Date().toISOString(),
      });
      
      // Delay between AI calls to avoid rate limits
      if (description && i < limitedFrames.length - 1) await new Promise(r => setTimeout(r, 1000));
    }

    // Process actual connections
    let connections = rawConnections.map((c, i) => ({
      id: `conn-${i}`,
      source: `figma-${c.source.replace(/[^a-zA-Z0-9]/g, '-')}`,
      target: `figma-${c.target.replace(/[^a-zA-Z0-9]/g, '-')}`,
    }));

    // Remove duplicates
    connections = connections.filter((conn, index, self) =>
      index === self.findIndex((t) => (
        t.source === conn.source && t.target === conn.target
      ))
    );

    // Fallback: Auto-connect screens sequentially if no prototype connections exist
    if (connections.length === 0 && screens.length > 1) {
      connections = screens.slice(0, -1).map((s, i) => ({
        id: `${s.id}-${screens[i + 1].id}`,
        source: s.id,
        target: screens[i + 1].id,
      }));
    }

    return NextResponse.json({
      projectName,
      screens,
      connections,
      totalFrames: allFrames.length,
      importedFrames: limitedFrames.length,
    });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[/api/figma]', message);
    return NextResponse.json({ error: message || 'Figma import failed' }, { status: 500 });
  }
}
