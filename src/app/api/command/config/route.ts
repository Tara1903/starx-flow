import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_SCOPES = new Set(['global', 'environment', 'region', 'plan', 'workspace']);

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'config.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [configsRes, flagsRes] = await Promise.all([
    supabaseAdmin
      .from('platform_config_entries')
      .select('id, config_key, scope, scope_ref, value_json, description, lifecycle_stage, version, updated_at')
      .order('config_key', { ascending: true })
      .limit(100),
    supabaseAdmin
      .from('feature_flags')
      .select('id, flag_key, description, enabled, rollout_percent, version, updated_at')
      .order('flag_key', { ascending: true })
      .limit(100),
  ]);

  return commandOk(
    {
      configs: configsRes.error ? [] : configsRes.data || [],
      configsUnavailable: Boolean(configsRes.error),
      flags: flagsRes.error ? [] : flagsRes.data || [],
      flagsUnavailable: Boolean(flagsRes.error),
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === 'string' ? body.action.trim() : '';

  if (action === 'toggle_flag') {
    const auth = await verifyCommandPermission(req, 'flags.configure', { stepUpScope: 'flags.configure' });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    const enabled = Boolean(body?.enabled);
    const expectedVersion = Number(body?.expectedVersion);

    if (!UUID_RE.test(id) || !Number.isInteger(expectedVersion)) {
      return commandError(400, 'INVALID_FLAG_UPDATE', 'Valid flag id and expectedVersion required for optimistic concurrency.', actor.correlationId);
    }

    const { data, error } = await supabaseAdmin
      .from('feature_flags')
      .update({
        enabled,
        version: expectedVersion + 1,
        updated_by: actor.userId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('version', expectedVersion)
      .select('id, flag_key, enabled, version')
      .maybeSingle();

    if (error) return commandError(500, 'FLAG_UPDATE_FAILED', 'Failed to update feature flag.', actor.correlationId);
    if (!data) return commandError(409, 'VERSION_CONFLICT', 'Feature flag was modified concurrently; refresh and retry.', actor.correlationId);

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'platform.feature_flag.toggled',
      targetType: 'feature_flag',
      targetId: id,
      outcome: 'succeeded',
      after: data,
      correlationId: actor.correlationId,
    });
    return commandOk({ flag: data }, { correlationId: actor.correlationId });
  }

  if (action === 'upsert_config') {
    const auth = await verifyCommandPermission(req, 'config.configure', { stepUpScope: 'config.configure' });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const configKey = typeof body?.configKey === 'string' ? body.configKey.trim() : '';
    const scope = typeof body?.scope === 'string' && VALID_SCOPES.has(body.scope) ? body.scope : 'global';
    const scopeRef = typeof body?.scopeRef === 'string' ? body.scopeRef.trim() || 'default' : 'default';
    const valueJson = body?.valueJson && typeof body.valueJson === 'object' ? body.valueJson : { value: body?.valueJson ?? null };
    const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 300) : null;

    if (!/^[a-z0-9._-]{3,80}$/i.test(configKey)) {
      return commandError(400, 'INVALID_CONFIG_KEY', 'Use dotted alphanumeric config key (e.g. ai.routing.primary).', actor.correlationId);
    }

    const existing = await supabaseAdmin
      .from('platform_config_entries')
      .select('id, version')
      .eq('config_key', configKey)
      .eq('scope', scope)
      .eq('scope_ref', scopeRef)
      .maybeSingle();

    const nextVersion = (existing.data?.version ?? 0) + 1;

    const { data, error } = await supabaseAdmin
      .from('platform_config_entries')
      .upsert(
        {
          config_key: configKey,
          scope,
          scope_ref: scopeRef,
          value_json: valueJson,
          description,
          lifecycle_stage: 'active',
          version: nextVersion,
          updated_by: actor.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'config_key,scope,scope_ref' }
      )
      .select('id, config_key, scope, scope_ref, lifecycle_stage, version')
      .single();

    if (error || !data) {
      return commandError(500, 'CONFIG_SAVE_FAILED', 'Failed to save platform config entry.', actor.correlationId);
    }

    await supabaseAdmin.from('platform_config_versions').insert({
      entry_id: data.id,
      version_number: nextVersion,
      value_json: valueJson,
      lifecycle_stage: 'active',
      change_note: typeof body?.note === 'string' ? body.note.slice(0, 200) : 'Updated via StarX Command',
      actor_user_id: actor.userId,
    });

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'platform.config.upserted',
      targetType: 'platform_config_entry',
      targetId: data.id,
      outcome: 'succeeded',
      after: data,
      correlationId: actor.correlationId,
    });
    return commandOk({ config: data }, { correlationId: actor.correlationId });
  }

  return commandError(400, 'INVALID_ACTION', 'Unsupported action (use toggle_flag or upsert_config).', req.headers.get('x-correlation-id') || 'unknown');
}
