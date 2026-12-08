import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import {
  INDUSTRY_CATEGORIES,
  INDUSTRY_REGISTRY,
  INDUSTRY_REGISTRY_STATS,
  INDUSTRY_TEMPLATE_STATS,
  type WorkspaceCustomIndustryRecord,
  searchIndustries,
} from '@/lib/industries';
import { CustomIndustryService } from '@/lib/industries/customIndustryService';
import { internalErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q') || '';
    const categoryId = searchParams.get('categoryId') || undefined;
    const includeCustom = searchParams.get('includeCustom') === 'true';

    const hits = q.trim()
      ? searchIndustries(q, { categoryId, limit: 60 }).map((h) => ({
          id: h.industry.id,
          label: h.industry.label,
          categoryId: h.category.id,
          categoryLabel: h.category.label,
          score: h.score,
          matchReason: h.matchReason,
        }))
      : undefined;

    let customIndustries: WorkspaceCustomIndustryRecord[] | undefined = undefined;
    if (includeCustom) {
      const auth = await authenticateStaffRequest(req);
      if (auth.authenticated) {
        const orgId = auth.session.organizationId || auth.session.user.id;
        customIndustries = await CustomIndustryService.listForWorkspace(orgId, auth.session.user.id);
      }
    }

    return NextResponse.json({
      success: true,
      categories: INDUSTRY_CATEGORIES,
      industries: categoryId
        ? INDUSTRY_REGISTRY.filter((i) => i.categoryId === categoryId)
        : INDUSTRY_REGISTRY,
      ...(hits ? { hits } : {}),
      ...(customIndustries !== undefined ? { customIndustries } : {}),
      stats: {
        ...INDUSTRY_REGISTRY_STATS,
        ...INDUSTRY_TEMPLATE_STATS,
      },
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load industry registry');
  }
}
