import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { isDeviceActive } from './devicesStore';

export interface AuthenticatedContext {
  userId: string;
  email: string;
  deviceId?: string;
  authType: 'supabase' | 'desktop-jwt' | 'local-dev';
}

function getJwtSecret(): string {
  const secret = process.env.POPOI_JWT_ACCESS_SECRET?.trim() || '';
  if (process.env.NODE_ENV === 'production' && secret.length < 32) {
    throw new Error('POPOI_JWT_ACCESS_SECRET (min 32 chars) is required in production.');
  }
  return secret || `popoi-dev-jwt-${process.cwd()}`;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signDesktopAccessToken(payload: {
  userId: string;
  email: string;
  deviceId: string;
}, ttlSeconds = 900): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(
    JSON.stringify({
      sub: payload.userId,
      email: payload.email,
      deviceId: payload.deviceId,
      iat: now,
      exp: now + ttlSeconds,
    })
  );
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

export function verifyDesktopAccessToken(token: string): AuthenticatedContext | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(base64UrlDecode(body)) as {
      sub?: string;
      email?: string;
      deviceId?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (parsed.deviceId && !isDeviceActive(parsed.deviceId, parsed.sub)) {
      return null;
    }
    return {
      userId: parsed.sub,
      email: parsed.email || '',
      deviceId: parsed.deviceId,
      authType: 'desktop-jwt',
    };
  } catch {
    return null;
  }
}

async function verifySupabaseAccessToken(token: string): Promise<AuthenticatedContext | null> {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anonKey) return null;
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: string; email?: string };
    if (!user?.id) return null;
    return {
      userId: user.id,
      email: user.email || '',
      authType: 'supabase',
    };
  } catch {
    return null;
  }
}

/**
 * Authenticates an incoming API request via Bearer token (Desktop JWT or Supabase JWT).
 * Falls back to local-dev identity ONLY when ALLOW_UNAUTH_LOCAL_DEV=true outside production.
 */
export async function authenticateRequest(req: NextRequest): Promise<AuthenticatedContext | null> {
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const cookieToken = req.cookies.get('sb-access-token')?.value?.trim() || '';
  const token = bearer || cookieToken;

  if (token) {
    const desktopCtx = verifyDesktopAccessToken(token);
    if (desktopCtx) return desktopCtx;
    const supaCtx = await verifySupabaseAccessToken(token);
    if (supaCtx) return supaCtx;
    return null;
  }

  if (process.env.NODE_ENV !== 'production' && process.env.ALLOW_UNAUTH_LOCAL_DEV === 'true') {
    return {
      userId: 'local-dev-user',
      email: 'local@popoi.dev',
      authType: 'local-dev',
    };
  }

  return null;
}
