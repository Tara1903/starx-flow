import { isValidUuid } from '../crm/organizationHelper';
import { isSupabaseAdminConfigured, supabaseAdmin } from '../supabaseAdmin';
import type { ReceptionistJob } from './receptionistJobScheduler';

export async function canDispatchQueuedMarketing(job: ReceptionistJob): Promise<boolean> {
  const enrollmentId: unknown = job.payload?.enrollmentId;
  const isSequence = job.jobType === 'lead_followup' && enrollmentId != null;
  if (!isSequence && job.jobType !== 'winback_followup') return true;

  if (!isSupabaseAdminConfigured) throw new Error('Marketing consent storage is unavailable.');
  if (!isValidUuid(job.targetId)) return false;

  const { data: lead, error: leadError } = await supabaseAdmin.from('leads')
    .select('id,email,phone,enrichment_data').eq('id', job.targetId)
    .eq('organization_id', job.organizationId).maybeSingle();
  if (leadError) throw new Error('Could not verify outreach recipient.');
  if (!lead) return false;

  const channel = job.channel;
  const recipient = channel === 'email' ? lead.email
    : channel === 'whatsapp' ? (isSequence ? lead.enrichment_data?.whatsappNumber || lead.phone : lead.phone)
    : channel === 'instagram' ? lead.enrichment_data?.instagramIgsid : null;
  if (isSequence) {
    if (typeof enrollmentId !== 'string' || !isValidUuid(enrollmentId)) return false;
    const { data, error } = await supabaseAdmin.from('crm_sequence_enrollments')
      .select('status').eq('id', enrollmentId).eq('organization_id', job.organizationId)
      .eq('lead_id', lead.id).maybeSingle();
    if (error) throw new Error('Could not verify sequence enrollment.');
    if (data?.status !== 'active') return false;

    const { data: sequence, error: sequenceError } = await supabaseAdmin.from('crm_sequences')
      .select('is_active,archived_at').eq('id', job.payload?.sequenceId)
      .eq('organization_id', job.organizationId).maybeSingle();
    if (sequenceError) throw new Error('Could not verify sequence status.');
    if (!sequence || !sequence.is_active || sequence.archived_at) {
      const { error: pauseError } = await supabaseAdmin.from('crm_sequence_enrollments')
        .update({ status: 'paused', next_run_at: null, last_error: 'Sequence is paused or archived.', updated_at: new Date().toISOString() })
        .eq('organization_id', job.organizationId).eq('lead_id', lead.id)
        .eq('id', enrollmentId).eq('status', 'active');
      if (pauseError) throw new Error('Could not pause the disabled sequence enrollment.');
      return false;
    }
  }

  const recipientMatches = Boolean(recipient) && recipient === job.recipient;
  if (recipientMatches) {
    const { data, error } = await supabaseAdmin.from('consent_logs')
      .select('status').eq('lead_id', lead.id).eq('channel', channel)
      .eq('consent_type', 'marketing').order('timestamp', { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error('Could not verify current marketing consent.');
    if (data?.status === 'opt_in') return true;
  }

  if (isSequence) {
    const { error } = await supabaseAdmin.from('crm_sequence_enrollments')
      .update({
        status: 'paused',
        next_run_at: null,
        last_error: recipientMatches ? 'Current verified marketing consent is required.' : 'Outreach recipient changed.',
        updated_at: new Date().toISOString(),
      })
      .eq('organization_id', job.organizationId).eq('lead_id', lead.id)
      .eq('id', enrollmentId).eq('status', 'active');
    if (error) throw new Error('Could not pause the suppressed outreach sequence.');
  }
  return false;
}
