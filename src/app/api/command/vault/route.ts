import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';
import {
  TIER1_PROVIDERS,
  encryptVaultSecret,
  fingerprintSecret,
  getEnvFallbackSummary,
  listTier2RootSecrets,
  listVaultCredentialsMetadata,
  probeTier1ProviderSecret,
  type Tier1ProviderKey,
} from '@/lib/command/vault';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isTier1Provider(val: unknown): val is Tier1ProviderKey {
  return typeof val === 'string' && (TIER1_PROVIDERS as readonly string[]).includes(val);
}

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'vault.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [tier1Meta, tier2Root] = await Promise.all([
    listVaultCredentialsMetadata(),
    Promise.resolve(listTier2RootSecrets()),
  ]);

  const envFallbacks = TIER1_PROVIDERS.map((p) => ({
    providerKey: p,
    ...getEnvFallbackSummary(p),
  }));

  return commandOk(
    {
      tier1Credentials: tier1Meta.items,
      tier1Unavailable: tier1Meta.unavailable,
      envFallbacks,
      tier2RootSecrets: tier2Root,
      keySeparationActive: Boolean(process.env.VAULT_ENCRYPTION_KEY?.trim()),
    },
    { correlationId: actor.correlationId, freshness: tier1Meta.unavailable ? 'unavailable' : 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === 'string' ? body.action.trim() : '';

  if (action === 'rotate') {
    const auth = await verifyCommandPermission(req, 'vault.rotate', { stepUpScope: 'vault.rotate' });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const providerKey = body?.providerKey;
    const slotLabel = typeof body?.slotLabel === 'string' ? body.slotLabel.trim().slice(0, 40) || 'primary' : 'primary';
    const rawSecret = typeof body?.secretValue === 'string' ? body.secretValue.trim() : '';
    const rotationNote = typeof body?.note === 'string' ? body.note.trim().slice(0, 300) : null;
    const skipProbe = body?.skipProbe === true;

    if (!isTier1Provider(providerKey)) {
      return commandError(400, 'INVALID_PROVIDER', 'Only Tier 1 runtime provider keys may be rotated from the vault.', actor.correlationId);
    }
    if (rawSecret.length < 12) {
      return commandError(400, 'INVALID_SECRET', 'Secret value appears too short (min 12 chars).', actor.correlationId);
    }

    const probe = skipProbe
      ? { ok: true, status: 'probe_skipped_by_operator', latencyMs: 0 }
      : await probeTier1ProviderSecret(providerKey, rawSecret);

    const { ciphertext, keyVersion } = encryptVaultSecret(rawSecret);
    const { fingerprint, last4 } = fingerprintSecret(rawSecret);

    const latestRes = await supabaseAdmin
      .from('platform_provider_credentials')
      .select('version')
      .eq('provider_key', providerKey)
      .eq('slot_label', slotLabel)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = (latestRes.data?.version ?? 0) + 1;

    const { data: inserted, error: insErr } = await supabaseAdmin
      .from('platform_provider_credentials')
      .insert({
        provider_key: providerKey,
        tier: 'tier1_runtime',
        slot_label: slotLabel,
        version: nextVersion,
        key_version: keyVersion,
        encrypted_secret: ciphertext,
        secret_fingerprint: fingerprint,
        last4,
        status: probe.ok ? 'pending_probe' : 'failed_probe',
        probe_status: probe.status,
        probe_latency_ms: probe.latencyMs,
        last_probed_at: new Date().toISOString(),
        rotation_note: rotationNote,
        created_by: actor.userId,
      })
      .select('id, provider_key, slot_label, version, key_version, secret_fingerprint, last4, status, probe_status, probe_latency_ms')
      .single();

    if (insErr || !inserted) {
      return commandError(500, 'VAULT_STORE_FAILED', 'Failed to store encrypted vault candidate.', actor.correlationId);
    }

    let activationStatus: string = 'not_activated_probe_failed';
    if (probe.ok) {
      const actRes = await supabaseAdmin.rpc('activate_provider_credential', {
        p_credential_id: inserted.id,
        p_grace_hours: 168,
      });
      if (actRes.error) {
        return commandError(500, 'VAULT_SWAP_FAILED', 'Candidate stored but atomic swap failed.', actor.correlationId);
      }
      activationStatus = String(actRes.data || 'activated');
    }

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: probe.ok ? 'vault.credential.rotated' : 'vault.credential.probe_failed',
      targetType: 'platform_provider_credential',
      targetId: inserted.id,
      outcome: probe.ok ? 'succeeded' : 'failed',
      reason: rotationNote,
      after: {
        providerKey,
        slotLabel,
        version: nextVersion,
        keyVersion,
        fingerprint,
        last4,
        probeStatus: probe.status,
        activationStatus,
      },
      correlationId: actor.correlationId,
    });

    return commandOk(
      {
        credential: { ...inserted, status: probe.ok ? 'active' : 'failed_probe' },
        probe,
        activationStatus,
      },
      { correlationId: actor.correlationId }
    );
  }

  if (action === 'rollback') {
    const auth = await verifyCommandPermission(req, 'vault.rotate', { stepUpScope: 'vault.rotate' });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const credentialId = typeof body?.credentialId === 'string' ? body.credentialId.trim() : '';
    if (!UUID_RE.test(credentialId)) {
      return commandError(400, 'INVALID_ID', 'Valid credentialId UUID required.', actor.correlationId);
    }
    const { data, error } = await supabaseAdmin.rpc('activate_provider_credential', {
      p_credential_id: credentialId,
      p_grace_hours: 168,
    });
    if (error || data !== 'activated') {
      return commandError(data === 'not_found' ? 404 : 409, 'VAULT_ROLLBACK_FAILED', `Rollback rejected (${data || error?.message}).`, actor.correlationId);
    }

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'vault.credential.rolled_back',
      targetType: 'platform_provider_credential',
      targetId: credentialId,
      outcome: 'rolled_back',
      correlationId: actor.correlationId,
    });

    return commandOk({ status: 'activated', credentialId }, { correlationId: actor.correlationId });
  }

  if (action === 'revoke') {
    const auth = await verifyCommandPermission(req, 'vault.revoke', { stepUpScope: 'vault.revoke' });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const credentialId = typeof body?.credentialId === 'string' ? body.credentialId.trim() : '';
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 300) : 'Manual vault revocation';
    if (!UUID_RE.test(credentialId)) {
      return commandError(400, 'INVALID_ID', 'Valid credentialId UUID required.', actor.correlationId);
    }
    const { data, error } = await supabaseAdmin
      .from('platform_provider_credentials')
      .update({
        status: 'revoked',
        revoked_at: new Date().toISOString(),
        revoked_by: actor.userId,
        rotation_note: reason,
        updated_at: new Date().toISOString(),
      })
      .eq('id', credentialId)
      .neq('status', 'revoked')
      .select('id, provider_key, version, last4, status')
      .maybeSingle();

    if (error || !data) {
      return commandError(error ? 500 : 404, 'VAULT_REVOKE_FAILED', 'Credential not found or already revoked.', actor.correlationId);
    }

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'vault.credential.revoked',
      targetType: 'platform_provider_credential',
      targetId: credentialId,
      outcome: 'succeeded',
      reason,
      after: data,
      correlationId: actor.correlationId,
    });

    return commandOk({ credential: data }, { correlationId: actor.correlationId });
  }

  return commandError(400, 'INVALID_ACTION', 'Unsupported vault action (use rotate, rollback, or revoke).', req.headers.get('x-correlation-id') || 'unknown');
}
