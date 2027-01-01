export interface ModelHealthRecord {
  providerId: string;
  modelId: string;
  key: string;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  successRate: number;
  avgLatencyMs: number;
  cooldownUntil: number;
  lastSuccessAt?: number;
  lastFailureAt?: number;
  lastStatus?: number;
  lastError?: string;
  totalTokens: number;
  estimatedCostUsd: number;
  status: 'healthy' | 'degraded' | 'cooldown';
}

export interface RoutingEvent {
  id: string;
  timestamp: string;
  type: 'auto_selected' | 'switching_to_backup' | 'backup_selected' | 'all_failed' | 'manual_selected';
  providerId: string;
  modelId: string;
  taskType: string;
  reason: string;
  httpStatus?: number;
}

const healthMap = new Map<string, ModelHealthRecord>();
const invalidCredentials = new Map<string, number>(); // key: `${providerId}:${credFingerprint}` -> until timestamp
const recentRoutingEvents: RoutingEvent[] = [];
const MAX_ROUTING_EVENTS = 50;

function makeKey(providerId: string, modelId: string): string {
  return `${providerId}:${modelId}`;
}

function getOrCreateRecord(providerId: string, modelId: string): ModelHealthRecord {
  const key = makeKey(providerId, modelId);
  const existing = healthMap.get(key);
  if (existing) return existing;
  const fresh: ModelHealthRecord = {
    providerId,
    modelId,
    key,
    successCount: 0,
    failureCount: 0,
    consecutiveFailures: 0,
    successRate: 1,
    avgLatencyMs: 0,
    cooldownUntil: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
    status: 'healthy',
  };
  healthMap.set(key, fresh);
  return fresh;
}

export function recordModelSuccess(opts: {
  providerId: string;
  modelId: string;
  latencyMs: number;
  totalTokens?: number;
  costUsd?: number;
}): void {
  const rec = getOrCreateRecord(opts.providerId, opts.modelId);
  const prevTotal = rec.successCount + rec.failureCount;
  rec.successCount += 1;
  rec.consecutiveFailures = 0;
  rec.cooldownUntil = 0;
  rec.lastSuccessAt = Date.now();
  rec.lastStatus = 200;
  rec.lastError = undefined;
  rec.totalTokens += opts.totalTokens ?? 0;
  rec.estimatedCostUsd += opts.costUsd ?? 0;
  rec.avgLatencyMs =
    rec.successCount === 1
      ? opts.latencyMs
      : Math.round((rec.avgLatencyMs * (rec.successCount - 1) + opts.latencyMs) / rec.successCount);
  rec.successRate = rec.successCount / Math.max(1, prevTotal + 1);
  rec.status = 'healthy';
}

export function recordModelFailure(opts: {
  providerId: string;
  modelId: string;
  httpStatus?: number;
  error: string;
  cooldownMs?: number;
}): void {
  const rec = getOrCreateRecord(opts.providerId, opts.modelId);
  const prevTotal = rec.successCount + rec.failureCount;
  rec.failureCount += 1;
  rec.consecutiveFailures += 1;
  rec.lastFailureAt = Date.now();
  rec.lastStatus = opts.httpStatus;
  rec.lastError = opts.error.slice(0, 200);
  rec.successRate = rec.successCount / Math.max(1, prevTotal + 1);

  if (opts.cooldownMs && opts.cooldownMs > 0) {
    rec.cooldownUntil = Math.max(rec.cooldownUntil, Date.now() + opts.cooldownMs);
    rec.status = 'cooldown';
  } else if (rec.consecutiveFailures >= 3) {
    // Bounded temporary cooldown on repeated failures; automatically recovers after expiry
    rec.cooldownUntil = Math.max(rec.cooldownUntil, Date.now() + 30_000);
    rec.status = 'cooldown';
  } else {
    rec.status = 'degraded';
  }
}

export function getModelCooldownMs(providerId: string, modelId: string): number {
  const rec = healthMap.get(makeKey(providerId, modelId));
  if (!rec || !rec.cooldownUntil) return 0;
  const remaining = rec.cooldownUntil - Date.now();
  if (remaining <= 0) {
    // Cooldown expired: allow half-open recovery attempt
    rec.cooldownUntil = 0;
    if (rec.status === 'cooldown') {
      rec.status = 'degraded';
    }
    return 0;
  }
  return remaining;
}

export function getModelHealth(providerId: string, modelId: string): ModelHealthRecord {
  const rec = getOrCreateRecord(providerId, modelId);
  // Refresh cooldown status if expired
  getModelCooldownMs(providerId, modelId);
  return { ...rec };
}

export function getAllModelHealth(): ModelHealthRecord[] {
  const now = Date.now();
  return Array.from(healthMap.values()).map((rec) => {
    if (rec.cooldownUntil > 0 && rec.cooldownUntil <= now) {
      rec.cooldownUntil = 0;
      if (rec.status === 'cooldown') rec.status = 'degraded';
    }
    return { ...rec };
  });
}

function credKey(providerId: string, credentialId: string): string {
  // Hash/truncate to avoid storing raw secrets in memory maps
  const safeId = credentialId.length > 12 ? `len${credentialId.length}_${credentialId.slice(-4)}` : credentialId;
  return `${providerId}:${safeId}`;
}

export function markCredentialUnavailable(providerId: string, credentialId: string, ttlMs = 300_000): void {
  if (!credentialId) return;
  invalidCredentials.set(credKey(providerId, credentialId), Date.now() + ttlMs);
}

export function isCredentialUnavailable(providerId: string, credentialId: string): boolean {
  if (!credentialId) return false;
  const k = credKey(providerId, credentialId);
  const until = invalidCredentials.get(k);
  if (!until) return false;
  if (until <= Date.now()) {
    invalidCredentials.delete(k);
    return false;
  }
  return true;
}

export function recordRoutingEvent(event: Omit<RoutingEvent, 'id' | 'timestamp'>): RoutingEvent {
  const full: RoutingEvent = {
    ...event,
    id: `rte_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  };
  recentRoutingEvents.unshift(full);
  if (recentRoutingEvents.length > MAX_ROUTING_EVENTS) {
    recentRoutingEvents.length = MAX_ROUTING_EVENTS;
  }
  return full;
}

export function getRecentRoutingEvents(limit = 20): RoutingEvent[] {
  return recentRoutingEvents.slice(0, limit);
}

export function resetModelHealthForTests(): void {
  healthMap.clear();
  invalidCredentials.clear();
  recentRoutingEvents.length = 0;
}
