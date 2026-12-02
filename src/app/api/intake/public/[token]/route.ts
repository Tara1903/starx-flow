import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { HealthIntakeDisabledError, IntakeService } from '@/lib/intake/intakeService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const SubmitPublicIntakeSchema = z.object({
  responses: z.record(z.string(), z.union([z.string().max(4000), z.boolean()])),
  consentAcknowledged: z.literal(true, {
    error: 'Consent acknowledgment is required before submitting',
  }),
  signatureValue: z.string().trim().min(2, 'Signature attestation is required').max(4000),
  signatureType: z.enum(['typed_attestation', 'drawn_svg']).optional().default('typed_attestation'),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const item = await IntakeService.getPublicRequestByToken(token);
    if (!item) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Intake form link is invalid or unavailable.');
    }

    return NextResponse.json({
      success: true,
      intake: item,
      privacyNotice: item.template.containsHealthData
        ? 'Special-category health responses are encrypted at rest and restricted to authorized staff only. Use synthetic details when testing.'
        : 'Responses are encrypted at rest and bound to your appointment record.',
    }, { headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } });
  } catch (err) {
    if (err instanceof HealthIntakeDisabledError) return apiErrorResponse(403, 'HEALTH_INTAKE_DISABLED', err.message);
    return internalErrorResponse(err, 'Failed to load intake form');
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const body = await req.json().catch(() => null);
    const parsed = SubmitPublicIntakeSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid intake submission');
    }

    const result = await IntakeService.submitPublicIntake({
      rawToken: token,
      ...parsed.data,
    });

    return NextResponse.json({
      success: true,
      submissionId: result.submissionId,
      signedAt: result.signedAt,
    }, { headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } });
  } catch (err: any) {
    if (err instanceof HealthIntakeDisabledError) return apiErrorResponse(403, 'HEALTH_INTAKE_DISABLED', err.message);
    const msg = String(err?.message || '');
    if (msg.includes('already been submitted') || msg.includes('expired') || msg.includes('not found')) {
      return apiErrorResponse(400, 'INTAKE_UNAVAILABLE', msg);
    }
    if (msg.includes('Required field missing') || msg.includes('unknown field') || msg.includes('Signature') || msg.includes('Consent')) {
      return apiErrorResponse(422, 'VALIDATION_ERROR', msg);
    }
    return internalErrorResponse(err, 'Failed to submit intake form');
  }
}
