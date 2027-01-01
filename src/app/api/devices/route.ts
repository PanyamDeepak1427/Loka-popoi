import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest } from '@/services/auth/session';
import { readDevices, writeDevices } from '@/services/auth/devicesStore';

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const devices = Object.values(readDevices())
    .filter((d) => d.userId === auth.userId)
    .map(({ refreshTokenHash: _h, ...safe }) => safe);
  return NextResponse.json({ ok: true, devices });
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (!auth) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const { deviceId } = (await req.json()) as { deviceId?: string };
  if (!deviceId) {
    return NextResponse.json({ error: 'deviceId is required.' }, { status: 400 });
  }
  const devices = readDevices();
  const target = devices[deviceId];
  if (!target || target.userId !== auth.userId) {
    return NextResponse.json({ error: 'Device not found.' }, { status: 404 });
  }
  target.revokedAt = new Date().toISOString();
  writeDevices(devices);
  return NextResponse.json({ ok: true, deviceId, revokedAt: target.revokedAt });
}
