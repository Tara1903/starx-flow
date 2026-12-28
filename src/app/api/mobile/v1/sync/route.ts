import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { buildPageInfo, parseJsonBody, parsePaginationParams, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { ActionRegistry } from '@/lib/sxie/runtime/actionRegistry';
import { assertSuppliedDeviceNotRevoked, verifyPlatformAwareAppCheck } from '@/lib/security/mobileRouteSecurity';

const MobileSyncMutationSchema = z
  .object({
    clientMutationId: z.string().trim().min(8).max(120),
    mutations: z
      .array(
        z.object({
          entityType: z.enum(['task', 'lead', 'insight', 'conflict']),
          entityId: z.string().min(1).max(120),
          operation: z.enum(['upsert', 'acknowledge']),
          payload: z.record(z.string(), z.unknown()).default({}),
        })
      )
      .min(1)
      .max(25),
  })
  .strict();

export async function GET(req: NextRequest) {
  const correlationId = resolveCorrelationId(req);
  const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/sync');
  if (!appCheck.allowed) {
    return sxieError(403, 'APP_CHECK_FAILED', 'App integrity check failed.', correlationId);
  }
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return sxieError(
      auth.status,
      auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN',
      auth.error,
      correlationId
    );
  }
  const devCheck = await assertSuppliedDeviceNotRevoked({
    req,
    userId: auth.session.user.id,
    organizationId: auth.session.organizationId,
  });
  if (!devCheck.ok) {
    return sxieError(devCheck.status, devCheck.code, devCheck.error, correlationId);
  }

  const { organizationId, memberships } = auth.session;
  if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }

  const { limit, cursor } = parsePaginationParams(req.nextUrl.searchParams, { limit: 50, maxLimit: 100 });
  const sinceSeq = cursor && /^\d+$/.test(cursor) ? Number(cursor) : 0;

  let changes: Array<{
    seq: number;
    entityType: string;
    entityId: string;
    op: string;
    payloadDigest: string;
    changedAt: string;
  }> = [];

  if (isSupabaseAdminConfigured) {
    try {
      const { data, error } = await supabaseAdmin
        .from('sync_change_log')
        .select('seq, entity_type, entity_id, op, payload_digest, changed_at')
        .eq('organization_id', organizationId)
        .gt('seq', sinceSeq)
        .order('seq', { ascending: true })
        .limit(limit + 1);
      if (!error && Array.isArray(data)) {
        changes = data.map((row) => ({
          seq: Number(row.seq),
          entityType: String(row.entity_type),
          entityId: String(row.entity_id),
          op: String(row.op),
          payloadDigest: String(row.payload_digest),
          changedAt: String(row.changed_at),
        }));
      }
    } catch {
      // Offline tolerance
    }
  }

  const pageInfo = buildPageInfo(changes, limit, (item) => String(item.seq));
  return sxieJson(
    {
      success: true,
      organizationId,
      changes: changes.slice(0, limit),
      pageInfo,
      syncCursor: changes.length > 0 ? String(changes[Math.min(limit, changes.length) - 1].seq) : String(sinceSeq),
    },
    { correlationId }
  );
}

