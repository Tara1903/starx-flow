import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { demoRequestSchema } from '@/lib/demoRequest';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CrmService } from '@/lib/crm/crmService';
import { ResendEmailAdapter } from '@/lib/integrations/email/resendEmailAdapter';
import {
  renderDemoRequestConfirmationEmail,
  renderLeadAlertEmail,
} from '@/lib/email/templates';
import { SUPPORT_EMAIL } from '@/lib/support';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

// Sliding-window in-memory rate limiter for lead protection (max 5 submissions per 10 minutes per IP)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const MAX_REQUESTS_PER_WINDOW = 5;
const WINDOW_DURATION_MS = 10 * 60 * 1000;
const MAX_DEDUP_ENTRIES = 2000;

interface DemoNotificationRecord {
  confirmationSent: boolean;
  internalSent: boolean;
  expiresAt: number;
}

const demoNotificationState = new Map<string, DemoNotificationRecord>();
const inFlightDemoNotifications = new Map<string, Promise<DemoNotificationRecord>>();

function resolveInternalDemoRecipient(): string {
  const candidates = [
    process.env.DEMO_NOTIFICATION_EMAIL?.trim(),
    process.env.RESEND_INBOUND_EMAIL?.trim(),
    SUPPORT_EMAIL,
  ];
  for (const candidate of candidates) {
    if (candidate && candidate.includes('@') && !/[\r\n,;<>]/.test(candidate)) {
      return candidate;
    }
  }
  return SUPPORT_EMAIL;
}

function getDemoAppBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (configured.startsWith('https://') || configured.startsWith('http://')) {
    return configured.replace(/\/+$/, '');
  }
  return 'https://starx-flow.runs-on.dev';
}

