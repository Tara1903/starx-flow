/**
 * StarX Flow — Stale Lead & Follow-Up Aging Utility (Client & Server Safe)
 * Computes staleness strictly from meaningful outreach/engagement timestamps,
 * honors workspace timezones, snoozes, closed stages, and opt-out boundaries.
 */

export type StaleStatus =
  | 'active'
  | 'stale'
  | 'critical_stale'
  | 'overdue_followup'
  | 'snoozed'
  | 'closed'
  | 'opted_out';

export interface StaleLeadEvaluation {
  status: StaleStatus;
  isStale: boolean;
  isOverdueFollowUp: boolean;
  daysSinceMeaningfulActivity: number;
  thresholdDays: number;
  meaningfulTimestamp: string;
  snoozedUntil?: string | null;
  label: string;
}

function getCalendarDayKey(date: Date, timeZone: string): number {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', { timeZone }).format(date);
    const parsed = Date.parse(`${formatted}T00:00:00Z`);
    return Number.isNaN(parsed) ? Math.floor(date.getTime() / 86_400_000) : Math.floor(parsed / 86_400_000);
  } catch {
    return Math.floor(date.getTime() / 86_400_000);
  }
}

export function computeStaleLeadStatus(
  lead: {
    status?: string | null;
    tags?: string[] | null;
    outreach_opt_out?: boolean | null;
    stale_snoozed_until?: string | null;
    last_meaningful_activity_at?: string | null;
    last_contact_at?: string | null;
    next_follow_up_at?: string | null;
    created_at?: string | null;
    enrichment_data?: Record<string, any> | null;
  },
  options: {
    defaultStaleDays?: number;
    timeZone?: string;
    now?: Date;
  } = {}
): StaleLeadEvaluation {
  const now = options.now || new Date();
  const timeZone = options.timeZone || 'UTC';
  const thresholdDays = Math.min(90, Math.max(1, options.defaultStaleDays ?? 7));

  const tags = Array.isArray(lead.tags) ? lead.tags : [];
  if (
    lead.status === 'converted' ||
    lead.status === 'lost' ||
    tags.includes('merged-archive')
  ) {
    return {
      status: 'closed',
      isStale: false,
      isOverdueFollowUp: false,
      daysSinceMeaningfulActivity: 0,
      thresholdDays,
      meaningfulTimestamp: lead.last_meaningful_activity_at || lead.last_contact_at || lead.created_at || now.toISOString(),
      label: 'Closed',
    };
  }

  if (
    lead.outreach_opt_out === true ||
    lead.enrichment_data?.consentStatus === 'opted_out' ||
    lead.enrichment_data?.unsubscribed === true
  ) {
    return {
      status: 'opted_out',
      isStale: false,
      isOverdueFollowUp: false,
      daysSinceMeaningfulActivity: 0,
      thresholdDays,
      meaningfulTimestamp: lead.last_meaningful_activity_at || lead.last_contact_at || lead.created_at || now.toISOString(),
      label: 'Opted out',
    };
  }

  if (lead.stale_snoozed_until) {
    const snoozeDate = new Date(lead.stale_snoozed_until);
    if (!Number.isNaN(snoozeDate.getTime()) && snoozeDate.getTime() > now.getTime()) {
      return {
        status: 'snoozed',
        isStale: false,
        isOverdueFollowUp: false,
        daysSinceMeaningfulActivity: 0,
        thresholdDays,
        meaningfulTimestamp: lead.last_meaningful_activity_at || lead.last_contact_at || lead.created_at || now.toISOString(),
        snoozedUntil: lead.stale_snoozed_until,
        label: 'Snoozed',
      };
    }
  }

  const rawTs = lead.last_meaningful_activity_at || lead.last_contact_at || lead.created_at || now.toISOString();
  const actDate = new Date(rawTs);
  const validAct = !Number.isNaN(actDate.getTime()) ? actDate : now;
  const daysElapsed = Math.max(0, getCalendarDayKey(now, timeZone) - getCalendarDayKey(validAct, timeZone));

  const followUpDate = lead.next_follow_up_at ? new Date(lead.next_follow_up_at) : null;
  const isOverdueFollowUp = Boolean(
    followUpDate && !Number.isNaN(followUpDate.getTime()) && followUpDate.getTime() < now.getTime()
  );

  if (daysElapsed >= thresholdDays * 2) {
    return {
      status: 'critical_stale',
      isStale: true,
      isOverdueFollowUp,
      daysSinceMeaningfulActivity: daysElapsed,
      thresholdDays,
      meaningfulTimestamp: validAct.toISOString(),
      label: `Stale ${daysElapsed}d`,
    };
  }

  if (daysElapsed >= thresholdDays) {
    return {
      status: 'stale',
      isStale: true,
      isOverdueFollowUp,
      daysSinceMeaningfulActivity: daysElapsed,
      thresholdDays,
      meaningfulTimestamp: validAct.toISOString(),
      label: `Stale ${daysElapsed}d`,
    };
  }

  if (isOverdueFollowUp) {
    return {
      status: 'overdue_followup',
      isStale: true,
      isOverdueFollowUp: true,
      daysSinceMeaningfulActivity: daysElapsed,
      thresholdDays,
      meaningfulTimestamp: validAct.toISOString(),
      label: 'Follow-up overdue',
    };
  }

  return {
    status: 'active',
    isStale: false,
    isOverdueFollowUp: false,
    daysSinceMeaningfulActivity: daysElapsed,
    thresholdDays,
    meaningfulTimestamp: validAct.toISOString(),
    label: daysElapsed === 0 ? 'Touched today' : `${daysElapsed}d ago`,
  };
}
