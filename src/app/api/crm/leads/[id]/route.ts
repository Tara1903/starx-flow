import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { CrmService, mapStageToLeadStatus } from '@/lib/crm/crmService';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { isAssignableCrmOwner, leadWorkspaceFilter } from '@/lib/crm/leadScope';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { guardRestrictedSalesAccess, loadRestrictedSalesProfile } from '@/lib/sales/capabilityProfile';

const PatchLeadSchema = z.object({
  name: z.string().trim().min(1).max(140).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email().nullable().optional().or(z.literal('')),
  status: z.enum(['new', 'contacted', 'qualified', 'converted', 'lost']).optional(),
  score: z.number().int().min(0).max(100).optional(),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
  companyName: z.string().trim().max(140).nullable().optional(),
  jobTitle: z.string().trim().max(100).nullable().optional(),
  website: z.string().trim().max(240).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  country: z.string().trim().max(100).nullable().optional(),
  industry: z.string().trim().max(100).nullable().optional(),
  ownerId: z.string().uuid().nullable().optional(),
  dealValue: z.number().min(0).max(10000000).optional(),
  stageId: z.string().uuid().optional(),
  nextFollowUpAt: z.string().datetime().nullable().optional(),
  staleSnoozedUntil: z.string().datetime().nullable().optional(),
  outreachOptOut: z.boolean().optional(),
  markMeaningfulContact: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'routine_crm');
    if (restrictedDenial) return restrictedDenial;

    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid lead identifier');
    }
    const body = await req.json().catch(() => null);
    const parsed = PatchLeadSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid lead update payload');
    }

    const { organizationId, user } = auth.session;
    const { data: existing } = await supabaseAdmin
      .from('leads')
      .select('*')
      .eq('id', id)
      .or(leadWorkspaceFilter(organizationId, user.id))
      .maybeSingle();

    if (!existing) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Lead not found');
    }

    const v = parsed.data;
    if (v.status === 'converted') {
      const restricted = await loadRestrictedSalesProfile(organizationId, user.id);
      if (restricted && restricted.profileRole !== 'founder_approver') {
        const [{ data: paidOrder }, { data: redeemedOffer }] = await Promise.all([
          supabaseAdmin
            .from('orders')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('lead_id', id)
            .eq('payment_status', 'paid')
            .limit(1)
            .maybeSingle(),
          existing.business_id
            ? supabaseAdmin
                .from('founding100_offers')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('business_id', existing.business_id)
                .eq('state', 'redeemed')
                .limit(1)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        ]);
        if (!paidOrder && !redeemedOffer) {
          return apiErrorResponse(
            409,
            'CONVERSION_EVIDENCE_REQUIRED',
            'Manual conversion status change requires verified payment or redeemed Founding 100 evidence.'
          );
        }
      }
    }
    if (!(await isAssignableCrmOwner(organizationId, user.id, v.ownerId))) {
      return apiErrorResponse(422, 'INVALID_OWNER', 'Owner is not a workspace member');
    }
    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (v.name !== undefined) updates.name = v.name;
    if (v.phone !== undefined) updates.phone = v.phone;
    if (v.email !== undefined) updates.email = v.email || null;
    if (v.status !== undefined) updates.status = v.status;
    if (v.score !== undefined) updates.score = v.score;
    if (v.tags !== undefined) updates.tags = v.tags;
    if (v.notes !== undefined) updates.notes = v.notes;
    if (v.companyName !== undefined) updates.company_name = v.companyName;
    if (v.jobTitle !== undefined) updates.job_title = v.jobTitle;
    if (v.website !== undefined) updates.website = v.website;
    if (v.city !== undefined) updates.city = v.city;
    if (v.country !== undefined) updates.country = v.country;
    if (v.industry !== undefined) updates.industry = v.industry;
    if (v.ownerId !== undefined) updates.owner_id = v.ownerId;
    if (v.dealValue !== undefined) updates.deal_value = v.dealValue;
    if (v.nextFollowUpAt !== undefined) updates.next_follow_up_at = v.nextFollowUpAt;
    if (v.staleSnoozedUntil !== undefined) updates.stale_snoozed_until = v.staleSnoozedUntil;
    if (v.outreachOptOut !== undefined) updates.outreach_opt_out = v.outreachOptOut;
    if (v.markMeaningfulContact) {
      const nowIso = new Date().toISOString();
      updates.last_contact_at = nowIso;
      updates.last_meaningful_activity_at = nowIso;
      updates.stale_snoozed_until = null;
    }

    let stageLabel: string | null = null;
    if (v.stageId) {
      const { data: stage } = await supabaseAdmin
        .from('crm_stages')
        .select('*')
        .eq('id', v.stageId)
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (!stage) {
        return apiErrorResponse(404, 'STAGE_NOT_FOUND', 'Stage not found in organization');
      }
      updates.stage_id = stage.id;
      updates.pipeline_id = stage.pipeline_id;
      updates.status = mapStageToLeadStatus(stage);
      stageLabel = stage.name;
    }

    const { data: updated, error } = await supabaseAdmin
      .from('leads')
      .update(updates)
      .eq('id', id)
      .or(leadWorkspaceFilter(organizationId, user.id))
      .select('*')
      .single();

    if (error || !updated) {
      throw error || new Error('Failed to update lead');
    }

    if (v.status !== undefined && v.status !== existing.status || v.stageId) {
      await CrmService.recordActivity({
        organizationId,
        leadId: id,
        actorId: user.id,
        activityType: 'stage_change',
        title: `Moved stage to ${stageLabel || updated.status}`,
        metadata: { fromStatus: existing.status, toStatus: updated.status },
      });
    }

    return NextResponse.json({ success: true, lead: updated });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update lead');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'destructive_crm');
    if (restrictedDenial) return restrictedDenial;

    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid lead identifier');
    }
    const { organizationId, user } = auth.session;

    const { data: deleted, error } = await supabaseAdmin
      .from('leads')
      .delete()
      .eq('id', id)
      .or(leadWorkspaceFilter(organizationId, user.id))
      .select('id');

    if (error) throw error;
    if (!deleted?.length) return apiErrorResponse(404, 'NOT_FOUND', 'Lead not found');

    return NextResponse.json({ success: true });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to delete lead');
  }
}
