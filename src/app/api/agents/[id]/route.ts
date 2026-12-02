import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { AgentFleetService } from '@/lib/ai/agentFleetService';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { queueAndroidAlert } from '@/lib/mobile/androidPushDelivery';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const UpdateAgentSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    role: z
      .enum(['receptionist', 'sales', 'support', 'appointment', 'order', 'followup', 'marketing', 'analyst'])
      .optional(),
    description: z.string().trim().max(400).optional(),
    isActive: z.boolean().optional(),
    systemPrompt: z.string().trim().max(6000).optional(),
    permissions: z.array(z.string().trim().min(1).max(60)).max(24).optional(),
    knowledgeCategories: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    allowedHandoffRoles: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    maxExecutionSteps: z.number().int().min(1).max(6).optional(),
    requireHumanApproval: z.boolean().optional(),
  })
  .strict();

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid agent ID');
    }

    const body = await req.json().catch(() => null);
    const parsed = UpdateAgentSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid agent update payload');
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

    const updated = await AgentFleetService.updateAgent({
      id,
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      updates: parsed.data,
    });

    if (!updated) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Agent not found in selected workspace');
    }

    if (parsed.data.isActive !== undefined && auth.session.organizationId) {
      await queueAndroidAlert({
        organizationId: auth.session.organizationId,
        entityId: id,
        eventId: `agent:${id}:${parsed.data.isActive ? 'on' : 'off'}:${Date.now()}`,
        eventType: 'agent_fleet_alert',
      }).catch(() => {});
    }

    return NextResponse.json({ success: true, agent: updated });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update AI agent');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) {
      return apiErrorResponse(400, 'INVALID_ID', 'Invalid agent ID');
    }

    const deleted = await AgentFleetService.deleteAgent({
      id,
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
    });

    if (!deleted) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Agent not found in selected workspace');
    }

    return NextResponse.json({ success: true, id });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to delete AI agent');
  }
}
