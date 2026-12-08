import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { CrmService, computeLeadScore } from '@/lib/crm/crmService';
import { CrmSequenceService } from '@/lib/crm/sequenceService';
import { isAssignableCrmOwner } from '@/lib/crm/leadScope';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { getPlanById } from '@/lib/plans';
import { queueAndroidAlert } from '@/lib/mobile/androidPushDelivery';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { IdentityResolver } from '@/lib/crm/identityResolver';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

const LeadStatusSchema = z.enum(['new', 'contacted', 'qualified', 'converted', 'lost']);
const LeadSourceSchema = z.enum([
  'whatsapp',
  'instagram',
  'sms',
  'web_chat',
  'manual',
  'csv_import',
  'outbound_finder',
  'email',
  'demo_request',
]);

const SingleLeadInputSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(140),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email('Valid email required').nullable().optional().or(z.literal('')),
  status: LeadStatusSchema.optional().default('new'),
  source: LeadSourceSchema.optional().default('manual'),
  score: z.number().int().min(0).max(100).optional(),
  tags: z.array(z.string().trim().max(40)).max(20).optional().default([]),
  notes: z.string().trim().max(4000).nullable().optional(),
  companyName: z.string().trim().max(140).nullable().optional(),
  jobTitle: z.string().trim().max(100).nullable().optional(),
  website: z.string().trim().max(240).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  country: z.string().trim().max(100).nullable().optional(),
  industry: z.string().trim().max(100).nullable().optional(),
  ownerId: z.string().uuid().nullable().optional(),
  dealValue: z.number().min(0).max(10000000).optional().default(0),
  currency: z.string().trim().max(8).optional().default('EUR'),
  pipelineId: z.string().uuid().optional(),
  stageId: z.string().uuid().optional(),
  createDeal: z.boolean().optional(),
  dealTitle: z.string().trim().max(160).optional(),
});

