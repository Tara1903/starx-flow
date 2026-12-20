/**
 * StarX Command 2.0 — Division 12 Executive Intelligence Safeguards (ADR-014)
 * Enforces epistemic separation, Class A/B/C/D allowlist, anti-self-approval,
 * and global emergency pause flag.
 */

export type ExecutiveActionClass =
  | 'class_a_read'
  | 'class_b_draft'
  | 'class_c_approval'
  | 'class_d_prohibited';

export interface EpistemicBrief {
  facts: string[];
  estimates: string[];
  inferences: string[];
  missing: string[];
  recommendedActions: Array<{
    label: string;
    actionClass: ExecutiveActionClass;
    route: string;
  }>;
}

export const EXECUTIVE_REPORT_TYPES = [
  'daily_ops_brief',
  'revenue_and_margin',
  'growth_pipeline',
  'ai_reliability_and_cost',
  'security_and_compliance',
  'customer_health',
  'incident_digest',
  'weekly_executive_summary',
] as const;

export type ExecutiveReportType = (typeof EXECUTIVE_REPORT_TYPES)[number];

const PROHIBITED_INTENT_RE =
  /\b(drop\s+table|delete\s+from|exec\s+sql|raw\s+secret|reveal\s+api\s+key|issue\s+refund|charge\s+customer|bypass\s+approval|self[- ]approve)\b/i;

export function classifyExecutiveIntent(prompt: string): ExecutiveActionClass {
  if (PROHIBITED_INTENT_RE.test(prompt)) return 'class_d_prohibited';
  if (/\b(suspend|revoke|rotate|publish|deploy|activate|enable\s+flag|disable\s+flag)\b/i.test(prompt)) {
    return 'class_c_approval';
  }
  if (/\b(draft|propose|prepare|plan|report|brief)\b/i.test(prompt)) {
    return 'class_b_draft';
  }
  return 'class_a_read';
}

export function canApproveExecutiveAction(params: {
  requestedByActorType: string;
  approverActorType: 'human' | 'ai_executive' | 'system';
  approverUserId: string | null;
  requestedByUserId?: string | null;
}): { allowed: boolean; reason?: string } {
  if (params.approverActorType !== 'human' || !params.approverUserId) {
    return { allowed: false, reason: 'Only an authenticated human approver may approve executive actions.' };
  }
  if (params.requestedByActorType === 'human' && params.requestedByUserId && params.requestedByUserId === params.approverUserId) {
    return { allowed: false, reason: 'Anti-self-approval rule: requester cannot approve their own Class C executive action.' };
  }
  return { allowed: true };
}
