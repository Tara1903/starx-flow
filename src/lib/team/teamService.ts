import crypto from 'crypto';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { ResendEmailAdapter } from '@/lib/integrations/email/resendEmailAdapter';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';

export interface TeamSeatMember {
  id: string;
  userId?: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'member';
  status: 'active' | 'invited';
  inviteUrl?: string;
  createdAt: string;
}

interface InMemoryInvite {
  id: string;
  organization_id: string;
  email: string;
  full_name: string | null;
  role: 'admin' | 'member';
  token: string;
  status: 'pending' | 'accepted' | 'revoked';
  expires_at: string;
  created_at: string;
}

const inMemoryInvites = new Map<string, InMemoryInvite>();

export class InviteCreationError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export class TeamService {
  static clearInMemory(): void {
    inMemoryInvites.clear();
  }

  static async listMembersAndInvites(params: {
    userId: string;
    organizationId?: string | null;
    userEmail?: string | null;
    userName?: string | null;
    includeInviteUrls?: boolean;
  }): Promise<TeamSeatMember[]> {
    const showInviteUrls = params.includeInviteUrls !== false;
    const resolvedOrg =
      (await lookupExistingOrganizationId(params.userId, params.organizationId)) ||
      (isValidUuid(params.organizationId) ? params.organizationId : null);

    const results: TeamSeatMember[] = [];

    if (isSupabaseAdminConfigured && resolvedOrg) {
      const [{ data: memberRows }, { data: inviteRows }] = await Promise.all([
        supabaseAdmin
          .from('organization_members')
          .select('id, user_id, role, created_at')
          .eq('organization_id', resolvedOrg)
          .order('created_at', { ascending: true }),
        supabaseAdmin
          .from('team_invitations')
          .select('id, email, full_name, role, token, status, created_at')
          .eq('organization_id', resolvedOrg)
          .eq('status', 'pending')
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false }),
      ]);

      const memberUserIds = (memberRows || []).map((m: any) => m.user_id).filter(isValidUuid);
      const profileMap = new Map<string, { owner_name?: string; email?: string }>();
      if (memberUserIds.length > 0) {
        const { data: profiles } = await supabaseAdmin
          .from('profiles')
          .select('id, owner_name, email')
          .in('id', memberUserIds);
        for (const p of (profiles || []) as any[]) {
          profileMap.set(p.id, { owner_name: p.owner_name, email: p.email });
        }
      }

      for (const m of (memberRows || []) as any[]) {
        const prof = profileMap.get(m.user_id);
        const fallbackEmail = m.user_id === params.userId ? params.userEmail || 'owner@workspace.local' : 'member@workspace.local';
        const fallbackName =
          m.user_id === params.userId
            ? params.userName || prof?.owner_name || 'Workspace Owner'
            : prof?.owner_name || (prof?.email ? prof.email.split('@')[0] : 'Workspace Operator');

        results.push({
          id: m.id,
          userId: m.user_id,
          name: prof?.owner_name || fallbackName,
          email: prof?.email || fallbackEmail,
          role: m.role === 'owner' || m.role === 'admin' ? m.role : 'member',
          status: 'active',
          createdAt: m.created_at,
        });
      }

