import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { browserCookieOptions, selectWorkspace } from '@/lib/auth/workspaceCookie';
import { apiErrorResponse } from '@/lib/security/apiError';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(req: NextRequest) {
  const active = await authenticateStaffRequest(req);
  const auth = active.authenticated ? active : await authenticateStaffRequest(req, { ignoreWorkspaceSelection: true });
  if (!auth.authenticated) return apiErrorResponse(auth.status, 'WORKSPACE_UNAVAILABLE', auth.error);

  const memberships = auth.session.memberships ?? [];
  const ids = memberships.map(row => row.organization_id);
  const { data: orgs, error } = ids.length
    ? await supabaseAdmin.from('organizations').select('id, name').in('id', ids)
    : { data: [], error: null };
  if (error) return apiErrorResponse(503, 'WORKSPACE_UNAVAILABLE', 'Could not load your workspaces.');
  const names = new Map((orgs ?? []).map(org => [org.id, org.name] as const));
  const response = NextResponse.json({
    userId: auth.session.user.id,
    organizationId: active.authenticated && ids.includes(active.session.organizationId) ? active.session.organizationId : null,
    role: active.authenticated || !ids.length ? auth.session.role : null,
    selectionRequired: !active.authenticated && Boolean(ids.length),
    workspaces: memberships.map(row => ({
      id: row.organization_id, name: names.get(row.organization_id) || 'Workspace', role: row.role,
    })),
  }, { headers });
  if (!active.authenticated && !ids.length) response.cookies.set('starx-workspace', '', browserCookieOptions(req, 0));
  return response;
}

export async function POST(req: NextRequest) {
  if (!req.headers.get('authorization')?.match(/^Bearer\s+\S+$/i)) {
    return apiErrorResponse(401, 'UNAUTHORIZED', 'Sign in to select a workspace.');
  }
  const parsed = z.uuid().safeParse((await req.json().catch(() => null))?.organizationId);
  if (!parsed.success) return apiErrorResponse(422, 'INVALID_WORKSPACE', 'Choose a valid workspace.');
  const auth = await authenticateStaffRequest(req, { targetOrganizationId: parsed.data });
  if (!auth.authenticated) return apiErrorResponse(auth.status, 'WORKSPACE_UNAVAILABLE', auth.error);
  if (!auth.session.memberships?.some(row => row.organization_id === parsed.data)) {
    return apiErrorResponse(403, 'WORKSPACE_UNAVAILABLE', 'This workspace is unavailable.');
  }
  const response = NextResponse.json({ success: true, organizationId: parsed.data }, { headers });
  selectWorkspace(response, req, auth.session.user.id, parsed.data);
  return response;
}
