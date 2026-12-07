import { NextResponse } from 'next/server';
import { z } from 'zod';

export const MAX_PROPOSAL_JSON_BYTES = 1024 * 1024; // 1 MiB
export const MAX_PROPOSAL_BATCH_ITEMS = 100;
export const MAX_REPORT_WINDOW_DAYS = 90;

export const LeadStageEnum = z.enum(['new', 'contacted', 'qualified', 'converted', 'lost']);
export const PaidTierEnum = z.enum(['single_platform', 'starter', 'growth', 'pro']);
export const BillingIntervalEnum = z.enum(['monthly', 'annual']);
export const PlatformChannelEnum = z.enum(['whatsapp', 'instagram', 'messenger', 'email', 'web_chat']);
export const ContactabilityEnum = z.enum(['contactable', 'replied_stop', 'suppressed', 'bounced', 'unsubscribed']);
export const SalesProfileRoleEnum = z.enum(['sales_reader', 'sales_proposer', 'sales_editor', 'founder_approver']);

const IsoUtcSchema = z.string().datetime({ offset: true });
const CursorSchema = z.string().min(1).max(256);

// -----------------------------------------------------------------------------
// API Envelope Helpers
// -----------------------------------------------------------------------------
export function salesOk<T>(data: T, requestId: string, status = 200) {
  return NextResponse.json({ ok: true, data, request_id: requestId }, { status });
}

export function salesError(
  status: number,
  code: string,
  message: string,
  requestId: string,
  retryable = false,
  headers?: Record<string, string>
) {
  return NextResponse.json(
    {
      ok: false,
      error: { code, message, retryable },
      request_id: requestId,
    },
    { status, headers }
  );
}

