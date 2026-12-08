import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { resolveEffectiveIndustryIntelligence } from '@/lib/industries';
import { CustomIndustryService } from '@/lib/industries/customIndustryService';
import {
  resolvePendingIndustryReview,
  syncWorkspaceIndustryIntelligence,
} from '@/lib/industries/autoConfigService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const DayHoursSchema = z.object({
  open: z.string().trim().max(10).optional(),
  close: z.string().trim().max(10).optional(),
  closed: z.boolean(),
});

function isCalendarTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const ReceptionistSettingsUpdateSchema = z
  .object({
    businessName: z.string().trim().min(1).max(160).optional(),
    businessType: z.string().trim().max(100).optional(),
    industryId: z.string().trim().max(100).optional().nullable(),
    customIndustryId: z.string().trim().max(100).optional().nullable(),
    industryReviewAction: z.enum(['apply_defaults', 'dismiss']).optional(),
    description: z.string().trim().max(1000).optional(),
    timezone: z.string().trim().min(1).max(80).refine(isCalendarTimezone, 'Choose a valid time zone').optional(),
    location: z.string().trim().max(200).optional(),
    contactPhone: z.string().trim().max(60).optional(),
    contactEmail: z.string().trim().max(160).optional(),
    customInstructions: z.string().trim().max(4000).optional(),
    handoffRules: z.string().trim().max(1000).optional(),
    supportedLanguages: z.array(z.string().trim().max(12)).max(20).optional(),
    personalityConfig: z
      .object({
        tone: z.enum(['friendly', 'professional', 'casual', 'concise', 'warm', 'consultative', 'urgent']).optional(),
        responseLength: z.enum(['short', 'balanced', 'detailed']).optional(),
        emojiUsage: z.enum(['none', 'minimal', 'moderate']).optional(),
        greetingStyle: z.enum(['warm', 'direct', 'formal', 'custom']).optional(),
        preferredGreeting: z.string().trim().max(200).optional(),
        closingStyle: z.string().trim().max(160).optional(),
        terminologyLevel: z.enum(['plain', 'balanced', 'industry_specific']).optional(),
        brandVoiceNotes: z.string().trim().max(400).optional(),
        addressPreference: z.enum(['first_name', 'formal_title', 'neutral']).optional(),
        multilingualMode: z.enum(['auto_match', 'fixed', 'preferred_fallback']).optional(),
        defaultLanguage: z.string().trim().max(12).optional(),
        fallbackLanguage: z.string().trim().max(12).optional(),
        supportedLanguages: z.array(z.string().trim().max(12)).max(20).optional(),
      })
      .strict()
      .optional(),
    staleLeadDays: z.number().int().min(1).max(90).optional(),
    isActive: z.boolean().optional(),
    greeting: z.string().trim().max(500).optional(),
    services: z
      .array(
        z.object({
          id: z.string().trim().max(80).optional(),
          name: z.string().trim().min(1).max(140),
          description: z.string().trim().max(400).optional(),
          priceEur: z.number().min(0).max(1000000).optional(),
          price: z.number().min(0).max(1000000).optional(),
          currency: z.string().trim().max(8).optional(),
          durationMinutes: z.number().int().min(5).max(1440).default(30),
        })
      )
      .max(100)
      .optional(),
    openingHours: z
      .object({
        monday: DayHoursSchema,
        tuesday: DayHoursSchema,
        wednesday: DayHoursSchema,
        thursday: DayHoursSchema,
        friday: DayHoursSchema,
        saturday: DayHoursSchema,
        sunday: DayHoursSchema,
      })
      .partial()
      .optional(),
    faqs: z
      .array(
        z.object({
          question: z.string().trim().min(1).max(400),
          answer: z.string().trim().min(1).max(1500),
        })
      )
      .max(50)
      .optional(),
    policies: z
      .object({
        cancellation: z.string().trim().max(1000).optional(),
        refunds: z.string().trim().max(1000).optional(),
        booking_rules: z.string().trim().max(1000).optional(),
        payment: z.string().trim().max(1000).optional(),
      })
      .optional(),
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
    const hoursStatus = BusinessProfileService.isWithinBusinessHours(profile);
    const customIndustry = await CustomIndustryService.findByIdOrName({
      organizationId: orgId,
      customIndustryId: profile.customIndustryId || null,
      businessType: profile.businessType || null,
      fallbackUserId: auth.session.user.id,
    });
    const intelligence = resolveEffectiveIndustryIntelligence({
      businessType: profile.businessType,
      industryId: customIndustry ? `custom:${customIndustry.id}` : profile.industryId,
      customIndustry,
    });

    return NextResponse.json({
      profile,
      intelligence,
      pendingReview: profile.industryConfig?.pendingReview || null,
      status: {
        isOpen: hoursStatus.isOpen,
        currentDay: hoursStatus.currentDay,
        hoursToday: hoursStatus.hoursToday,
      },
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load receptionist settings');
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON request body');
    }

    const parsed = ReceptionistSettingsUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid receptionist profile configuration');
    }

    const unsafeText = [
      parsed.data.description,
      parsed.data.customInstructions,
      parsed.data.greeting,
      parsed.data.handoffRules,
      parsed.data.personalityConfig?.preferredGreeting,
      parsed.data.personalityConfig?.closingStyle,
      parsed.data.personalityConfig?.brandVoiceNotes,
    ].some((field) => evaluateProhibitedSexualContent(field).blocked);
    if (unsafeText) {
      return apiErrorResponse(
        400,
        'POLICY_VIOLATION',
        'Sexually explicit, pornographic, or NSFW instructions are prohibited under StarX Flow AI Acceptable Use Policy.',
      );
    }

    const orgId = auth.session.organizationId || auth.session.user.id;
    const { greeting, industryReviewAction, ...rest } = parsed.data;
    const existing = await BusinessProfileService.getProfile(orgId, auth.session.user.id);
    const updates: Record<string, any> = {
      ...rest,
      ...(rest.openingHours
        ? { openingHours: { ...existing.openingHours, ...rest.openingHours } }
        : {}),
      ...(rest.policies
        ? { policies: { ...existing.policies, ...rest.policies } }
        : {}),
      ...(greeting && !rest.description ? { description: greeting } : {}),
    };

    let updated = await BusinessProfileService.updateProfile(orgId, updates, {
      requirePersistence: process.env.NODE_ENV === 'production',
      userId: auth.session.user.id,
    });

    let intelligence = resolveEffectiveIndustryIntelligence({
      businessType: updated.businessType,
      industryId: updated.industryId,
    });

    if (
      rest.businessType !== undefined ||
      rest.industryId !== undefined ||
      rest.customIndustryId !== undefined
    ) {
      const syncOut = await syncWorkspaceIndustryIntelligence({
        organizationId: orgId,
        userId: auth.session.user.id,
        businessName: updated.businessName,
        businessType: updated.businessType,
        industryId: rest.industryId ?? updated.industryId,
        customIndustryId: rest.customIndustryId ?? updated.customIndustryId,
        requirePersistence: process.env.NODE_ENV === 'production',
      });
      updated = syncOut.profile;
      intelligence = syncOut.intelligence;
    }

    if (industryReviewAction) {
      updated = await resolvePendingIndustryReview({
        organizationId: orgId,
        userId: auth.session.user.id,
        action: industryReviewAction,
        requirePersistence: process.env.NODE_ENV === 'production',
      });
    }

    return NextResponse.json({
      success: true,
      profile: updated,
      intelligence,
      pendingReview: updated.industryConfig?.pendingReview || null,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update receptionist settings');
  }
}
