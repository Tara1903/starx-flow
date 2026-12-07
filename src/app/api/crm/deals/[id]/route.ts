import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isAssignableCrmOwner } from '@/lib/crm/leadScope';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

const PatchDealSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  pipelineId: z.string().uuid().optional(),
  stageId: z.string().uuid().optional(),
  ownerId: z.string().uuid().nullable().optional(),
  value: z.number().min(0).max(50000000).optional(),
  currency: z.string().trim().max(8).optional(),
  probability: z.number().int().min(0).max(100).optional(),
  status: z.enum(['open', 'won', 'lost']).optional(),
  expectedCloseAt: z.string().datetime().nullable().optional(),
  lostReason: z.string().trim().max(500).nullable().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'routine_crm');
    if (restrictedDenial) return restrictedDenial;

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid deal identifier');
    }

    const body = await req.json().catch(() => null);
    const parsed = PatchDealSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid deal update payload');
    }

    const { organizationId, user } = auth.session;
    const { data: existing } = await supabaseAdmin
      .from('crm_deals')
      .select('*')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (!existing) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Deal not found in organization');
    }

    const input = parsed.data;
    if (!(await isAssignableCrmOwner(organizationId, user.id, input.ownerId))) {
      return apiErrorResponse(422, 'INVALID_OWNER', 'Owner is not a workspace member');
    }
    if (input.pipelineId && !input.stageId) {
      return apiErrorResponse(422, 'INVALID_STAGE', 'Select a stage when changing pipeline');
    }
    const now = new Date().toISOString();
    const updatePayload: Record<string, any> = { updated_at: now };

    if (input.title !== undefined) updatePayload.title = input.title;
    if (input.ownerId !== undefined) updatePayload.owner_id = input.ownerId;
    if (input.value !== undefined) updatePayload.value = input.value;
    if (input.currency !== undefined) updatePayload.currency = input.currency;
    if (input.expectedCloseAt !== undefined) updatePayload.expected_close_at = input.expectedCloseAt;
    if (input.lostReason !== undefined) updatePayload.lost_reason = input.lostReason;

    if (input.stageId) {
      const { data: stageRow } = await supabaseAdmin
        .from('crm_stages')
        .select('*')
        .eq('id', input.stageId)
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (!stageRow) {
        return apiErrorResponse(404, 'STAGE_NOT_FOUND', 'Target pipeline stage does not exist');
      }
      if (input.pipelineId && input.pipelineId !== stageRow.pipeline_id) {
        return apiErrorResponse(422, 'INVALID_STAGE', 'Stage is not in the selected pipeline');
      }

      updatePayload.stage_id = stageRow.id;
      updatePayload.pipeline_id = stageRow.pipeline_id;
      updatePayload.probability = input.probability ?? stageRow.probability;
      updatePayload.status = input.status ?? (stageRow.is_won ? 'won' : stageRow.is_lost ? 'lost' : 'open');
    } else {
      if (input.probability !== undefined) updatePayload.probability = input.probability;
      if (input.status !== undefined) updatePayload.status = input.status;
    }

    const { data: outcome, error } = await supabaseAdmin.rpc('update_crm_deal_atomic', {
      p_organization_id: organizationId,
      p_actor_id: user.id,
      p_deal_id: id,
      p_patch: updatePayload,
    });
    if (error) throw error;
    if (outcome?.code === 'NOT_FOUND') return apiErrorResponse(404, 'NOT_FOUND', 'Deal not found in organization');
    if (outcome?.code === 'INVALID_STAGE') return apiErrorResponse(422, 'INVALID_STAGE', 'Stage is not in the selected pipeline');
    if (outcome?.code === 'INVALID_OWNER') return apiErrorResponse(422, 'INVALID_OWNER', 'Owner is not a workspace member');
    if (outcome?.code !== 'UPDATED') throw new Error('Failed to update deal');

    const { data: updated, error: readError } = await supabaseAdmin.from('crm_deals')
      .select('*, lead:leads(id, name, email, phone, company_name, score, source)')
      .eq('id', id).eq('organization_id', organizationId).single();
    if (readError || !updated) throw readError || new Error('Could not read updated deal');
    return NextResponse.json({ success: true, deal: updated });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update deal');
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

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid deal identifier');
    }

    const { error } = await supabaseAdmin
      .from('crm_deals')
      .delete()
      .eq('id', id)
      .eq('organization_id', auth.session.organizationId);

    if (error) throw error;
    return NextResponse.json({ success: true, deletedId: id });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to delete deal');
  }
}
