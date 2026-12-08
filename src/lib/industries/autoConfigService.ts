import { BusinessProfileService, type BusinessReceptionistProfile } from '../ai/businessProfileService';
import { CustomIndustryService } from './customIndustryService';
import { resolveCanonicalIndustry } from './search';
import { resolveEffectiveIndustryIntelligence } from './templates';
import type {
  EffectiveIndustryIntelligence,
  PendingIndustryReviewProposal,
  WorkspaceCustomIndustryRecord,
} from './types';

export interface IndustrySyncOutcome {
  profile: BusinessReceptionistProfile;
  intelligence: EffectiveIndustryIntelligence;
  initializedDefaults: boolean;
  pendingReviewCreated: PendingIndustryReviewProposal | null;
}

/**
 * Automatically resolves and configures Industry Intelligence when a workspace selects or changes
 * its industry/business type.
 *
 * - Newly created / unconfigured workspaces: automatically initializes industry-aware defaults
 *   (handoff guidance & template metadata) without creating fabricated services/prices.
 * - Existing customized workspaces: preserves all custom instructions, services, FAQs, and live
 *   agent prompts, and prepares a reviewable pending proposal when the template materially changes.
 */
export async function syncWorkspaceIndustryIntelligence(params: {
  organizationId: string;
  userId?: string;
  businessName?: string;
  businessType?: string | null;
  industryId?: string | null;
  customIndustryId?: string | null;
  staleLeadDays?: number;
  requirePersistence?: boolean;
}): Promise<IndustrySyncOutcome> {
  const existing = await BusinessProfileService.getProfile(params.organizationId, params.userId);

  const customIndustry: WorkspaceCustomIndustryRecord | null = await CustomIndustryService.findByIdOrName({
    organizationId: params.organizationId,
    customIndustryId: params.customIndustryId || existing.customIndustryId || null,
    businessType: params.businessType || params.industryId || null,
    fallbackUserId: params.userId,
  });

  const canonical =
    !customIndustry
      ? resolveCanonicalIndustry(params.industryId) || resolveCanonicalIndustry(params.businessType)
      : null;

  const effectiveBusinessType = customIndustry
    ? customIndustry.name
    : canonical
      ? canonical.label
      : params.businessType?.trim() || existing.businessType || 'General Business';

  const intelligence = resolveEffectiveIndustryIntelligence({
    businessType: effectiveBusinessType,
    industryId: customIndustry ? `custom:${customIndustry.id}` : canonical?.id || params.industryId,
    customIndustry,
  });

  const nowIso = new Date().toISOString();
  const hasExistingCustomInstructions = Boolean(
    existing.customInstructions?.trim() &&
      existing.customInstructions.trim() !==
        'Greet visitors warmly, rely strictly on Knowledge Base and CRM facts, and escalate when details are unavailable.'
  );
  const hasExistingLiveBusinessConfig = Boolean(
    existing.isConfigured &&
      (existing.services.length > 0 || existing.faqs.length > 0 || hasExistingCustomInstructions)
  );

  const previousTemplateId = existing.intelligenceTemplateId || existing.industryConfig?.templateId || null;
  const previousIndustryId = existing.industryId || existing.industryConfig?.industryId || null;
  const materiallyChanged =
    hasExistingLiveBusinessConfig &&
    Boolean(previousIndustryId || previousTemplateId) &&
    (previousTemplateId !== intelligence.templateId || previousIndustryId !== intelligence.industryId);

  let pendingReviewCreated: PendingIndustryReviewProposal | null = existing.industryConfig?.pendingReview || null;
  let initializedDefaults = false;

  const profileUpdates: Partial<BusinessReceptionistProfile> = {
    ...(params.businessName?.trim() ? { businessName: params.businessName.trim() } : {}),
    businessType: effectiveBusinessType,
    industryId: intelligence.industryId,
    industryCategoryId: intelligence.categoryId,
    customIndustryId: customIndustry?.id || null,
    intelligenceTemplateId: intelligence.templateId,
    intelligenceTemplateVersion: intelligence.templateVersion,
    ...(params.staleLeadDays !== undefined ? { staleLeadDays: params.staleLeadDays } : {}),
  };

  if (materiallyChanged) {
    // Preserve live instructions & handoffRules; stage update for staff review in Sandbox/Settings
    pendingReviewCreated = {
      previousIndustryId,
      previousIndustryLabel: existing.businessType || previousIndustryId,
      nextIndustryId: intelligence.industryId,
      nextIndustryLabel: intelligence.industryLabel,
      nextCategoryId: intelligence.categoryId,
      templateId: intelligence.templateId,
      templateVersion: intelligence.templateVersion,
      summary: `Switched industry to ${intelligence.industryLabel} (${intelligence.categoryLabel}). Industry context updated; review recommended handoff rules and knowledge fields before applying preset defaults over custom settings.`,
      recommendedHandoffRules: intelligence.defaultHandoffRules,
      recommendedKnowledgeFields: intelligence.recommendedKnowledgeFields.map((f) => f.label),
      proposedAt: nowIso,
    };

    profileUpdates.industryConfig = {
      ...(existing.industryConfig || {}),
      industryId: intelligence.industryId,
      categoryId: intelligence.categoryId,
      customIndustryId: customIndustry?.id || null,
      templateId: intelligence.templateId,
      templateVersion: intelligence.templateVersion,
      pendingReview: pendingReviewCreated,
    };
  } else {
    initializedDefaults = !existing.isConfigured || !previousTemplateId;
    pendingReviewCreated = null;

    // Only fill handoff rules if none are customized yet
    const isDefaultHandoff =
      !existing.handoffRules ||
      existing.handoffRules.includes('Escalate billing disputes, complaints, or unlisted service pricing') ||
      existing.handoffRules.includes('Transfer when customer is upset');
    if (isDefaultHandoff && !hasExistingCustomInstructions) {
      profileUpdates.handoffRules = intelligence.defaultHandoffRules;
    }

    profileUpdates.industryConfig = {
      ...(existing.industryConfig || {}),
      industryId: intelligence.industryId,
      categoryId: intelligence.categoryId,
      customIndustryId: customIndustry?.id || null,
      templateId: intelligence.templateId,
      templateVersion: intelligence.templateVersion,
      autoInitializedAt: existing.industryConfig?.autoInitializedAt || nowIso,
      pendingReview: null,
    };
  }

  const savedProfile = await BusinessProfileService.updateProfile(params.organizationId, profileUpdates, {
    requirePersistence: params.requirePersistence,
    userId: params.userId,
    preserveConfiguredFlag: existing.isConfigured,
  });

  return {
    profile: savedProfile,
    intelligence,
    initializedDefaults,
    pendingReviewCreated,
  };
}

export async function resolvePendingIndustryReview(params: {
  organizationId: string;
  userId?: string;
  action: 'apply_defaults' | 'dismiss';
  requirePersistence?: boolean;
}): Promise<BusinessReceptionistProfile> {
  const existing = await BusinessProfileService.getProfile(params.organizationId, params.userId);
  const pending = existing.industryConfig?.pendingReview;
  if (!pending) return existing;

  const updates: Partial<BusinessReceptionistProfile> = {
    industryConfig: {
      ...(existing.industryConfig || {}),
      lastReviewedAt: new Date().toISOString(),
      pendingReview: null,
    },
  };

  if (params.action === 'apply_defaults') {
    updates.handoffRules = pending.recommendedHandoffRules;
  }

  return BusinessProfileService.updateProfile(params.organizationId, updates, {
    requirePersistence: params.requirePersistence,
    userId: params.userId,
    preserveConfiguredFlag: existing.isConfigured,
  });
}
