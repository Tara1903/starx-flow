import { NextRequest, NextResponse } from 'next/server';
import { normalizePlanId } from '@/lib/plans';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId, resolveValidOrganizationId } from '@/lib/crm/organizationHelper';
import {
  type PendingIndustryReviewProposal,
  resolveEffectiveIndustryIntelligence,
} from '@/lib/industries';
import { syncWorkspaceIndustryIntelligence } from '@/lib/industries/autoConfigService';
import { CustomIndustryService } from '@/lib/industries/customIndustryService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const SettingsProfileUpdateSchema = z
  .object({
    name: z.string().trim().min(1, 'Contact name is required').max(140).optional(),
    businessName: z.string().trim().min(1, 'Business name is required').max(160).optional(),
    businessType: z.string().trim().max(100).optional(),
    industryId: z.string().trim().max(100).optional().nullable(),
    customIndustryId: z.string().trim().max(100).optional().nullable(),
    autonomyMode: z.enum(['max', 'human']).optional(),
    leadEnrichment: z.boolean().optional(),
    selfTuning: z.boolean().optional(),
    googleReviewUrl: z
      .string()
      .trim()
      .max(500)
      .refine(
        (v) => {
          if (!v) return true;
          try {
            const u = new URL(v);
            return u.protocol === 'https:' || u.protocol === 'http:';
          } catch {
            return false;
          }
        },
        { message: 'googleReviewUrl must be a valid http or https URL' }
      )
      .optional(),
    allowedWidgetOrigins: z
      .array(
        z
          .string()
          .trim()
          .max(200)
          .transform((val, ctx) => {
            if (!val || /\s/.test(val) || val.includes('*')) {
              ctx.addIssue({ code: 'custom', message: 'Widget origins must be exact origins without wildcards or spaces.' });
              return z.NEVER;
            }
            try {
              const u = new URL(val);
              const isLocalHttp =
                process.env.NODE_ENV !== 'production' &&
                u.protocol === 'http:' &&
                (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
              if (
                (u.protocol !== 'https:' && !isLocalHttp) ||
                u.username ||
                u.password ||
                (u.pathname && u.pathname !== '/') ||
                u.search ||
                u.hash
              ) {
                ctx.addIssue({ code: 'custom', message: 'Widget origins must be bare https:// origins (e.g. https://example.com).' });
                return z.NEVER;
              }
              return u.origin;
            } catch {
              ctx.addIssue({ code: 'custom', message: 'Widget origins must be valid https:// origins.' });
              return z.NEVER;
            }
          })
      )
      .max(25)
      .optional(),
    widgetGreeting: z.string().trim().max(300).optional(),
    staleLeadDays: z.number().int().min(1).max(90).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const userId = auth.session.user.id;
    const rawOrg = auth.session.organizationId || userId;
    const orgId =
      isSupabaseAdminConfigured && isValidUuid(userId)
        ? await lookupExistingOrganizationId(userId, rawOrg)
        : null;

    // Enforce workspace entitlements whenever an organization exists or an explicit org ID was requested.
    // Brand-new personal accounts with zero organization memberships yet (rawOrg === userId, orgId === null)
    // must still be able to read their authenticated profile defaults instead of failing with 503.
    if (orgId || rawOrg !== userId) {
      const { enforceEntitlement } = await import('@/lib/entitlements/enforceEntitlement');
      const entCheck = await enforceEntitlement({
        organizationId: orgId || rawOrg,
        userId,
        category: 'api_requests_per_min',
        requireWriteAccess: false,
      });
      if (!entCheck.allowed) return entCheck.response;
    } else if (isSupabaseAdminConfigured) {
      const { checkNativeRateLimit, sha256Hex } = await import('@/lib/auth/nativeAuth');
      const rl = await checkNativeRateLimit('profile_personal_read', sha256Hex(`profile-get:${userId}`), 60, 60);
      if (!rl.allowed) {
        return apiErrorResponse(429, 'RATE_LIMITED', 'Too many profile requests. Please wait briefly.');
      }
    }

    const defaults = {
      name: '',
      businessName: '',
      businessType: 'Salon',
      autonomyMode: 'max' as 'max' | 'human',
      leadEnrichment: true,
      selfTuning: false,
      googleReviewUrl: '',
      allowedWidgetOrigins: [] as string[],
      widgetGreeting: '',
      staleLeadDays: 7,
      email: auth.session.user.email || '',
      organizationId: rawOrg,
      userId,
      role: auth.session.role,
      plan: null as string | null,
      trialEndsAt: null as string | null,
    };

    if (!isSupabaseAdminConfigured || !isValidUuid(userId)) {
      return NextResponse.json({ success: true, profile: defaults });
    }

    const effectiveOrgId = orgId || rawOrg;
    const [profRes, orgRes, subRes, receptionistRes] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('owner_name, business_name, business_type, email')
        .eq('id', userId)
        .maybeSingle(),
      orgId
        ? supabaseAdmin.from('organizations').select('id, name, settings, plan, created_at').eq('id', orgId).maybeSingle()
        : Promise.resolve({ data: null }),
      orgId
        ? supabaseAdmin
            .from('subscriptions')
            .select('plan_id, status, trial_ends_at, trial_end')
            .eq('organization_id', orgId)
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      orgId
        ? supabaseAdmin
            .from('business_receptionist_profiles')
            .select('stale_lead_days')
            .eq('organization_id', orgId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if ('error' in orgRes && orgRes.error) throw orgRes.error;
    const prof = profRes.data as any;
    const org = orgRes.data as any;
    const sub = subRes.data as any;
    const orgSettings = (org?.settings || {}) as Record<string, any>;
    const plan = normalizePlanId(sub?.plan_id || org?.plan);
    const createdAt = Date.parse(org?.created_at || '');
    const trialEndsAt =
      sub?.trial_ends_at ||
      sub?.trial_end ||
      (plan === 'trial' && Number.isFinite(createdAt)
        ? new Date(createdAt + 7 * 86_400_000).toISOString()
        : null);

    const resolvedType = prof?.business_type || 'General Business';
    const customIndustry =
      isSupabaseAdminConfigured && orgId
        ? await CustomIndustryService.findByIdOrName({
            organizationId: effectiveOrgId,
            customIndustryId: typeof orgSettings.customIndustryId === 'string' ? orgSettings.customIndustryId : null,
            businessType: resolvedType,
            fallbackUserId: userId,
          })
        : null;
    const intel = resolveEffectiveIndustryIntelligence({
      businessType: resolvedType,
      industryId: customIndustry ? `custom:${customIndustry.id}` : orgSettings.industryId || null,
      customIndustry,
    });

    return NextResponse.json({
      success: true,
      profile: {
        name: prof?.owner_name || '',
        businessName: prof?.business_name || org?.name || '',
        businessType: intel.industryLabel || resolvedType,
        industryId: intel.industryId,
        industryCategoryId: intel.categoryId,
        customIndustryId: customIndustry?.id ?? (typeof orgSettings.customIndustryId === 'string' ? orgSettings.customIndustryId : null),
        intelligenceTemplateId: intel.templateId,
        intelligenceTemplateVersion: intel.templateVersion,
        autonomyMode: orgSettings.autonomyMode === 'human' ? 'human' : 'max',
        leadEnrichment: orgSettings.leadEnrichment !== false,
        selfTuning: Boolean(orgSettings.selfTuning),
        googleReviewUrl: String(orgSettings.googleReviewUrl || ''),
        allowedWidgetOrigins: Array.isArray(orgSettings.allowedWidgetOrigins) ? orgSettings.allowedWidgetOrigins : [],
        widgetGreeting: String(orgSettings.widgetGreeting || ''),
        staleLeadDays: Math.min(
          90,
          Math.max(1, Number((receptionistRes as any)?.data?.stale_lead_days ?? orgSettings.staleLeadDays ?? 7) || 7)
        ),
        email: prof?.email || auth.session.user.email || '',
        organizationId: org?.id || rawOrg,
        userId,
        role: auth.session.role,
        plan,
        trialEndsAt,
      },
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load settings profile');
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const { enforceEntitlement } = await import('@/lib/entitlements/enforceEntitlement');
    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON request body');
    }

    const parsed = SettingsProfileUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid workspace profile fields');
    }

    const data = parsed.data;
    const userId = auth.session.user.id;
    const rawOrg = auth.session.organizationId || userId;

    if (isSupabaseAdminConfigured && isValidUuid(userId)) {
      const canEditBusinessIdentity = auth.session.role !== 'agent';
      const profileUpdate: Record<string, any> = {};
      if (data.name !== undefined) profileUpdate.owner_name = data.name;
      if (canEditBusinessIdentity && data.businessName !== undefined) profileUpdate.business_name = data.businessName;
      if (canEditBusinessIdentity && data.businessType !== undefined) profileUpdate.business_type = data.businessType;

      if (Object.keys(profileUpdate).length > 0) {
        const { error: profErr } = await supabaseAdmin
          .from('profiles')
          .update(profileUpdate)
          .eq('id', userId);
        if (profErr) {
          return apiErrorResponse(500, 'PROFILE_UPDATE_FAILED', 'Unable to persist workspace profile');
        }
      }

      if (auth.session.role !== 'agent') {
        const orgId = await resolveValidOrganizationId(userId, rawOrg);
        if (orgId) {
          const { data: orgRow } = await supabaseAdmin
            .from('organizations')
            .select('settings')
            .eq('id', orgId)
            .maybeSingle();

          const currentSettings = ((orgRow as any)?.settings || {}) as Record<string, any>;
          const nextSettings = {
            ...currentSettings,
            ...(data.industryId !== undefined ? { industryId: data.industryId } : {}),
            ...(data.customIndustryId !== undefined ? { customIndustryId: data.customIndustryId } : {}),
            ...(data.autonomyMode !== undefined ? { autonomyMode: data.autonomyMode } : {}),
            ...(data.leadEnrichment !== undefined ? { leadEnrichment: data.leadEnrichment } : {}),
            ...(data.selfTuning !== undefined ? { selfTuning: data.selfTuning } : {}),
            ...(data.googleReviewUrl !== undefined ? { googleReviewUrl: data.googleReviewUrl } : {}),
            ...(data.allowedWidgetOrigins !== undefined
              ? { allowedWidgetOrigins: data.allowedWidgetOrigins }
              : {}),
            ...(data.widgetGreeting !== undefined ? { widgetGreeting: data.widgetGreeting } : {}),
            ...(data.staleLeadDays !== undefined ? { staleLeadDays: data.staleLeadDays } : {}),
          };

          const { error: orgUpdateErr } = await supabaseAdmin
            .from('organizations')
            .update({
              ...(data.businessName !== undefined ? { name: data.businessName } : {}),
              settings: nextSettings,
              updated_at: new Date().toISOString(),
            })
            .eq('id', orgId);
          if (orgUpdateErr) {
            return apiErrorResponse(500, 'ORG_UPDATE_FAILED', 'Unable to persist workspace settings');
          }

          if (data.staleLeadDays !== undefined) {
            const { error: recErr } = await supabaseAdmin
              .from('business_receptionist_profiles')
              .update({
                stale_lead_days: data.staleLeadDays,
                updated_at: new Date().toISOString(),
              })
              .eq('organization_id', orgId);
            if (recErr) {
              return apiErrorResponse(500, 'RECEPTIONIST_UPDATE_FAILED', 'Unable to persist lead staleness setting');
            }
          }

          const { data: existingSub } = await supabaseAdmin
            .from('subscriptions')
            .select('id')
            .eq('organization_id', orgId)
            .limit(1)
            .maybeSingle();

          if (!existingSub?.id) {
            const trialStart = new Date();
            const trialEnd = new Date(trialStart.getTime() + 7 * 86_400_000);
            await supabaseAdmin.from('subscriptions').insert({
              user_id: userId,
              organization_id: orgId,
              billing_provider: 'none',
              plan_id: 'trial',
              billing_cycle: 'monthly',
              status: 'trialing',
              amount: 0,
              currency: 'USD',
              trial_started_at: trialStart.toISOString(),
              trial_ends_at: trialEnd.toISOString(),
              trial_end: trialEnd.toISOString(),
            });
          }
        }
      }
    }

    const effectiveBusinessType = data.businessType;
    let syncedIntelligence: {
      industryId: string;
      industryLabel: string;
      categoryId: string;
      templateId: string;
      templateVersion: string;
      pendingReview: PendingIndustryReviewProposal | null;
    } | null = null;

    if (data.businessType !== undefined || data.industryId !== undefined || data.customIndustryId !== undefined) {
      if (auth.session.role !== 'agent') {
        try {
          const syncRes = await syncWorkspaceIndustryIntelligence({
            organizationId: rawOrg,
            userId,
            businessName: data.businessName,
            businessType: effectiveBusinessType,
            industryId: data.industryId,
            customIndustryId: data.customIndustryId,
            staleLeadDays: data.staleLeadDays,
            requirePersistence: false,
          });
          syncedIntelligence = {
            industryId: syncRes.intelligence.industryId,
            industryLabel: syncRes.intelligence.industryLabel,
            categoryId: syncRes.intelligence.categoryId,
            templateId: syncRes.intelligence.templateId,
            templateVersion: syncRes.intelligence.templateVersion,
            pendingReview: syncRes.pendingReviewCreated,
          };
        } catch {
          // Non-blocking sync when profile table update already succeeded
        }
      }
    }

    return NextResponse.json({
      success: true,
      profile: {
        name: data.name,
        businessName: data.businessName,
        businessType: syncedIntelligence?.industryLabel || data.businessType,
        industryId: syncedIntelligence?.industryId || data.industryId || undefined,
        customIndustryId:
          syncedIntelligence?.industryId?.startsWith('custom:')
            ? syncedIntelligence.industryId.slice('custom:'.length)
            : (data.customIndustryId ?? null),
        intelligenceTemplateId: syncedIntelligence?.templateId,
        intelligenceTemplateVersion: syncedIntelligence?.templateVersion,
        autonomyMode: data.autonomyMode,
        leadEnrichment: data.leadEnrichment,
        selfTuning: data.selfTuning,
        googleReviewUrl: data.googleReviewUrl,
        allowedWidgetOrigins: data.allowedWidgetOrigins,
        widgetGreeting: data.widgetGreeting,
        staleLeadDays: data.staleLeadDays,
      },
      industrySync: syncedIntelligence,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to save workspace settings');
  }
}
