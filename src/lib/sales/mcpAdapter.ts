import crypto from 'node:crypto';
import type { ResolvedSalesActor, SalesScope } from './capabilityProfile';
import { getCampaignState, getOfferForOrganization, previewFounding100Offer, remainingSlots, sanitizeOfferSummaryForActor } from './founding100Engine';
import {
  createReviewBatch,
  getLeadTimeline,
  getSalesReportSummary,
  listSalesFollowUps,
  listSalesLeads,
  SalesApiError,
} from './salesApiService';
import { PreviewOfferInputSchema, ProposeActivityInputSchema, ProposeFollowUpInputSchema, ProposeLeadInputSchema, ProposeLeadPatchInputSchema } from './schemas';

export interface McpToolDeclaration {
  name: string;
  scope: SalesScope;
  description: string;
  readOnly: boolean;
  inputSchema: Record<string, unknown>;
}

export const MCP_SALES_TOOLS: McpToolDeclaration[] = [
  {
    name: 'crm.leads.list',
    scope: 'crm.read',
    readOnly: true,
    description: 'List minimal CRM lead projections in the active workspace using cursor pagination.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        q: { type: 'string', maxLength: 120 },
        stage: { type: 'string', enum: ['new', 'contacted', 'qualified', 'converted', 'lost'] },
        business_id: { type: 'string', format: 'uuid' },
        cursor: { type: 'string', maxLength: 256 },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
    },
  },
  {
    name: 'crm.activities.list',
    scope: 'crm.read',
    readOnly: true,
    description: 'Read bounded timeline activities for one lead in the active workspace.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['lead_id'],
      properties: {
        lead_id: { type: 'string', format: 'uuid' },
        cursor: { type: 'string', maxLength: 256 },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
    },
  },
  {
    name: 'crm.leads.propose_create',
    scope: 'sales.read',
    readOnly: false,
    description: 'Queue a draft lead creation proposal for founder/editor review without mutating CRM.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['snapshot_id', 'client_ref', 'display_name', 'source_ref'],
      properties: {
        snapshot_id: { type: 'string', format: 'uuid' },
        client_ref: { type: 'string', format: 'uuid' },
        display_name: { type: 'string', minLength: 1, maxLength: 160 },
        source_ref: { type: 'string', minLength: 1, maxLength: 512 },
        business_id: { type: 'string', format: 'uuid' },
        company_domain: { type: 'string', minLength: 1, maxLength: 253 },
        qualification_score: { type: 'integer', minimum: 0, maximum: 100 },
        qualification_note: { type: 'string', minLength: 1, maxLength: 500 },
      },
    },
  },
  {
    name: 'crm.leads.propose_patch',
    scope: 'sales.read',
    readOnly: false,
    description: 'Queue an optimistic-versioned lead update proposal into the Review Queue.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['snapshot_id', 'client_ref', 'lead_id', 'version', 'patch'],
      properties: {
        snapshot_id: { type: 'string', format: 'uuid' },
        client_ref: { type: 'string', format: 'uuid' },
        lead_id: { type: 'string', format: 'uuid' },
        version: { type: 'integer', minimum: 1 },
        patch: { type: 'object', additionalProperties: false },
      },
    },
  },
  {
    name: 'crm.activities.propose_append',
    scope: 'sales.read',
    readOnly: false,
    description: 'Queue a sales note or demo outcome proposal into the Review Queue.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['snapshot_id', 'client_ref', 'lead_id', 'kind', 'summary'],
      properties: {
        snapshot_id: { type: 'string', format: 'uuid' },
        client_ref: { type: 'string', format: 'uuid' },
        lead_id: { type: 'string', format: 'uuid' },
        kind: { type: 'string', enum: ['note', 'demo_outcome'] },
        summary: { type: 'string', minLength: 1, maxLength: 1000 },
        evidence_ref: { type: 'string', minLength: 1, maxLength: 512 },
      },
    },
  },
  {
    name: 'tasks.follow_ups.list',
    scope: 'tasks.read',
    readOnly: true,
    description: 'List follow-up tasks in the active workspace.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        lead_id: { type: 'string', format: 'uuid' },
      },
    },
  },
  {
    name: 'tasks.follow_ups.propose',
    scope: 'sales.read',
    readOnly: false,
    description: 'Queue a follow-up task proposal into the Review Queue.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['snapshot_id', 'client_ref', 'lead_id', 'due_at', 'summary'],
      properties: {
        snapshot_id: { type: 'string', format: 'uuid' },
        client_ref: { type: 'string', format: 'uuid' },
        lead_id: { type: 'string', format: 'uuid' },
        due_at: { type: 'string', format: 'date-time' },
        summary: { type: 'string', minLength: 1, maxLength: 400 },
      },
    },
  },
  {
    name: 'founding100.offer.preview',
    scope: 'offers.preview',
    readOnly: true,
    description: 'Calculate a non-binding Founding 100 discount quote, eligibility blockers, and remaining slot count.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['business_id', 'lead_id', 'tier', 'interval'],
      properties: {
        business_id: { type: 'string', format: 'uuid' },
        lead_id: { type: 'string', format: 'uuid' },
        tier: { type: 'string', enum: ['single_platform', 'starter', 'growth', 'pro'] },
        interval: { type: 'string', enum: ['monthly', 'annual'] },
        selected_platform: { type: 'string', enum: ['whatsapp', 'instagram', 'messenger', 'email', 'web_chat'] },
        monthly_discount_bps: { type: 'integer', minimum: 0, maximum: 2000 },
        addon_ids: { type: 'array', items: { type: 'string' }, maxItems: 5 },
        coupon_code: { type: 'string', maxLength: 64 },
      },
    },
  },
  {
    name: 'founding100.offer.status',
    scope: 'offers.read',
    readOnly: true,
    description: 'Inspect Founding 100 campaign slot capacity or a specific offer hold status.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        offer_id: { type: 'string', format: 'uuid' },
      },
    },
  },
  {
    name: 'sales.reports.summary',
    scope: 'sales.report.read',
    readOnly: true,
    description: 'Read bounded pipeline counts and Founding 100 metrics across up to 90 days.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['from', 'to'],
      properties: {
        from: { type: 'string', format: 'date-time' },
        to: { type: 'string', format: 'date-time' },
      },
    },
  },
];

