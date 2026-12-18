import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const WorkflowStepSchema = z.object({
  id: z.string().trim().min(1).max(80),
  type: z.enum(['trigger', 'condition', 'action']),
  nodeType: z.string().trim().min(1).max(80),
  properties: z.record(z.string(), z.unknown()).optional(),
});

const CreateWorkflowSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).optional().default('Custom automated workflow.'),
    trigger: z.string().trim().min(1).max(120),
    action: z.string().trim().min(1).max(120),
    channel: z.enum(['WhatsApp', 'Instagram', 'Messenger', 'Email', 'SMS', 'Web', 'Reviews', 'All']).default('Web'),
    aiTone: z.enum(['Friendly', 'Professional', 'Casual', 'Urgent']).default('Professional'),
    customPrompt: z.string().trim().max(4000).optional().default(''),
    isActive: z.boolean().optional().default(false),
    templateId: z.string().trim().max(80).optional().nullable(),
    industryId: z.string().trim().max(100).optional().nullable(),
    config: z
      .object({
        steps: z.array(WorkflowStepSchema).max(20).optional(),
        requiresConsent: z.boolean().optional(),
      })
      .passthrough()
      .optional(),
  })
  .strict();

function rowToWorkflowDto(row: Record<string, any>) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    organizationId: row.organization_id ? String(row.organization_id) : null,
    name: String(row.name || 'Untitled Workflow'),
    description: String(row.description || ''),
    trigger: String(row.trigger || 'Inbound message'),
    action: String(row.action || 'AI reply'),
    isActive: row.is_active === true,
    channel: String(row.channel || 'Web'),
    aiTone: String(row.ai_tone || 'Professional'),
    customPrompt: String(row.custom_prompt || ''),
    executionsCount: Number(row.executions_count || 0),
    successRate: Number(row.success_rate ?? 100),
    savedHours: Number(row.saved_hours || 0),
    config: row.config && typeof row.config === 'object' ? row.config : {},
    templateId: row.template_id ? String(row.template_id) : null,
    industryId: row.industry_id ? String(row.industry_id) : null,
    editVersion: Number(row.edit_version || 0),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

export function buildWorkflowScopeFilter(userId: string, orgId: string): string {
  if (isValidUuid(orgId) && orgId !== userId) {
    return `organization_id.eq.${orgId},and(organization_id.is.null,user_id.eq.${userId})`;
  }
  return `organization_id.eq.${orgId},and(organization_id.is.null,user_id.eq.${userId})`;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;
    if (!isSupabaseAdminConfigured || (!isValidUuid(userId) && !isValidUuid(orgId))) {
      return NextResponse.json({ success: true, workflows: [] });
    }

    let query = supabaseAdmin
      .from('workflows')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (isValidUuid(orgId)) {
      query = query.or(buildWorkflowScopeFilter(userId, orgId));
    } else {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error && /column .* does not exist/i.test(error.message || '')) {
      const legacy = await supabaseAdmin
        .from('workflows')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100);
      return NextResponse.json({
        success: true,
        workflows: (legacy.data || []).map(rowToWorkflowDto),
      });
    }
    if (error) throw error;

    return NextResponse.json({
      success: true,
      workflows: (data || []).map(rowToWorkflowDto),
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load workspace workflows');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = CreateWorkflowSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid workflow creation payload');
    }

    if (
      evaluateProhibitedSexualContent(parsed.data.name).blocked ||
      evaluateProhibitedSexualContent(parsed.data.description).blocked ||
      evaluateProhibitedSexualContent(parsed.data.customPrompt).blocked
    ) {
      return apiErrorResponse(
        400,
        'POLICY_VIOLATION',
        'Workflow instructions contain prohibited NSFW wording under StarX Flow policy.'
      );
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;
    const channelMap: Record<string, 'whatsapp' | 'instagram' | 'messenger' | 'email' | 'web_chat' | undefined> = {
      WhatsApp: 'whatsapp',
      Instagram: 'instagram',
      Messenger: 'messenger',
      Email: 'email',
      Web: 'web_chat',
    };
    const entCheck = await enforceEntitlement({
      organizationId: orgId,
      userId,
      category: 'db_writes_per_min',
      channel: channelMap[parsed.data.channel],
      requiredFeature: parsed.data.channel === 'All' ? 'cross_platform_automation' : undefined,
      requireWriteAccess: true,
      resourceLimit: parsed.data.isActive
        ? {
            resource: 'active_workflows',
            entityLabel: 'active workflows',
            currentCount: async () => {
              if (!isSupabaseAdminConfigured || !isValidUuid(orgId)) return 0;
              const { count } = await supabaseAdmin
                .from('workflows')
                .select('id', { count: 'exact', head: true })
                .eq('organization_id', orgId)
                .eq('is_active', true);
              return Number(count || 0);
            },
          }
        : undefined,
    });
    if (!entCheck.allowed) return entCheck.response;

    const basePayload = {
      user_id: userId,
      name: parsed.data.name,
      description: parsed.data.description,
      trigger: parsed.data.trigger,
      action: parsed.data.action,
      channel: parsed.data.channel,
      ai_tone: parsed.data.aiTone,
      custom_prompt: parsed.data.customPrompt,
      is_active: parsed.data.isActive,
      config: parsed.data.config || {},
    };

    const extendedPayload = {
      ...basePayload,
      organization_id: isValidUuid(orgId) ? orgId : null,
      template_id: parsed.data.templateId ?? null,
      industry_id: parsed.data.industryId ?? null,
      updated_at: new Date().toISOString(),
    };

    let { data, error } = await supabaseAdmin
      .from('workflows')
      .insert(extendedPayload)
      .select('*')
      .single();

    if (error && /column .* does not exist/i.test(error.message || '')) {
      ({ data, error } = await supabaseAdmin.from('workflows').insert(basePayload).select('*').single());
    }
    if (error || !data) throw error || new Error('Workflow insert failed');

    return NextResponse.json({ success: true, workflow: rowToWorkflowDto(data) }, { status: 201 });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to create workflow');
  }
}
