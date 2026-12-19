import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { resolveEffectiveIndustryIntelligence } from '@/lib/industries';
import { CustomIndustryService } from '@/lib/industries/customIndustryService';
import {
  type IndustrySyncOutcome,
  syncWorkspaceIndustryIntelligence,
} from '@/lib/industries/autoConfigService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const CreateCustomIndustrySchema = z
  .object({
    name: z.string().trim().min(2, 'Business type name must be at least 2 characters').max(80),
    parentCategoryId: z.string().trim().max(60).optional(),
    description: z.string().trim().max(500).optional().default(''),
    mainProductsServices: z.string().trim().max(500).optional().default(''),
    typicalCustomerRequirements: z.string().trim().max(500).optional().default(''),
    generateAiDraft: z.boolean().optional().default(false),
    applyToWorkspace: z.boolean().optional().default(true),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const orgId = auth.session.organizationId || auth.session.user.id;
    const customIndustries = await CustomIndustryService.listForWorkspace(orgId, auth.session.user.id);

    return NextResponse.json({
      success: true,
      customIndustries,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load workspace custom industries');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const orgId = auth.session.organizationId || auth.session.user.id;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON request body');
    }

    const parsed = CreateCustomIndustrySchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid custom business type payload');
    }

    const {
      name,
      parentCategoryId,
      description,
      mainProductsServices,
      typicalCustomerRequirements,
      generateAiDraft,
      applyToWorkspace,
    } = parsed.data;

    const unsafe = [name, description, mainProductsServices, typicalCustomerRequirements].some(
      (v) => evaluateProhibitedSexualContent(v).blocked
    );
    if (unsafe) {
      return apiErrorResponse(
        400,
        'POLICY_VIOLATION',
        'Sexually explicit or prohibited content is not allowed under StarX Flow AI Acceptable Use Policy.'
      );
    }

    if (generateAiDraft) {
      const entCheck = await enforceEntitlement({
        organizationId: orgId,
        userId: auth.session.user.id,
        category: 'ai_requests_per_min',
        requireWriteAccess: true,
        requireConfirmedRead: true,
      });
      if (!entCheck.allowed) return entCheck.response;
    }

    const outcome = await CustomIndustryService.createCustomIndustry({
      organizationId: orgId,
      userId: auth.session.user.id,
      name,
      parentCategoryId,
      description,
      mainProductsServices,
      typicalCustomerRequirements,
      generateAiDraft,
    });

    if (outcome.duplicateError || !outcome.created) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_CUSTOM_INDUSTRY',
          error: outcome.duplicateError || 'Duplicate custom business type',
          existingCustom: outcome.existingCustom || null,
          similarPresets: outcome.similarPresets,
        },
        { status: 409 }
      );
    }

    let profileSync: IndustrySyncOutcome | null = null;
    if (applyToWorkspace && auth.session.role !== 'agent') {
      profileSync = await syncWorkspaceIndustryIntelligence({
        organizationId: orgId,
        userId: auth.session.user.id,
        businessType: outcome.created.name,
        industryId: `custom:${outcome.created.id}`,
        customIndustryId: outcome.created.id,
        requirePersistence: process.env.NODE_ENV === 'production',
      });
    }

    const intelligence =
      profileSync?.intelligence ||
      resolveEffectiveIndustryIntelligence({
        businessType: outcome.created.name,
        industryId: `custom:${outcome.created.id}`,
        customIndustry: outcome.created,
      });

    return NextResponse.json(
      {
        success: true,
        customIndustry: outcome.created,
        similarPresets: outcome.similarPresets,
        aiDraftGenerated: outcome.aiDraftGenerated,
        intelligence,
        pendingReview: profileSync?.pendingReviewCreated || null,
      },
      { status: 201 }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to create custom business type');
  }
}