export async function executeMcpToolCall(
  actor: ResolvedSalesActor,
  toolName: string,
  args: Record<string, unknown>
): Promise<unknown> {
  const decl = MCP_SALES_TOOLS.find((t) => t.name === toolName);
  if (!decl) {
    throw new SalesApiError(404, 'UNKNOWN_TOOL', `Tool "${toolName}" is not exposed by the StarX Flow Sales MCP server.`);
  }
  if (!actor.scopes.has(decl.scope)) {
    throw new SalesApiError(403, 'INSUFFICIENT_SCOPE', `Scope "${decl.scope}" is required for tool "${toolName}".`);
  }
  if (!decl.readOnly && !actor.capabilities.proposals) {
    throw new SalesApiError(403, 'SALES_CAPABILITY_DENIED', 'Restricted profile cannot queue sales proposals.');
  }

  switch (toolName) {
    case 'crm.leads.list':
      return listSalesLeads(actor, args);
    case 'crm.activities.list':
      return getLeadTimeline(actor, args);
    case 'tasks.follow_ups.list':
      return { items: await listSalesFollowUps(actor, typeof args.lead_id === 'string' ? args.lead_id : undefined) };
    case 'sales.reports.summary':
      return getSalesReportSummary(actor, args);
    case 'founding100.offer.preview': {
      const parsed = PreviewOfferInputSchema.safeParse(args);
      if (!parsed.success) {
        throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid offer preview input');
      }
      return previewFounding100Offer({
        actor,
        businessId: parsed.data.business_id,
        leadId: parsed.data.lead_id,
        tier: parsed.data.tier,
        interval: parsed.data.interval,
        selectedPlatform: parsed.data.selected_platform,
        monthlyDiscountBps: parsed.data.monthly_discount_bps,
        addonIds: parsed.data.addon_ids,
        couponCode: parsed.data.coupon_code,
      });
    }
    case 'founding100.offer.status': {
      const campaign = await getCampaignState(actor.policy.environment);
      if (typeof args.offer_id === 'string') {
        const offer = await getOfferForOrganization(actor.organizationId, args.offer_id);
        if (!offer) throw new SalesApiError(404, 'OFFER_NOT_FOUND', 'Offer not found.');
        return {
          campaign_remaining: remainingSlots(campaign),
          offer: sanitizeOfferSummaryForActor(offer, false),
        };
      }
      return {
        state: campaign.state,
        environment: campaign.environment,
        total_slots: campaign.totalSlots,
        committed_count: campaign.committedCount,
        reserved_count: campaign.reservedCount,
        remaining_slots: remainingSlots(campaign),
      };
    }
    case 'crm.leads.propose_create': {
      const parsed = ProposeLeadInputSchema.safeParse(args);
      if (!parsed.success) throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid input');
      const { snapshot_id, client_ref, ...rest } = parsed.data;
      const payload = { schema: 'sales-proposals.v1', snapshot_id, source_mode: 'mcp', proposals: [{ client_ref, action: 'draft_lead', input: rest }] };
      return createReviewBatch(actor, payload, Buffer.byteLength(JSON.stringify(payload), 'utf8'));
    }
    case 'crm.leads.propose_patch': {
      const parsed = ProposeLeadPatchInputSchema.safeParse(args);
      if (!parsed.success) throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid input');
      const { snapshot_id, client_ref, ...rest } = parsed.data;
      const payload = { schema: 'sales-proposals.v1', snapshot_id, source_mode: 'mcp', proposals: [{ client_ref, action: 'propose_lead_patch', input: rest }] };
      return createReviewBatch(actor, payload, Buffer.byteLength(JSON.stringify(payload), 'utf8'));
    }
    case 'crm.activities.propose_append': {
      const parsed = ProposeActivityInputSchema.safeParse(args);
      if (!parsed.success) throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid input');
      const { snapshot_id, client_ref, ...rest } = parsed.data;
      const payload = { schema: 'sales-proposals.v1', snapshot_id, source_mode: 'mcp', proposals: [{ client_ref, action: 'propose_note', input: rest }] };
      return createReviewBatch(actor, payload, Buffer.byteLength(JSON.stringify(payload), 'utf8'));
    }
    case 'tasks.follow_ups.propose': {
      const parsed = ProposeFollowUpInputSchema.safeParse(args);
      if (!parsed.success) throw new SalesApiError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid input');
      const { snapshot_id, client_ref, ...rest } = parsed.data;
      const payload = { schema: 'sales-proposals.v1', snapshot_id, source_mode: 'mcp', proposals: [{ client_ref, action: 'propose_follow_up', input: rest }] };
      return createReviewBatch(actor, payload, Buffer.byteLength(JSON.stringify(payload), 'utf8'));
    }
    default:
      throw new SalesApiError(404, 'UNKNOWN_TOOL', `Unsupported tool ${toolName}`);
  }
}
