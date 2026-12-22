import { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { revokeConnectGrant } from '@/lib/connect/oauthServer';
import {
  ConnectError,
  connectJsonError,
  connectJsonOk,
  getCorrelationId,
  readBoundedJsonBody,
} from '@/lib/connect/contracts';

const RevokeGrantSchema = z.object({ grantId: z.string().uuid(), reason: z.string().max(160).optional() }).strict();

export async function GET(req: NextRequest) {
  const requestId = getCorrelationId(req);
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) throw new ConnectError(auth.status, 'UNAUTHORIZED', auth.error);
    const orgId = auth.session.organizationId;
    if (!orgId) throw new ConnectError(400, 'NO_WORKSPACE', 'No active workspace selected.');

    let grants: unknown[] = [];
    if (isSupabaseAdminConfigured) {
      const { data } = await supabaseAdmin
        .from('connect_oauth_grants')
        .select('id, client_id, user_id, approved_scopes, resource_uri, consent_version, revoked_at, revoke_reason, last_used_at, created_at')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(100);
      grants = data || [];
    }

    return connectJsonOk({ grants }, requestId);
  } catch (err) {
    return connectJsonError(err, requestId);
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = getCorrelationId(req);
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) throw new ConnectError(auth.status, 'UNAUTHORIZED', auth.error);
    const orgId = auth.session.organizationId;
    if (!orgId) throw new ConnectError(400, 'NO_WORKSPACE', 'No active workspace selected.');
    if (auth.session.role !== 'owner' && auth.session.role !== 'admin') {
      throw new ConnectError(403, 'FORBIDDEN', 'Only workspace owners or admins can revoke OAuth client grants.');
    }

    const body = await readBoundedJsonBody(req, 4 * 1024);
    const parsed = RevokeGrantSchema.safeParse(body);
    if (!parsed.success) throw new ConnectError(400, 'VALIDATION_ERROR', 'Valid grantId is required.');

    const ok = await revokeConnectGrant({
      grantId: parsed.data.grantId,
      organizationId: orgId,
      actorUserId: auth.session.user.id,
      reason: parsed.data.reason,
    });
    if (!ok) throw new ConnectError(404, 'GRANT_NOT_FOUND', 'Active grant not found in this workspace.');

    return connectJsonOk({ revoked: true, grantId: parsed.data.grantId }, requestId);
  } catch (err) {
    return connectJsonError(err, requestId);
  }
}
