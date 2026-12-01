import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { ReceptionistJobScheduler, type ReceptionistChannel } from '@/lib/jobs/receptionistJobScheduler';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import { resolveTaskWorkspace } from '@/lib/tasks/taskWorkspace';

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
    const verifiedOrg = await resolveTaskWorkspace(params.userId, params.organizationId);
    const resolvedOrg = verifiedOrg || params.organizationId || params.userId;

    let hasNegativeSignal = false;
    if (isSupabaseAdminConfigured && isValidUuid(resolvedOrg) && isValidUuid(params.leadId)) {
      try {
        const { data: recentConvo, error } = await supabaseAdmin
          .from('conversations')
          .select('status, handoff_reason')
          .eq('organization_id', resolvedOrg)
          .eq('lead_id', params.leadId)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;

        if (recentConvo && (recentConvo.status === 'needs_attention' || Boolean(recentConvo.handoff_reason))) {
          hasNegativeSignal = true;
        }
      } catch {
        throw new Error('Could not verify the customer escalation state.');
      }
    }

    if (hasNegativeSignal) {
      if (isSupabaseAdminConfigured && isValidUuid(params.userId)) {
        const { error } = await supabaseAdmin.from('tasks').insert({
          user_id: params.userId,
          ...(verifiedOrg ? { organization_id: verifiedOrg } : {}),
          ...(isValidUuid(params.leadId) ? { lead_id: params.leadId } : {}),
          title: `Recovery check-in: ${params.customerName} (${params.serviceName})`,
          description:
            'Completed visit had a recent escalation flag. Contact personally before requesting a Google review.',
          priority: 'high',
          status: 'todo',
        });
        if (error) throw new Error('Could not create the private recovery task.');
      }
      return { action: 'recovery_task_created', reason: 'Suppressed review ask due to prior handoff signal' };
    }

    const preferredChannel: ReceptionistChannel =
      params.channel || (params.customerPhone ? 'whatsapp' : 'email');
    const recipient = preferredChannel === 'email' ? params.customerEmail : params.customerPhone;
    if (!recipient) {
      return { action: 'skipped', reason: 'Customer has no recipient for the selected channel' };
    }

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
  }): Promise<{ queued: number; candidatesChecked: number; withoutConsent: number }> {
    const resolvedOrg = params.organizationId;
    if (!isSupabaseAdminConfigured || !isValidUuid(resolvedOrg)) {
      throw new Error('A verified workspace is required for the win-back sweep.');
    }

    const days = Math.max(14, Math.min(180, params.daysInactive ?? 45));
    const cutoffIso = new Date(Date.now() - days * 86400000).toISOString();
    const monthBucket = new Date().toISOString().slice(0, 7);

    const { data: dormantLeads, error: leadError } = await supabaseAdmin
      .from('leads')
      .select('id, name, phone, email, status, last_contact_at')
      .eq('organization_id', resolvedOrg)
      .in('status', ['qualified', 'converted'])
      .lte('last_contact_at', cutoffIso)
      .limit(Math.min(25, params.limit ?? 15));
    if (leadError) throw new Error('Could not verify dormant leads for this workspace.');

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
    let withoutConsent = 0;
    for (const lead of candidates) {
      const channels: Array<{ channel: ReceptionistChannel; recipient: string }> = [
        ...(lead.phone ? [{ channel: 'whatsapp' as const, recipient: lead.phone }] : []),
        ...(lead.email ? [{ channel: 'email' as const, recipient: lead.email }] : []),
      ];
      if (channels.length === 0) continue;
      let approved: { channel: ReceptionistChannel; recipient: string } | undefined;
      for (const candidate of channels) {
        const { data: consent, error: consentError } = await supabaseAdmin.from('consent_logs')
          .select('status').eq('lead_id', lead.id).eq('channel', candidate.channel)
          .eq('consent_type', 'marketing').order('timestamp', { ascending: false })
          .limit(1).maybeSingle();
        if (consentError) throw new Error('Could not verify marketing consent.');
        if (consent?.status === 'opt_in') {
          approved = candidate;
          break;
        }
      }
      if (!approved) {
        withoutConsent++;
        continue;
      }

      const scheduled = await ReceptionistJobScheduler.scheduleJob({
        organizationId: resolvedOrg,
        jobType: 'winback_followup',
        targetId: lead.id,
        channel: approved.channel,
        recipient: approved.recipient,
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

    return { queued, candidatesChecked: candidates.length, withoutConsent };
  }
}
