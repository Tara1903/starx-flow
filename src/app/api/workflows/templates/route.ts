import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import { resolveEffectiveIndustryIntelligence } from '@/lib/industries/templates';
import {
  AUTOMATION_TEMPLATE_REGISTRY,
  interpolateTemplateValues,
  resolveTemplatesForIndustry,
} from '@/lib/workflows/industryTemplates';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const TemplateActionSchema = z
  .object({
    action: z.enum(['dry_run', 'install']),
    templateId: z.string().trim().min(2).max(80),
    variables: z.record(z.string(), z.string().max(240)).optional().default({}),
    customName: z.string().trim().min(2).max(120).optional(),
    customPrompt: z.string().trim().max(4000).optional(),
    channel: z.enum(['Web', 'Email', 'All', 'WhatsApp', 'Instagram', 'Messenger']).optional(),
    sampleMessage: z.string().trim().min(1).max(1000).optional(),
    simulateOutsideHours: z.boolean().optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const orgId = auth.session.organizationId || auth.session.user.id;
    const profile = await BusinessProfileService.getProfile(orgId, auth.session.user.id);
    const intel = resolveEffectiveIndustryIntelligence({
      businessType: profile.businessType,
      industryId: profile.industryId,
    });

    const templates = resolveTemplatesForIndustry({
      industryId: intel.industryId,
      categoryId: intel.categoryId,
    });

    return NextResponse.json({
      success: true,
      industry: {
        industryId: intel.industryId,
        industryLabel: intel.industryLabel,
        categoryId: intel.categoryId,
        categoryLabel: intel.categoryLabel,
      },
      templates,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load automation templates');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = TemplateActionSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid automation template request');
    }

    const template = AUTOMATION_TEMPLATE_REGISTRY.find((t) => t.id === parsed.data.templateId);
    if (!template) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Automation template not found');
    }

    const interpolated = interpolateTemplateValues(template, parsed.data.variables);
    const effectivePrompt = (parsed.data.customPrompt || interpolated.prompt).trim();
    if (
      evaluateProhibitedSexualContent(parsed.data.customName).blocked ||
      evaluateProhibitedSexualContent(effectivePrompt).blocked
    ) {
      return apiErrorResponse(
        400,
        'POLICY_VIOLATION',
        'Template customization contains prohibited wording under StarX Flow policy.'
      );
    }

    const orgId = auth.session.organizationId || auth.session.user.id;
    const userId = auth.session.user.id;
    const profile = await BusinessProfileService.getProfile(orgId, userId);

    if (parsed.data.action === 'dry_run') {
      const sampleMsg = (parsed.data.sampleMessage || 'Hi, how much does a consultation cost and when are you open?').trim();
      const lower = sampleMsg.toLowerCase();
      const hoursStatus = BusinessProfileService.isWithinBusinessHours(profile);
      const conditionResults = interpolated.steps
        .filter((s) => s.type === 'condition')
        .map((cond) => {
          let passed = true;
          let detail = 'Condition satisfied';
          if (cond.nodeType === 'keyword_match') {
            const kws = String(cond.properties?.keywords || '')
              .split(',')
              .map((k) => k.trim().toLowerCase())
              .filter(Boolean);
            const matched = kws.filter((k) => lower.includes(k));
            passed = matched.length > 0;
            detail = passed ? `Matched keywords: ${matched.join(', ')}` : 'No trigger keyword found in sample message';
          } else if (cond.nodeType === 'outside_hours') {
            passed = parsed.data.simulateOutsideHours ?? !hoursStatus.isOpen;
            detail = passed ? 'Outside configured business hours' : 'Currently within opening hours';
          } else if (cond.nodeType === 'sentiment_check') {
            const target = String(cond.properties?.sentiment || 'Negative');
            const neg = /\b(angry|refund|terrible|worst|complaint|urgent|broken)\b/i.test(lower);
            const pos = /\b(thank|thanks|great|awesome|love|wonderful|amazing)\b/i.test(lower);
            const label = neg ? 'Negative' : pos ? 'Positive' : 'Neutral';
            passed = label === target;
            detail = `Detected sentiment "${label}" vs expected "${target}"`;
          }
          return { nodeType: cond.nodeType, passed, detail };
        });

      const wouldTrigger = conditionResults.every((c) => c.passed);
      const simulatedActions = wouldTrigger
        ? interpolated.steps
            .filter((s) => s.type === 'action')
            .map((a) => ({
              nodeType: a.nodeType,
              summary:
                a.nodeType === 'send_message'
                  ? String(a.properties?.message || effectivePrompt)
                  : a.nodeType === 'create_task'
                    ? `Would create task: "${String(a.properties?.title || template.name)}"`
                    : a.nodeType === 'notify_team'
                      ? `Would notify staff (${String(a.properties?.priority || 'Normal')})`
                      : a.nodeType === 'update_lead'
                        ? `Would update CRM status -> ${String(a.properties?.status || 'qualified')}`
                        : a.nodeType,
            }))
        : [];

      return NextResponse.json({
        success: true,
        dryRun: {
          templateId: template.id,
          wouldTrigger,
          simulationOnly: true,
          noDatabaseWrites: true,
          conditionResults,
          simulatedActions,
          resolvedPrompt: effectivePrompt,
          availabilityNote: template.availabilityNote,
        },
      });
    }

    // Install as INACTIVE draft explicitly (`is_active: false`)
    if (!isSupabaseAdminConfigured || (!isValidUuid(orgId) && !isValidUuid(userId))) {
      return NextResponse.json(
        {
          success: true,
          installedInactive: true,
          workflow: {
            id: `draft-${Date.now()}`,
            userId,
            organizationId: orgId,
            name: parsed.data.customName || template.name,
            description: template.description,
            trigger: template.triggerLabel,
            action: template.actionLabel,
            isActive: false,
            channel: parsed.data.channel || template.channel,
            aiTone: template.defaultTone,
            customPrompt: effectivePrompt,
            executionsCount: 0,
            successRate: 100,
            savedHours: 0,
            config: {
              steps: interpolated.steps,
              requiresConsent: template.requiresConsent,
              variables: parsed.data.variables,
            },
            templateId: template.id,
            industryId: profile.industryId || null,
            editVersion: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        { status: 201 }
      );
    }

    const payload = {
      user_id: userId,
      organization_id: isValidUuid(orgId) ? orgId : null,
      name: (parsed.data.customName || template.name).trim(),
      description: template.description,
      trigger: template.triggerLabel,
      action: template.actionLabel,
      channel: parsed.data.channel || template.channel,
      ai_tone: template.defaultTone,
      custom_prompt: effectivePrompt,
      is_active: false,
      template_id: template.id,
      industry_id: profile.industryId || null,
      config: {
        steps: interpolated.steps,
        requiresConsent: template.requiresConsent,
        variables: parsed.data.variables,
      },
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin.from('workflows').insert(payload).select('*').single();
    if (error || !data) throw error || new Error('Failed to save template draft');

    return NextResponse.json(
      {
        success: true,
        installedInactive: true,
        workflow: {
          id: String(data.id),
          userId: String(data.user_id),
          organizationId: data.organization_id ? String(data.organization_id) : null,
          name: String(data.name),
          description: String(data.description || ''),
          trigger: String(data.trigger || ''),
          action: String(data.action || ''),
          isActive: false,
          channel: String(data.channel || 'Web'),
          aiTone: String(data.ai_tone || 'Professional'),
          customPrompt: String(data.custom_prompt || ''),
          executionsCount: 0,
          successRate: 100,
          savedHours: 0,
          config: data.config || {},
          templateId: data.template_id ? String(data.template_id) : null,
          industryId: data.industry_id ? String(data.industry_id) : null,
          editVersion: Number(data.edit_version || 0),
          createdAt: String(data.created_at),
          updatedAt: String(data.updated_at || data.created_at),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to process automation template action');
  }
}
