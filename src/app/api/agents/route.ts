import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { AgentFleetService } from '@/lib/ai/agentFleetService';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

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

    if (
      evaluateProhibitedSexualContent(parsed.data.name).blocked ||
      evaluateProhibitedSexualContent(parsed.data.description).blocked ||
      evaluateProhibitedSexualContent(parsed.data.systemPrompt).blocked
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
