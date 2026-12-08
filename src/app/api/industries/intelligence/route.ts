import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import {
  computeKnowledgeCompleteness,
  resolveEffectiveIndustryIntelligence,
} from '@/lib/industries';
import { CustomIndustryService } from '@/lib/industries/customIndustryService';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { MetaCatalogService } from '@/lib/meta/catalogService';
import { internalErrorResponse, apiErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;

    const [profile, customIndustries, catalogRes] = await Promise.all([
      BusinessProfileService.getProfile(orgId, userId),
      CustomIndustryService.listForWorkspace(orgId, userId),
      MetaCatalogService.searchProducts({ organizationId: orgId, query: '', limit: 1 }).catch(() => ({
        hasSelectedCatalog: false,
        products: [],
      })),
    ]);

    let knowledgeDocsCount = 0;
    let knowledgeDocs: Array<{ title?: string | null; document_type?: string | null }> = [];
    let openKnowledgeGapsCount = 0;
    if (isSupabaseAdminConfigured && (isValidUuid(orgId) || isValidUuid(userId))) {
      try {
        const scope =
          isValidUuid(orgId) && isValidUuid(userId) && orgId !== userId
            ? `organization_id.eq.${orgId},user_id.eq.${userId}`
            : `organization_id.eq.${orgId},user_id.eq.${orgId}`;
        const [{ data: docsRows, count }, { count: gapCount }] = await Promise.all([
          supabaseAdmin
            .from('knowledge_documents')
            .select('title, document_type', { count: 'exact' })
            .or(scope)
            .limit(40),
          supabaseAdmin
            .from('workspace_knowledge_gaps')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', orgId)
            .eq('status', 'open'),
        ]);
        knowledgeDocs = Array.isArray(docsRows) ? docsRows : [];
        knowledgeDocsCount = Number(count ?? knowledgeDocs.length);
        openKnowledgeGapsCount = Number(gapCount || 0);
      } catch {
        knowledgeDocsCount = 0;
      }
    }

    const customMatch =
      customIndustries.find(
        (c) =>
          c.id === profile.customIndustryId ||
          `custom:${c.id}` === profile.industryId ||
          c.name.toLowerCase() === (profile.businessType || '').toLowerCase()
      ) || null;

    const intelligence = resolveEffectiveIndustryIntelligence({
      businessType: profile.businessType,
      industryId: profile.industryId,
      customIndustry: customMatch,
    });

    const completeness = computeKnowledgeCompleteness({
      profile,
      customIndustry: customMatch,
      knowledgeDocsCount,
      knowledgeDocs,
      catalogProductsCount: catalogRes.products?.length || 0,
      openKnowledgeGapsCount,
    });

    return NextResponse.json({
      success: true,
      profile: {
        organizationId: profile.organizationId,
        businessName: profile.businessName,
        businessType: profile.businessType,
        industryId: profile.industryId || intelligence.industryId,
        industryCategoryId: profile.industryCategoryId || intelligence.categoryId,
        customIndustryId: profile.customIndustryId || customMatch?.id || null,
        intelligenceTemplateId: profile.intelligenceTemplateId || intelligence.templateId,
        intelligenceTemplateVersion: profile.intelligenceTemplateVersion || intelligence.templateVersion,
        isConfigured: Boolean(profile.isConfigured),
        servicesCount: profile.services.length,
        faqsCount: profile.faqs.length,
      },
      intelligence,
      completeness,
      customIndustries,
      pendingReview: profile.industryConfig?.pendingReview || null,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to resolve industry intelligence');
  }
}
