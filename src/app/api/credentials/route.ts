import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/session';
import {
  deleteEncryptedCredential,
  listCredentialMetadata,
  revokeEncryptedCredential,
  rotateEncryptedCredential,
  storeEncryptedCredential,
} from '@/services/credentials/vault';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
    return NextResponse.json({ ok: true, credentials: listCredentialMetadata(auth.userId) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to list credentials' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
    const { provider, apiKey } = (await req.json()) as { provider?: string; apiKey?: string };
    if (!provider || !apiKey?.trim()) {
      return NextResponse.json({ error: 'Provider and apiKey are required.' }, { status: 400 });
    }
    const stored = await storeEncryptedCredential(provider, apiKey.trim(), auth.userId);
    return NextResponse.json({
      ok: true,
      provider,
      credentialRef: stored.credentialRef,
      masked: stored.masked,
      kmsKeyVersion: stored.kmsKeyVersion,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to store credential' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
    const { credentialRef, apiKey, action } = (await req.json()) as {
      credentialRef?: string;
      apiKey?: string;
      action?: 'rotate' | 'revoke';
    };
    if (!credentialRef) {
      return NextResponse.json({ error: 'credentialRef is required.' }, { status: 400 });
    }
    if (action === 'revoke') {
      const revoked = revokeEncryptedCredential(credentialRef, auth.userId);
      if (!revoked) {
        return NextResponse.json({ error: 'Credential not found or unauthorized.' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, credentialRef, revoked: true });
    }
    if (!apiKey?.trim()) {
      return NextResponse.json({ error: 'new apiKey is required.' }, { status: 400 });
    }
    const rotated = await rotateEncryptedCredential(credentialRef, apiKey.trim(), auth.userId);
    if (!rotated) {
      return NextResponse.json({ error: 'Credential not found or unauthorized.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ...rotated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to rotate credential' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
    const { credentialRef } = (await req.json()) as { credentialRef?: string };
    if (!credentialRef) {
      return NextResponse.json({ error: 'credentialRef is required.' }, { status: 400 });
    }
    const deleted = deleteEncryptedCredential(credentialRef, auth.userId);
    if (!deleted) {
      return NextResponse.json({ error: 'Credential not found or unauthorized.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete credential' },
      { status: 500 }
    );
  }
}