function buildDemoNotificationDigest(workEmail: string, businessName: string, primaryNeed: string): string {
  const bucket = Math.floor(Date.now() / WINDOW_DURATION_MS);
  return crypto
    .createHash('sha256')
    .update(`${bucket}:${workEmail.trim().toLowerCase()}|${businessName.trim().toLowerCase()}|${primaryNeed.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 24);
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || entry.resetAt < now) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + WINDOW_DURATION_MS });
    return true;
  }

  if (entry.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }

  entry.count += 1;
  return true;
}

export async function POST(request: Request) {
  try {
    // 0. Content-Type & Payload Size Validation
    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return NextResponse.json(
        { error: 'Unsupported media type. Expected application/json' },
        { status: 415 }
      );
    }

    const contentLength = parseInt(request.headers.get('content-length') || '0', 10);
    if (contentLength > 50000) {
      return NextResponse.json(
        { error: 'Payload too large. Maximum 50KB allowed.' },
        { status: 413 }
      );
    }

    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
      request.headers.get('x-real-ip') ||
      'anonymous';

    // 1A. First-Tier Local In-Memory Rate Limiting (Circuit-Breaker)
    if (!checkRateLimit(clientIp)) {
      return NextResponse.json(
        {
          error:
            'Too many requests from this address. Please wait a few minutes before submitting again.',
        },
        { status: 429 }
      );
    }

    // 1B. Second-Tier Distributed Rate Limiting (Querying Supabase demo_requests)
    try {
      const windowStart = new Date(Date.now() - WINDOW_DURATION_MS).toISOString();
      const { count } = await supabaseAdmin
        .from('demo_requests')
        .select('*', { count: 'exact', head: true })
        .eq('ip_address', clientIp)
        .gte('created_at', windowStart);

      if (count && count >= MAX_REQUESTS_PER_WINDOW) {
        return NextResponse.json(
          {
            error:
              'Too many requests from this address. Please wait a few minutes before submitting again.',
          },
          { status: 429 }
        );
      }
    } catch {
      // Fallback gracefully to in-memory check if DB query fails or table is pending migration
    }

    const body = await request.json();

    // 2. Bot Trap (Honeypot) check: if bot filled honeypot, fake success without saving
    if (body && typeof body === 'object' && !Array.isArray(body) && typeof body.honeypot === 'string' && body.honeypot.trim().length > 0) {
      return NextResponse.json({
        success: true,
        referenceId: `DEMO-${Date.now().toString(36).toUpperCase()}`,
        message: 'Thank you! Your demo request has been received.',
      });
    }

    // 3. Zod Server-side Validation
    const rawPayload =
      body && typeof body === 'object' && !Array.isArray(body)
        ? { ...body, preferredContact: body.preferredContact ?? 'email' }
        : body;
    const parsed = demoRequestSchema.safeParse(rawPayload);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Invalid form data';
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const data = parsed.data;
    const referenceId = `DEMO-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    // 4. Persistence to Supabase
    try {
      const { error: dbError } = await supabaseAdmin.from('demo_requests').insert({
        full_name: data.fullName,
        work_email: data.workEmail,
        phone: data.phone || null,
        business_name: data.businessName,
        business_type: data.businessType,
        business_size: data.businessSize,
        primary_need: data.primaryNeed,
        preferred_contact: data.preferredContact,
        website: data.website || null,
        notes: data.notes || null,
        ip_address: clientIp,
        status: 'new',
        consent_given: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      if (dbError) throw dbError;

      // Best-effort sync of inbound demo requests into the primary CRM pipeline
      if (isSupabaseAdminConfigured) {
        try {
          const { data: ownerMembership } = await supabaseAdmin
            .from('organization_members')
            .select('organization_id, user_id')
            .eq('role', 'owner')
            .order('created_at', { ascending: true })
            .limit(1)
            .maybeSingle();

          if (ownerMembership?.organization_id && ownerMembership?.user_id) {
            const pipelines = await CrmService.ensureDefaultPipeline(ownerMembership.organization_id);
            const defaultPipeline = pipelines.find((p) => p.is_default) || pipelines[0];
            const firstStage = defaultPipeline?.stages?.[0];
            const idemKey = `demo:${referenceId}`;

            const { data: createdLead } = await supabaseAdmin
              .from('leads')
              .insert({
                user_id: ownerMembership.user_id,
                organization_id: ownerMembership.organization_id,
                owner_id: ownerMembership.user_id,
                name: data.fullName,
                company_name: data.businessName,
                email: data.workEmail,
                phone: data.phone || null,
                website: data.website || null,
                industry: data.businessType,
                status: 'new',
                source: 'demo_request',
                score: 75,
                pipeline_id: defaultPipeline?.id || null,
                stage_id: firstStage?.id || null,
                notes: `${data.primaryNeed}${data.notes ? ` — ${data.notes}` : ''}`,
                tags: ['demo-request', data.preferredContact],
                idempotency_key: idemKey,
              })
              .select('id')
              .maybeSingle();

            if (createdLead?.id) {
              await CrmService.recordActivity({
                organizationId: ownerMembership.organization_id,
                leadId: createdLead.id,
                actorId: ownerMembership.user_id,
                activityType: 'note',
                title: `Website Demo Request (${referenceId})`,
                body: `Business: ${data.businessName} (${data.businessSize}) • Need: ${data.primaryNeed}`,
              });
            }
          }
        } catch {
          // Non-blocking CRM sync so demo lead capture never fails
        }
      }
    } catch (error) {
      console.error('[StarX Demo Capture] Insert failed', error);
      return NextResponse.json(
        { error: 'We could not save your demo request. Please try again.' },
        { status: 503 }
      );
    }

    // 5. Dispatch confirmation & internal notification via trusted system email path (non-blocking if email fails)
    const digest = buildDemoNotificationDigest(data.workEmail, data.businessName, data.primaryNeed);
    const now = Date.now();
    if (demoNotificationState.size > MAX_DEDUP_ENTRIES) {
      demoNotificationState.clear();
    }

    const existingState = demoNotificationState.get(digest);
    let notificationSummary: { confirmationSent: boolean; internalSent: boolean; deduplicated: boolean } = {
      confirmationSent: false,
      internalSent: false,
      deduplicated: false,
    };

    if (existingState && existingState.expiresAt > now && existingState.confirmationSent && existingState.internalSent) {
      notificationSummary.deduplicated = true;
    } else if (inFlightDemoNotifications.has(digest)) {
      await inFlightDemoNotifications.get(digest);
      notificationSummary.deduplicated = true;
    } else {
      const dispatchPromise = (async (): Promise<DemoNotificationRecord> => {
        const adapter = new ResendEmailAdapter();
        const appUrl = getDemoAppBaseUrl();
        const internalRecipient = resolveInternalDemoRecipient();
        const requireProvider = process.env.NODE_ENV === 'production';

        const confirmationTemplate = renderDemoRequestConfirmationEmail({
          fullName: data.fullName,
          workEmail: data.workEmail,
          businessName: data.businessName,
          businessType: data.businessType,
          businessSize: data.businessSize,
          primaryNeed: data.primaryNeed,
          preferredContact: data.preferredContact,
          website: data.website || undefined,
          referenceId,
          websiteUrl: appUrl,
        });

        const internalTemplate = renderLeadAlertEmail({
          businessName: data.businessName,
          leadName: data.fullName,
          leadEmail: data.workEmail,
          leadPhone: data.phone || undefined,
          companyName: data.businessName,
          businessType: data.businessType,
          businessSize: data.businessSize,
          website: data.website || undefined,
          primaryNeed: data.primaryNeed,
          preferredContact: data.preferredContact,
          notes: data.notes || undefined,
          crmUrl: `${appUrl}/dashboard`,
          websiteUrl: appUrl,
          referenceId,
        });

        const alreadyConfirmed = Boolean(existingState && existingState.expiresAt > now && existingState.confirmationSent);
        const alreadyInternal = Boolean(existingState && existingState.expiresAt > now && existingState.internalSent);

        const confirmPromise = alreadyConfirmed
          ? Promise.resolve(null)
          : adapter.sendSystemDemoEmail({
              to: data.workEmail,
              subject: confirmationTemplate.subject,
              html: confirmationTemplate.html,
              text: confirmationTemplate.text,
              purpose: 'demo_confirmation',
              idempotencyKey: `demo-confirm:${digest}`,
              requireProvider,
            });

        const internalPromise = alreadyInternal
          ? Promise.resolve(null)
          : adapter.sendSystemDemoEmail({
              to: internalRecipient,
              subject: internalTemplate.subject,
              html: internalTemplate.html,
              text: internalTemplate.text,
              purpose: 'demo_internal_notification',
              idempotencyKey: `demo-internal:${digest}`,
              requireProvider,
            });

        const [confirmOutcome, internalOutcome] = await Promise.allSettled([confirmPromise, internalPromise]);

        if (confirmOutcome.status === 'rejected') {
          console.error(
            '[StarX Demo Email Confirmation Error]:',
            sanitizeClientError(confirmOutcome.reason, 'Confirmation email dispatch failed')
          );
        }
        if (internalOutcome.status === 'rejected') {
          console.error(
            '[StarX Demo Internal Alert Error]:',
            sanitizeClientError(internalOutcome.reason, 'Internal notification email dispatch failed')
          );
        }

        const nextRecord: DemoNotificationRecord = {
          confirmationSent: alreadyConfirmed || confirmOutcome.status === 'fulfilled',
          internalSent: alreadyInternal || internalOutcome.status === 'fulfilled',
          expiresAt: Date.now() + WINDOW_DURATION_MS,
        };
        demoNotificationState.set(digest, nextRecord);
        return nextRecord;
      })();

      inFlightDemoNotifications.set(digest, dispatchPromise);
      try {
        const result = await dispatchPromise;
        notificationSummary = {
          confirmationSent: result.confirmationSent,
          internalSent: result.internalSent,
          deduplicated: false,
        };
      } finally {
        inFlightDemoNotifications.delete(digest);
      }
    }

    // Return structured success
    return NextResponse.json({
      success: true,
      referenceId,
      notifications: notificationSummary,
      message:
        'Thank you! Your product demonstration request has been confirmed. A solutions architect will reach out within 1 business day.',
    });
  } catch (err: any) {
    console.error('[StarX Demo Request Exception]:', err);
    return NextResponse.json(
      { error: 'An unexpected error occurred while processing your request. Please try again.' },
      { status: 500 }
    );
  }
}
