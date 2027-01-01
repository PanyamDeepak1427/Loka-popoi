import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { appDataPath } from '@/lib/appDataPath';

export interface WebsiteCheckpointScreen {
  id: string;
  name: string;
  html: string;
  sourceUrl: string;
}

interface WebsiteCheckpoint {
  schemaVersion: 1;
  id: string;
  userId: string;
  url: string;
  description: string;
  completedScreens: WebsiteCheckpointScreen[];
  plannedScreenIds: string[];
  status: 'in_progress' | 'completed';
  updatedAt: number;
}

const CHECKPOINT_FILE = appDataPath('.popoi-website-checkpoints.json');
const CHECKPOINT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CHECKPOINTS = 30;

function storageKey(userId: string, checkpointId: string): string {
  return crypto.createHash('sha256').update(`${userId}:${checkpointId}`).digest('hex');
}

function readAll(): Record<string, WebsiteCheckpoint> {
  try {
    if (!fs.existsSync(CHECKPOINT_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(CHECKPOINT_FILE, 'utf8')) as Record<string, WebsiteCheckpoint>;
    const cutoff = Date.now() - CHECKPOINT_TTL_MS;
    const active = Object.fromEntries(Object.entries(parsed).filter(([, item]) => item.updatedAt >= cutoff));
    if (Object.keys(active).length !== Object.keys(parsed).length) writeAll(active);
    return active;
  } catch {
    return {};
  }
}

function writeAll(data: Record<string, WebsiteCheckpoint>): void {
  const entries = Object.entries(data)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
    .slice(0, MAX_CHECKPOINTS);
  const tmpPath = `${CHECKPOINT_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(Object.fromEntries(entries)), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, CHECKPOINT_FILE);
}

export function loadWebsiteCheckpoint(opts: {
  userId: string;
  checkpointId: string;
  url: string;
  description: string;
}): WebsiteCheckpointScreen[] {
  const item = readAll()[storageKey(opts.userId, opts.checkpointId)];
  if (
    !item || item.userId !== opts.userId || item.url !== opts.url || item.description !== opts.description ||
    !Array.isArray(item.completedScreens)
  ) return [];
  return item.completedScreens.filter((screen) =>
    screen && typeof screen.id === 'string' && typeof screen.name === 'string' &&
    typeof screen.html === 'string' && typeof screen.sourceUrl === 'string'
  );
}

export function saveWebsiteCheckpoint(opts: {
  userId: string;
  checkpointId: string;
  url: string;
  description: string;
  completedScreens: WebsiteCheckpointScreen[];
  plannedScreenIds?: string[];
  status?: 'in_progress' | 'completed';
}): void {
  const all = readAll();
  const key = storageKey(opts.userId, opts.checkpointId);
  const current = all[key];
  const merged = new Map<string, WebsiteCheckpointScreen>();
  for (const screen of current?.completedScreens || []) merged.set(screen.id, screen);
  for (const screen of opts.completedScreens) merged.set(screen.id, screen);
  all[key] = {
    schemaVersion: 1,
    id: opts.checkpointId,
    userId: opts.userId,
    url: opts.url,
    description: opts.description,
    completedScreens: [...merged.values()],
    plannedScreenIds: opts.plannedScreenIds || current?.plannedScreenIds || [],
    status: opts.status || 'in_progress',
    updatedAt: Date.now(),
  };
  writeAll(all);
}

export function clearWebsiteCheckpoint(userId: string, checkpointId: string): void {
  const all = readAll();
  delete all[storageKey(userId, checkpointId)];
  if (Object.keys(all).length > 0) writeAll(all);
  else if (fs.existsSync(CHECKPOINT_FILE)) fs.unlinkSync(CHECKPOINT_FILE);
}
