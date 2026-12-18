import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { AgentFleetService } from '@/lib/ai/agentFleetService';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const PersonalityConfigSchema = z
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
  .strict();

const CreateAgentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  role: z.enum(['receptionist', 'sales', 'support', 'appointment', 'order', 'followup', 'marketing', 'analyst']),
  description: z.string().trim().max(400).optional(),
  systemPrompt: z.string().trim().max(6000).optional(),
  permissions: z.array(z.string().trim().min(1).max(60)).max(24).optional(),
  knowledgeCategories: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  allowedHandoffRoles: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  maxExecutionSteps: z.number().int().min(1).max(6).optional(),
  requireHumanApproval: z.boolean().optional(),
  tone: z.enum(['friendly', 'professional', 'casual', 'concise', 'warm', 'consultative', 'urgent']).optional().nullable(),
  personalityConfig: PersonalityConfigSchema.optional(),
  supportedLanguages: z.array(z.string().trim().max(12)).max(20).optional(),
  isActive: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const fleet = await AgentFleetService.listWorkspaceFleet({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
    });

    return NextResponse.json({
      success: true,
      ...fleet,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load AI agent fleet');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = CreateAgentSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid agent configuration payload');
    }

    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      requiredFeature: 'ai_workforce',
      requireWriteAccess: true,
      resourceLimit: {
        resource: 'ai_agents',
        entityLabel: 'AI workforce agents',
        currentCount: async () => {
          if (!isSupabaseAdminConfigured || !isValidUuid(auth.session.organizationId)) return 0;
          const { count } = await supabaseAdmin
            .from('agents')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', auth.session.organizationId);
          return Number(count || 0);
        },
      },
    });
    if (!entCheck.allowed) return entCheck.response;

    if (
      evaluateProhibitedSexualContent(parsed.data.name).blocked ||
      evaluateProhibitedSexualContent(parsed.data.description).blocked ||
      evaluateProhibitedSexualContent(parsed.data.systemPrompt).blocked ||
      evaluateProhibitedSexualContent(parsed.data.personalityConfig?.preferredGreeting).blocked ||
      evaluateProhibitedSexualContent(parsed.data.personalityConfig?.closingStyle).blocked ||
      evaluateProhibitedSexualContent(parsed.data.personalityConfig?.brandVoiceNotes).blocked
    ) {
      return apiErrorResponse(
        400,
        'POLICY_VIOLATION',
        'Sexually explicit, pornographic, or NSFW agent instructions are prohibited under StarX Flow AI Acceptable Use Policy.',
      );
    }

    const agent = await AgentFleetService.createAgent({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      ...parsed.data,
    });

    return NextResponse.json({ success: true, agent }, { status: 201 });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to create specialist AI agent');
  }
}
