import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/session';
import { selectDefaultChatModel } from '@/services/chat/modelSelector';
import { getConversationForUser } from '@/services/chat/conversationStore';

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const conversationId = typeof body?.conversationId === 'string' ? body.conversationId : '';
    const clientProviders = Array.isArray(body?.clientProviders) ? body.clientProviders : undefined;
    const accessModePreference = body?.accessModePreference;

    if (conversationId) {
      const { record, forbidden } = getConversationForUser(conversationId, auth.userId);
      if (forbidden) {
        return NextResponse.json({ error: 'Forbidden conversation access' }, { status: 403 });
      }
      if (record) {
        const discovery = selectDefaultChatModel({
          userId: auth.userId,
          accessModePreference: record.accessMode,
          clientProviders,
          allowManagedFallback: Boolean(process.env.POPOI_CHAT_OPENAI_API_KEY?.trim()),
        });
        return NextResponse.json({
          conversationId: record.conversationId,
          sticky: true,
          autoSelected: !record.manualOverride,
          selected: {
            providerId: record.providerId,
            modelId: record.modelId,
            modelName: record.modelName,
            accessMode: record.accessMode,
            reason: record.modelSelectionReason,
          },
          backupsCount: discovery.backups.length,
          discoveredProviders: discovery.discoveredProviders,
        });
      }
    }

    const plan = selectDefaultChatModel({
      userId: auth.userId,
      accessModePreference,
      clientProviders,
      allowManagedFallback: Boolean(process.env.POPOI_CHAT_OPENAI_API_KEY?.trim()),
    });

    return NextResponse.json({
      conversationId: conversationId || null,
      sticky: false,
      autoSelected: true,
      selected: plan.selected
        ? {
            providerId: plan.selected.providerId,
            modelId: plan.selected.modelId,
            modelName: plan.selected.modelName,
            accessMode: plan.selected.accessMode,
            reason: plan.selected.reason,
          }
        : null,
      backupsCount: plan.backups.length,
      discoveredProviders: plan.discoveredProviders,
      reason: plan.reason,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to discover chat models';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
