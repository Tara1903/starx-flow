import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { verifyPlatformAdmin } from '@/lib/auth/platformAdmin';
import { recordCommandAudit } from '@/lib/command/audit';

const PLANS: Record<string, string> = {
  free: 'Free Trial',
  single_platform: 'Single Platform',
  starter: 'Starter',
  growth: 'Growth',
  pro: 'Pro',
};
const MANUAL_STATUSES: Record<string, string> = { Active: 'active', Trial: 'trial', Inactive: 'paused', Churned: 'cancelled' };
const MANAGED = new Set(['active', 'trialing', 'past_due', 'paused', 'unpaid', 'incomplete']);

function statusLabel(status: string) {
  if (status === 'trial' || status === 'trialing') return 'Trial';
  if (status === 'past_due' || status === 'unpaid' || status === 'incomplete') return 'Payment due';
  if (status === 'cancelled' || status === 'canceled' || status === 'expired') return 'Churned';
  return status === 'active' ? 'Active' : 'Inactive';
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Helper to authenticate caller and verify 'admin' or 'super_admin' role.
 */
async function authenticateAdmin(request: Request) {
  const result = await verifyPlatformAdmin(request as NextRequest);
  if (!result.ok) {
    return { error: 'Forbidden: platform administrator privileges required', status: result.res.status, userId: null as string | null, role: null as string | null };
  }
  return { error: null, status: 200, userId: result.userId, role: result.role };
}

/**
 * GET /api/admin/clients
 * Returns all registered client profiles, mapped to their plan and activity for admin inspection.
 */
export async function GET(request: Request) {
  try {
    const auth = await authenticateAdmin(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const limitRaw = Number.parseInt(searchParams.get('limit') || '200', 10);
    const offsetRaw = Number.parseInt(searchParams.get('offset') || '0', 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 500) : 200;
    const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;

    // 1. Fetch paginated profiles
    const { data: profiles, error: pErr } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (pErr) {
      console.error('[Admin Clients API] Error fetching profiles:', pErr);
      return NextResponse.json({ error: 'Failed to retrieve clients' }, { status: 500 });
    }

    if (!profiles?.length) return NextResponse.json({ clients: [] });
    const memberships = await supabaseAdmin
      .from('organization_members')
      .select('user_id, organization_id, organizations(id, name, plan)')
      .eq('role', 'owner')
      .in('user_id', profiles.map((profile) => profile.id));
    if (memberships.error) throw memberships.error;

    const workspaceIds = [...new Set(memberships.data.map((row) => row.organization_id))];
    const subscriptions = workspaceIds.length ? await supabaseAdmin
      .from('subscriptions')
      .select('organization_id, plan_id, status, billing_provider, provider_subscription_id')
      .in('organization_id', workspaceIds)
      .order('updated_at', { ascending: false }) : { data: [], error: null };
    if (subscriptions.error) throw subscriptions.error;

    const latestByWorkspace = new Map<string, NonNullable<typeof subscriptions.data>[number]>();
    for (const sub of subscriptions.data || []) {
      const previous = latestByWorkspace.get(sub.organization_id);
      const managed = sub.billing_provider === 'creem' && MANAGED.has(sub.status);
      const previousManaged = previous?.billing_provider === 'creem' && MANAGED.has(previous.status);
      if (!previous || (managed && !previousManaged)) latestByWorkspace.set(sub.organization_id, sub);
    }

    const workspacesByOwner = new Map<string, Array<{
      id: string; name: string; plan: string; status: string; billingPlan: string; providerManaged: boolean;
    }>>();
    for (const row of memberships.data) {
      const org = (Array.isArray(row.organizations) ? row.organizations[0] : row.organizations);
      if (!org) continue;
      const subscription = latestByWorkspace.get(org.id);
      const workspaces = workspacesByOwner.get(row.user_id) || [];
      workspaces.push({
        id: org.id,
        name: org.name,
        plan: PLANS[org.plan] || 'Free Trial',
        billingPlan: PLANS[subscription?.plan_id] || PLANS[org.plan] || 'Free Trial',
        status: subscription ? statusLabel(subscription.status) : 'Active',
        providerManaged: Boolean(subscription?.billing_provider === 'creem' && subscription.provider_subscription_id &&
          MANAGED.has(subscription.status)),
      });
      workspacesByOwner.set(row.user_id, workspaces);
    }

    // 3. Fetch real workflows per user
    const { data: workflows, error: wfErr } = await supabaseAdmin
      .from('workflows')
      .select('user_id, is_active');
    if (wfErr) throw wfErr;

    const workflowCountMap = new Map<string, number>();
    if (workflows) {
      for (const w of workflows) {
        if (w.user_id) {
          workflowCountMap.set(w.user_id, (workflowCountMap.get(w.user_id) || 0) + 1);
        }
      }
    }

    // 4. Fetch real conversations & executions per user
    const { data: conversations, error: convErr } = await supabaseAdmin
      .from('conversations')
      .select('user_id, last_message_at, status');
    if (convErr) throw convErr;

    const executionMap = new Map<string, { count: number; lastActive: string | null }>();
    if (conversations) {
      for (const c of conversations) {
        if (c.user_id) {
          const entry = executionMap.get(c.user_id) || { count: 0, lastActive: null };
          entry.count += 1;
          if (c.last_message_at && (!entry.lastActive || c.last_message_at > entry.lastActive)) {
            entry.lastActive = c.last_message_at;
          }
          executionMap.set(c.user_id, entry);
        }
      }
    }

    // 5. Assemble complete client objects with real metrics
    const clients = (profiles || []).map((row) => {
      const billingWorkspaces = workspacesByOwner.get(row.id) || [];
      const workspace = billingWorkspaces.length === 1 ? billingWorkspaces[0] : null;
      const execInfo = executionMap.get(row.id);
      const userWorkflows = workflowCountMap.get(row.id) || 0;
      const userExecutions = execInfo?.count || 0;

      let lastActiveFormatted = 'Active recently';
      const lastActiveTime = execInfo?.lastActive || row.updated_at || row.created_at;
      if (lastActiveTime) {
        const diffMs = Date.now() - new Date(lastActiveTime).getTime();
        const diffMins = Math.floor(diffMs / 60000);
        if (diffMins < 5) lastActiveFormatted = 'Just now';
        else if (diffMins < 60) lastActiveFormatted = `${diffMins}m ago`;
        else if (diffMins < 1440) lastActiveFormatted = `${Math.floor(diffMins / 60)}h ago`;
        else lastActiveFormatted = `${Math.floor(diffMins / 1440)}d ago`;
      }

      return {
        id: row.id,
        businessName: row.business_name || 'My Business',
        businessType: row.business_type || 'General Service',
        ownerName: row.owner_name || 'Owner',
        email: row.email || '',
        phone: row.phone || '',
        plan: workspace?.plan || (billingWorkspaces.length > 1 ? 'Multiple workspaces' : 'Free Trial'),
        status: workspace?.status || 'Active',
        billingWorkspaces,
        role: row.role || 'user',
        signupDate: row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : '',
        lastActive: lastActiveFormatted,
        totalWorkflows: userWorkflows,
        totalExecutions: userExecutions,
      };
    });

    return NextResponse.json({ clients }, { status: 200 });
  } catch (err: unknown) {
    console.error('[Admin Clients API] Exception:', err);
    return NextResponse.json({ error: sanitizeClientError(err, 'Internal server error') }, { status: 500 });
  }
}

/**
 * PATCH /api/admin/clients
 * Updates a client's plan or status in subscriptions / profiles.
 */
export async function PATCH(request: Request) {
  try {
    const auth = await authenticateAdmin(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id, organizationId, plan, status } = await request.json().catch(() => ({})) || {};
    if (typeof id !== 'string' || !UUID_RE.test(id) ||
        typeof organizationId !== 'string' || !UUID_RE.test(organizationId)) {
      return NextResponse.json({ error: 'Select a valid client workspace.' }, { status: 400 });
    }
    const planId = typeof plan === 'string' ? Object.keys(PLANS).find((key) => PLANS[key] === plan) : undefined;
    const nextStatus = typeof status === 'string' && Object.hasOwn(MANUAL_STATUSES, status) ? MANUAL_STATUSES[status] : null;
    if ((!planId && !nextStatus) || (plan && !planId) || (status && !nextStatus)) {
      return NextResponse.json({ error: 'Select a valid subscription plan or status.' }, { status: 400 });
    }
    const { data, error } = await supabaseAdmin.rpc('set_manual_workspace_billing', {
      p_organization_id: organizationId,
      p_owner_id: id,
      p_plan: planId || null,
      p_status: planId ? (planId === 'free' ? 'trial' : 'active') : nextStatus,
    });
    if (error) throw error;
    if (data !== 'applied') {
      const message = data === 'provider_managed'
        ? 'This subscription is managed by Creem. Use the Creem dashboard to update it.'
        : 'The selected workspace could not be updated.';
      return NextResponse.json({ error: message }, { status: data === 'not_found' ? 404 : 409 });
    }

    await recordCommandAudit({
      actorUserId: auth.userId,
      actorType: 'human',
      actorRoles: auth.role ? [auth.role] : [],
      action: 'admin.clients.manual_billing_updated',
      targetType: 'organization',
      targetId: organizationId,
      targetOrganizationId: organizationId,
      outcome: 'succeeded',
      after: { ownerId: id, planId: planId || null, status: nextStatus || null },
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err: unknown) {
    console.error('[Admin Clients API Update Exception]:', err);
    return NextResponse.json({ error: sanitizeClientError(err, 'Internal server error') }, { status: 500 });
  }
}

/**
 * DELETE /api/admin/clients
 * Removes or deactivates a client account.
 */
export async function DELETE(request: Request) {
  try {
    const auth = await authenticateAdmin(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id || !UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Valid client ID is required' }, { status: 400 });
    }

    if (auth.userId && id === auth.userId) {
      return NextResponse.json({ error: 'Cannot delete currently authenticated admin account' }, { status: 400 });
    }

    const history = await supabaseAdmin.from('subscriptions').select('id')
      .eq('user_id', id).not('provider_subscription_id', 'is', null).limit(1).maybeSingle();
    if (history.error) throw history.error;
    if (history.data) {
      return NextResponse.json({ error: 'This client has provider billing history. Use the account deletion workflow.' }, { status: 409 });
    }

    // Cascade delete profile and subscriptions
    await supabaseAdmin.from('subscriptions').delete().eq('user_id', id);
    await supabaseAdmin.from('profiles').delete().eq('id', id);

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err: unknown) {
    console.error('[Admin Clients API Delete Exception]:', err);
    return NextResponse.json({ error: sanitizeClientError(err, 'Internal server error') }, { status: 500 });
  }
}
