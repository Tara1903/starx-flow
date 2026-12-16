import type { BusinessReceptionistProfile } from '@/lib/ai/businessProfileService';
import { resolveEffectiveIndustryIntelligence } from '@/lib/industries/templates';

export interface OnboardingDraftRecommendation {
  industryLabel: string;
  readinessScorePct: number;
  missingOperationalFacts: Array<{
    key: 'business_hours' | 'services_pricing' | 'cancellation_policy' | 'knowledge_docs';
    label: string;
    requiredForProduction: boolean;
    draftTemplateNote: string;
  }>;
  neverFabricatedNotice: string;
}

/**
 * Intelligent Onboarding Engine: diagnoses missing verified business configuration
 * and generates reviewable non-fabricated draft prompts/checklists tailored to the industry.
 */
export class IntelligentOnboardingEngine {
  static evaluateReadiness(input: {
    profile: Pick<
      BusinessReceptionistProfile,
      'businessName' | 'businessType' | 'industryId' | 'openingHours' | 'services' | 'faqs'
    >;
    publishedDocumentCount: number;
  }): OnboardingDraftRecommendation {
    const industry = resolveEffectiveIndustryIntelligence({
      businessType: input.profile.businessType,
      industryId: input.profile.industryId,
      customIndustry: null,
    });

    const hasHours = Boolean(
      input.profile.openingHours && Object.keys(input.profile.openingHours).length > 0
    );
    const hasServices = Array.isArray(input.profile.services) && input.profile.services.length > 0;
    const hasFaqs = Array.isArray(input.profile.faqs) && input.profile.faqs.length > 0;
    const hasDocs = input.publishedDocumentCount > 0;

    const missing: OnboardingDraftRecommendation['missingOperationalFacts'] = [];
    if (!hasHours) {
      missing.push({
        key: 'business_hours',
        label: 'Verified operating hours',
        requiredForProduction: true,
        draftTemplateNote: `Enter exact weekly opening & closing times for your ${industry.industryLabel} workspace. StarX will never invent hours.`,
      });
    }
    if (!hasServices) {
      missing.push({
        key: 'services_pricing',
        label: 'Service catalog & verified pricing',
        requiredForProduction: true,
        draftTemplateNote: `Add core services/treatments and approved pricing so AI responses never guess fees.`,
      });
    }
    if (!hasFaqs && !hasDocs) {
      missing.push({
        key: 'cancellation_policy',
        label: 'Cancellation, refund & booking policy',
        requiredForProduction: false,
        draftTemplateNote: 'Publish your cancellation notice period and refund terms as an active knowledge source.',
      });
    }
    if (!hasDocs) {
      missing.push({
        key: 'knowledge_docs',
        label: 'Published workspace knowledge document',
        requiredForProduction: true,
        draftTemplateNote: 'Upload & publish at least one customer-facing FAQ or website extraction.',
      });
    }

    const completedChecks = 4 - missing.length;
    const readinessScorePct = Math.round((completedChecks / 4) * 100);

    return {
      industryLabel: industry.industryLabel,
      readinessScorePct,
      missingOperationalFacts: missing,
      neverFabricatedNotice:
        'Missing hours, pricing, policies, and external credentials are left blank for owner verification and never synthesized by AI.',
    };
  }
}
