import crypto from 'crypto';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { ResendEmailAdapter } from '@/lib/integrations/email/resendEmailAdapter';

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
          ...(showInviteUrls ? { inviteUrl: `${appUrl}/signup?invite=${inv.token}` } : {}),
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
      if (inv.organization_id === memOrg && inv.status === 'pending' && !results.some((r) => r.id === inv.id)) {
        results.push({
          id: inv.id,
          name: inv.full_name || inv.email.split('@')[0],
          email: inv.email,
          role: inv.role,
          status: 'invited',
          ...(showInviteUrls ? { inviteUrl: `${appUrl}/signup?invite=${inv.token}` } : {}),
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
    const inviteUrl = `${appUrl}/signup?invite=${token}`;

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
      const { data: inserted, error } = await supabaseAdmin
        .from('team_invitations')
        .insert({
          organization_id: resolvedOrg,
          email: cleanEmail,
          full_name: memRecord.full_name,
          role: params.role,
          token,
          invited_by: isValidUuid(params.userId) ? params.userId : null,
          status: 'pending',
        })
        .select('id, created_at')
        .single();

      if (!error && inserted) {
        memRecord.id = inserted.id;
        memRecord.created_at = inserted.created_at;
      } else if (error) {
        const msg = String(error.message || '').toLowerCase();
        // Only fall back in memory if migration table has not been pushed yet
        if (msg.includes('relation') || msg.includes('does not exist') || msg.includes('schema cache')) {
          inMemoryInvites.set(memRecord.id, memRecord);
        } else {
          throw new Error(error.message || 'Database rejected team invitation insert');
        }
      }
    } else {
      inMemoryInvites.set(memRecord.id, memRecord);
    }

    let emailDispatched = false;
    try {
      const adapter = new ResendEmailAdapter();
      await adapter.sendEmail({
        organizationId: resolvedOrg || params.organizationId || params.userId,
        to: cleanEmail,
        subject: 'You have been invited to join StarX Flow Workspace',
        text: `Hi ${params.fullName || cleanEmail}, you have been invited as ${params.role}. Accept your invite here: ${inviteUrl}`,
        html: `<p>Hi ${params.fullName || cleanEmail},</p><p>You have been invited to join a StarX Flow workspace as <strong>${params.role}</strong>.</p><p><a href="${inviteUrl}">Accept workspace invitation</a></p>`,
        idempotencyKey: `team-invite:${token}`,
      });
      emailDispatched = true;
    } catch {
      // Non-blocking when Resend key is absent in local/sandbox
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
    role?: 'admin' | 'member';
    error?: string;
    errorCode?: 'NOT_FOUND' | 'ALREADY_USED' | 'EXPIRED' | 'EMAIL_MISMATCH' | 'INTERNAL';
  }> {
    const cleanToken = params.token.trim();

    // Check in-memory first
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

    if (!isSupabaseAdminConfigured) {
      return { accepted: false, errorCode: 'NOT_FOUND', error: 'Invitation token not found' };
    }

    const { data: dbInv } = await supabaseAdmin
      .from('team_invitations')
      .select('*')
      .eq('token', cleanToken)
      .maybeSingle();

    if (!dbInv) {
      return { accepted: false, errorCode: 'NOT_FOUND', error: 'Invitation not found' };
    }
    if (dbInv.status !== 'pending') {
      return { accepted: false, errorCode: 'ALREADY_USED', error: 'Invitation has already been used or revoked' };
    }

    if (Date.parse(dbInv.expires_at) < Date.now()) {
      await supabaseAdmin.from('team_invitations').update({ status: 'expired' }).eq('id', dbInv.id);
      return { accepted: false, errorCode: 'EXPIRED', error: 'Invitation has expired' };
    }

    if (!params.userEmail || params.userEmail.toLowerCase() !== String(dbInv.email).toLowerCase()) {
      return { accepted: false, errorCode: 'EMAIL_MISMATCH', error: 'Invitation belongs to a different email address' };
    }

    if (isValidUuid(params.userId) && isValidUuid(dbInv.organization_id)) {
      const nowIso = new Date().toISOString();
      // Atomically claim the pending invitation first to prevent concurrent accept races
      const { data: claimed, error: claimErr } = await supabaseAdmin
        .from('team_invitations')
        .update({ status: 'accepted', accepted_at: nowIso, updated_at: nowIso })
        .eq('id', dbInv.id)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();

      if (claimErr) {
        return { accepted: false, errorCode: 'INTERNAL', error: 'Unable to claim invitation' };
      }
      if (!claimed) {
        return { accepted: false, errorCode: 'ALREADY_USED', error: 'Invitation has already been accepted or revoked' };
      }

      const { error: memberErr } = await supabaseAdmin.from('organization_members').upsert(
        {
          organization_id: dbInv.organization_id,
          user_id: params.userId,
          role: dbInv.role,
        },
        { onConflict: 'organization_id,user_id' }
      );
      if (memberErr) {
        // Restore pending invite state if membership upsert fails
        await supabaseAdmin
          .from('team_invitations')
          .update({ status: 'pending', accepted_at: null, updated_at: new Date().toISOString() })
          .eq('id', dbInv.id)
          .eq('status', 'accepted');
        return { accepted: false, errorCode: 'INTERNAL', error: 'Unable to provision organization membership' };
      }
    }

    return { accepted: true, organizationId: dbInv.organization_id, role: dbInv.role };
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
}
