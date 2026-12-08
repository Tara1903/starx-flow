import type { BusinessReceptionistProfile } from '../ai/businessProfileService';
import { resolveEffectiveIndustryIntelligence } from './templates';
import type { KnowledgeCompletenessReport, WorkspaceCustomIndustryRecord } from './types';

export function computeKnowledgeCompleteness(params: {
  profile: BusinessReceptionistProfile;
  customIndustry?: WorkspaceCustomIndustryRecord | null;
  knowledgeDocsCount?: number;
  catalogProductsCount?: number;
}): KnowledgeCompletenessReport {
  const { profile, customIndustry, knowledgeDocsCount = 0, catalogProductsCount = 0 } = params;
  const intel = resolveEffectiveIndustryIntelligence({
    businessType: profile.businessType,
    industryId: profile.industryId,
    customIndustry,
  });

  const nameLower = (profile.businessName || '').trim().toLowerCase();
  const hasRealName =
    Boolean(nameLower) &&
    nameLower !== 'my business' &&
    nameLower !== 'your business workspace' &&
    nameLower !== 'workspace';

  const hasBusinessDetails = Boolean(
    hasRealName &&
      ((profile.description && !profile.description.endsWith('AI Receptionist & Customer Operations')) ||
        profile.location ||
        profile.contactEmail ||
        profile.contactPhone)
  );

  const servicesConfigured = profile.services.length > 0 || catalogProductsCount > 0;
  const pricingAvailable =
    profile.services.some((s) => Number(s.price ?? s.priceEur ?? 0) > 0) || catalogProductsCount > 0;
  const businessHoursConfigured = Boolean(profile.isConfigured && profile.openingHours);
  const policiesAvailable = Boolean(
    profile.isConfigured &&
      (profile.policies?.cancellation || profile.policies?.refunds || profile.policies?.booking_rules)
  );

  const missingRecommendations: string[] = [];
  if (!hasBusinessDetails) {
    missingRecommendations.push('Business overview, address/location, and contact details');
  }
  if (!servicesConfigured) {
    missingRecommendations.push(
      intel.recommendedKnowledgeFields[0]?.label || 'Core products, services, or packages'
    );
  }
  if (!pricingAvailable) {
    missingRecommendations.push('Verified prices, starting rates, or quotation rules');
  }
  if (!businessHoursConfigured) {
    missingRecommendations.push('Opening hours and booking availability windows');
  }
  if (!policiesAvailable) {
    missingRecommendations.push(
      intel.recommendedKnowledgeFields[2]?.label || 'Cancellation, deposit, and refund policies'
    );
  }
  if (knowledgeDocsCount === 0 && (profile.faqs?.length || 0) === 0) {
    missingRecommendations.push(
      ...intel.recommendedKnowledgeFields.slice(0, 2).map((f) => `${f.label} (Knowledge Base or FAQ)`)
    );
  }

  const dedupedMissing = Array.from(new Set(missingRecommendations));

  const checks = [
    true, // General industry knowledge is automatically loaded
    hasBusinessDetails,
    servicesConfigured,
    pricingAvailable,
    businessHoursConfigured,
    policiesAvailable,
  ];

  return {
    industryId: intel.industryId,
    industryLabel: intel.industryLabel,
    categoryLabel: intel.categoryLabel,
    templateId: intel.templateId,
    templateVersion: intel.templateVersion,
    isCustomIndustry: intel.isCustomIndustry,
    status: {
      generalIndustryKnowledgeAvailable: true,
      businessInfoProvided: hasBusinessDetails,
      servicesConfigured,
      pricingAvailable,
      businessHoursConfigured,
      policiesAvailable,
      knowledgeDocsCount,
      catalogProductsCount,
    },
    completedChecks: checks.filter(Boolean).length,
    totalChecks: checks.length,
    recommendedCategories: intel.recommendedKnowledgeFields,
    missingRecommendations: dedupedMissing,
    accuracyNotice:
      'Completeness indicates whether business details have been provided so far. It does not guarantee every AI response is accurate — always review and test replies in the AI Sandbox.',
  };
}