// -----------------------------------------------------------------------------
// §1 & §4 Exchange & Tool Schemas (strictly closed, additionalProperties: false)
// -----------------------------------------------------------------------------
export const ListLeadsQuerySchema = z.object({
  q: z.string().min(1).max(120).optional(),
  stage: LeadStageEnum.optional(),
  business_id: z.string().uuid().optional(),
  cursor: CursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

export const ListActivitiesQuerySchema = z.object({
  lead_id: z.string().uuid(),
  cursor: CursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

export const ProposeLeadInputSchema = z.object({
  snapshot_id: z.string().uuid(),
  client_ref: z.string().uuid(),
  display_name: z.string().trim().min(1).max(160),
  source_ref: z.string().trim().min(1).max(512),
  business_id: z.string().uuid().optional(),
  company_domain: z.string().trim().min(1).max(253).optional(),
  qualification_score: z.number().int().min(0).max(100).optional(),
  qualification_note: z.string().trim().min(1).max(500).optional(),
}).strict();

export const LeadPatchFieldsSchema = z.object({
  display_name: z.string().trim().min(1).max(160).optional(),
  stage: LeadStageEnum.optional(),
  qualification_score: z.number().int().min(0).max(100).optional(),
  qualification_note: z.string().trim().min(1).max(500).optional(),
}).strict().refine((v) => Object.keys(v).length >= 1, {
  message: 'At least one patch field is required',
});

export const ProposeLeadPatchInputSchema = z.object({
  snapshot_id: z.string().uuid(),
  client_ref: z.string().uuid(),
  lead_id: z.string().uuid(),
  version: z.number().int().min(1).max(2147483647),
  patch: LeadPatchFieldsSchema,
}).strict();

export const ProposeActivityInputSchema = z.object({
  snapshot_id: z.string().uuid(),
  client_ref: z.string().uuid(),
  lead_id: z.string().uuid(),
  kind: z.enum(['note', 'demo_outcome']),
  summary: z.string().trim().min(1).max(1000),
  evidence_ref: z.string().trim().min(1).max(512).optional(),
}).strict();

export const ProposeFollowUpInputSchema = z.object({
  snapshot_id: z.string().uuid(),
  client_ref: z.string().uuid(),
  lead_id: z.string().uuid(),
  due_at: IsoUtcSchema,
  summary: z.string().trim().min(1).max(400),
}).strict();

export const PreviewOfferInputSchema = z.object({
  business_id: z.string().uuid(),
  lead_id: z.string().uuid(),
  tier: PaidTierEnum,
  interval: BillingIntervalEnum,
  selected_platform: PlatformChannelEnum.optional(),
  monthly_discount_bps: z.number().int().min(0).max(2000).optional(),
  addon_ids: z.array(z.string().min(1)).max(5).optional(),
  coupon_code: z.string().min(1).max(64).optional(),
}).strict();

export const ProposalItemEnvelopeSchema = z.discriminatedUnion('action', [
  z.object({ client_ref: z.string().uuid(), action: z.literal('draft_lead'), input: ProposeLeadInputSchema.omit({ snapshot_id: true, client_ref: true }) }).strict(),
  z.object({ client_ref: z.string().uuid(), action: z.literal('propose_lead_patch'), input: ProposeLeadPatchInputSchema.omit({ snapshot_id: true, client_ref: true }) }).strict(),
  z.object({ client_ref: z.string().uuid(), action: z.literal('propose_note'), input: ProposeActivityInputSchema.omit({ snapshot_id: true, client_ref: true }) }).strict(),
  z.object({ client_ref: z.string().uuid(), action: z.literal('propose_follow_up'), input: ProposeFollowUpInputSchema.omit({ snapshot_id: true, client_ref: true }) }).strict(),
  z.object({ client_ref: z.string().uuid(), action: z.literal('offer_preview'), input: PreviewOfferInputSchema }).strict(),
]);

export const SalesProposalsBatchV1Schema = z.object({
  schema: z.literal('sales-proposals.v1'),
  snapshot_id: z.string().uuid(),
  source_mode: z.enum(['browser', 'api', 'manual_import', 'mcp']).optional(),
  proposals: z.array(ProposalItemEnvelopeSchema).min(1).max(MAX_PROPOSAL_BATCH_ITEMS),
}).strict();

export const ApplyReviewBatchSchema = z.object({
  expected_batch_version: z.number().int().min(1),
  proposal_ids: z.array(z.string().uuid()).min(1).max(MAX_PROPOSAL_BATCH_ITEMS),
  reject_ids: z.array(z.string().uuid()).max(MAX_PROPOSAL_BATCH_ITEMS).optional(),
}).strict();

export const DirectCreateLeadV1Schema = z.object({
  display_name: z.string().trim().min(1).max(160),
  company_name: z.string().trim().max(180).optional(),
  business_id: z.string().uuid().optional(),
  company_domain: z.string().trim().min(1).max(253).optional(),
  email: z.string().trim().email().max(180).optional(),
  phone: z.string().trim().max(40).optional(),
  stage: z.enum(['new', 'contacted', 'qualified', 'lost']).optional().default('new'),
  source_ref: z.string().trim().min(1).max(512).default('sales_ops'),
  qualification_score: z.number().int().min(0).max(100).optional(),
  qualification_note: z.string().trim().max(500).optional(),
  next_follow_up_at: IsoUtcSchema.nullable().optional(),
}).strict();

export const DirectPatchLeadV1Schema = z.object({
  version: z.number().int().min(1).optional(),
  display_name: z.string().trim().min(1).max(160).optional(),
  company_name: z.string().trim().max(180).nullable().optional(),
  company_domain: z.string().trim().max(253).nullable().optional(),
  email: z.string().trim().email().max(180).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  source_ref: z.string().trim().max(512).nullable().optional(),
  stage: LeadStageEnum.optional(),
  qualification_score: z.number().int().min(0).max(100).optional(),
  qualification_note: z.string().trim().max(500).nullable().optional(),
  contactability: ContactabilityEnum.optional(),
  suppression_reason: z.string().trim().max(300).nullable().optional(),
  next_follow_up_at: IsoUtcSchema.nullable().optional(),
}).strict();

export const AppendActivityV1Schema = z.object({
  kind: z.enum(['note', 'demo_outcome']),
  summary: z.string().trim().min(1).max(1000),
  evidence_ref: z.string().trim().min(1).max(512).optional(),
  occurred_at: IsoUtcSchema.optional(),
}).strict();

export const CreateFollowUpV1Schema = z.object({
  lead_id: z.string().uuid(),
  due_at: IsoUtcSchema,
  summary: z.string().trim().min(1).max(400),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
}).strict();

export const PatchFollowUpV1Schema = z.object({
  status: z.enum(['todo', 'in_progress', 'completed']).optional(),
  summary: z.string().trim().min(1).max(400).optional(),
  due_at: IsoUtcSchema.nullable().optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
}).strict().refine((v) => Object.keys(v).length >= 1, {
  message: 'At least one follow-up field is required',
});

export const ReportSummaryQuerySchema = z.object({
  from: IsoUtcSchema,
  to: IsoUtcSchema,
}).strict();

export const CreateOfferApprovalSchema = z.object({
  business_id: z.string().uuid(),
  lead_id: z.string().uuid(),
  tier: PaidTierEnum,
  interval: BillingIntervalEnum,
  selected_platform: PlatformChannelEnum.optional(),
  monthly_discount_bps: z.number().int().min(0).max(2000).optional(),
  expires_in_hours: z.number().int().min(1).max(168).default(72),
}).strict();

export const IssueOfferSchema = z.object({
  approval_id: z.string().uuid(),
  terms_hash: z.string().min(16).max(128),
  addon_ids: z.array(z.string().min(1)).optional(),
  coupon_code: z.string().min(1).optional(),
}).strict();

export const OfferCheckoutSchema = z.object({
  success_url: z.string().url().optional(),
}).strict();

export const OfferRevokeSchema = z.object({
  reason: z.string().trim().min(3).max(300).default('Revoked by founder'),
}).strict();

export const GovernanceMutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('toggle_kill_switch'),
    engaged: z.boolean(),
  }).strict(),
  z.object({
    action: z.literal('update_policy'),
    autonomous_routine_crm: z.boolean().optional(),
    max_discount_bps: z.number().int().min(0).max(2000).optional(),
    default_daily_action_limit: z.number().int().min(1).max(1000).optional(),
  }).strict(),
  z.object({
    action: z.literal('upsert_agent_profile'),
    user_id: z.string().uuid(),
    profile_role: SalesProfileRoleEnum,
    allow_routine_crm: z.boolean().optional(),
    max_discount_bps: z.number().int().min(0).max(2000).optional(),
    daily_action_mode: z.enum(['limited', 'unlimited']).optional(),
    daily_action_limit: z.number().int().min(1).max(1000).nullable().optional(),
    emergency_kill_switch: z.boolean().optional(),
  }).strict(),
  z.object({
    action: z.literal('reconcile_offers'),
  }).strict(),
]);
