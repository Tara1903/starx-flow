import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { KnowledgeGapService } from '@/lib/ai/knowledgeGapService';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const PatchGapSchema = z
  .object({
    gapId: z.string().trim().min(1).max(120),
    action: z.enum(['resolve_with_kb', 'resolve_manual', 'dismiss', 'reopen']),
    kbTitle: z.string().trim().max(160).optional(),
    kbDocumentType: z.enum(['faq', 'text']).optional().default('faq'),
    kbContent: z.string().trim().max(12000).optional(),
    resolutionNote: z.string().trim().max(500).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get('status') || 'open';
    const status =
      statusParam === 'resolved' || statusParam === 'dismissed' || statusParam === 'all'
        ? statusParam
        : 'open';

    const gaps = await KnowledgeGapService.listGaps({
      organizationId: auth.session.organizationId || auth.session.user.id,
      status,
    });

    return NextResponse.json({
      success: true,
      gaps,
      openCount: gaps.filter((g) => g.status === 'open').length,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load detected knowledge gaps');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = PatchGapSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid knowledge gap resolution payload');
    }

    const { gapId, action, kbTitle, kbDocumentType, kbContent, resolutionNote } = parsed.data;
    if (action === 'resolve_with_kb') {
      if (!kbContent || kbContent.trim().length < 10) {
        return apiErrorResponse(
          422,
          'VALIDATION_ERROR',
          'Provide at least 10 characters of knowledge content to resolve this gap into the Knowledge Base.'
        );
      }
      if (
        evaluateProhibitedSexualContent(kbTitle).blocked ||
        evaluateProhibitedSexualContent(kbContent).blocked
      ) {
        return apiErrorResponse(
          400,
          'POLICY_VIOLATION',
          'Knowledge content violates StarX Flow AI Acceptable Use Policy.'
        );
      }
      const entCheck = await enforceEntitlement({
        organizationId: auth.session.organizationId,
        userId: auth.session.user.id,
        category: 'file_uploads_per_min',
        requireWriteAccess: true,
      });
      if (!entCheck.allowed) return entCheck.response;
    }

    const result = await KnowledgeGapService.resolveGap({
      organizationId: auth.session.organizationId || auth.session.user.id,
      userId: auth.session.user.id,
      gapId,
      action,
      kbTitle,
      kbDocumentType,
      kbContent,
      resolutionNote,
    });

    if (!result.gap) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Knowledge gap not found in selected workspace');
    }

    return NextResponse.json({
      success: true,
      gap: result.gap,
      documentId: result.documentId ?? null,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update knowledge gap');
  }
}
