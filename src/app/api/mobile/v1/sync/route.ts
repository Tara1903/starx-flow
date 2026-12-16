import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { buildPageInfo, parseJsonBody, parsePaginationParams, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { ActionRegistry } from '@/lib/sxie/runtime/actionRegistry';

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
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return sxieError(
      auth.status,
      auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN',
      auth.error,
      correlationId
    );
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
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return sxieError(
      auth.status,
      auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN',
      auth.error,
      correlationId
    );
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

  const actionRes = await ActionRegistry.execute({
    organizationId,
    actorUserId: user.id,
    sessionType: 'staff',
    correlationId,
    idempotencyKey: `mobile-sync:${body.data.clientMutationId}`,
    actionName: 'createTask',
    params: {
      title: `Mobile sync batch (${body.data.mutations.length} items)`,
      mutations: body.data.mutations,
    },
    customExecutor: async () => ({
      success: true,
      data: {
        accepted: body.data.mutations.length,
        clientMutationId: body.data.clientMutationId,
      },
    }),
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
