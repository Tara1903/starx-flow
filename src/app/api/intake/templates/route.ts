import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { IntakeService } from '@/lib/intake/intakeService';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const FieldSchema = z.object({
  key: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(160),
  type: z.enum(['text', 'textarea', 'boolean', 'select', 'date']),
  required: z.boolean().optional(),
  sensitiveHealth: z.boolean().optional(),
  options: z.array(z.string().trim().max(80)).max(20).optional(),
});

const CreateTemplateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(80).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  category: z.enum(['waiver', 'health_intake', 'consent']).default('waiver'),
  requiresSignature: z.boolean().optional().default(true),
  containsHealthData: z.boolean().optional().default(false),
  retentionDays: z.number().int().min(1).max(3650).optional().default(365),
  fields: z.array(FieldSchema).min(1).max(30),
  consentText: z.string().trim().min(10).max(2000),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const templates = await IntakeService.listTemplates(auth.session.organizationId);
    return NextResponse.json({ success: true, templates });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to list intake templates');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = CreateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid intake template payload');
    }

    const requiredFeature =
      parsed.data.category === 'health_intake' || parsed.data.containsHealthData
        ? 'health_intake_forms'
        : 'digital_waivers';
    const limitResource =
      requiredFeature === 'health_intake_forms' ? 'intake_form_templates' : 'digital_waiver_templates';
    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      requiredFeature,
      requireWriteAccess: true,
      resourceLimit: {
        resource: limitResource,
        entityLabel: requiredFeature === 'health_intake_forms' ? 'health intake templates' : 'digital waiver templates',
        currentCount: async () => {
          if (!isSupabaseAdminConfigured || !isValidUuid(auth.session.organizationId)) return 0;
          const { count } = await supabaseAdmin
            .from('intake_templates')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', auth.session.organizationId);
          return Number(count || 0);
        },
      },
    });
    if (!entCheck.allowed) return entCheck.response;

    const template = await IntakeService.createTemplateVersion({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      ...parsed.data,
    });

    return NextResponse.json({ success: true, template }, { status: 201 });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to create intake template');
  }
}
