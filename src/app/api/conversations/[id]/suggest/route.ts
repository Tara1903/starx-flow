import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { InboxService } from '@/lib/inbox/inboxService';
import { AIProvider } from '@/lib/ai/provider';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const SuggestReplySchema = z
  .object({
    hint: z.string().max(400).optional(),
    role: z.enum(['receptionist', 'sales', 'support', 'appointment', 'order', 'followup']).optional().default('receptionist'),
  })
  .strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { id } = await params;
    const access = await InboxService.verifyConversationAccess(id, auth.session);
    if (!access.authorized) {
      return apiErrorResponse(access.status || 403, 'FORBIDDEN', access.error || 'Access denied');
    }

    let rawBody: unknown = {};
    try {
      const text = await req.text();
      if (text.trim()) rawBody = JSON.parse(text);
    } catch {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON payload');
    }

    const parsed = SuggestReplySchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid copilot request');
    }

    const convo = access.conversation;
    const messages = await InboxService.fetchMessages(id, 14, false);
    const history = messages.slice(0, -1).map((m: any) => ({
      role: (m.role === 'user' ? 'user' : 'ai') as 'user' | 'ai',
      text: String(m.content || ''),
    }));
    const lastCustomer = [...messages].reverse().find((m: any) => m.role === 'user');
    const queryText = parsed.data.hint?.trim()
      ? parsed.data.hint.trim()
      : String(lastCustomer?.content || convo.last_message || 'Draft a concise, helpful response for this customer.');

    const aiRes = await AIProvider.executeAgent({
      userId: auth.session.user.id,
      organizationId: convo.organization_id || auth.session.organizationId,
      conversationId: id,
      leadId: convo.lead_id || undefined,
      role: parsed.data.role,
      channel: (convo.channel || 'Web') as any,
      customerMessage: queryText,
      customerName: convo.customer_name || 'Customer',
      customerPhone: convo.customer_phone || undefined,
      customerEmail: convo.customer_email || undefined,
      conversationHistory: history,
      customInstructions:
        'You are the Inbox Operator Copilot. Produce a direct, empathetic, verified reply ready to send to the customer with no meta commentary.',
      enableTools: false,
      actorType: 'staff',
      includeTrace: true,
    });

    return NextResponse.json({
      success: true,
      draft: aiRes.replyText,
      sources: aiRes.sources || [],
      provider: aiRes.provider,
      requiresHumanHandoff: aiRes.requiresHumanHandoff,
      trace: aiRes.trace ?? null,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to draft AI reply');
  }
}
