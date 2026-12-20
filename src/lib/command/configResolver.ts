/**
 * StarX Command 2.0 — Platform Config & Feature Flag Runtime Consumer (Division 10)
 * Provides 9-stage lifecycle transition guards, short-TTL caching with explicit invalidation,
 * and deterministic consumer resolution so saved settings genuinely take effect at runtime.
 */

import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const CONFIG_LIFECYCLE_STAGES = [
  'draft',
  'validated',
  'pending_approval',
  'approved',
  'scheduled',
  'active',
  'degraded',
  'rolled_back',
  'archived',
] as const;

export type ConfigLifecycleStage = (typeof CONFIG_LIFECYCLE_STAGES)[number];

const ALLOWED_TRANSITIONS: Record<ConfigLifecycleStage, readonly ConfigLifecycleStage[]> = {
  draft: ['validated', 'archived'],
  validated: ['pending_approval', 'draft', 'archived'],
  pending_approval: ['approved', 'draft', 'archived'],
  approved: ['scheduled', 'active', 'draft'],
  scheduled: ['active', 'rolled_back', 'archived'],
  active: ['degraded', 'rolled_back', 'archived'],
  degraded: ['rolled_back', 'active', 'archived'],
  rolled_back: ['draft', 'validated', 'archived'],
  archived: ['draft'],
};

const CACHE_TTL_MS = 10_000;
const configCache = new Map<string, { value: unknown; version: number; expiresAt: number }>();
const flagCache = new Map<string, { enabled: boolean; version: number; expiresAt: number }>();

export function canTransitionConfigStage(from: ConfigLifecycleStage, to: ConfigLifecycleStage): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function invalidateConfigCache(configKey?: string) {
  if (!configKey) {
    configCache.clear();
    return;
  }
  for (const key of configCache.keys()) {
    if (key.startsWith(`${configKey}:`)) configCache.delete(key);
  }
}

export function invalidateFlagCache(flagKey?: string) {
  if (flagKey) flagCache.delete(flagKey);
  else flagCache.clear();
}

export async function resolvePlatformConfig<T = unknown>(
  configKey: string,
  fallback: T,
  scope: 'global' | 'environment' | 'region' | 'plan' | 'workspace' = 'global',
  scopeRef = 'default'
): Promise<{ value: T; source: 'config_registry' | 'default_fallback'; version: number }> {
  const cacheKey = `${configKey}:${scope}:${scopeRef}`;
  const now = Date.now();
  const hit = configCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return { value: hit.value as T, source: 'config_registry', version: hit.version };
  }

  try {
    const { data } = await supabaseAdmin
      .from('platform_config_entries')
      .select('value_json, version, lifecycle_stage')
      .eq('config_key', configKey)
      .eq('scope', scope)
      .eq('scope_ref', scopeRef)
      .eq('lifecycle_stage', 'active')
      .maybeSingle();

    if (data && data.value_json !== null && data.value_json !== undefined) {
      const unwrapped =
        typeof data.value_json === 'object' &&
        data.value_json !== null &&
        'value' in (data.value_json as Record<string, unknown>) &&
        Object.keys(data.value_json as Record<string, unknown>).length === 1
          ? (data.value_json as { value: T }).value
          : (data.value_json as T);
      configCache.set(cacheKey, { value: unwrapped, version: data.version, expiresAt: now + CACHE_TTL_MS });
      return { value: unwrapped, source: 'config_registry', version: data.version };
    }
  } catch {
    // Graceful fallback when migration pending
  }
  return { value: fallback, source: 'default_fallback', version: 0 };
}

export async function resolveFeatureFlag(
  flagKey: string,
  fallback = false
): Promise<{ enabled: boolean; source: 'flag_registry' | 'default_fallback'; version: number }> {
  const now = Date.now();
  const hit = flagCache.get(flagKey);
  if (hit && hit.expiresAt > now) {
    return { enabled: hit.enabled, source: 'flag_registry', version: hit.version };
  }

  try {
    const { data } = await supabaseAdmin
      .from('feature_flags')
      .select('enabled, version')
      .eq('flag_key', flagKey)
      .maybeSingle();

    if (typeof data?.enabled === 'boolean') {
      flagCache.set(flagKey, { enabled: data.enabled, version: data.version, expiresAt: now + CACHE_TTL_MS });
      return { enabled: data.enabled, source: 'flag_registry', version: data.version };
    }
  } catch {
    // Graceful fallback when migration pending
  }
  return { enabled: fallback, source: 'default_fallback', version: 0 };
}
