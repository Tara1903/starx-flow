/**
 * StarX Flow — Universal Industry Registry & Automatic AI Industry Intelligence Types
 * Authoritative shared types consumed across Web, APIs, AI Pipeline, and Mobile codegen.
 */

export type IndustrySafetyDomain =
  | 'standard'
  | 'healthcare'
  | 'legal_financial'
  | 'food_safety'
  | 'automotive_safety'
  | 'education'
  | 'home_safety';

export interface IndustryCategoryDefinition {
  id: string;
  label: string;
  description: string;
  icon: string;
  defaultTemplateId: string;
  safetyDomain: IndustrySafetyDomain;
  order: number;
}

export interface IndustryDefinition {
  id: string;
  categoryId: string;
  label: string;
  alternativeNames: string[];
  aliases: string[];
  legacyIds: string[];
  icon: string;
  publicRoute?: string;
  templateId: string;
  templateVersion: string;
  recommendedKnowledgeCategories: string[];
  safetyBoundaries: string[];
  verifiedWorkflowRecommendations: string[];
  suggestedQuestions?: string[];
}

export interface RecommendedKnowledgeField {
  key: string;
  label: string;
  description: string;
  documentType: 'faq' | 'text' | 'url';
  examplePrompt: string;
  covered?: boolean;
}

export interface IndustryIntelligenceTemplate {
  id: string;
  version: string;
  title: string;
  parentCategoryId: string;
  overview: string;
  terminology: string[];
  typicalOfferings: string[];
  commonCustomerRequirements: string[];
  typicalQuestions: string[];
  responseStyle: string;
  qualificationQuestions: string[];
  interactionWorkflows: string[];
  appointmentOrOrderGuidance: string;
  crmFieldsRecommended: string[];
  recommendedKnowledgeFields: RecommendedKnowledgeField[];
  handoffConditions: string[];
  safetyBoundaries: string[];
  antiFabricationRules: string[];
  suggestedSandboxQuestions: string[];
  defaultHandoffRules: string;
}

export interface CustomIndustryIntelligenceProfile {
  overview: string;
  terminology: string[];
  typicalOfferings: string[];
  commonCustomerRequirements: string[];
  qualificationQuestions: string[];
  interactionWorkflows: string[];
  responseStyle: string;
  handoffConditions: string[];
  safetyBoundaries: string[];
  recommendedKnowledgeFields: RecommendedKnowledgeField[];
  suggestedSandboxQuestions: string[];
  source: 'ai_draft' | 'template_fallback' | 'manual';
  isGeneratedAssumptions: boolean;
  approved: boolean;
  distinctionNote: string;
}

export interface WorkspaceCustomIndustryRecord {
  id: string;
  organizationId: string;
  createdBy?: string | null;
  slug: string;
  name: string;
  parentCategoryId: string;
  description: string;
  mainProductsServices: string;
  typicalCustomerRequirements: string;
  intelligenceProfile: CustomIndustryIntelligenceProfile;
  templateId: string;
  templateVersion: string;
  isApproved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EffectiveIndustryIntelligence {
  selectionKind: 'preset' | 'custom' | 'legacy_fallback';
  industryId: string;
  industryLabel: string;
  categoryId: string;
  categoryLabel: string;
  templateId: string;
  templateVersion: string;
  isSpecializedTemplate: boolean;
  isCustomIndustry: boolean;
  customIndustryId?: string;
  customIndustryApproved?: boolean;
  isGeneratedAssumptions: boolean;
  overview: string;
  terminology: string[];
  typicalOfferings: string[];
  commonCustomerRequirements: string[];
  typicalQuestions: string[];
  responseStyle: string;
  qualificationQuestions: string[];
  interactionWorkflows: string[];
  appointmentOrOrderGuidance: string;
  crmFieldsRecommended: string[];
  recommendedKnowledgeFields: RecommendedKnowledgeField[];
  handoffConditions: string[];
  safetyBoundaries: string[];
  antiFabricationRules: string[];
  suggestedSandboxQuestions: string[];
  defaultHandoffRules: string;
  verifiedWorkflowRecommendations: string[];
  recommendedAutomationTemplateIds?: string[];
  publicRoute?: string;
}

export interface PendingIndustryReviewProposal {
  previousIndustryId?: string | null;
  previousIndustryLabel?: string | null;
  nextIndustryId: string;
  nextIndustryLabel: string;
  nextCategoryId: string;
  templateId: string;
  templateVersion: string;
  summary: string;
  recommendedHandoffRules: string;
  recommendedKnowledgeFields: string[];
  proposedAt: string;
}

export interface WorkspaceIndustryConfigState {
  industryId?: string | null;
  categoryId?: string | null;
  customIndustryId?: string | null;
  templateId?: string | null;
  templateVersion?: string | null;
  autoInitializedAt?: string | null;
  lastReviewedAt?: string | null;
  pendingReview?: PendingIndustryReviewProposal | null;
}

export interface IndustrySearchHit {
  industry: IndustryDefinition;
  category: IndustryCategoryDefinition;
  score: number;
  matchReason: 'exact' | 'prefix' | 'alias' | 'category' | 'fuzzy';
}

export interface KnowledgeCompletenessReport {
  industryId: string;
  industryLabel: string;
  categoryLabel: string;
  templateId: string;
  templateVersion: string;
  isCustomIndustry: boolean;
  status: {
    generalIndustryKnowledgeAvailable: boolean;
    businessInfoProvided: boolean;
    servicesConfigured: boolean;
    pricingAvailable: boolean;
    businessHoursConfigured: boolean;
    policiesAvailable: boolean;
    knowledgeDocsCount: number;
    catalogProductsCount: number;
  };
  completedChecks: number;
  totalChecks: number;
  recommendedCategories: RecommendedKnowledgeField[];
  missingRecommendations: string[];
  accuracyNotice: string;
}