export async function POST(req: NextRequest) {
  const correlationId = resolveCorrelationId(req);
  const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/sync');
  if (!appCheck.allowed) {
    return sxieError(403, 'APP_CHECK_FAILED', 'App integrity check failed.', correlationId);
  }
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return sxieError(
      auth.status,
      auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN',
      auth.error,
      correlationId
    );
  }
  const devCheck = await assertSuppliedDeviceNotRevoked({
    req,
    userId: auth.session.user.id,
    organizationId: auth.session.organizationId,
  });
  if (!devCheck.ok) {
    return sxieError(devCheck.status, devCheck.code, devCheck.error, correlationId);
  }

  const { user, organizationId, memberships } = auth.session;
  if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }

  const body = await parseJsonBody(req, MobileSyncMutationSchema, correlationId);
  if (!body.ok) return body.response;

  const entitlement = await enforceEntitlement({
    organizationId,
    userId: user.id,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  if (!entitlement.allowed) return entitlement.response;

  const unsupported = body.data.mutations.find((m) => m.entityType !== 'task');
  if (unsupported) {
    return sxieError(
      422,
      'UNSUPPORTED_SYNC_ENTITY',
      `Offline sync mutation for '${unsupported.entityType}' is not enabled yet; use its live workspace API.`,
      correlationId
    );
  }
  if (!isSupabaseAdminConfigured) {
    return sxieError(503, 'SYNC_STORE_UNAVAILABLE', 'Sync persistence store is unavailable.', correlationId);
  }

  const ALLOWED_TASK_STATUS = new Set(['todo', 'in_progress', 'completed']);
  const ALLOWED_TASK_PRIORITY = new Set(['low', 'medium', 'high', 'urgent']);

  const actionRes = await ActionRegistry.execute({
    organizationId,
    actorUserId: user.id,
    sessionType: 'staff',
    correlationId,
    idempotencyKey: `mobile-sync:${body.data.clientMutationId}`,
    actionName: 'createTask',
    params: {
      title: `Mobile sync batch (${body.data.mutations.length} task items)`,
      mutations: body.data.mutations,
    },
    customExecutor: async () => {
      const appliedIds: string[] = [];
      for (const mut of body.data.mutations) {
        const p = mut.payload;
        if (mut.operation === 'acknowledge') {
          if (!isValidUuid(mut.entityId)) {
            return { success: false, error: 'Invalid task entityId for acknowledge.' };
          }
          const { data: updated, error } = await supabaseAdmin
            .from('tasks')
            .update({ status: 'completed', updated_at: new Date().toISOString() })
            .eq('id', mut.entityId)
            .eq('organization_id', organizationId)
            .select('id')
            .maybeSingle();
          if (error || !updated) {
            return { success: false, error: error?.message || 'Task not found in selected workspace.' };
          }
          appliedIds.push(String(updated.id));
        } else {
          const title = typeof p.title === 'string' ? p.title.trim().slice(0, 200) : '';
          const status = typeof p.status === 'string' && ALLOWED_TASK_STATUS.has(p.status) ? p.status : 'todo';
          const priority = typeof p.priority === 'string' && ALLOWED_TASK_PRIORITY.has(p.priority) ? p.priority : 'medium';
          if (isValidUuid(mut.entityId)) {
            const { data: existing } = await supabaseAdmin
              .from('tasks')
              .select('id')
              .eq('id', mut.entityId)
              .eq('organization_id', organizationId)
              .maybeSingle();
            if (existing) {
              const patch: Record<string, unknown> = { status, priority, updated_at: new Date().toISOString() };
              if (title.length >= 2) patch.title = title;
              const { error } = await supabaseAdmin
                .from('tasks')
                .update(patch)
                .eq('id', mut.entityId)
                .eq('organization_id', organizationId);
              if (error) return { success: false, error: error.message };
              appliedIds.push(mut.entityId);
              continue;
            }
          }
          if (title.length < 2) {
            return { success: false, error: 'Task upsert requires a title of at least 2 characters.' };
          }
          const { data: created, error } = await supabaseAdmin
            .from('tasks')
            .insert({
              organization_id: organizationId,
              user_id: user.id,
              title,
              status,
              priority,
            })
            .select('id')
            .single();
          if (error || !created) return { success: false, error: error?.message || 'Task create failed.' };
          appliedIds.push(String(created.id));
        }
      }
      return {
        success: true,
        data: {
          accepted: appliedIds.length,
          appliedIds,
          clientMutationId: body.data.clientMutationId,
        },
      };
    },
  });

  if (!actionRes.allowed) {
    return sxieError(
      actionRes.code === 'IDEMPOTENCY_MISMATCH' ? 409 : 422,
      actionRes.code || 'SYNC_MUTATION_FAILED',
      actionRes.error || 'Mobile sync batch rejected.',
      correlationId
    );
  }

  return sxieJson(
    {
      success: true,
      deduplicated: actionRes.deduplicated,
      clientMutationId: body.data.clientMutationId,
      acceptedCount: body.data.mutations.length,
    },
    { correlationId }
  );
}
