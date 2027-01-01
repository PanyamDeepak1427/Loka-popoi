import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, hashRefreshToken, signDesktopAccessToken } from '@/services/auth/session';
import { readDevices, writeDevices } from '@/services/auth/devicesStore';

async function exchangeSupabasePkceCode(
  authCode: string,
  codeVerifier: string
): Promise<{ id: string; email: string } | null> {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anonKey) return null;

  try {
    const res = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/token?grant_type=pkce`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
      },
      body: JSON.stringify({
        auth_code: authCode,
        code_verifier: codeVerifier,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: { id?: string; email?: string } };
    if (!data?.user?.id) return null;
    return {
      id: data.user.id,
      email: data.user.email || '',
    };
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      code?: string;
      codeVerifier?: string;
      deviceName?: string;
      platform?: string;
      appVersion?: string;
    };

    let userId = '';
    let email = '';

    if (body.code && body.codeVerifier) {
      const supaUser = await exchangeSupabasePkceCode(body.code, body.codeVerifier);
      if (!supaUser) {
        return NextResponse.json({ error: 'Invalid or expired PKCE authorization code.' }, { status: 401 });
      }
      userId = supaUser.id;
      email = supaUser.email;
    } else {
      const auth = await authenticateRequest(req);
      if (!auth) {
        return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
      }
      userId = auth.userId;
      email = auth.email;
    }

    const deviceId = `dev_${crypto.randomBytes(10).toString('hex')}`;
    const refreshToken = `prt_${crypto.randomBytes(32).toString('hex')}`;
    const now = new Date().toISOString();

    const devices = readDevices();
    devices[deviceId] = {
      id: deviceId,
      userId,
      email,
      deviceName: (body.deviceName || 'Windows Desktop').slice(0, 80),
      platform: (body.platform || 'win32').slice(0, 24),
      appVersion: (body.appVersion || '1.0.0').slice(0, 24),
      refreshTokenHash: hashRefreshToken(refreshToken),
      revokedAt: null,
      lastSeenAt: now,
      createdAt: now,
    };
    writeDevices(devices);

    const accessToken = signDesktopAccessToken({
      userId,
      email,
      deviceId,
    });

    return NextResponse.json({
      ok: true,
      deviceId,
      accessToken,
      refreshToken,
      expiresInSeconds: 900,
      user: { id: userId, email },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Desktop session exchange failed.' },
      { status: 500 }
    );
  }
}
