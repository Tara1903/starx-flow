import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { ReceptionistJobScheduler, type ReceptionistChannel } from '@/lib/jobs/receptionistJobScheduler';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';

export class ReputationRecoveryService {
  /**
   * Post-visit sentiment gate:
   * - If the customer showed negative sentiment or escalation recently, creates a private staff recovery task instead of requesting a public review.
   * - Otherwise schedules a review request via ReceptionistJobScheduler (default 2 hours post-visit).
   */
  static async handleAppointmentCompleted(params: {
    userId: string;
    organizationId?: string | null;
    appointmentId: string;
    customerName: string;
    customerPhone?: string | null;
    customerEmail?: string | null;
    leadId?: string | null;
    serviceName: string;
    channel?: ReceptionistChannel;
    delayHours?: number;
  }): Promise<{ action: 'review_scheduled' | 'recovery_task_created' | 'skipped'; reason?: string }> {
    const resolvedOrg =
      (await lookupExistingOrganizationId(params.userId, params.organizationId)) ||
      params.organizationId ||
      params.userId;

    let hasNegativeSignal = false;
    if (isSupabaseAdminConfigured && isValidUuid(resolvedOrg) && isValidUuid(params.leadId)) {
      try {
        const { data: recentConvo } = await supabaseAdmin
          .from('conversations')
          .select('status, handoff_reason')
          .eq('lead_id', params.leadId)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (recentConvo && (recentConvo.status === 'needs_attention' || Boolean(recentConvo.handoff_reason))) {
          hasNegativeSignal = true;
        }
      } catch {
        // Non-blocking check
      }
    }

    if (hasNegativeSignal) {
      if (isSupabaseAdminConfigured && isValidUuid(params.userId)) {
        await supabaseAdmin.from('tasks').insert({
          user_id: params.userId,
          ...(isValidUuid(params.leadId) ? { lead_id: params.leadId } : {}),
          title: `Recovery check-in: ${params.customerName} (${params.serviceName})`,
          description:
            'Completed visit had a recent escalation flag. Contact personally before requesting a Google review.',
          priority: 'high',
          status: 'todo',
        });
      }
      return { action: 'recovery_task_created', reason: 'Suppressed review ask due to prior handoff signal' };
    }

    const recipient = params.customerPhone || params.customerEmail;
    if (!recipient) {
      return { action: 'skipped', reason: 'Customer has neither phone nor email for review request' };
    }

    const preferredChannel: ReceptionistChannel =
      params.channel || (params.customerPhone ? 'whatsapp' : 'email');

    let googleReviewUrl = '';
    if (isSupabaseAdminConfigured && isValidUuid(resolvedOrg)) {
      const { data: orgRow } = await supabaseAdmin
        .from('organizations')
        .select('settings')
        .eq('id', resolvedOrg)
        .maybeSingle();
      googleReviewUrl = String(orgRow?.settings?.googleReviewUrl || '');
    }

    const profile = await BusinessProfileService.getProfile(resolvedOrg, params.userId);
    const delayMs = (params.delayHours ?? 2) * 3600000;
    const messageText = googleReviewUrl
      ? `Hi ${params.customerName}, thank you for visiting ${profile.businessName} for ${params.serviceName}! If you loved your experience, we'd truly appreciate a 30-second review here: ${googleReviewUrl}`
      : `Hi ${params.customerName}, thank you for visiting ${profile.businessName} for ${params.serviceName}! How was your experience with us today? Reply with any feedback.`;

    await ReceptionistJobScheduler.scheduleJob({
      organizationId: resolvedOrg,
      jobType: 'review_request',
      targetId: params.appointmentId,
      channel: preferredChannel,
      recipient,
      scheduledFor: new Date(Date.now() + delayMs),
      idempotencyKey: `review:${params.appointmentId}:${recipient}`,
      payload: {
        appointmentId: params.appointmentId,
        customerName: params.customerName,
        serviceName: params.serviceName,
        googleReviewUrl,
        messageText,
        subject: `Thank you for visiting ${profile.businessName}`,
      },
    });

    if (isSupabaseAdminConfigured && isValidUuid(params.appointmentId)) {
      try {
        await supabaseAdmin
          .from('appointments')
          .update({ review_requested_at: new Date().toISOString() })
          .eq('id', params.appointmentId);
      } catch {
        // Non-blocking review timestamp update
      }
    }

    return { action: 'review_scheduled' };
  }

