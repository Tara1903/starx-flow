import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { resolveEffectiveIndustryIntelligence } from '@/lib/industries';
import { CustomIndustryService } from '@/lib/industries/customIndustryService';
import { syncWorkspaceIndustryIntelligence } from '@/lib/industries/autoConfigService';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const UpdateCustomIndustrySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    parentCategoryId: z.string().trim().max(60).optional(),
    description: z.string().trim().max(500).optional(),
    mainProductsServices: z.string().trim().max(500).optional(),
    typicalCustomerRequirements: z.string().trim().max(500).optional(),
    isApproved: z.boolean().optional(),
    intelligenceProfile: z
      .object({
        overview: z.string().trim().max(600).optional(),
        terminology: z.array(z.string().trim().max(60)).max(12).optional(),
        typicalOfferings: z.array(z.string().trim().max(120)).max(12).optional(),
        qualificationQuestions: z.array(z.string().trim().max(240)).max(8).optional(),
        handoffConditions: z.array(z.string().trim().max(240)).max(8).optional(),
        safetyBoundaries: z.array(z.string().trim().max(300)).max(8).optional(),
        suggestedSandboxQuestions: z.array(z.string().trim().max(240)).max(8).optional(),
        approved: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const { id } = await context.params;
    const orgId = auth.session.organizationId || auth.session.user.id;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON request body');
    }

    const parsed = UpdateCustomIndustrySchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid custom business type update');
    }

    const unsafe = [
      parsed.data.name,
      parsed.data.description,
      parsed.data.mainProductsServices,
      parsed.data.typicalCustomerRequirements,
      parsed.data.intelligenceProfile?.overview,
    ].some((v) => evaluateProhibitedSexualContent(v).blocked);
    if (unsafe) {
      return apiErrorResponse(
        400,
        'POLICY_VIOLATION',
        'Prohibited content detected under StarX Flow AI Acceptable Use Policy.'
      );
    }

    let updated;
    try {
      updated = await CustomIndustryService.updateCustomIndustry({
        id,
        organizationId: orgId,
        userId: auth.session.user.id,
        updates: parsed.data,
      });
    } catch (err: any) {
      if (err?.message?.includes('already exists')) {
        return apiErrorResponse(409, 'DUPLICATE_CUSTOM_INDUSTRY', err.message);
      }
      throw err;
    }

    if (!updated) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Custom business type not found in this workspace');
    }

    const profile = await BusinessProfileService.getProfile(orgId, auth.session.user.id);
    if (profile.customIndustryId === updated.id || profile.industryId === `custom:${updated.id}`) {
      await syncWorkspaceIndustryIntelligence({
        organizationId: orgId,
        userId: auth.session.user.id,
        businessType: updated.name,
        industryId: `custom:${updated.id}`,
        customIndustryId: updated.id,
        requirePersistence: process.env.NODE_ENV === 'production',
      });
    }

    const intelligence = resolveEffectiveIndustryIntelligence({
      businessType: updated.name,
      industryId: `custom:${updated.id}`,
      customIndustry: updated,
    });

    return NextResponse.json({
      success: true,
      customIndustry: updated,
      intelligence,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update custom business type');
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const { id } = await context.params;
    const orgId = auth.session.organizationId || auth.session.user.id;
    const deleted = await CustomIndustryService.deleteCustomIndustry({
      id,
      organizationId: orgId,
      userId: auth.session.user.id,
    });

    if (!deleted) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Custom business type not found in this workspace');
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to delete custom business type');
  }
}
