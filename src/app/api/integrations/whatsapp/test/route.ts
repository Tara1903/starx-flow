import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { resolveValidOrganizationId, isValidUuid } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, zodValidationError } from '@/lib/security/apiError';
import {
  WhatsAppCloudProvider,
  WhatsAppApiError,
  normalizeWhatsAppE164,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import { InboxService } from '@/lib/inbox/inboxService';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

const WhatsAppTestSendSchema = z
  .object({
    to: z.string().trim().min(6).max(30).optional(),
    mode: z.enum(['template', 'text']).default('template'),
    templateName: z.string().trim().min(1).max(120).default('hello_world'),
    templateLanguage: z.string().trim().min(2).max(20).default('en_US'),
    text: z.string().trim().max(2000).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => ({}));
    const parsed = WhatsAppTestSendSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid WhatsApp test payload');
    }

    const envCreds = WhatsAppCloudProvider.getEnvCredentials();
    const targetRaw = parsed.data.to || envCreds.testRecipient;
    if (!targetRaw) {
      return apiErrorResponse(
        422,
        'MISSING_RECIPIENT',
        'Provide a destination WhatsApp phone number (E.164) or set WHATSAPP_TEST_RECIPIENT on the server.'
      );
    }

    const userId = auth.session.user.id;
    const orgId =
      (await resolveValidOrganizationId(userId, auth.session.organizationId)) ||
      auth.session.organizationId ||
      userId;

    const e164Phone = normalizeWhatsAppE164(targetRaw);
    const result =
      parsed.data.mode === 'text' && parsed.data.text
        ? await WhatsAppCloudProvider.sendTextMessage({
            organizationId: isValidUuid(orgId) ? orgId : null,
            userId: isValidUuid(userId) ? userId : null,
            to: e164Phone,
            text: parsed.data.text,
            requireProvider: true,
          })
        : await WhatsAppCloudProvider.sendTemplateMessage({
            organizationId: isValidUuid(orgId) ? orgId : null,
            userId: isValidUuid(userId) ? userId : null,
            to: e164Phone,
            templateName: parsed.data.templateName,
            languageCode: parsed.data.templateLanguage,
            requireProvider: true,
          });

    // Record test outbound message in unified inbox if a conversation thread exists for this recipient
    if (isSupabaseAdminConfigured && isValidUuid(userId) && e164Phone) {
      const { data: convo } = await supabaseAdmin
        .from('conversations')
        .select('id')
        .eq('user_id', userId)
        .eq('channel', 'WhatsApp')
        .eq('customer_phone', e164Phone)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (convo?.id) {
        const summaryText =
          parsed.data.mode === 'template'
            ? `[Template: ${parsed.data.templateName}]`
            : parsed.data.text || '[Test message]';
        await supabaseAdmin.from('messages').insert({
          conversation_id: convo.id,
          direction: 'outbound',
          role: 'human',
          content: summaryText,
          status: 'sent',
          external_message_id: result.messageId,
          status_updated_at: new Date().toISOString(),
        }).then(async (r) => {
          if (r.error) {
            await supabaseAdmin.from('messages').insert({
              conversation_id: convo.id,
              direction: 'outbound',
              role: 'human',
              content: summaryText,
              status: 'sent',
            });
          }
        });
      }
    }

    return NextResponse.json({
      success: true,
      messageId: result.messageId,
      waId: result.waId || null,
      recipient: e164Phone,
      mode: parsed.data.mode,
    });
  } catch (err: any) {
    if (err instanceof WhatsAppApiError) {
      return NextResponse.json(
        {
          success: false,
          error: err.message,
          errorCode: err.code ?? null,
          isAuthExpired: err.isAuthExpired,
          isWindowExpired: err.isWindowExpired,
          isRecipientNotAllowed: err.isRecipientNotAllowed,
        },
        { status: err.status >= 400 && err.status < 500 ? err.status : 502 }
      );
    }
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to dispatch test WhatsApp message' },
      { status: 500 }
    );
  }
}