  /**
   * No-Show Recovery Loop: queues warm rebooking outreach cleanly via ReceptionistJobScheduler.
   */
  static async handleAppointmentNoShow(params: {
    userId: string;
    organizationId?: string | null;
    appointmentId: string;
    customerName: string;
    customerPhone?: string | null;
    customerEmail?: string | null;
    serviceName: string;
  }): Promise<{ scheduled: boolean }> {
    const recipient = params.customerPhone || params.customerEmail;
    if (!recipient) return { scheduled: false };

    const resolvedOrg =
      (await lookupExistingOrganizationId(params.userId, params.organizationId)) ||
      params.organizationId ||
      params.userId;

    const channel: ReceptionistChannel = params.customerPhone ? 'whatsapp' : 'email';
    const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://starx-flow.runs-on.dev').replace(/\/+$/, '');
    const bookingLink = `${appUrl}/book/${encodeURIComponent(resolvedOrg)}`;

    await ReceptionistJobScheduler.scheduleJob({
      organizationId: resolvedOrg,
      jobType: 'lead_followup',
      targetId: params.appointmentId,
      channel,
      recipient,
      scheduledFor: new Date(Date.now() + 30 * 60000),
      idempotencyKey: `noshow:${params.appointmentId}`,
      payload: {
        appointmentId: params.appointmentId,
        customerName: params.customerName,
        messageText: `Hi ${params.customerName}, we missed seeing you today for ${params.serviceName}. No worries — you can pick a new time anytime here: ${bookingLink}`,
        subject: `Reschedule your ${params.serviceName} appointment`,
      },
    });

    return { scheduled: true };
  }

  /**
   * 45–60 Day Win-Back Sweep: finds dormant qualified/converted leads and schedules monthly idempotent win-back touches.
   */
  static async runWinBackSweep(params: {
    userId: string;
    organizationId?: string | null;
    daysInactive?: number;
    limit?: number;
  }): Promise<{ queued: number; candidatesChecked: number }> {
    const resolvedOrg =
      (await lookupExistingOrganizationId(params.userId, params.organizationId)) ||
      params.organizationId ||
      params.userId;

    if (!isSupabaseAdminConfigured || (!isValidUuid(resolvedOrg) && !isValidUuid(params.userId))) {
      return { queued: 0, candidatesChecked: 0 };
    }

    const days = Math.max(14, Math.min(180, params.daysInactive ?? 45));
    const cutoffIso = new Date(Date.now() - days * 86400000).toISOString();
    const monthBucket = new Date().toISOString().slice(0, 7);

    const scopeFilter =
      isValidUuid(resolvedOrg) && isValidUuid(params.userId) && resolvedOrg !== params.userId
        ? `organization_id.eq.${resolvedOrg},user_id.eq.${params.userId}`
        : isValidUuid(resolvedOrg)
          ? `organization_id.eq.${resolvedOrg},user_id.eq.${resolvedOrg}`
          : `user_id.eq.${params.userId}`;

    const { data: dormantLeads } = await supabaseAdmin
      .from('leads')
      .select('id, name, phone, email, status, last_contact_at')
      .or(scopeFilter)
      .in('status', ['qualified', 'converted'])
      .lte('last_contact_at', cutoffIso)
      .limit(Math.min(25, params.limit ?? 15));

    const candidates = (dormantLeads || []) as Array<{
      id: string;
      name: string;
      phone?: string | null;
      email?: string | null;
    }>;

    const profile = await BusinessProfileService.getProfile(resolvedOrg, params.userId);
    const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://starx-flow.runs-on.dev').replace(/\/+$/, '');
    const bookingLink = `${appUrl}/book/${encodeURIComponent(resolvedOrg)}`;

    let queued = 0;
    for (const lead of candidates) {
      const recipient = lead.phone || lead.email;
      if (!recipient) continue;
      const channel: ReceptionistChannel = lead.phone ? 'whatsapp' : 'email';

      const scheduled = await ReceptionistJobScheduler.scheduleJob({
        organizationId: resolvedOrg,
        jobType: 'winback_followup',
        targetId: lead.id,
        channel,
        recipient,
        scheduledFor: new Date(),
        idempotencyKey: `winback:${resolvedOrg}:${lead.id}:${monthBucket}`,
        payload: {
          leadId: lead.id,
          customerName: lead.name,
          messageText: `Hi ${lead.name}, it's been a while since your last visit with ${profile.businessName}! Ready for your next session? Check open slots anytime here: ${bookingLink}`,
          subject: `We'd love to see you again at ${profile.businessName}`,
        },
      });
      if (!scheduled.duplicate) queued++;
    }

    return { queued, candidatesChecked: candidates.length };
  }
}
