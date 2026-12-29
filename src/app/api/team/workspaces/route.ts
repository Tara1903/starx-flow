import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { browserCookieOptions, selectWorkspace } from '@/lib/auth/workspaceCookie';
import { enforceEntitlement, resolveBillingOrganizationId } from '@/lib/entitlements/enforceEntitlement';
import { apiErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const headers = { 'Cache-Control': 'private, no-store' };

const PostWorkspaceSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('select'),
    organizationId: z.string().uuid(),
  }),
  z.object({
    action: z.literal('create'),
    name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(120),
  }),
]);

const PatchWorkspaceSchema = z.object({
  organizationId: z.string().uuid(),
  name: z.string().trim().min(2, 'Workspace name must be at least 2 characters').max(120),
}).strict();

export async function GET(req: NextRequest) {
  const active = await authenticateStaffRequest(req);
  const auth = active.authenticated ? active : await authenticateStaffRequest(req, { ignoreWorkspaceSelection: true });
  if (!auth.authenticated) return apiErrorResponse(auth.status, 'WORKSPACE_UNAVAILABLE', auth.error);

  const includeArchived = new URL(req.url).searchParams.get('includeArchived') === 'true';
  const memberships = auth.session.memberships ?? [];
  const ids = memberships.map(row => row.organization_id);
  const { data: orgs, error } = ids.length
    ? await supabaseAdmin.from('organizations').select('id, name, plan, settings').in('id', ids)
    : { data: [], error: null };
  if (error) return apiErrorResponse(503, 'WORKSPACE_UNAVAILABLE', 'Could not load your workspaces.');

  const orgMap = new Map((orgs ?? []).map((org: any) => [org.id, org] as const));
  const activeOrgId = active.authenticated && ids.includes(active.session.organizationId) ? active.session.organizationId : null;
  const visibleWorkspaces = memberships
    .map(row => {
      const org = orgMap.get(row.organization_id);
      const settings = (org?.settings || {}) as Record<string, unknown>;
      const archivedAt = typeof settings.archivedAt === 'string' ? settings.archivedAt : null;
      return {
        id: row.organization_id,
        name: org?.name || 'Workspace',
        role: row.role,
        plan: org?.plan || 'free',
        archivedAt,
        billingOrganizationId: typeof settings.billingOrganizationId === 'string' ? settings.billingOrganizationId : null,
        timezone: typeof settings.timezone === 'string' && settings.timezone.trim() ? settings.timezone.trim() : 'UTC',
        currency: typeof settings.currency === 'string' && /^[A-Z]{3}$/.test(settings.currency.trim()) ? settings.currency.trim() : 'USD',
      };
    })
    .filter(item => includeArchived || !item.archivedAt);

  const activeBilling = activeOrgId ? await resolveBillingOrganizationId(activeOrgId) : null;
  const entCheck = activeOrgId
    ? await enforceEntitlement({
        organizationId: activeOrgId,
        userId: auth.session.user.id,
        category: 'api_requests_per_min',
        requireWriteAccess: false,
      })
    : null;
  const ent = entCheck && entCheck.allowed ? entCheck.entitlements : null;
  const activeBillingOrgId = activeBilling?.billingOrgId || activeOrgId;
  const billingGroupCount = activeBillingOrgId
    ? visibleWorkspaces.filter(
        w => !w.archivedAt && (w.id === activeBillingOrgId || w.billingOrganizationId === activeBillingOrgId)
      ).length
    : 0;

  const response = NextResponse.json({
    userId: auth.session.user.id,
    organizationId: activeOrgId,
    role: active.authenticated || !ids.length ? auth.session.role : null,
    selectionRequired: !active.authenticated && Boolean(ids.length),
    multipleWorkspacesEnabled: Boolean(ent?.featureFlags.multiple_workspaces),
    workspacesLimit: ent?.limits.workspaces ?? 1,
    workspacesUsed: Math.max(1, billingGroupCount),
    canCreateWorkspace: Boolean(
      ent &&
      !ent.isReadOnly &&
      auth.session.role === 'owner' &&
      ent.featureFlags.multiple_workspaces &&
      billingGroupCount < ent.limits.workspaces
    ),
    workspaces: visibleWorkspaces,
  }, { headers });
  if (!active.authenticated && !ids.length) response.cookies.set('starx-workspace', '', browserCookieOptions(req, 0));
  return response;
}

