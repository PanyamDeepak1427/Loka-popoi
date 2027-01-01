export interface DiscoveredModel {
  id: string;
  name: string;
  metadata?: Record<string, unknown>;
}

export interface DiscoveryResult {
  provider: string;
  models: DiscoveredModel[];
  discoveredAt: string;
  source: 'provider-api' | 'provider-catalogue';
}
