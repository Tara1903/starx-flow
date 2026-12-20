import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { getLightweightPqcReadiness } from '@/lib/crypto/pqcAgility';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'security.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [rolesRes, auditRes, pqcKeysRes, dsrRes] = await Promise.all([
    supabaseAdmin
      .from('platform_user_roles')
      .select('user_id, role_key, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
    supabaseAdmin
      .from('platform_audit_logs')
      .select('id, action, actor_type, target_type, target_id, outcome, reason, created_at')
      .order('created_at', { ascending: false })
      .limit(40),
    supabaseAdmin
      .from('service_auth_keys')
      .select('id, service_id, key_id, algorithm, status, created_at, revoked_at')
      .order('created_at', { ascending: false })
      .limit(20),
    supabaseAdmin
      .from('gdpr_requests')
      .select('id, organization_id, request_type, status, created_at')
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const pqc = getLightweightPqcReadiness();

  return commandOk(
    {
      pqcPosture: pqc,
      roleAssignments: rolesRes.error ? [] : rolesRes.data || [],
      rolesUnavailable: Boolean(rolesRes.error),
      auditLogs: auditRes.error ? [] : auditRes.data || [],
      auditUnavailable: Boolean(auditRes.error),
      pqcServiceKeys: pqcKeysRes.error ? [] : pqcKeysRes.data || [],
      gdprRequests: dsrRes.error ? [] : dsrRes.data || [],
      gdprUnavailable: Boolean(dsrRes.error),
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}
