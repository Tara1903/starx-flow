import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { buildWorkflowScopeFilter } from '../route';

const UpdateWorkflowSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).optional(),
    trigger: z.string().trim().min(1).max(120).optional(),
    action: z.string().trim().min(1).max(120).optional(),
    channel: z.enum(['WhatsApp', 'Instagram', 'Messenger', 'Email', 'SMS', 'Web', 'Reviews', 'All']).optional(),
    aiTone: z.enum(['Friendly', 'Professional', 'Casual', 'Urgent']).optional(),
    customPrompt: z.string().trim().max(4000).optional(),
    isActive: z.boolean().optional(),
    config: z.record(z.string(), z.unknown()).optional(),
    expectedVersion: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
  })
  .strict();

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid workflow ID');
    }

    const body = await req.json().catch(() => null);
    const parsed = UpdateWorkflowSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid workflow update payload');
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
      channel: parsed.data.channel ? channelMap[parsed.data.channel] : undefined,
      requiredFeature: parsed.data.channel === 'All' ? 'cross_platform_automation' : undefined,
      requireWriteAccess: true,
      resourceLimit: parsed.data.isActive === true
        ? {
            resource: 'active_workflows',
            entityLabel: 'active workflows',
            currentCount: async () => {
              if (!isValidUuid(orgId)) return 0;
              const { count } = await supabaseAdmin
                .from('workflows')
                .select('id', { count: 'exact', head: true })
                .eq('organization_id', orgId)
                .eq('is_active', true)
                .neq('id', id);
              return Number(count || 0);
            },
          }
        : undefined,
    });
    if (!entCheck.allowed) return entCheck.response;

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.description !== undefined) updates.description = parsed.data.description;
    if (parsed.data.trigger !== undefined) updates.trigger = parsed.data.trigger;
    if (parsed.data.action !== undefined) updates.action = parsed.data.action;
    if (parsed.data.channel !== undefined) updates.channel = parsed.data.channel;
    if (parsed.data.aiTone !== undefined) updates.ai_tone = parsed.data.aiTone;
    if (parsed.data.customPrompt !== undefined) updates.custom_prompt = parsed.data.customPrompt;
    if (parsed.data.isActive !== undefined) updates.is_active = parsed.data.isActive;
    if (parsed.data.config !== undefined) updates.config = parsed.data.config;

    const readScopedRevision = async () => {
      let revisionQuery = supabaseAdmin.from('workflows').select('edit_version').eq('id', id);
      revisionQuery = isValidUuid(orgId)
        ? revisionQuery.or(buildWorkflowScopeFilter(userId, orgId))
        : revisionQuery.eq('user_id', userId);
      const { data: revision, error: revisionError } = await revisionQuery.maybeSingle();
      if (revisionError) throw revisionError;
      return revision;
    };

    let expectedVersion = parsed.data.expectedVersion;
    if (expectedVersion === undefined) {
      const current = await readScopedRevision();
      if (!current) return apiErrorResponse(404, 'NOT_FOUND', 'Workflow not found in selected workspace');
      expectedVersion = Number(current.edit_version);
    }

    let query = supabaseAdmin.from('workflows').update(updates).eq('id', id).eq('edit_version', expectedVersion);
    query = isValidUuid(orgId)
      ? query.or(buildWorkflowScopeFilter(userId, orgId))
      : query.eq('user_id', userId);

    const { data, error } = await query.select('*').maybeSingle();
    if (error) throw error;
    if (!data) {
      if (await readScopedRevision()) {
        return apiErrorResponse(409, 'STALE_VERSION', 'This workflow was changed in another tab. Your draft is preserved. Reopen the workflow to review the latest version before saving.');
      }
      return apiErrorResponse(404, 'NOT_FOUND', 'Workflow not found in selected workspace');
    }

    return NextResponse.json({
      success: true,
      workflow: {
        id: String(data.id),
        userId: String(data.user_id),
        organizationId: data.organization_id ? String(data.organization_id) : null,
        name: String(data.name),
        description: String(data.description || ''),
        trigger: String(data.trigger || ''),
        action: String(data.action || ''),
        isActive: data.is_active === true,
        channel: String(data.channel || 'Web'),
        aiTone: String(data.ai_tone || 'Professional'),
        customPrompt: String(data.custom_prompt || ''),
        executionsCount: Number(data.executions_count || 0),
        successRate: Number(data.success_rate ?? 100),
        savedHours: Number(data.saved_hours || 0),
        config: data.config || {},
        templateId: data.template_id ? String(data.template_id) : null,
        industryId: data.industry_id ? String(data.industry_id) : null,
        editVersion: Number(data.edit_version || 0),
        createdAt: String(data.created_at),
        updatedAt: String(data.updated_at || data.created_at),
      },
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update workflow');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid workflow ID');
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;
    const entCheck = await enforceEntitlement({
      organizationId: orgId,
      userId,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;
    let query = supabaseAdmin.from('workflows').delete().eq('id', id);
    if (isValidUuid(orgId)) {
      query = query.or(buildWorkflowScopeFilter(userId, orgId));
    } else {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query.select('id');
    if (error) throw error;
    if (!Array.isArray(data) || data.length === 0) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Workflow not found in selected workspace');
    }

    return NextResponse.json({ success: true, id });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to delete workflow');
  }
}