export async function POST(req: NextRequest) {
  if (!req.headers.get('authorization')?.match(/^Bearer\s+\S+$/i)) {
    return apiErrorResponse(401, 'UNAUTHORIZED', 'Sign in to manage workspaces.');
  }

  const rawBody = await req.json().catch(() => null);
  const normalizedBody =
    rawBody && typeof rawBody === 'object' && !('action' in rawBody)
      ? { action: 'select', ...rawBody }
      : rawBody;
  const parsed = PostWorkspaceSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    return zodValidationError(parsed.error, 'Invalid workspace request');
  }

  if (parsed.data.action === 'select') {
    const targetOrgId = parsed.data.organizationId;
    const auth = await authenticateStaffRequest(req, { targetOrganizationId: targetOrgId });
    if (!auth.authenticated) return apiErrorResponse(auth.status, 'WORKSPACE_UNAVAILABLE', auth.error);
    if (!auth.session.memberships?.some(row => row.organization_id === targetOrgId)) {
      return apiErrorResponse(403, 'WORKSPACE_UNAVAILABLE', 'This workspace is unavailable.');
    }
    const { data: targetOrg } = await supabaseAdmin
      .from('organizations')
      .select('settings')
      .eq('id', targetOrgId)
      .maybeSingle();
    const targetSettings = (targetOrg?.settings || {}) as Record<string, unknown>;
    if (typeof targetSettings.archivedAt === 'string' && targetSettings.archivedAt.trim()) {
      return apiErrorResponse(409, 'WORKSPACE_ARCHIVED', 'Archived workspaces cannot be selected as active.');
    }
    const response = NextResponse.json({ success: true, organizationId: targetOrgId }, { headers });
    selectWorkspace(response, req, auth.session.user.id, targetOrgId);
    return response;
  }

  // Create additional operational workspace under owner's Growth/Pro billing organization
  const auth = await authenticateStaffRequest(req, { requiredRole: 'owner' });
  if (!auth.authenticated) {
    return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
  }
  const salesGuard = await guardRestrictedSalesAccess(req, auth.session, 'team_invites');
  if (salesGuard) return salesGuard;

  const parentMembership = auth.session.memberships?.find(row => row.organization_id === auth.session.organizationId);
  if (!parentMembership || parentMembership.role !== 'owner') {
    return apiErrorResponse(403, 'FORBIDDEN', 'Only a workspace owner can create additional workspaces.');
  }

  const { billingOrgId } = await resolveBillingOrganizationId(auth.session.organizationId);

  const entCheck = await enforceEntitlement({
    organizationId: billingOrgId,
    userId: auth.session.user.id,
    category: 'db_writes_per_min',
    requiredFeature: 'multiple_workspaces',
    requireWriteAccess: true,
    resourceLimit: {
      resource: 'workspaces',
      entityLabel: 'workspaces',
      currentCount: async () => {
        const { data: groupOrgs } = await supabaseAdmin
          .from('organizations')
          .select('id, settings')
          .or(`id.eq.${billingOrgId},settings->>billingOrganizationId.eq.${billingOrgId}`);
        return (groupOrgs || []).filter((o: any) => !(o.settings && o.settings.archivedAt)).length;
      },
    },
  });
  if (!entCheck.allowed) return entCheck.response;

  const newWorkspaceId = crypto.randomUUID();
  const slugBase = parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'workspace';
  const slug = `${slugBase}-${newWorkspaceId.slice(0, 8)}`;

  const { data: createdOrg, error: createErr } = await supabaseAdmin
    .from('organizations')
    .insert({
      id: newWorkspaceId,
      name: parsed.data.name,
      slug,
      plan: entCheck.entitlements.planId,
      settings: {
        billingOrganizationId: billingOrgId,
        createdByUserId: auth.session.user.id,
      },
      monthly_ai_messages_used: 0,
      monthly_voice_minutes_used: 0,
    })
    .select('id, name, slug, plan, settings, created_at')
    .single();

  if (createErr || !createdOrg) {
    return apiErrorResponse(503, 'WORKSPACE_CREATE_FAILED', 'Could not create the new workspace.');
  }

  const { error: memberErr } = await supabaseAdmin.from('organization_members').insert({
    organization_id: newWorkspaceId,
    user_id: auth.session.user.id,
    role: 'owner',
  });
  if (memberErr) {
    await supabaseAdmin.from('organizations').delete().eq('id', newWorkspaceId);
    return apiErrorResponse(503, 'WORKSPACE_CREATE_FAILED', 'Could not assign workspace ownership.');
  }

  const response = NextResponse.json(
    {
      success: true,
      workspace: {
        id: createdOrg.id,
        name: createdOrg.name,
        slug: createdOrg.slug,
        plan: createdOrg.plan,
        role: 'owner',
        billingOrganizationId: billingOrgId,
      },
    },
    { status: 201, headers },
  );
  selectWorkspace(response, req, auth.session.user.id, newWorkspaceId);
  return response;
}

