import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { SmartChecklistService } from '@/lib/onboarding/smartChecklistService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const PatchChecklistSchema = z
  .object({
    action: z.enum(['skip_step', 'unskip_step', 'dismiss_checklist', 'reopen_checklist']),
    stepId: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const checklist = await SmartChecklistService.computeChecklist({
      organizationId: auth.session.organizationId || auth.session.user.id,
      userId: auth.session.user.id,
    });

    return NextResponse.json({ success: true, checklist });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to compute setup checklist');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = PatchChecklistSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid setup checklist action');
    }

    const organizationId = auth.session.organizationId || auth.session.user.id;
    await SmartChecklistService.updateWorkspaceSetupState({
      organizationId,
      userId: auth.session.user.id,
      action: parsed.data.action,
      stepId: parsed.data.stepId,
    });

    const checklist = await SmartChecklistService.computeChecklist({
      organizationId,
      userId: auth.session.user.id,
    });

    return NextResponse.json({ success: true, checklist });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update setup checklist');
  }
}
