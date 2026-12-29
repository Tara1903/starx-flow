import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const headers = { 'Cache-Control': 'private, no-store' };

const ALLOWED_STEP_ID = z.enum(['welcome', 'account', 'whatsapp', 'instagram', 'ai', 'test', 'launch']);

function withinJsonSizeLimit(val: unknown, maxBytes = 16_384): boolean {
  try {
    return Buffer.byteLength(JSON.stringify(val ?? null), 'utf8') <= maxBytes;
  } catch {
    return false;
  }
}

const BoundedJson = z.unknown().refine((v) => withinJsonSizeLimit(v, 16_384), {
  message: 'JSON payload exceeds 16 KB limit.',
});

const PatchOnboardingSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('complete_step'),
    stepId: ALLOWED_STEP_ID,
    completedSteps: z.array(ALLOWED_STEP_ID).max(32),
  }),
  z.object({
    action: z.literal('skip_step'),
    stepId: ALLOWED_STEP_ID,
    skippedSteps: z.array(ALLOWED_STEP_ID).max(32),
  }),
  z.object({
    action: z.literal('set_current_step'),
    stepId: ALLOWED_STEP_ID,
  }),
  z.object({
    action: z.literal('save_ai_config'),
    aiConfig: z.object({
      businessName: z.string().max(160),
      tone: z.enum(['Friendly', 'Professional', 'Casual', 'Urgent']),
      faqs: z
        .array(BoundedJson)
        .max(100)
        .refine((arr) => withinJsonSizeLimit(arr, 32_768), {
          message: 'FAQs payload exceeds 32 KB total limit.',
        }),
      responseStyle: z.string().max(80),
      businessHours: BoundedJson,
      handoffRules: z.string().max(2000),
    }),
  }),
  z.object({
    action: z.literal('mark_test_sent'),
    channel: z.enum(['whatsapp', 'instagram', 'sms']),
  }),
  z.object({
    action: z.literal('complete_onboarding'),
  }),
]);

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { ignoreWorkspaceSelection: true });
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Onboarding storage is unavailable.');
    }

    const { data, error } = await supabaseAdmin
      .from('onboarding_progress')
      .select('*')
      .eq('user_id', auth.session.user.id)
      .maybeSingle();

    if (error) throw error;

    return NextResponse.json({ success: true, progress: data ?? null }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load onboarding progress');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { ignoreWorkspaceSelection: true });
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = PatchOnboardingSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid onboarding update payload');
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId || userId;
    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'DATABASE_UNAVAILABLE', 'Onboarding storage is unavailable.');
    }

    const entCheck = await enforceEntitlement({
      organizationId: orgId,
      userId,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    const now = new Date().toISOString();
    const payload = parsed.data;

    if (payload.action === 'complete_step') {
      const uniqueSteps = Array.from(new Set(payload.completedSteps));
      const { error } = await supabaseAdmin
        .from('onboarding_progress')
        .upsert(
          {
            user_id: userId,
            completed_steps: uniqueSteps,
            current_step: payload.stepId,
            last_active_step: payload.stepId,
            last_active_at: now,
          },
          { onConflict: 'user_id', defaultToNull: false }
        );
      if (error) throw error;
    } else if (payload.action === 'skip_step') {
      const uniqueSkipped = Array.from(new Set(payload.skippedSteps));
      const { error } = await supabaseAdmin
        .from('onboarding_progress')
        .upsert(
          {
            user_id: userId,
            skipped_steps: uniqueSkipped,
            current_step: payload.stepId,
            last_active_step: payload.stepId,
            last_active_at: now,
          },
          { onConflict: 'user_id', defaultToNull: false }
        );
      if (error) throw error;
    } else if (payload.action === 'set_current_step') {
      const { error } = await supabaseAdmin
        .from('onboarding_progress')
        .upsert(
          {
            user_id: userId,
            current_step: payload.stepId,
            last_active_step: payload.stepId,
            last_active_at: now,
          },
          { onConflict: 'user_id', defaultToNull: false }
        );
      if (error) throw error;
    } else if (payload.action === 'save_ai_config') {
      const { aiConfig } = payload;
      const { error } = await supabaseAdmin
        .from('onboarding_progress')
        .upsert(
          {
            user_id: userId,
            ai_business_name: aiConfig.businessName,
            ai_tone: aiConfig.tone,
            ai_faqs: aiConfig.faqs,
            ai_response_style: aiConfig.responseStyle,
            ai_business_hours: aiConfig.businessHours,
            ai_handoff_rules: aiConfig.handoffRules,
            last_active_at: now,
          },
          { onConflict: 'user_id', defaultToNull: false }
        );
      if (error) throw error;
    } else if (payload.action === 'mark_test_sent') {
      const field =
        payload.channel === 'whatsapp'
          ? 'test_whatsapp_sent'
          : payload.channel === 'instagram'
            ? 'test_instagram_sent'
            : 'test_sms_sent';
      const { error } = await supabaseAdmin
        .from('onboarding_progress')
        .upsert(
          {
            user_id: userId,
            [field]: true,
            last_active_at: now,
          },
          { onConflict: 'user_id', defaultToNull: false }
        );
      if (error) throw error;
    } else if (payload.action === 'complete_onboarding') {
      const { error: progressErr } = await supabaseAdmin
        .from('onboarding_progress')
        .upsert(
          {
            user_id: userId,
            is_complete: true,
            last_active_at: now,
          },
          { onConflict: 'user_id', defaultToNull: false }
        );
      if (progressErr) throw progressErr;
      const { error: profileErr } = await supabaseAdmin
        .from('profiles')
        .update({ onboarding_complete: true })
        .eq('id', userId);
      if (profileErr) throw profileErr;
    }

    return NextResponse.json({ success: true }, { headers });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to save onboarding progress');
  }
}
