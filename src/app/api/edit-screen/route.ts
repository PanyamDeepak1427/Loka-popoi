import { NextRequest, NextResponse } from 'next/server';
import { geminiChat, mapSelectedModel } from '@/lib/gemini';
import { parseJSON } from '@/lib/groq';
import { authenticateRequest } from '@/services/auth/session';
import type { WebsiteBlueprint } from '@/services/website-cloner/types';

interface EditResponse {
  html?: string;
  name?: string;
  description?: string;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { screen, instruction, techStack, selectedModel, selectedProvider, selectedModelId, providerApiKey, credentialRef, imageUrl, imageBase64, imageMimeType, websiteBlueprint } = await req.json();
    const providerOverride = {
      provider: selectedProvider,
      apiKey: providerApiKey,
      credentialRef,
      modelId: selectedModelId,
      userId: auth.userId,
    };

    if (!screen || (!instruction?.trim() && !imageUrl)) {
      return NextResponse.json({ error: 'Screen and instruction are required' }, { status: 400 });
    }

    const effectiveInstruction = instruction?.trim() || 'Set the uploaded image as the full-screen background';
    const blueprint = websiteBlueprint as WebsiteBlueprint | undefined;
    const missingNavigationRequest =
      /\b(navbar|navigation|top nav|header menu)\b/i.test(effectiveInstruction) &&
      /\b(add|restore|missing|forgot|include|put back|bring back|fix)\b/i.test(effectiveInstruction);
    const dropdownRepairRequest =
      /\b(dropdown|mega\s*menu|submenu)\b/i.test(effectiveInstruction) &&
      /\b(add|restore|missing|forgot|include|put back|bring back|fix|repair|work|functional)\b/i.test(effectiveInstruction);
    const sourceMenus = blueprint?.navigation?.menus || [];
    const missingSourceMenus = dropdownRepairRequest
      ? sourceMenus.filter((menu) => !screen.html.includes(menu.label) || !menu.links.slice(0, 3).some((link) => screen.html.includes(link.text)))
      : [];
    const hasNavigationMarkup = /<(?:header|nav)\b|\brole=["']navigation["']/i.test(screen.html || '');
    if (
      (missingNavigationRequest && blueprint?.navigation?.primaryLinks?.length && !hasNavigationMarkup) ||
      missingSourceMenus.length > 0
    ) {
      if (!blueprint) return NextResponse.json({ error: 'Website source inventory is unavailable for a local navigation repair.' }, { status: 422 });
      const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] || char);
      const logo = blueprint.assetManifest.find((asset) => asset.assetType === 'logo');
      const brand = logo
        ? `<img src="${escape(logo.originalUrl)}" alt="${escape(blueprint.metadata.title)}" style="display:block;max-height:42px;max-width:190px;object-fit:contain">`
        : `<span style="font-size:20px;font-weight:700;white-space:nowrap">${escape(blueprint.metadata.title || 'Home')}</span>`;
      const renderMenu = (menu: (typeof sourceMenus)[number]) => {
        const id = `popoi-repair-${menu.id.replace(/[^a-z0-9_-]/gi, '-')}`;
        const children = menu.links.slice(0, 24).map((link) => `<a role="menuitem" href="${escape(link.href)}" style="color:inherit;text-decoration:none;padding:9px 12px">${escape(link.text)}</a>`).join('');
        return `<div style="position:relative;display:inline-flex;align-items:center"><button type="button" aria-haspopup="true" aria-expanded="false" aria-controls="${id}" onclick="var m=document.getElementById('${id}');var o=this.getAttribute('aria-expanded')==='true';this.setAttribute('aria-expanded',String(!o));if(m)m.style.display=o?'none':'grid'" onmouseenter="var m=document.getElementById('${id}');if(m){m.style.display='grid';this.setAttribute('aria-expanded','true')}" style="color:inherit;background:transparent;border:0;white-space:nowrap;padding:10px 12px;font:inherit;cursor:pointer">${escape(menu.label)} ⌄</button><div id="${id}" role="menu" style="display:none;position:absolute;z-index:1001;top:100%;left:0;min-width:280px;max-width:90vw;padding:12px;background:#fff;color:#172033;border:1px solid #ddd;box-shadow:0 16px 44px #0002;border-radius:8px">${children}</div></div>`;
      };
      const links = blueprint?.navigation?.primaryLinks?.slice(0, 12).map((link) => {
        const menu = sourceMenus.find((candidate) => candidate.label.trim().toLowerCase() === link.text.trim().toLowerCase());
        if (menu) return renderMenu(menu);
        const page = blueprint?.pageInventory.find((item) => {
          try { return new URL(item.url).pathname === new URL(link.href).pathname; } catch { return false; }
        });
        const target = page?.title || link.text;
        return `<a href="${escape(link.href)}" data-screen="${escape(target)}" style="color:inherit;text-decoration:none;white-space:nowrap;padding:10px 12px;font-size:14px;font-weight:500">${escape(link.text)}</a>`;
      }).join('') || '';
      const supplementalMenus = missingSourceMenus.map(renderMenu).join('');
      const additionalMenus = missingSourceMenus.filter((menu) => !links.toLowerCase().includes(menu.label.toLowerCase())).map(renderMenu).join('');
      const nav = `<header data-popoi-source-navigation="true" style="position:sticky;top:0;z-index:1000;width:100%;box-sizing:border-box;background:#fff;color:#172033;border-bottom:1px solid rgba(20,30,50,.12)"><div style="max-width:1240px;min-height:68px;margin:0 auto;padding:10px 24px;display:flex;align-items:center;justify-content:space-between;gap:24px;box-sizing:border-box"><a href="${escape(blueprint?.metadata.finalUrl || '#')}" style="display:flex;align-items:center;color:inherit;text-decoration:none">${brand}</a><nav aria-label="Primary navigation" style="display:flex;align-items:center;justify-content:flex-end;gap:2px;overflow-x:auto;max-width:78%">${links}${additionalMenus}</nav></div></header>`;
      if (hasNavigationMarkup && missingSourceMenus.length > 0) {
        const updatedHtml = screen.html.replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/i, (existingNav: string) => existingNav.replace(/<\/nav>/i, `${supplementalMenus}</nav>`));
        return NextResponse.json({ html: updatedHtml, name: screen.name, description: screen.description, repairedLocally: true });
      }
      const mainAt = screen.html.search(/<main\b[^>]*>/i);
      const bodyAt = screen.html.search(/<body\b[^>]*>/i);
      const bodyTag = bodyAt >= 0 ? screen.html.slice(bodyAt).match(/^<body\b[^>]*>/i)?.[0] || '' : '';
      const insertAt = mainAt >= 0 ? mainAt : bodyAt >= 0 ? bodyAt + bodyTag.length : 0;
      const updatedHtml = `${screen.html.slice(0, insertAt)}${nav}${screen.html.slice(insertAt)}`;
      return NextResponse.json({ html: updatedHtml, name: screen.name, description: screen.description, repairedLocally: true });
    }
    const sourceEvidence = blueprint?.metadata && blueprint?.navigation && blueprint?.designTokens
      ? `\nSOURCE WEBSITE EVIDENCE:\n- URL: ${blueprint.metadata.finalUrl || blueprint.metadata.url}\n- Colors: ${(blueprint.designTokens.colors || []).join(', ')}\n- Fonts: ${(blueprint.designTokens.fontFamilies || []).join(', ')}\n- Navigation: ${(blueprint.navigation.primaryLinks || []).slice(0, 14).map((link) => `${link.text} (${link.href})`).join(', ')}\n- Original assets: ${(blueprint.assetManifest || []).filter((asset) => ['logo', 'image', 'background', 'svg'].includes(asset.assetType)).slice(0, 10).map((asset) => `${asset.assetType}: ${asset.originalUrl}${asset.alt ? ` (${asset.alt})` : ''}`).join('\n')}`
      : '';

    const imageCtx = imageUrl
      ? `\nUPLOADED IMAGE URL: ${imageUrl}
- If the user asks to set, use, or change the background to the uploaded image (or embed the image), you MUST apply this exact URL in inline CSS on the root container:
  background-image: url('${imageUrl}'); background-size: cover; background-position: center; background-repeat: no-repeat;
- Remove any conflicting solid background color on the root container (or use a subtle semi-transparent overlay inside so text remains legible over the image).
- NEVER invent a fake image URL — use "${imageUrl}" verbatim.`
      : '';

    const systemPrompt = `You are POPOI's focused screen repair engineer. Modify only the component or property requested by the user.
Return ONLY valid JSON (no markdown, no code fences):
{"html": "updated complete HTML", "name": "updated name if changed", "description": "updated description"}

Rules:
- Keep the same overall layout and all unrelated content, assets, styles, and interactions
- Respect the requested theme (if instruction asks for light theme/mode, use clean light backgrounds #ffffff/#f8fafc and dark readable text #0f172a; otherwise preserve the existing screen's theme)
- Use inline styles only (no external CSS, no <style> tags)
- Preserve existing source assets and navigation where available
- HTML must be complete and self-contained${sourceEvidence}${imageCtx}`;

    const userMessage = `Screen name: ${screen.name}
Tech: ${techStack || 'Next.js'}
Instruction: ${effectiveInstruction}

Current HTML:
${screen.html}

Apply the instruction and return the updated screen JSON.`;

    const resolvedModel =
      selectedProvider && selectedProvider !== 'Google AI Studio'
        ? selectedModelId || selectedModel || 'gemini-3-flash-preview'
        : mapSelectedModel(selectedModel);
    const modelSupportsVision =
      selectedProvider === 'Google AI Studio' ||
      /\b(gemini|gpt-4o|gpt-4-turbo|gpt-4\.1|claude-3|claude-sonnet-4|claude-opus-4|vision|vl|omni|llama-3\.2.*vision|llama-4)\b/i.test(
        `${resolvedModel} ${selectedModelId || ''}`
      );
    const files =
      imageBase64 && (modelSupportsVision || !imageUrl)
        ? [{ type: imageMimeType || 'image/png', data: imageBase64 }]
        : undefined;

    const raw = await geminiChat(systemPrompt, userMessage, files, true, 6144, resolvedModel, {
      ...providerOverride,
      taskType: 'small_ui_repair',
    });
    const result = parseJSON<EditResponse>(raw);
    let updatedHtml = result.html || screen.html;

    if (updatedHtml.trim() === screen.html.trim()) {
      return NextResponse.json({ error: 'The repair did not change the screen. No changes were saved.' }, { status: 422 });
    }
    if (
      /\b(dropdown|mega\s*menu|submenu)\b/i.test(effectiveInstruction) &&
      !(/\baria-haspopup\b|\baria-expanded\b/i.test(updatedHtml) && /role=["']menu["']|\bdropdown\b|\bsubmenu\b|\bmega-menu\b/i.test(updatedHtml))
    ) {
      return NextResponse.json({ error: 'The dropdown repair could not be verified. No changes were saved.' }, { status: 422 });
    }

    // Safety guarantee: if user asked to use uploaded image as background and AI omitted the URL, inject it onto the root element
    if (imageUrl && !updatedHtml.includes(imageUrl) && /background|bg|wallpaper|cover/i.test(effectiveInstruction)) {
      updatedHtml = `<div style="width:100%;min-height:100%;background-image:url('${imageUrl}');background-size:cover;background-position:center;background-repeat:no-repeat;position:relative;">${updatedHtml}</div>`;
    }

    return NextResponse.json({
      html: updatedHtml,
      name: result.name || screen.name,
      description: result.description || screen.description,
    });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[/api/edit-screen]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
