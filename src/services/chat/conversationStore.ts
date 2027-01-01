import fs from 'node:fs';
import path from 'node:path';
import type { AccessMode } from '@/services/model-gateway';
import { appDataPath } from '@/lib/appDataPath';

export interface StoredChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  providerId?: string;
  modelId?: string;
}

export interface ConversationRecord {
  conversationId: string;
  userId: string;
  projectId: string;
  providerId: string;
  modelId: string;
  modelName: string;
  credentialRef?: string;
  accessMode: AccessMode;
  modelSelectionReason: string;
  manualOverride: boolean;
  selectedAt: string;
  lastSuccessfulRequestAt?: string;
  failoverCount: number;
  messages: StoredChatMessage[];
}

const STORE_FILE = appDataPath('.popoi-chat-conversations.json');
const memoryConversations = new Map<string, ConversationRecord>();
const userRateBuckets = new Map<string, number[]>();
let loadedFromDisk = false;

function ensureLoaded(): void {
  if (loadedFromDisk) return;
  loadedFromDisk = true;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Record<string, ConversationRecord>;
      for (const [id, rec] of Object.entries(raw)) {
        memoryConversations.set(id, rec);
      }
    }
  } catch {
    // Ignore corrupt cache file; start clean
  }
}

function flushToDisk(): void {
  try {
    const obj: Record<string, ConversationRecord> = {};
    for (const [k, v] of memoryConversations.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only environments
  }
}

export function getConversationForUser(
  conversationId: string,
  userId: string
): { record: ConversationRecord | null; forbidden: boolean } {
  ensureLoaded();
  const existing = memoryConversations.get(conversationId);
  if (!existing) return { record: null, forbidden: false };
  if (existing.userId !== userId) {
    return { record: null, forbidden: true };
  }
  return { record: { ...existing, messages: [...existing.messages] }, forbidden: false };
}

export function upsertConversationForUser(record: ConversationRecord): ConversationRecord {
  ensureLoaded();
  memoryConversations.set(record.conversationId, {
    ...record,
    messages: record.messages.slice(-100),
  });
  flushToDisk();
  return record;
}

export function appendConversationMessages(opts: {
  conversationId: string;
  userId: string;
  newMessages: StoredChatMessage[];
  providerId?: string;
  modelId?: string;
  modelName?: string;
  credentialRef?: string;
  accessMode?: AccessMode;
  modelSelectionReason?: string;
  manualOverride?: boolean;
  failoverIncrement?: number;
  lastSuccessfulRequestAt?: string;
}): ConversationRecord | null {
  const { record, forbidden } = getConversationForUser(opts.conversationId, opts.userId);
  if (forbidden || !record) return null;

  const updated: ConversationRecord = {
    ...record,
    ...(opts.providerId ? { providerId: opts.providerId } : {}),
    ...(opts.modelId ? { modelId: opts.modelId } : {}),
    ...(opts.modelName ? { modelName: opts.modelName } : {}),
    ...(opts.credentialRef !== undefined ? { credentialRef: opts.credentialRef } : {}),
    ...(opts.accessMode ? { accessMode: opts.accessMode } : {}),
    ...(opts.modelSelectionReason ? { modelSelectionReason: opts.modelSelectionReason } : {}),
    ...(opts.manualOverride !== undefined ? { manualOverride: opts.manualOverride } : {}),
    failoverCount: record.failoverCount + (opts.failoverIncrement || 0),
    ...(opts.lastSuccessfulRequestAt ? { lastSuccessfulRequestAt: opts.lastSuccessfulRequestAt } : {}),
    messages: [...record.messages, ...opts.newMessages].slice(-100),
  };

  return upsertConversationForUser(updated);
}

/**
 * Summarizes older conversation turns safely when history exceeds safe context budget,
 * preserving the most recent turns verbatim.
 */
export function buildBoundedChatHistory(
  messages: { role: 'user' | 'assistant'; content: string }[],
  maxRecentMessages = 14,
  maxTotalChars = 16_000
): { summaryBlock: string; recentMessages: { role: 'user' | 'assistant'; content: string }[] } {
  if (messages.length <= maxRecentMessages) {
    const totalChars = messages.reduce((acc, m) => acc + m.content.length, 0);
    if (totalChars <= maxTotalChars) {
      return { summaryBlock: '', recentMessages: messages };
    }
  }

  const splitIdx = Math.max(0, messages.length - maxRecentMessages);
  const older = messages.slice(0, splitIdx);
  const recentMessages = messages.slice(splitIdx);

  const summaryLines = older.slice(-10).map((m) => {
    const prefix = m.role === 'user' ? 'User' : 'Assistant';
    return `- ${prefix}: ${m.content.replace(/\s+/g, ' ').slice(0, 140)}`;
  });

  const summaryBlock =
    summaryLines.length > 0
      ? `\n\nEARLIER CONVERSATION SUMMARY (${older.length} earlier turns):\n${summaryLines.join('\n')}`
      : '';

  return { summaryBlock, recentMessages };
}

export function checkUserChatRateLimit(userId: string, maxRequestsPerMinute = 40): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const windowStart = now - 60_000;
  const timestamps = (userRateBuckets.get(userId) || []).filter((t) => t > windowStart);
  if (timestamps.length >= maxRequestsPerMinute) {
    const oldest = timestamps[0] || now;
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000)) };
  }
  timestamps.push(now);
  userRateBuckets.set(userId, timestamps);
  return { allowed: true };
}

export function resetConversationsForTests(): void {
  memoryConversations.clear();
  userRateBuckets.clear();
  loadedFromDisk = true;
}