export async function PATCH(req: NextRequest) {
  const preAuth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!preAuth.authenticated) {
    return apiErrorResponse(preAuth.status, preAuth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', preAuth.error);
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return zodValidationError(parsed.error, 'Invalid workspace update payload');
  }

  const auth = await authenticateStaffRequest(req, {
    requiredRole: 'admin',
    targetOrganizationId: parsed.data.organizationId,
  });
  if (!auth.authenticated) {
    return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
  }
  const entCheck = await enforceEntitlement({
    organizationId: parsed.data.organizationId,
    userId: auth.session.user.id,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  if (!entCheck.allowed) return entCheck.response;

  const { data: updated, error } = await supabaseAdmin
    .from('organizations')
    .update({ name: parsed.data.name, updated_at: new Date().toISOString() })
    .eq('id', parsed.data.organizationId)
    .select('id, name')
    .single();
  if (error || !updated) {
    return apiErrorResponse(503, 'WORKSPACE_UPDATE_FAILED', 'Could not update workspace.');
  }

  return NextResponse.json({ success: true, workspace: updated }, { headers });
}

export async function DELETE(req: NextRequest) {
  const preAuth = await authenticateStaffRequest(req, { requiredRole: 'owner' });
  if (!preAuth.authenticated) {
    return apiErrorResponse(preAuth.status, preAuth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', preAuth.error);
  }

  const organizationId = new URL(req.url).searchParams.get('organizationId')?.trim() || '';
  if (!z.string().uuid().safeParse(organizationId).success) {
    return apiErrorResponse(422, 'INVALID_WORKSPACE', 'Provide a valid workspace ID to archive.');
  }

  const auth = await authenticateStaffRequest(req, {
    requiredRole: 'owner',
    targetOrganizationId: organizationId,
  });
  if (!auth.authenticated) {
    return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
  }

  const { billingOrgId } = await resolveBillingOrganizationId(organizationId);
  if (billingOrgId === organizationId) {
    return apiErrorResponse(409, 'CANNOT_ARCHIVE_PRIMARY', 'Primary billing workspace cannot be archived.');
  }

  const { data: orgRow } = await supabaseAdmin
    .from('organizations')
    .select('settings')
    .eq('id', organizationId)
    .maybeSingle();
  const prevSettings = ((orgRow?.settings || {}) as Record<string, unknown>);
  const { error } = await supabaseAdmin
    .from('organizations')
    .update({
      settings: { ...prevSettings, archivedAt: new Date().toISOString() },
      updated_at: new Date().toISOString(),
    })
    .eq('id', organizationId);
  if (error) {
    return apiErrorResponse(503, 'WORKSPACE_ARCHIVE_FAILED', 'Could not archive workspace.');
  }

  const response = NextResponse.json({ success: true, archivedOrganizationId: organizationId }, { headers });
  selectWorkspace(response, req, auth.session.user.id, billingOrgId);
  return response;
}
