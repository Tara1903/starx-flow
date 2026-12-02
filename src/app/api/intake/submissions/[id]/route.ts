import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { IntakeService } from '@/lib/intake/intakeService';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid submission ID');
    }

    const submission = await IntakeService.getDecryptedSubmission({
      organizationId: auth.session.organizationId,
      actorId: auth.session.user.id,
      submissionId: id,
    });

    if (!submission) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Intake submission not found in selected workspace');
    }

    return NextResponse.json({ success: true, submission }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to retrieve intake submission');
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
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid submission ID');
    }

    const erased = await IntakeService.eraseSubmission({
      organizationId: auth.session.organizationId,
      actorId: auth.session.user.id,
      submissionId: id,
    });

    if (!erased) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Intake submission not found');
    }

    return NextResponse.json({ success: true, erased: true });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to erase intake submission');
  }
}
