import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { CrmSequenceService } from '@/lib/crm/sequenceService';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

const SequenceStepSchema = z.object({
  dayOffset: z.number().int().min(0).max(90),
  channel: z.enum(['whatsapp', 'email', 'instagram']),
  subject: z.string().trim().max(160).optional(),
  messageTemplate: z.string().trim().min(3).max(2000),
}).superRefine((step, context) => {
  const allowed = new Set(['first_name', 'name', 'company', 'city', 'industry']);
  for (const template of [step.messageTemplate, step.subject || '']) {
    for (const match of template.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
      if (!allowed.has(match[1].trim().toLowerCase())) {
        context.addIssue({ code: 'custom', message: `Unsupported CRM variable: ${match[1]}` });
      }
    }
  }
});

const CreateSequenceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).nullable().optional(),
  triggerType: z.enum(['manual', 'new_lead', 'stage_qualified', 'finder_import']).default('manual'),
  channel: z.enum(['whatsapp', 'email', 'instagram', 'multi']).default('multi'),
  isActive: z.boolean().default(true),
  steps: z.array(SequenceStepSchema).min(1).max(12),
});

const PatchSequenceSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  triggerType: z.enum(['manual', 'new_lead', 'stage_qualified', 'finder_import']).optional(),
  channel: z.enum(['whatsapp', 'email', 'instagram', 'multi']).optional(),
  isActive: z.boolean().optional(),
  steps: z.array(SequenceStepSchema).min(1).max(12).optional(),
  enrollmentId: z.string().uuid().optional(),
  enrollmentStatus: z.enum(['active', 'paused', 'stopped']).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const result = await CrmSequenceService.listSequences(auth.session.organizationId);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to list CRM sequences');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'sequence_execution');
    if (restrictedDenial) return restrictedDenial;

    const body = await req.json().catch(() => null);
    const parsed = CreateSequenceSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid sequence payload');
    }

    const input = parsed.data;
    const channelMap: Record<string, 'whatsapp' | 'instagram' | 'email' | undefined> = {
      whatsapp: 'whatsapp',
      instagram: 'instagram',
      email: 'email',
    };
    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      channel: channelMap[input.channel],
      requiredFeature: input.channel === 'multi' ? ['crm_sequences', 'cross_platform_automation'] : 'crm_sequences',
      requireWriteAccess: true,
      resourceLimit: input.isActive
        ? {
            resource: 'active_crm_sequences',
            entityLabel: 'active CRM sequences',
            currentCount: async () => {
              const { count } = await supabaseAdmin
                .from('crm_sequences')
                .select('id', { count: 'exact', head: true })
                .eq('organization_id', auth.session.organizationId)
                .eq('is_active', true);
              return Number(count || 0);
            },
          }
        : undefined,
    });
    if (!entCheck.allowed) return entCheck.response;

    const sortedSteps = [...input.steps].sort((a, b) => a.dayOffset - b.dayOffset);

    const { data: sequence, error } = await supabaseAdmin
      .from('crm_sequences')
      .insert({
        organization_id: auth.session.organizationId,
        name: input.name,
        description: input.description || null,
        trigger_type: input.triggerType,
        channel: input.channel,
        is_active: input.isActive,
        steps: sortedSteps,
      })
      .select('*')
      .single();

    if (error || !sequence) throw error || new Error('Failed to create sequence');
    return NextResponse.json({ success: true, sequence: { ...sequence, activeEnrollmentsCount: 0 } }, { status: 201 });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to create CRM sequence');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'sequence_execution');
    if (restrictedDenial) return restrictedDenial;

    const body = await req.json().catch(() => null);
    const parsed = PatchSequenceSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid sequence update payload');
    }

    const input = parsed.data;
    const now = new Date().toISOString();

    if (input.enrollmentId && input.enrollmentStatus) {
      let resumeContext: { sequence: any; lead: any; stepIndex: number; generation: number } | null = null;
      if (input.enrollmentStatus === 'active') {
        const { data: enrollment, error: enrollmentError } = await supabaseAdmin.from('crm_sequence_enrollments')
          .select('sequence_id,lead_id,current_step,schedule_generation').eq('id', input.enrollmentId)
          .eq('organization_id', auth.session.organizationId).maybeSingle();
        if (enrollmentError || !enrollment) return apiErrorResponse(404, 'NOT_FOUND', 'Sequence enrollment not found');
        const { data: sequence } = await supabaseAdmin.from('crm_sequences').select('*')
          .eq('id', enrollment.sequence_id).eq('organization_id', auth.session.organizationId)
          .is('archived_at', null).eq('is_active', true).maybeSingle();
        if (!sequence) return apiErrorResponse(409, 'SEQUENCE_PAUSED', 'Resume the sequence before its enrollment');
        const { data: lead } = await supabaseAdmin.from('leads').select('id,name,email,phone,company_name,city,industry,enrichment_data')
          .eq('id', enrollment.lead_id).eq('organization_id', auth.session.organizationId).maybeSingle();
        if (!lead) return apiErrorResponse(404, 'NOT_FOUND', 'Sequence lead not found');
        resumeContext = { sequence, lead, stepIndex: enrollment.current_step, generation: Number(enrollment.schedule_generation || 0) };
      }
      const { data: enrollment, error } = await supabaseAdmin
        .from('crm_sequence_enrollments')
        .update({
          status: input.enrollmentStatus,
          ...(resumeContext ? { schedule_generation: resumeContext.generation + 1, last_error: null } : {}),
          next_run_at: input.enrollmentStatus === 'stopped' ? null : undefined,
          updated_at: now,
        })
        .eq('id', input.enrollmentId)
        .eq('organization_id', auth.session.organizationId)
        .select('*')
        .maybeSingle();

      if (error || !enrollment) {
        return apiErrorResponse(404, 'NOT_FOUND', 'Sequence enrollment not found');
      }
      if (resumeContext) {
        const resume = await CrmSequenceService.scheduleEnrollmentStep({
          organizationId: auth.session.organizationId, enrollmentId: input.enrollmentId!,
          sequence: resumeContext.sequence, lead: resumeContext.lead, stepIndex: resumeContext.stepIndex,
        });
        if (!resume.scheduled) {
          await supabaseAdmin.from('crm_sequence_enrollments').update({ status: 'paused', next_run_at: null, last_error: resume.error || 'Enrollment could not be resumed.' })
            .eq('id', input.enrollmentId).eq('organization_id', auth.session.organizationId);
          return apiErrorResponse(409, 'ENROLLMENT_NOT_RESUMED', resume.error || 'Enrollment could not be resumed');
        }
      }
      return NextResponse.json({ success: true, enrollment });
    }

    const updates: Record<string, any> = { updated_at: now };
    if (input.name !== undefined) updates.name = input.name;
    if (input.description !== undefined) updates.description = input.description;
    if (input.triggerType !== undefined) updates.trigger_type = input.triggerType;
    if (input.channel !== undefined) updates.channel = input.channel;
    if (input.isActive !== undefined) updates.is_active = input.isActive;
    if (input.steps !== undefined) updates.steps = [...input.steps].sort((a, b) => a.dayOffset - b.dayOffset);
    if (input.isActive === false) {
      await supabaseAdmin.from('crm_sequence_enrollments').update({
        status: 'paused', next_run_at: null, last_error: 'Sequence paused by workspace staff.', updated_at: now,
      }).eq('organization_id', auth.session.organizationId).eq('sequence_id', input.id).eq('status', 'active');
    }

    const { data: updated, error } = await supabaseAdmin
      .from('crm_sequences')
      .update(updates)
      .eq('id', input.id)
      .eq('organization_id', auth.session.organizationId)
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Sequence not found');
    }
    if (input.isActive === true) {
      const { data: paused } = await supabaseAdmin.from('crm_sequence_enrollments')
        .select('id,lead_id,current_step,schedule_generation')
        .eq('organization_id', auth.session.organizationId).eq('sequence_id', input.id)
        .eq('status', 'paused').eq('last_error', 'Sequence paused by workspace staff.');
      for (const enrollment of paused || []) {
        const { data: lead } = await supabaseAdmin.from('leads')
          .select('id,name,email,phone,company_name,city,industry,enrichment_data')
          .eq('id', enrollment.lead_id).eq('organization_id', auth.session.organizationId).maybeSingle();
        if (!lead) continue;
        await supabaseAdmin.from('crm_sequence_enrollments').update({
          status: 'active', schedule_generation: Number(enrollment.schedule_generation || 0) + 1,
          last_error: null, updated_at: now,
        }).eq('id', enrollment.id).eq('organization_id', auth.session.organizationId);
        const resume = await CrmSequenceService.scheduleEnrollmentStep({
          organizationId: auth.session.organizationId, enrollmentId: enrollment.id,
          sequence: updated as any, lead, stepIndex: enrollment.current_step,
        });
        if (!resume.scheduled) await supabaseAdmin.from('crm_sequence_enrollments').update({
          status: 'paused', next_run_at: null, last_error: resume.error || 'Sequence resume could not be scheduled.', updated_at: now,
        }).eq('id', enrollment.id).eq('organization_id', auth.session.organizationId);
      }
    }
    return NextResponse.json({ success: true, sequence: updated });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update CRM sequence');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'sequence_execution');
    if (restrictedDenial) return restrictedDenial;

    const id = req.nextUrl.searchParams.get('id');
    if (!id || !z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Valid sequence id query parameter is required');
    }

    const { data: archived, error } = await supabaseAdmin
      .from('crm_sequences')
      .update({ archived_at: new Date().toISOString(), is_active: false, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('organization_id', auth.session.organizationId)
      .select('id').maybeSingle();

    if (error) throw error;
    if (!archived) return apiErrorResponse(404, 'NOT_FOUND', 'Sequence not found');
    await supabaseAdmin.from('crm_sequence_enrollments').update({
      status: 'stopped', next_run_at: null, last_error: 'Sequence archived.', updated_at: new Date().toISOString(),
    }).eq('organization_id', auth.session.organizationId).eq('sequence_id', id).in('status', ['active', 'paused']);
    return NextResponse.json({ success: true, archivedId: id });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to delete CRM sequence');
  }
}
