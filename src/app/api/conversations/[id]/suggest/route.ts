import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { InboxService } from '@/lib/inbox/inboxService';
import { generateSmartReplyOptions } from '@/lib/inbox/conversationIntelligence';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { enforceEntitlement, enforceStaffAiAdmission } from '@/lib/entitlements/enforceEntitlement';

const SuggestReplySchema = z
  .object({
    hint: z.string().max(400).optional(),
    role: z.enum(['receptionist', 'sales', 'support', 'appointment', 'order', 'followup']).optional().default('receptionist'),
  })
  .strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { id } = await params;
    const access = await InboxService.verifyConversationAccess(id, auth.session);
    if (!access.authorized) {
      return apiErrorResponse(access.status || 403, 'FORBIDDEN', access.error || 'Access denied');
    }

    let rawBody: unknown = {};
    try {
      const text = await req.text();
      if (text.trim()) rawBody = JSON.parse(text);
    } catch {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON payload');
    }

    const parsed = SuggestReplySchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid copilot request');
    }

    const entitlement = await enforceEntitlement({
      organizationId: auth.session.organizationId, userId: auth.session.user.id,
      category: 'ai_requests_per_min', requireWriteAccess: true, requireConfirmedRead: true,
    });
    if (!entitlement.allowed) return entitlement.response;

    const admissionFailure = await enforceStaffAiAdmission(auth.session.organizationId, auth.session.user.id);
    if (admissionFailure) return admissionFailure;
    const out = await generateSmartReplyOptions({
      conversationId: id,
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
      conversation: access.conversation,
      role: parsed.data.role,
      hint: parsed.data.hint,
    });

    return NextResponse.json({
      success: true,
      draft: out.draft,
      variants: out.variants,
      sources: out.sources,
      provider: out.provider,
      detectedLanguage: out.detectedLanguage,
      requiresHumanHandoff: out.requiresHumanHandoff,
      controlMode: out.controlMode,
      trace: out.trace,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to draft AI reply');
  }
}