const BulkImportSchema = z.object({
  items: z.array(SingleLeadInputSchema).min(1).max(250),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'routine_crm');
    if (restrictedDenial) return restrictedDenial;

    const { searchParams } = new URL(req.url);
    const snapshot = await CrmService.listSnapshot({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      search: searchParams.get('search') || undefined,
      status: searchParams.get('status') || undefined,
      source: searchParams.get('source') || undefined,
      ownerId: searchParams.get('ownerId') || undefined,
    });

    return NextResponse.json({ success: true, ...snapshot });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load CRM snapshot');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'routine_crm');
    if (restrictedDenial) return restrictedDenial;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrorResponse(400, 'BAD_REQUEST', 'JSON body is required');
    }

    const isBulkImport = Array.isArray((body as any).items);
    const parsedBulk = isBulkImport ? BulkImportSchema.safeParse(body) : null;
    if (parsedBulk && !parsedBulk.success) {
      return zodValidationError(parsedBulk.error, 'Invalid CSV bulk import payload');
    }
    const parsedSingle = !isBulkImport ? SingleLeadInputSchema.safeParse(body) : null;
    if (parsedSingle && !parsedSingle.success) {
      return zodValidationError(parsedSingle.error, 'Invalid lead payload');
    }

    const { organizationId, user } = auth.session;
    const entCheck = await enforceEntitlement({
      organizationId,
      userId: user.id,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;
    const pipelines = await CrmService.ensureDefaultPipeline(organizationId);
    const defaultPipeline = pipelines.find((p) => p.is_default) || pipelines[0];

    // Bulk CSV import mode
    if (parsedBulk?.success) {
      const { data: workspace, error: workspaceError } = await supabaseAdmin.from('organizations')
        .select('plan').eq('id', organizationId).maybeSingle();
      if (workspaceError || !workspace) {
        return apiErrorResponse(503, 'CRM_UNAVAILABLE', 'Could not verify workspace contact capacity');
      }
      const contactLimit = entCheck.entitlements.limits.crm_contacts;

      const requestedOwners = Array.from(new Set(parsedBulk.data.items.map((item) => item.ownerId).filter((id): id is string => Boolean(id && id !== user.id))));
      if (requestedOwners.length) {
        const { data: members, error: membersError } = await supabaseAdmin
          .from('organization_members')
          .select('user_id')
          .eq('organization_id', organizationId)
          .in('user_id', requestedOwners);
        if (membersError) throw membersError;
        if (members?.length !== requestedOwners.length) {
          return apiErrorResponse(422, 'INVALID_OWNER', 'Every owner must belong to this workspace');
        }
      }

      for (const item of parsedBulk.data.items) {
        const pipeline = item.pipelineId ? pipelines.find((p) => p.id === item.pipelineId) : defaultPipeline;
        if (!pipeline || !pipeline.stages?.length || (item.stageId && !pipeline.stages.some((s) => s.id === item.stageId))) {
          return apiErrorResponse(422, 'INVALID_STAGE', 'Every stage must belong to its selected workspace pipeline');
        }
      }

      const rows = parsedBulk.data.items.map((item) => {
        const pipeline = item.pipelineId ? pipelines.find((p) => p.id === item.pipelineId)! : defaultPipeline!;
        const stage = item.stageId ? pipeline.stages?.find((s) => s.id === item.stageId) : pipeline.stages?.[0];
        return {
          user_id: user.id,
          organization_id: organizationId,
          owner_id: item.ownerId || user.id,
          name: item.name,
          phone: item.phone || null,
          email: item.email ? item.email : null,
          status: item.status,
          source: item.source || 'csv_import',
          score: item.score ?? computeLeadScore({ ...item, company_name: item.companyName }),
          tags: item.tags,
          notes: item.notes || null,
          company_name: item.companyName || null,
          job_title: item.jobTitle || null,
          website: item.website || null,
          city: item.city || null,
          country: item.country || null,
          industry: item.industry || null,
          deal_value: item.dealValue || 0,
          currency: item.currency || 'EUR',
          pipeline_id: pipeline.id,
          stage_id: stage?.id || null,
          last_contact_at: new Date().toISOString(),
        };
      });

      const { data: imported, error } = await supabaseAdmin.rpc('import_crm_leads_atomic', {
        p_organization_id: organizationId,
        p_actor_id: user.id,
        p_expected_plan: workspace.plan ?? null,
        p_contact_limit: contactLimit,
        p_rows: rows,
      });
      if (imported?.code === 'PLAN_LIMIT_REACHED') return apiErrorResponse(402, 'PLAN_LIMIT_REACHED', 'Workspace contact limit reached');
      if (imported?.code === 'PLAN_CHANGED') return apiErrorResponse(409, 'PLAN_CHANGED', 'Workspace plan changed. Retry the import');
      if (error || imported?.code !== 'CREATED') throw error || new Error('Could not import CRM contacts');

      for (const lead of imported.leads || []) {
        const triggerType = lead.source === 'outbound_finder' ? 'finder_import' as const : 'new_lead' as const;
        await CrmSequenceService.enrollTriggeredLead({ organizationId, actorId: user.id, leadId: lead.id, triggerType })
          .catch(() => console.warn('[CRM] Automatic sequence enrollment could not be completed.'));
      }

      return NextResponse.json(
        { success: true, imported: imported.leads.length, leads: imported.leads },
        { status: 201 }
      );
    }

    // Single lead creation with optional Idempotency-Key support
    if (!parsedSingle || !parsedSingle.success) {
      return apiErrorResponse(422, 'VALIDATION_ERROR', 'Invalid lead payload');
    }
    const { data: workspace, error: workspaceError } = await supabaseAdmin.from('organizations')
      .select('plan').eq('id', organizationId).maybeSingle();
    if (workspaceError || !workspace) {
      return apiErrorResponse(503, 'CRM_UNAVAILABLE', 'Could not verify workspace contact capacity');
    }
    const contactLimit = getPlanById(workspace.plan).limits.contacts;

    const input = parsedSingle.data;
    if (!(await isAssignableCrmOwner(organizationId, user.id, input.ownerId))) {
      return apiErrorResponse(422, 'INVALID_OWNER', 'Owner is not a workspace member');
    }
    const idempotencyKey = extractIdempotencyKey(req, body);

    const pipeline = input.pipelineId ? pipelines.find((p) => p.id === input.pipelineId) : defaultPipeline;
    if (!pipeline) {
      return apiErrorResponse(422, 'INVALID_PIPELINE', 'Pipeline is not in this workspace');
    }
    if (input.stageId && !pipeline.stages?.some((s) => s.id === input.stageId)) {
      return apiErrorResponse(422, 'INVALID_STAGE', 'Stage is not in the selected pipeline');
    }
    const targetStage =
      pipeline?.stages?.find((s) => s.id === input.stageId) ||
      pipeline?.stages?.find((s) => s.slug === input.status) ||
      pipeline?.stages?.[0];

    const computedScore =
      input.score ??
      computeLeadScore({
        name: input.name,
        phone: input.phone || null,
        email: input.email || null,
        website: input.website || null,
        company_name: input.companyName || null,
        status: input.status,
      });
    if (!targetStage) return apiErrorResponse(503, 'PIPELINE_MISSING', 'Workspace has no active pipeline stage');

    const duplicateWarnings = await IdentityResolver.checkCandidateDuplicates({
      userId: user.id,
      organizationId,
      email: input.email || null,
      phone: input.phone || null,
      name: input.name,
      companyName: input.companyName || null,
    }).catch(() => []);

    const { data, error } = await supabaseAdmin.rpc('create_crm_lead_atomic', {
      p_lead: {
        user_id: user.id,
        organization_id: organizationId,
        owner_id: input.ownerId || user.id,
        name: input.name,
        phone: input.phone || null,
        email: input.email || null,
        status: input.status,
        source: input.source,
        score: computedScore,
        tags: input.tags,
        notes: input.notes || null,
        company_name: input.companyName || null,
        job_title: input.jobTitle || null,
        website: input.website || null,
        city: input.city || null,
        country: input.country || null,
        industry: input.industry || null,
        deal_value: input.dealValue,
        currency: input.currency,
        pipeline_id: pipeline.id,
        stage_id: targetStage.id,
        idempotency_key: idempotencyKey,
      },
      p_deal: input.createDeal || input.dealValue > 0 ? {
        title: input.dealTitle || `${input.companyName || input.name} — Deal`,
        value: input.dealValue,
        currency: input.currency,
        probability: targetStage.probability,
        status: targetStage.is_won ? 'won' : targetStage.is_lost ? 'lost' : 'open',
      } : null,
      p_expected_plan: workspace.plan ?? null,
      p_contact_limit: contactLimit,
    });
    if (data?.code === 'PLAN_LIMIT_REACHED') return apiErrorResponse(402, 'PLAN_LIMIT_REACHED', 'Workspace contact limit reached');
    if (data?.code === 'PLAN_CHANGED') return apiErrorResponse(409, 'PLAN_CHANGED', 'Workspace plan changed. Retry the request');
    if (error || !data?.lead?.id) throw error || new Error('Failed to create CRM contact');

    if (!data.deduplicated) {
      await CrmSequenceService.enrollTriggeredLead({
        organizationId, actorId: user.id, leadId: data.lead.id, triggerType: 'new_lead',
      }).catch(() => console.warn('[CRM] Automatic sequence enrollment could not be completed.'));
      await queueAndroidAlert({
        organizationId,
        entityId: data.lead.id,
        eventId: data.lead.id,
        eventType: 'lead_created',
        channel: input.source,
      }).catch(() => {});
    }

    return NextResponse.json(
      {
        success: true,
        lead: data.lead,
        deal: data.deal || null,
        deduplicated: data.deduplicated,
        duplicateWarnings: !data.deduplicated ? duplicateWarnings : [],
      },
      { status: data.deduplicated ? 200 : 201 }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to create lead');
  }
}
