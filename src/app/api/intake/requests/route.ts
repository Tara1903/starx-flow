import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { HealthIntakeDisabledError, IntakeService } from '@/lib/intake/intakeService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const CreateRequestSchema = z.object({
  templateId: z.string().uuid(),
  appointmentId: z.string().uuid().optional().nullable(),
  leadId: z.string().uuid().optional().nullable(),
  customerName: z.string().trim().min(1).max(120),
  customerEmail: z.string().trim().email().optional().nullable(),
  customerPhone: z.string().trim().max(40).optional().nullable(),
  expiresInHours: z.number().int().min(1).max(720).optional().default(168),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const requests = await IntakeService.listRequests(auth.session.organizationId);
    return NextResponse.json({ success: true, requests });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to list intake requests');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = CreateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid intake request payload');
    }

    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      requiredFeature: 'digital_waivers',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    const created = await IntakeService.createRequest({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      ...parsed.data,
    });

    return NextResponse.json(
      {
        success: true,
        request: created.request,
        intakePath: created.intakePath,
        token: created.token,
      },
      { status: 201 }
    );
  } catch (err: any) {
    if (err instanceof HealthIntakeDisabledError) return apiErrorResponse(403, 'HEALTH_INTAKE_DISABLED', err.message);
    if (String(err?.message || '').includes('not found')) {
      return apiErrorResponse(404, 'NOT_FOUND', err.message);
    }
    return internalErrorResponse(err, 'Failed to issue intake link');
  }
}