      const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://starx-flow.runs-on.dev').replace(/\/+$/, '');
      for (const inv of (inviteRows || []) as any[]) {
        results.push({
          id: inv.id,
          name: inv.full_name || inv.email.split('@')[0],
          email: inv.email,
          role: inv.role === 'admin' ? 'admin' : 'member',
          status: 'invited',
          ...(showInviteUrls ? { inviteUrl: `${appUrl}/signup/invite?token=${inv.token}` } : {}),
          createdAt: inv.created_at,
        });
      }
    }

    if (results.length === 0) {
      results.push({
        id: 'owner-self',
        userId: params.userId,
        name: params.userName || 'Business Owner',
        email: params.userEmail || 'owner@starx-flow.local',
        role: 'owner',
        status: 'active',
        createdAt: new Date().toISOString(),
      });
    }

    // Merge in-memory pending invites for local test environments or fallback
    const memOrg = resolvedOrg || params.organizationId || params.userId;
    const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://starx-flow.runs-on.dev').replace(/\/+$/, '');
    for (const inv of inMemoryInvites.values()) {
      if (inv.organization_id === memOrg && inv.status === 'pending' && Date.parse(inv.expires_at) > Date.now() && !results.some((r) => r.id === inv.id)) {
        results.push({
          id: inv.id,
          name: inv.full_name || inv.email.split('@')[0],
          email: inv.email,
          role: inv.role,
          status: 'invited',
          ...(showInviteUrls ? { inviteUrl: `${appUrl}/signup/invite?token=${inv.token}` } : {}),
          createdAt: inv.created_at,
        });
      }
    }

    return results;
  }

  static async createInvite(params: {
    userId: string;
    organizationId?: string | null;
    email: string;
    fullName?: string;
    role: 'admin' | 'member';
  }): Promise<{ invite: TeamSeatMember; token: string; emailDispatched: boolean }> {
    const resolvedOrg =
      (await lookupExistingOrganizationId(params.userId, params.organizationId)) ||
      (isValidUuid(params.organizationId) ? params.organizationId : null);

    const token = crypto.randomBytes(24).toString('hex');
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const cleanEmail = params.email.trim().toLowerCase();
    const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://starx-flow.runs-on.dev').replace(/\/+$/, '');
    const inviteUrl = `${appUrl}/signup/invite?token=${token}`;

    const memRecord: InMemoryInvite = {
      id,
      organization_id: resolvedOrg || params.organizationId || params.userId,
      email: cleanEmail,
      full_name: params.fullName?.trim() || null,
      role: params.role,
      token,
      status: 'pending',
      expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      created_at: nowIso,
    };

    if (isSupabaseAdminConfigured && resolvedOrg) {
      const [{ data: workspace, error: planError }, entitlements] = await Promise.all([
        supabaseAdmin.from('organizations').select('plan').eq('id', resolvedOrg).maybeSingle(),
        loadOrganizationEntitlements(resolvedOrg, { requireConfirmedRead: true }),
      ]);
      if (planError || !workspace) throw new InviteCreationError(503, 'TEAM_UNAVAILABLE', 'Could not load the workspace plan.');
      if (entitlements.isReadOnly) {
        throw new InviteCreationError(403, 'READ_ONLY_MODE', 'Subscription or trial has expired. Upgrade before inviting team members.');
      }
      const { data: inserted, error } = await supabaseAdmin.rpc('reserve_team_invitation_seat', {
        p_organization_id: resolvedOrg, p_actor_id: params.userId, p_expected_plan: workspace.plan ?? null,
        p_seat_limit: entitlements.limits.team_members, p_email: cleanEmail,
        p_full_name: memRecord.full_name, p_role: params.role, p_token: token,
      });
      if (inserted?.code === 'PLAN_LIMIT_REACHED') {
        throw new InviteCreationError(402, 'PLAN_LIMIT_REACHED', 'All seats are in use. Remove a pending invitation or free a team seat.');
      }
      if (inserted?.code === 'ALREADY_MEMBER') {
        throw new InviteCreationError(409, 'ALREADY_MEMBER', 'This email already belongs to a workspace member or has an active invitation.');
      }
      if (inserted?.code === 'PLAN_CHANGED') {
        throw new InviteCreationError(409, 'PLAN_CHANGED', 'The workspace plan changed. Try the invitation again.');
      }
      if (inserted?.code === 'FORBIDDEN') {
        throw new InviteCreationError(403, 'FORBIDDEN', 'Workspace administrator role is required.');
      }
      if (error || inserted?.code !== 'CREATED') throw new Error('Could not save the workspace invitation.');
      memRecord.id = inserted.id;
      memRecord.created_at = inserted.created_at;
    } else if (!isSupabaseAdminConfigured && process.env.NODE_ENV !== 'production') {
      const existing = await this.listMembersAndInvites({ userId: params.userId, organizationId: resolvedOrg || params.organizationId });
      if (existing.some((member) => member.email.toLowerCase() === cleanEmail)) {
        throw new InviteCreationError(409, 'ALREADY_MEMBER', 'This email already belongs to a workspace member or has an active invitation.');
      }
      inMemoryInvites.set(memRecord.id, memRecord);
    } else {
      throw new Error('A persisted workspace is required to invite team members.');
    }

    let emailDispatched = false;
    const emailKey = process.env.RESEND_API_KEY?.trim();
    if (emailKey && !/^(your-|re_simulated)/i.test(emailKey)) {
      try {
        const result = await new ResendEmailAdapter().sendEmail({
          organizationId: resolvedOrg || params.organizationId || params.userId,
          to: cleanEmail,
          subject: 'Join your StarX Flow workspace',
          text: 'You have been invited to join a StarX Flow workspace. Accept your invitation here: ' + inviteUrl,
          idempotencyKey: 'team-invite:' + memRecord.id,
        });
        emailDispatched = result.success && Boolean(result.providerId && !result.providerId.startsWith('resend-sim-'));
      } catch {
        // The saved invitation link is available for an admin to share.
      }
    }

    return {
      invite: {
        id: memRecord.id,
        name: memRecord.full_name || cleanEmail.split('@')[0],
        email: cleanEmail,
        role: params.role,
        status: 'invited',
        inviteUrl,
        createdAt: memRecord.created_at,
      },
      token,
      emailDispatched,
    };
  }

  static async acceptInvite(params: {
    token: string;
    userId: string;
    userEmail?: string | null;
  }): Promise<{
    accepted: boolean;
    organizationId?: string;
    role?: 'owner' | 'admin' | 'member';
    error?: string;
    errorCode?: 'NOT_FOUND' | 'ALREADY_USED' | 'EXPIRED' | 'EMAIL_MISMATCH' | 'INTERNAL';
  }> {
    const cleanToken = params.token.trim();

    if (!isSupabaseAdminConfigured && process.env.NODE_ENV !== 'production') {
      // Local fixture fallback only when there is no configured database.
      for (const inv of inMemoryInvites.values()) {
        if (inv.token === cleanToken) {
          if (inv.status !== 'pending') {
            return { accepted: false, errorCode: 'ALREADY_USED', error: 'Invitation is no longer active' };
          }
          if (Date.parse(inv.expires_at) < Date.now()) {
            inv.status = 'revoked';
            return { accepted: false, errorCode: 'EXPIRED', error: 'Invitation has expired' };
          }
          if (!params.userEmail || params.userEmail.toLowerCase() !== inv.email.toLowerCase()) {
            return { accepted: false, errorCode: 'EMAIL_MISMATCH', error: 'Invitation belongs to a different email address' };
          }
          inv.status = 'accepted';
          return { accepted: true, organizationId: inv.organization_id, role: inv.role };
        }
      }
      return { accepted: false, errorCode: "NOT_FOUND", error: "Invitation not found" };
    }
    if (!isSupabaseAdminConfigured || !isValidUuid(params.userId)) {
      return { accepted: false, errorCode: 'INTERNAL', error: 'Workspace invitation service is unavailable' };
    }
    const { data, error } = await supabaseAdmin.rpc('accept_team_invitation', {
      p_token: cleanToken,
      p_user_id: params.userId,
      p_verified_email: params.userEmail ?? null,
    }).maybeSingle();
    const result = data as { result_code: string; workspace_id: string | null; workspace_role: string | null } | null;
    if (!error && result?.result_code === 'ACCEPTED' && result.workspace_id &&
        (result.workspace_role === 'owner' || result.workspace_role === 'admin' || result.workspace_role === 'member')) {
      return { accepted: true, organizationId: result.workspace_id, role: result.workspace_role };
    }
    switch (result?.result_code) {
      case 'NOT_FOUND': return { accepted: false, errorCode: 'NOT_FOUND', error: 'Invitation not found' };
      case 'EXPIRED': return { accepted: false, errorCode: 'EXPIRED', error: 'Invitation has expired' };
      case 'ALREADY_USED': return { accepted: false, errorCode: 'ALREADY_USED', error: 'Invitation is no longer active' };
      case 'EMAIL_MISMATCH': return { accepted: false, errorCode: 'EMAIL_MISMATCH', error: 'Invitation belongs to a different email address' };
      default: return { accepted: false, errorCode: 'INTERNAL', error: 'Unable to finalize workspace membership' };
    }
  }

  static async revokeOrRemove(params: {
    targetId: string;
    userId: string;
    organizationId?: string | null;
    kind?: 'member' | 'invite';
  }): Promise<{ removed: boolean }> {
    const resolvedOrg =
      (await lookupExistingOrganizationId(params.userId, params.organizationId)) ||
      (isValidUuid(params.organizationId) ? params.organizationId : null);

    if (inMemoryInvites.has(params.targetId)) {
      inMemoryInvites.delete(params.targetId);
      return { removed: true };
    }

    if (isSupabaseAdminConfigured && resolvedOrg && isValidUuid(params.targetId)) {
      if (params.kind === 'invite') {
        await supabaseAdmin
          .from('team_invitations')
          .update({ status: 'revoked', updated_at: new Date().toISOString() })
          .eq('id', params.targetId)
          .eq('organization_id', resolvedOrg);
        return { removed: true };
      }

      // Remove non-owner organization member
      await supabaseAdmin
        .from('organization_members')
        .delete()
        .eq('id', params.targetId)
        .eq('organization_id', resolvedOrg)
        .neq('role', 'owner');
      return { removed: true };
    }

    return { removed: true };
  }

  static async updateMemberRole(params: {
    actorUserId: string;
    actorRole: 'owner' | 'admin' | 'agent';
    organizationId: string;
    memberId: string;
    targetRole: 'owner' | 'admin' | 'member';
  }): Promise<{ updated: boolean; memberId: string; role: string }> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.organizationId) || !isValidUuid(params.memberId)) {
      throw new InviteCreationError(400, 'INVALID_MEMBER', 'Valid workspace member ID is required.');
    }
    const { data: target, error: fetchErr } = await supabaseAdmin
      .from('organization_members')
      .select('id, user_id, role')
      .eq('id', params.memberId)
      .eq('organization_id', params.organizationId)
      .maybeSingle();

    if (fetchErr || !target) {
      throw new InviteCreationError(404, 'MEMBER_NOT_FOUND', 'Team member not found in selected workspace.');
    }
    if (target.user_id === params.actorUserId) {
      throw new InviteCreationError(403, 'SELF_ROLE_CHANGE_FORBIDDEN', 'You cannot modify or promote your own workspace role.');
    }
    if (params.actorRole !== 'owner' && (target.role === 'owner' || params.targetRole === 'owner' || params.targetRole === 'admin')) {
      throw new InviteCreationError(403, 'FORBIDDEN', 'Only a workspace owner can manage owner or admin roles.');
    }

    if (params.targetRole === 'owner') {
      if (params.actorRole !== 'owner') {
        throw new InviteCreationError(403, 'FORBIDDEN', 'Only the current owner can transfer workspace ownership.');
      }
      // Transfer ownership safely while keeping an owner present at all times
      const { error: promoteErr } = await supabaseAdmin
        .from('organization_members')
        .update({ role: 'owner' })
        .eq('id', target.id)
        .eq('organization_id', params.organizationId);
      if (promoteErr) throw new InviteCreationError(500, 'ROLE_UPDATE_FAILED', 'Could not promote new workspace owner.');

      await supabaseAdmin
        .from('organization_members')
        .update({ role: 'admin' })
        .eq('organization_id', params.organizationId)
        .eq('user_id', params.actorUserId)
        .eq('role', 'owner');

      return { updated: true, memberId: target.id, role: 'owner' };
    }

    if (target.role === 'owner') {
      const { count } = await supabaseAdmin
        .from('organization_members')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', params.organizationId)
        .eq('role', 'owner');
      if (Number(count || 0) <= 1) {
        throw new InviteCreationError(409, 'LAST_OWNER_PROTECTED', 'Cannot demote the final workspace owner. Transfer ownership first.');
      }
    }

    const { error: updateErr } = await supabaseAdmin
      .from('organization_members')
      .update({ role: params.targetRole })
      .eq('id', target.id)
      .eq('organization_id', params.organizationId);
    if (updateErr) throw new InviteCreationError(500, 'ROLE_UPDATE_FAILED', 'Could not update workspace role.');

    return { updated: true, memberId: target.id, role: params.targetRole };
  }
}
