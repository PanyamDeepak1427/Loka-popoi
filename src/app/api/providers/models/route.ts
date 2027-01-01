import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/session';
import { discoverProviderModels } from '@/services/model-registry/discovery';
import { resolveDecryptedCredential } from '@/services/credentials/vault';

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { provider, apiKey, credentialRef } = (await req.json()) as { provider?: string; apiKey?: string; credentialRef?: string };
    if (!provider || (!apiKey?.trim() && !credentialRef)) {
      return NextResponse.json({ error: 'Provider and credential are required.' }, { status: 400 });
    }

    const resolvedKey = apiKey?.trim() || (credentialRef ? await resolveDecryptedCredential(credentialRef, auth.userId) : null);
    if (!resolvedKey) return NextResponse.json({ error: 'Credential is unavailable for this account.' }, { status: 403 });
    const result = await discoverProviderModels(provider, resolvedKey);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to discover provider models.';
    const status = /unsupported provider/i.test(message) ? 400 : /invalid .*key|invalid .*token/i.test(message) ? 401 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
