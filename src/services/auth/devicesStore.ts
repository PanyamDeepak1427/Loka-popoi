import fs from 'fs';
import path from 'path';
import { appDataPath } from '@/lib/appDataPath';

export interface DeviceRecord {
  id: string;
  userId: string;
  email: string;
  deviceName: string;
  platform: string;
  appVersion: string;
  refreshTokenHash: string;
  revokedAt: string | null;
  lastSeenAt: string;
  createdAt: string;
}

const DEVICES_FILE = appDataPath('.popoi-devices.json');

export function readDevices(): Record<string, DeviceRecord> {
  try {
    if (!fs.existsSync(DEVICES_FILE)) return {};
    return JSON.parse(fs.readFileSync(DEVICES_FILE, 'utf8')) as Record<string, DeviceRecord>;
  } catch {
    return {};
  }
}

export function writeDevices(data: Record<string, DeviceRecord>): void {
  fs.writeFileSync(DEVICES_FILE, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
}

export function isDeviceActive(deviceId: string, userId?: string): boolean {
  const devices = readDevices();
  const record = devices[deviceId];
  if (!record || record.revokedAt !== null) return false;
  if (userId && record.userId !== userId) return false;
  return true;
}
