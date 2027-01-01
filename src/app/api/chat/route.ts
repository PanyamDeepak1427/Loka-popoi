import { NextRequest, NextResponse } from 'next/server';
import { geminiChat, mapSelectedModel } from '@/lib/gemini';
import { parseJSON } from '@/lib/groq';
import { authenticateRequest } from '@/services/auth/session';
import { classifyCodeOperation } from '@/services/execution/engine';
import { buildActiveSkillPrompt } from '@/services/plugins/registry';
import { scanGeneratedOutput } from '@/services/plugins/securityScanner';
import { executeModelRequest, type AccessMode } from '@/services/model-gateway';
import { getModelCooldownMs, isCredentialUnavailable } from '@/services/model-gateway/health';
import { resolveDecryptedCredential } from '@/services/credentials/vault';
import {
  selectDefaultChatModel,
  type ClientProviderHint,
} from '@/services/chat/modelSelector';
import {
  appendConversationMessages,
  buildBoundedChatHistory,
  checkUserChatRateLimit,
  getConversationForUser,
  upsertConversationForUser,
} from '@/services/chat/conversationStore';

function getInstantGreetingReply(
  lastMessage: string,
  projectName?: string,
  screensCount = 0
): string | null {
  const normalized = lastMessage.trim().toLowerCase().replace(/[!.,?]+$/g, '');

  if (/^(hi+|hello+|hey+|hlo|hola|yo|sup|namaste)$/.test(normalized)) {
    return screensCount > 0
      ? `Hi! 👋 Ready to help with **${projectName || 'your project'}** (${screensCount} screens). What would you like to build or update today?`
      : `Hi! 👋 Welcome to **POPOI**. Tell me what app or website you'd like to design or build today!`;
  }

  if (/^(good\s*(morning|afternoon|evening|night))$/.test(normalized)) {
    const phrase = normalized.replace(/\b\w/g, (c) => c.toUpperCase());
    return `${phrase}! 👋 How can I help you build or improve your project today?`;
  }

  if (/^(how\s+are\s+you|how's\s+it\s+going|what'?s\s+up)$/.test(normalized)) {
    return `Doing great and ready to build! 🚀 What would you like to work on today?`;
  }

  if (/^(thanks|thank\s+you|thx|ty)$/.test(normalized)) {
    return `You're welcome! Let me know anytime you want to generate screens, edit layouts, or write code.`;
  }

  return null;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rate = checkUserChatRateLimit(auth.userId);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Please retry in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const {
      conversationId: incomingConversationId,
      projectId,
      messages,
      screens,
      projectName,
      techStack,
      selectedModel,
      selectedProvider,
      selectedModelId,
      providerApiKey,
      credentialRef,
      accessMode: requestedAccessMode,
      manualOverride,
      clientProviders,
      autoRoute,
      authorizedCandidates,
      codeEditorContext,
      isCodeAction,
      operationId,
      enabledPlugins,
    } = body;

    // 1. Validate credentialRef ownership if caller passed one
    if (credentialRef) {
      const ownedSecret = await resolveDecryptedCredential(credentialRef, auth.userId);
      if (!ownedSecret) {
        return NextResponse.json(
          { error: 'Invalid or unauthorized credential reference.' },
          { status: 403 }
        );
      }
    }

    // 2. Load or initialize persistent conversation (isolated by userId)
    const conversationId =
      typeof incomingConversationId === 'string' && incomingConversationId.trim()
        ? incomingConversationId.trim()
        : `conv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const existingConv = getConversationForUser(conversationId, auth.userId);
    if (existingConv.forbidden) {
      return NextResponse.json({ error: 'Forbidden conversation access' }, { status: 403 });
    }

    const lastUserMsg =
      [...(messages || [])]
        .reverse()
        .find((m: { role: string; content: string }) => m.role === 'user')?.content || '';

    const normalizedClientProviders: ClientProviderHint[] = Array.isArray(clientProviders)
      ? clientProviders
      : selectedProvider && (providerApiKey || credentialRef)
        ? [{ providerId: selectedProvider, apiKey: providerApiKey, credentialRef }]
        : [];

    // 3. Determine sticky vs user-aware default vs manual model selection
    const chatOpenAiKey = process.env.POPOI_CHAT_OPENAI_API_KEY?.trim() || '';
    const allowManagedFallback = Boolean(chatOpenAiKey) && requestedAccessMode !== 'byok';

    let chosenProvider = '';
    let chosenModelId = '';
    let chosenModelName = '';
    let chosenAccessMode: AccessMode = requestedAccessMode || existingConv.record?.accessMode || 'byok';
    let chosenCredentialRef: string | undefined = credentialRef;
    let chosenApiKey: string | undefined = providerApiKey;
    let selectionReason = '';
    let isAutoSelected = !manualOverride;
    let sameModeBackups: { providerId: string; modelId: string; accessMode: AccessMode; credentialRef?: string; apiKey?: string }[] = [];

    if (manualOverride && selectedProvider && (selectedModelId || selectedModel)) {
      chosenProvider = selectedProvider;
      chosenModelId = selectedModelId || mapSelectedModel(selectedModel);
      chosenModelName = selectedModel || chosenModelId;
      chosenAccessMode =
        requestedAccessMode || (credentialRef || providerApiKey ? 'byok' : 'managed');
      chosenCredentialRef = credentialRef;
      chosenApiKey = providerApiKey;
      selectionReason = `Manual selection: ${chosenModelName} (${chosenProvider})`;
      isAutoSelected = false;
    } else if (existingConv.record && !manualOverride) {
      const rec = existingConv.record;
      const stickyCooldown = getModelCooldownMs(rec.providerId, rec.modelId);
      const stickyCredBad =
        rec.accessMode === 'byok' &&
        isCredentialUnavailable(rec.providerId, rec.credentialRef || chosenApiKey || '');
      const stickyCredValid =
        rec.accessMode !== 'byok' ||
        (rec.credentialRef
          ? Boolean(await resolveDecryptedCredential(rec.credentialRef, auth.userId))
          : Boolean(
              normalizedClientProviders.find((c) => c.providerId === rec.providerId)?.apiKey
            ));

      if (stickyCooldown === 0 && !stickyCredBad && stickyCredValid) {
        chosenProvider = rec.providerId;
        chosenModelId = rec.modelId;
        chosenModelName = rec.modelName;
        chosenAccessMode = rec.accessMode;
        chosenCredentialRef = rec.credentialRef;
        chosenApiKey = normalizedClientProviders.find((c) => c.providerId === rec.providerId)?.apiKey;
        selectionReason = rec.modelSelectionReason || `Sticky conversation model (${rec.modelName})`;
        isAutoSelected = !rec.manualOverride;
      }
    }

    // Run User-Aware Chat Model Selector if new conversation or sticky model became unavailable/revoked
    if (!chosenProvider || !chosenModelId) {
      const plan = selectDefaultChatModel({
        userId: auth.userId,
        accessModePreference: requestedAccessMode || existingConv.record?.accessMode,
        clientProviders: normalizedClientProviders,
        allowManagedFallback,
      });

      if (!plan.selected) {
        return NextResponse.json(
          {
            error:
              'No eligible AI provider is connected or available. Please connect a provider in Profile → Provider Settings or switch to a permitted access mode.',
            conversationId,
          },
          { status: 400 }
        );
      }

      chosenProvider = plan.selected.providerId;
      chosenModelId = plan.selected.modelId;
      chosenModelName = plan.selected.modelName;
      chosenAccessMode = plan.selected.accessMode;
      chosenCredentialRef = plan.selected.credentialRef;
      chosenApiKey = plan.selected.apiKey;
      selectionReason = plan.selected.reason;
      isAutoSelected = true;

      // Strict mode isolation: backups MUST stay within chosenAccessMode
      sameModeBackups = plan.backups
        .filter((b) => b.accessMode === chosenAccessMode)
        .map((b) => ({
          providerId: b.providerId,
          modelId: b.modelId,
          accessMode: b.accessMode,
          credentialRef: b.credentialRef,
          apiKey: b.apiKey,
        }));
    } else if (!manualOverride) {
      // Populate same-mode backups for sticky model failover
      const backupPlan = selectDefaultChatModel({
        userId: auth.userId,
        accessModePreference: chosenAccessMode,
        clientProviders: normalizedClientProviders,
        allowManagedFallback: chosenAccessMode === 'managed',
      });
      sameModeBackups = backupPlan.backups
        .filter(
          (b) =>
            b.accessMode === chosenAccessMode &&
            !(b.providerId === chosenProvider && b.modelId === chosenModelId)
        )
        .map((b) => ({
          providerId: b.providerId,
          modelId: b.modelId,
          accessMode: b.accessMode,
          credentialRef: b.credentialRef,
          apiKey: b.apiKey,
        }));
    }

    // Ensure conversation record exists before greeting or inference
    if (!existingConv.record) {
      upsertConversationForUser({
        conversationId,
        userId: auth.userId,
        projectId: projectId || projectName || 'default',
        providerId: chosenProvider,
        modelId: chosenModelId,
        modelName: chosenModelName,
        credentialRef: chosenCredentialRef,
        accessMode: chosenAccessMode,
        modelSelectionReason: selectionReason,
        manualOverride: Boolean(manualOverride),
        selectedAt: new Date().toISOString(),
        failoverCount: 0,
        messages: [],
      });
    }

    const instantReply = getInstantGreetingReply(lastUserMsg, projectName, screens?.length || 0);
    if (instantReply) {
      appendConversationMessages({
        conversationId,
        userId: auth.userId,
        newMessages: [
          { id: `u_${Date.now()}`, role: 'user', content: lastUserMsg, timestamp: new Date().toISOString() },
          {
            id: `a_${Date.now() + 1}`,
            role: 'assistant',
            content: instantReply,
            timestamp: new Date().toISOString(),
            providerId: chosenProvider,
            modelId: chosenModelId,
          },
        ],
        lastSuccessfulRequestAt: new Date().toISOString(),
      });
      return NextResponse.json({
        message: instantReply,
        conversationId,
        model: chosenModelId,
        providerId: chosenProvider,
        actualModelId: chosenModelId,
        accessMode: chosenAccessMode,
        autoSelected: isAutoSelected,
        selectionReason,
        fallbackUsed: false,
      });
    }

    const codeCtxBlock = codeEditorContext?.activeFilePath
      ? `\n\nACTIVE CODE EDITOR CONTEXT:
- File: ${codeEditorContext.activeFilePath} (${codeEditorContext.language})
- Cursor: Ln ${codeEditorContext.cursorLine}, Col ${codeEditorContext.cursorColumn}
${codeEditorContext.selectedText ? `- Selected Code (${codeEditorContext.selectionLineCount} lines):\n\`\`\`${codeEditorContext.language}\n${String(codeEditorContext.selectedText).slice(0, 4000)}\n\`\`\`` : ''}
- Current File Content:\n\`\`\`${codeEditorContext.language}\n${String(codeEditorContext.fileContent || '').slice(0, 8000)}\n\`\`\`
When the user asks you to modify, refactor, fix, optimize, add comments, or write tests for this file, provide a concise explanation AND include one fenced block at the end using this exact format so the user can review the diff and click Apply or Reject:
\`\`\`popoi-edit
{"filePath": "${codeEditorContext.activeFilePath}", "summary": "Short 1-line summary", "content": "FULL UPDATED FILE CONTENT"}
\`\`\``
      : '';

    // Merge persisted history with incoming messages and summarize safely if long
    const persistedMsgs = existingConv.record?.messages || [];
    const rawHistory = (persistedMsgs.length > (messages?.length || 0) ? persistedMsgs : messages || []).map(
      (m: { role: 'user' | 'assistant'; content: string }) => ({
        role: m.role,
        content: m.content,
      })
    );
    const { summaryBlock, recentMessages } = buildBoundedChatHistory(rawHistory);

    const systemPrompt = `You are POPOI, a helpful, natural, real-time AI assistant and Iterative Design Intelligence Engine (Senior Product Designer, UX Architect, and Full-Stack UI Engineer) inside a visual app builder.

Current project: "${projectName || 'Untitled'}" using ${techStack || 'Next.js'}
Screens (${screens?.length || 0}): ${(screens || []).map((s: { name: string; tech: string }) => `${s.name} (${s.tech})`).join(', ') || 'none yet'}${codeCtxBlock}${summaryBlock}

Guidelines:
- Respond naturally, directly, and concisely like a helpful senior engineering partner—never dump long walls of text or list every screen unless the user specifically asks for a list.
- Never claim you have modified canvas screens when replying in conversational chat mode (without a canvas/code edit); only state changes that were actually executed.
- When asked about existing screens, theme choices, app architecture, UI improvements, tech stacks, or code, give short, clear, practical answers grounded in the current project context.`;

    const providerOverride = {
      provider: chosenProvider,
      apiKey: chosenApiKey,
      credentialRef: chosenCredentialRef,
      modelId: chosenModelId,
      accessMode: chosenAccessMode,
      userId: auth.userId,
      autoRoute: !manualOverride && Boolean(autoRoute ?? true),
      authorizedCandidates:
        !manualOverride && sameModeBackups.length > 0
          ? [
              {
                providerId: chosenProvider,
                modelId: chosenModelId,
                accessMode: chosenAccessMode,
                credentialRef: chosenCredentialRef,
                apiKey: chosenApiKey,
              },
              ...sameModeBackups,
            ]
          : authorizedCandidates,
    };

    if (isCodeAction) {
      const codeOp = classifyCodeOperation(lastUserMsg);
      const targetPath = codeEditorContext?.activeFilePath || 'frontend/src/app/page.tsx';
      const currentContent = codeEditorContext?.fileContent || '';
      const structuredSys = `You are POPOI's Code Execution Engine.
Respond ONLY with valid JSON (no markdown fences, no prose outside JSON) matching this exact schema:
{
  "operationType": "${codeOp}",
  "filePath": "${targetPath}",
  "summary": "Brief 1-line description of the code change",
  "explanation": "Concise explanation for the user",
  "content": "COMPLETE UPDATED FILE CONTENT"
}`;

      const userPrompt = `Project: ${projectName || 'Application'} (${techStack || 'Next.js'})
Active File: ${targetPath} (${codeEditorContext?.language || 'typescript'})
${codeEditorContext?.selectedText ? `Selected Code:\n${String(codeEditorContext.selectedText).slice(0, 3000)}\n` : ''}
Current File Content:
${String(currentContent).slice(0, 10000)}

User Request: ${lastUserMsg}`;

      const rawStruct = await geminiChat(
        structuredSys,
        userPrompt,
        undefined,
        true,
        4096,
        chosenModelId,
        providerOverride
      );

      let parsed: {
        operationType?: string;
        filePath?: string;
        summary?: string;
        explanation?: string;
        content?: string;
      } = {};
      try {
        parsed = parseJSON<typeof parsed>(rawStruct);
      } catch {
        parsed = {};
      }

      if (!parsed.content || parsed.content.trim() === currentContent.trim()) {
        return NextResponse.json({
          conversationId,
          message: `Could not produce a verified code change for \`${targetPath}\` — no files were modified. Please clarify or retry.`,
          model: chosenModelId,
          providerId: chosenProvider,
          executionResult: {
            operationId: operationId || `op_${Date.now()}`,
            mode: 'code',
            operationType: codeOp,
            requestedAction: lastUserMsg,
            target: targetPath,
            state: 'FAILED',
            actualModifications: [],
            verificationStatus: 'failed',
            persistenceVerified: false,
            syncStatus: 'skipped',
            errorDetails: 'Model did not return a valid modified file content.',
          },
        });
      }

      const resolvedPath = (parsed.filePath || targetPath).replace(/^\/+/, '');
      const secCheck = scanGeneratedOutput(parsed.content, 'code');
      return NextResponse.json({
        conversationId,
        message:
          parsed.explanation ||
          `Prepared code change for \`${resolvedPath}\`. Review the diff in the editor and click **Apply** to save.`,
        model: chosenModelId,
        providerId: chosenProvider,
        securityFindings: secCheck.findings,
        proposedEdit: {
          filePath: resolvedPath,
          summary: parsed.summary || 'Proposed code update',
          content: secCheck.sanitizedContent,
          operationType: codeOp,
        },
        executionResult: {
          operationId: operationId || `op_${Date.now()}`,
          mode: 'code',
          operationType: codeOp,
          requestedAction: lastUserMsg,
          target: resolvedPath,
          state: 'READY',
          actualModifications: [`Prepared diff for ${resolvedPath}`],
          verificationStatus: 'partial',
          persistenceVerified: false,
          syncStatus: 'skipped',
        },
      });
    }

    const skillPromptBlock = buildActiveSkillPrompt(
      Array.isArray(enabledPlugins) ? enabledPlugins : undefined,
      codeEditorContext?.activeFilePath ? 'code' : 'chat'
    );
    const maxTokens = codeEditorContext?.activeFilePath ? 4096 : 1024;
    const gatewayResp = await executeModelRequest({
      userId: auth.userId,
      projectId: projectId || projectName,
      engine: 'chat-assistant',
      providerId: chosenProvider,
      modelId: chosenModelId,
      accessMode: chosenAccessMode,
      apiKey: chosenApiKey,
      credentialRef: chosenCredentialRef,
      taskType: 'chat',
      messages: [
        { role: 'system', content: `${systemPrompt}${skillPromptBlock}` },
        ...(recentMessages.length > 0 ? recentMessages : [{ role: 'user' as const, content: lastUserMsg || 'Hello' }]),
      ],
      maxOutputTokens: maxTokens,
      temperature: 0.7,
      autoRoute: !manualOverride && sameModeBackups.length > 0,
      authorizedCandidates:
        !manualOverride && sameModeBackups.length > 0
          ? [
              {
                providerId: chosenProvider,
                modelId: chosenModelId,
                accessMode: chosenAccessMode,
                credentialRef: chosenCredentialRef,
                apiKey: chosenApiKey,
              },
              ...sameModeBackups,
            ]
          : undefined,
    });

    const rawText = gatewayResp.text;
    let proposedEdit: { filePath: string; summary: string; content: string } | undefined;
    let message = rawText;
    const editMatch = rawText.match(/```popoi-edit\s*([\s\S]*?)```/i);
    if (editMatch) {
      try {
        const parsed = JSON.parse(editMatch[1].trim()) as {
          filePath?: string;
          summary?: string;
          content?: string;
        };
        if (parsed.content && (parsed.filePath || codeEditorContext?.activeFilePath)) {
          proposedEdit = {
            filePath: parsed.filePath || codeEditorContext.activeFilePath,
            summary: parsed.summary || 'Proposed code update',
            content: parsed.content,
          };
          message =
            rawText.replace(editMatch[0], '').trim() ||
            `Prepared proposed changes for \`${proposedEdit.filePath}\`. Review the diff in the editor and click Apply or Reject.`;
        }
      } catch {
        // Leave message as-is
      }
    }

    // Persist sticky/failover model & messages for this conversation
    const nowIso = new Date().toISOString();
    appendConversationMessages({
      conversationId,
      userId: auth.userId,
      providerId: gatewayResp.providerId,
      modelId: gatewayResp.actualModelId,
      modelName: gatewayResp.actualModelId,
      credentialRef: gatewayResp.credentialRef,
      accessMode: gatewayResp.accessMode,
      modelSelectionReason: gatewayResp.fallbackUsed
        ? `Failover from ${chosenModelId} to ${gatewayResp.actualModelId} (${gatewayResp.providerId})`
        : selectionReason,
      manualOverride: Boolean(manualOverride),
      failoverIncrement: gatewayResp.fallbackUsed ? 1 : 0,
      lastSuccessfulRequestAt: nowIso,
      newMessages: [
        { id: `u_${Date.now()}`, role: 'user', content: lastUserMsg, timestamp: nowIso },
        {
          id: `a_${Date.now() + 1}`,
          role: 'assistant',
          content: message,
          timestamp: nowIso,
          providerId: gatewayResp.providerId,
          modelId: gatewayResp.actualModelId,
        },
      ],
    });

    return NextResponse.json({
      message,
      conversationId,
      model: gatewayResp.actualModelId,
      providerId: gatewayResp.providerId,
      actualModelId: gatewayResp.actualModelId,
      accessMode: gatewayResp.accessMode,
      autoSelected: isAutoSelected,
      selectionReason,
      fallbackUsed: gatewayResp.fallbackUsed,
      failoverMessage: gatewayResp.fallbackUsed
        ? `Model unavailable; switched to backup ${gatewayResp.actualModelId} (${gatewayResp.providerId})`
        : undefined,
      ...(proposedEdit ? { proposedEdit } : {}),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[/api/chat]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
