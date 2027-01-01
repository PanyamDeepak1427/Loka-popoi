import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { hashRefreshToken, signDesktopAccessToken } from '@/services/auth/session';
import { readDevices, writeDevices } from '@/services/auth/devicesStore';

export async function POST(req: NextRequest) {
  try {
    const { deviceId, refreshToken } = (await req.json()) as {
      deviceId?: string;
      refreshToken?: string;
    };
    if (!deviceId || !refreshToken) {
      return NextResponse.json({ error: 'deviceId and refreshToken are required.' }, { status: 400 });
    }

    const devices = readDevices();
    const record = devices[deviceId];
    if (!record || record.revokedAt) {
      return NextResponse.json({ error: 'Device session revoked or not found.' }, { status: 401 });
    }

    const incomingHash = hashRefreshToken(refreshToken);
    if (incomingHash !== record.refreshTokenHash) {
      // Possible token reuse: revoke device immediately
      record.revokedAt = new Date().toISOString();
      writeDevices(devices);
      return NextResponse.json({ error: 'Invalid refresh token; device revoked.' }, { status: 401 });
    }

    const nextRefreshToken = `prt_${crypto.randomBytes(32).toString('hex')}`;
    record.refreshTokenHash = hashRefreshToken(nextRefreshToken);
    record.lastSeenAt = new Date().toISOString();
    writeDevices(devices);

    const accessToken = signDesktopAccessToken({
      userId: record.userId,
      email: record.email,
      deviceId: record.id,
    });

    return NextResponse.json({
      ok: true,
      accessToken,
      refreshToken: nextRefreshToken,
      expiresInSeconds: 900,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Refresh failed.' },
      { status: 500 }
    );
  }
}
