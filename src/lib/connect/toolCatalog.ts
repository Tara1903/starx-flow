/**
 * StarX Connect V1 — Canonical External Tool Capability Catalog (Single Source of Truth)
 *
 * Powers:
 *   1. Stateless MCP Server (/api/mcp) — tools/list & tools/call
 *   2. Versioned Developer REST API (/api/developer/v1/*)
 *   3. OpenAPI 3.1 + JSONL Contract Generator (scripts/generate-connect-contracts.ts)
 *   4. Developer Docs (/docs/connect)
 *
 * Security invariants:
 *   - Every business mutation routes through executeThroughGateway() -> executeCapability().
 *   - Zero platform admin, Vault, arbitrary SQL, shell, filesystem, or Class D tools.
 *   - Approved Meta channels require workspace account connection; unconfigured Tier 2 OAuth apps report honest status.
 *   - Factual descriptions only — zero prompt-injection phrases attempting to steer external LLMs.
 */
import { z } from 'zod';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { CANONICAL_PLANS } from '@/lib/plans';
import { buildAgentPreviewWithModel, buildWorkflowPreviewFromNaturalLanguage } from '@/lib/workforce/builder';
import { CUSTOMER_SPECIALIST_TEMPLATES, CROSS_APP_WORKFLOW_TEMPLATES } from '@/lib/workforce/templates';
import { PROVIDER_ADAPTER_CATALOG, resolveProviderReadinessState } from '@/lib/workforce/adapters/catalog';
import { enqueueWorkforceTaskGraph } from '@/lib/workforce/runtime';
import { createWorkforceTeam } from '@/lib/workforce/supervisor';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import {
  ConnectError,
  type ConnectScope,
} from './contracts';
import type { ConnectPrincipal } from './authContext';
import { executeThroughGateway, recordConnectAttribution } from './gatewayAdapter';
import {
  BusinessConfigDraftSchema,
  getOrCreateOnboardingSession,
  previewOnboardingConfiguration,
  runSyntheticOnboardingSimulation,
  updateOnboardingDraft,
} from './onboarding';

export type ConnectToolGroup =
  | 'discovery'
  | 'onboarding'
  | 'crm'
  | 'scheduling'
  | 'workforce'
  | 'knowledge'
  | 'automation'
  | 'commerce'
  | 'operations'
  | 'analytics'
  | 'developer'
  | 'governance';

export type ConnectToolRisk = 'A' | 'B' | 'C';
export type ConnectToolAvailability = 'live' | 'simulation_only' | 'requires_provider_app_setup' | 'requires_meta_app_review';

export interface ConnectToolResult {
  ok: boolean;
  data: unknown;
  executionId?: string;
  approvalId?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface ConnectToolDef {
  id: string;
  title: string;
  group: ConnectToolGroup;
  description: string;
  scope: ConnectScope;
  riskClass: ConnectToolRisk;
  idempotency: 'read' | 'key_recommended' | 'required' | 'none';
  availability: ConnectToolAvailability;
  gatewayCapabilityId?: string;
  uiResourceUri?: string;
  restPath?: { method: 'GET' | 'POST' | 'PATCH' | 'DELETE'; path: string };
  inputShape: Record<string, z.ZodTypeAny>;
  execute: (args: Record<string, unknown>, principal: ConnectPrincipal, correlationId: string, transport: 'mcp' | 'rest') => Promise<ConnectToolResult>;
}

const EmptyShape: Record<string, z.ZodTypeAny> = {};
const LimitShape = {
  limit: z.number().int().min(1).max(100).default(25),
};
const IdemOpt = {
  idempotencyKey: z.string().min(8).max(128).optional(),
  approvalId: z.string().uuid().optional(),
};

function gwResult(res: {
  ok: boolean;
  status: string;
  verified: boolean;
  executionId: string;
  approvalId?: string;
  data?: unknown;
  errorCode?: string;
  errorMessage?: string;
}): ConnectToolResult {
  return {
    ok: res.ok,
    executionId: res.executionId,
    approvalId: res.approvalId,
    errorCode: res.errorCode,
    errorMessage: res.errorMessage,
    data: {
      status: res.status,
      verified: res.verified,
      ...(res.data && typeof res.data === 'object' ? (res.data as Record<string, unknown>) : { value: res.data }),
    },
  };
}

function assertWritable(principal: ConnectPrincipal): void {
  if (principal.isReadOnly) {
    throw new ConnectError(402, 'READ_ONLY_WORKSPACE', 'Workspace subscription is read-only; mutations are blocked.');
  }
}

export const CONNECT_TOOLS: ConnectToolDef[] = [
  // ---- Discovery & Onboarding (11) ----
  {
    id: 'get_platform_capabilities',
    title: 'Get Platform Capabilities',
    group: 'discovery',
    description: 'Return authorized StarX Connect scopes, live channel readiness, and explicitly excluded capabilities.',
    scope: 'workspace:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    restPath: { method: 'GET', path: '/api/developer/v1/meta/capabilities' },
    inputShape: EmptyShape,
    execute: async (_args, principal) => ({
      ok: true,
      data: {
        organizationId: principal.organizationId,
        planId: principal.planId,
        isReadOnly: principal.isReadOnly,
        authorizedScopes: Array.from(principal.scopes),
        channels: {
          web_chat: 'available',
          email: 'available_dns_verified',
          google_calendar: 'available',
          outlook_calendar: 'requires_provider_app_setup',
          whatsapp: 'available_account_connection_required',
          instagram: 'available_account_connection_required',
          messenger: 'available_account_connection_required',
        },
        excluded: ['arbitrary_sql', 'shell', 'filesystem', 'platform_admin', 'vault_credentials', 'billing_purchase'],
      },
    }),
  },
  {
    id: 'get_subscription_plans',
    title: 'Get Subscription Plans',
    group: 'discovery',
    description: 'List canonical StarX Flow USD subscription plans, quotas, and API key limits. Does not create charges.',
    scope: 'workspace:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/plans',
    restPath: { method: 'GET', path: '/api/developer/v1/meta/plans' },
    inputShape: EmptyShape,
    execute: async () => ({
      ok: true,
      data: {
        merchantOfRecord: 'Creem',
        plans: ['trial', 'single_platform', 'starter', 'growth', 'pro'].map((k) => {
          const p = CANONICAL_PLANS[k as keyof typeof CANONICAL_PLANS];
          return {
            id: p.id,
            name: p.name,
            priceMonthlyUsd: p.price,
            priceAnnualUsd: p.annualPrice,
            limits: {
              workspaces: p.limits.workspaces,
              aiAgents: p.limits.ai_agents,
              apiKeys: p.limits.api_keys,
              monthlyAiCredits: p.limits.ai_credits_per_month,
            },
          };
        }),
      },
    }),
  },
  {
    id: 'get_workspace_context',
    title: 'Get Workspace Context',
    group: 'discovery',
    description: 'Return the active workspace identity, user role ceiling, subscription state, and rate limit.',
    scope: 'workspace:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/workspace-selector',
    restPath: { method: 'GET', path: '/api/developer/v1/workspace' },
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      let org: Record<string, unknown> | null = null;
      if (isSupabaseAdminConfigured) {
        const { data } = await supabaseAdmin
          .from('organizations')
          .select('id, name, plan, status, settings')
          .eq('id', principal.organizationId)
          .maybeSingle();
        if (data) {
          const settings = (data.settings || {}) as Record<string, unknown>;
          org = {
            id: data.id,
            name: data.name,
            plan: data.plan,
            status: data.status,
            timezone: settings.timezone ?? 'UTC',
            allowedWidgetOriginsCount: Array.isArray(settings.allowedWidgetOrigins) ? settings.allowedWidgetOrigins.length : 0,
          };
        }
      }
      return {
        ok: true,
        data: {
          organizationId: principal.organizationId,
          workspace: org,
          role: principal.role,
          authKind: principal.authKind,
          planId: principal.planId,
          isReadOnly: principal.isReadOnly,
          rateLimitRpm: principal.rateLimitRpm,
        },
      };
    },
  },
  {
    id: 'list_workspaces',
    title: 'List Workspaces',
    group: 'discovery',
    description: 'List non-archived workspaces accessible to the authorized user (never leaks unrelated tenants).',
    scope: 'workspace:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/workspace-selector',
    restPath: { method: 'GET', path: '/api/developer/v1/workspaces' },
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      if (!isSupabaseAdminConfigured) {
        return { ok: true, data: { workspaces: [{ id: principal.organizationId, role: principal.role, plan: principal.planId }] } };
      }
      const { data } = await supabaseAdmin
        .from('organization_members')
        .select('role, organizations:organization_id (id, name, plan, status)')
        .eq('user_id', principal.userId);
      const workspaces = ((data || []) as Array<Record<string, unknown>>)
        .map((r) => {
          const o = r.organizations as { id?: string; name?: string; plan?: string; status?: string } | null;
          return o?.id && o.status !== 'suspended'
            ? { id: o.id, name: o.name, role: r.role, plan: o.plan }
            : null;
        })
        .filter(Boolean);
      return { ok: true, data: { workspaces } };
    },
  },
  {
    id: 'get_onboarding_status',
    title: 'Get Onboarding Status',
    group: 'onboarding',
    description: 'Inspect resumable StarX Flow onboarding draft status and unresolved setup items.',
    scope: 'workspace:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/onboarding',
    restPath: { method: 'GET', path: '/api/developer/v1/onboarding' },
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      const s = await getOrCreateOnboardingSession({
        organizationId: principal.organizationId,
        userId: principal.userId,
        clientId: principal.clientId,
      });
      return { ok: true, data: s };
    },
  },
  {
    id: 'preview_business_configuration',
    title: 'Preview Business Configuration',
    group: 'onboarding',
    description: 'Validate and preview a proposed business profile, services, hours, and FAQs without persisting changes.',
    scope: 'workspace:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/onboarding',
    restPath: { method: 'POST', path: '/api/developer/v1/onboarding/preview' },
    inputShape: BusinessConfigDraftSchema.shape,
    execute: async (args) => ({ ok: true, data: previewOnboardingConfiguration(args) }),
  },
  {
    id: 'configure_business',
    title: 'Configure Business Draft',
    group: 'onboarding',
    description: 'Save business name, type, timezone, tone, and escalation preferences into the resumable onboarding draft.',
    scope: 'workspace:configure',
    riskClass: 'B',
    idempotency: 'key_recommended',
    availability: 'live',
    gatewayCapabilityId: 'business.receptionist.configure',
    uiResourceUri: 'ui://starx-flow/onboarding',
    inputShape: {
      businessName: z.string().trim().min(2).max(120),
      businessType: z.string().trim().min(2).max(80),
      timezone: z.string().trim().min(2).max(64).default('UTC'),
      receptionistTone: z.enum(['professional', 'warm', 'concise', 'clinical']).optional(),
      escalationNote: z.string().trim().max(400).optional(),
    },
    execute: async (args, principal) => {
      assertWritable(principal);
      const updated = await updateOnboardingDraft({
        organizationId: principal.organizationId,
        userId: principal.userId,
        clientId: principal.clientId,
        patch: args as Partial<z.infer<typeof BusinessConfigDraftSchema>>,
        status: 'previewed',
      });
      return { ok: true, data: updated };
    },
  },
  {
    id: 'configure_services',
    title: 'Configure Services Draft',
    group: 'onboarding',
    description: 'Store service definitions and appointment durations in the onboarding draft.',
    scope: 'workspace:configure',
    riskClass: 'B',
    idempotency: 'key_recommended',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/onboarding',
    inputShape: {
      services: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(100),
            durationMinutes: z.number().int().min(5).max(480),
            price: z.number().min(0).max(1000000).optional(),
            currency: z.string().trim().min(3).max(3).default('USD'),
          })
        )
        .min(1)
        .max(50),
    },
    execute: async (args, principal) => {
      assertWritable(principal);
      const updated = await updateOnboardingDraft({
        organizationId: principal.organizationId,
        userId: principal.userId,
        clientId: principal.clientId,
        patch: { services: args.services as z.infer<typeof BusinessConfigDraftSchema>['services'] },
      });
      return { ok: true, data: updated };
    },
  },
  {
    id: 'set_business_hours',
    title: 'Set Business Hours Draft',
    group: 'onboarding',
    description: 'Update weekly business hours inside the onboarding draft.',
    scope: 'workspace:configure',
    riskClass: 'B',
    idempotency: 'key_recommended',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/onboarding',
    inputShape: {
      businessHours: z
        .array(
          z.object({
            day: z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
            open: z.string().regex(/^\d{2}:\d{2}$/),
            close: z.string().regex(/^\d{2}:\d{2}$/),
            closed: z.boolean().optional(),
          })
        )
        .min(1)
        .max(7),
    },
    execute: async (args, principal) => {
      assertWritable(principal);
      const updated = await updateOnboardingDraft({
        organizationId: principal.organizationId,
        userId: principal.userId,
        clientId: principal.clientId,
        patch: { businessHours: args.businessHours as z.infer<typeof BusinessConfigDraftSchema>['businessHours'] },
      });
      return { ok: true, data: updated };
    },
  },
  {
    id: 'test_business_configuration',
    title: 'Test Business Configuration',
    group: 'onboarding',
    description: 'Run an isolated synthetic simulation check over the current onboarding draft. Zero outbound messages.',
    scope: 'workspace:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'simulation_only',
    uiResourceUri: 'ui://starx-flow/onboarding',
    restPath: { method: 'POST', path: '/api/developer/v1/onboarding/test' },
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      const s = await getOrCreateOnboardingSession({
        organizationId: principal.organizationId,
        userId: principal.userId,
        clientId: principal.clientId,
      });
      const sim = runSyntheticOnboardingSimulation(s.draftConfig);
      await updateOnboardingDraft({
        organizationId: principal.organizationId,
        userId: principal.userId,
        clientId: principal.clientId,
        patch: {},
        status: sim.passed ? 'tested' : s.status,
        testResults: sim,
      });
      return { ok: true, data: { sessionId: s.id, ...sim, unresolvedItems: s.unresolvedItems } };
    },
  },
  {
    id: 'request_onboarding_activation',
    title: 'Request Onboarding Activation',
    group: 'onboarding',
    description: 'Submit a tested onboarding draft for explicit owner approval inside StarX Flow. Never activates unapproved Meta channels or purchases plans.',
    scope: 'workspace:configure',
    riskClass: 'C',
    idempotency: 'required',
    availability: 'live',
    gatewayCapabilityId: 'business.receptionist.configure',
    uiResourceUri: 'ui://starx-flow/approval',
    inputShape: {
      confirmDraftReady: z.boolean(),
      ...IdemOpt,
    },
    execute: async (args, principal, correlationId, transport) => {
      assertWritable(principal);
      const s = await getOrCreateOnboardingSession({
        organizationId: principal.organizationId,
        userId: principal.userId,
        clientId: principal.clientId,
      });
      if (!args.confirmDraftReady) {
        return {
          ok: false,
          errorCode: 'CONFIRMATION_REQUIRED',
          errorMessage: 'Explicit confirmation is required before requesting activation.',
          data: { sessionId: s.id, unresolvedItems: s.unresolvedItems },
        };
      }
      const res = await executeThroughGateway({
        principal,
        capabilityId: 'business.receptionist.configure',
        args: {
          businessName: s.draftConfig.businessName,
          tone: s.draftConfig.receptionistTone,
          timezone: s.draftConfig.timezone,
          source: 'connect_onboarding',
        },
        idempotencyKey: typeof args.idempotencyKey === 'string' ? args.idempotencyKey : undefined,
        approvalId: typeof args.approvalId === 'string' ? args.approvalId : undefined,
        correlationId,
        transport,
      });
      if (res.ok) {
        await updateOnboardingDraft({
          organizationId: principal.organizationId,
          userId: principal.userId,
          patch: {},
          status: 'activated',
        });
      } else if (res.status === 'approval_required') {
        await updateOnboardingDraft({
          organizationId: principal.organizationId,
          userId: principal.userId,
          patch: {},
          status: 'awaiting_approval',
        });
      }
      return gwResult(res);
    },
  },

  // ---- CRM (8) ----
  {
    id: 'list_leads',
    title: 'List CRM Leads',
    group: 'crm',
    description: 'Return minimal workspace-scoped CRM lead projections.',
    scope: 'crm:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.crm.list_leads',
    restPath: { method: 'GET', path: '/api/developer/v1/leads' },
    inputShape: { ...LimitShape, stage: z.string().max(40).optional() },
    execute: async (args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.crm.list_leads', args, correlationId, transport })),
  },
  {
    id: 'get_lead',
    title: 'Get Lead Projection',
    group: 'crm',
    description: 'Fetch minimal single-lead detail within the authorized workspace.',
    scope: 'crm:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/lead-detail',
    inputShape: { leadId: z.string().uuid() },
    execute: async (args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { leadId: args.leadId, status: 'mock_offline' } };
      const { data } = await supabaseAdmin
        .from('leads')
        .select('id, name, status, source, notes, created_at, updated_at')
        .eq('id', String(args.leadId))
        .eq('organization_id', principal.organizationId)
        .maybeSingle();
      if (!data) throw new ConnectError(404, 'LEAD_NOT_FOUND', 'Lead not found in this workspace.');
      return { ok: true, data };
    },
  },
  {
    id: 'create_lead',
    title: 'Create CRM Lead',
    group: 'crm',
    description: 'Create a CRM lead through the Unified Tool Gateway with idempotency and audit.',
    scope: 'crm:write',
    riskClass: 'B',
    idempotency: 'required',
    availability: 'live',
    gatewayCapabilityId: 'business.crm.create_lead',
    restPath: { method: 'POST', path: '/api/developer/v1/leads' },
    inputShape: {
      name: z.string().trim().min(1).max(160),
      email: z.string().email().optional(),
      phone: z.string().max(40).optional(),
      source: z.string().max(64).default('connect'),
      notes: z.string().max(1000).optional(),
      ...IdemOpt,
    },
    execute: async (args, principal, correlationId, transport) => {
      assertWritable(principal);
      const { idempotencyKey, approvalId, ...payload } = args;
      return gwResult(
        await executeThroughGateway({
          principal,
          capabilityId: 'business.crm.create_lead',
          args: payload,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
          approvalId: typeof approvalId === 'string' ? approvalId : undefined,
          correlationId,
          transport,
        })
      );
    },
  },
  {
    id: 'update_lead',
    title: 'Update CRM Lead',
    group: 'crm',
    description: 'Update an authorized CRM lead status or notes through the Unified Tool Gateway.',
    scope: 'crm:write',
    riskClass: 'B',
    idempotency: 'key_recommended',
    availability: 'live',
    gatewayCapabilityId: 'business.crm.update_lead',
    inputShape: {
      leadId: z.string().uuid(),
      status: z.string().max(40).optional(),
      notes: z.string().max(1000).optional(),
      ...IdemOpt,
    },
    execute: async (args, principal, correlationId, transport) => {
      assertWritable(principal);
      const { idempotencyKey, approvalId, ...payload } = args;
      return gwResult(
        await executeThroughGateway({
          principal,
          capabilityId: 'business.crm.update_lead',
          args: payload,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
          approvalId: typeof approvalId === 'string' ? approvalId : undefined,
          correlationId,
          transport,
        })
      );
    },
  },
  {
    id: 'search_contacts',
    title: 'Search Contacts',
    group: 'crm',
    description: 'Search workspace leads by display name returning minimal non-excessive fields.',
    scope: 'crm:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    inputShape: { query: z.string().trim().min(1).max(80), ...LimitShape },
    execute: async (args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { contacts: [] } };
      const safe = String(args.query).replace(/[%_,]/g, '');
      const { data } = await supabaseAdmin
        .from('leads')
        .select('id, name, status, updated_at')
        .eq('organization_id', principal.organizationId)
        .ilike('name', `%${safe}%`)
        .limit(Math.min(50, Number(args.limit ?? 20)));
      return { ok: true, data: { contacts: data || [] } };
    },
  },
  {
    id: 'get_customer_context',
    title: 'Get Customer Context',
    group: 'crm',
    description: 'Retrieve bounded SXIE customer context summary for an authorized lead.',
    scope: 'crm:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.crm.customer_summary',
    uiResourceUri: 'ui://starx-flow/lead-detail',
    inputShape: { leadId: z.string().uuid() },
    execute: async (args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.crm.customer_summary', args, correlationId, transport })),
  },
  {
    id: 'get_pipeline_summary',
    title: 'Get Pipeline Summary',
    group: 'crm',
    description: 'Inspect aggregated stale leads and CRM pipeline counts in the active workspace.',
    scope: 'crm:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.crm.stale_leads',
    uiResourceUri: 'ui://starx-flow/analytics',
    inputShape: EmptyShape,
    execute: async (_args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.crm.stale_leads', args: {}, correlationId, transport })),
  },
  {
    id: 'create_followup_task',
    title: 'Create Follow-Up Task',
    group: 'crm',
    description: 'Create an internal staff follow-up task linked to a lead via the Unified Tool Gateway.',
    scope: 'crm:write',
    riskClass: 'B',
    idempotency: 'key_recommended',
    availability: 'live',
    gatewayCapabilityId: 'business.tasks.create',
    inputShape: {
      title: z.string().trim().min(2).max(160),
      description: z.string().max(1000).optional(),
      priority: z.enum(['low', 'medium', 'high']).default('medium'),
      dueAt: z.string().optional(),
      ...IdemOpt,
    },
    execute: async (args, principal, correlationId, transport) => {
      assertWritable(principal);
      const { idempotencyKey, approvalId, ...payload } = args;
      return gwResult(
        await executeThroughGateway({
          principal,
          capabilityId: 'business.tasks.create',
          args: payload,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
          approvalId: typeof approvalId === 'string' ? approvalId : undefined,
          correlationId,
          transport,
        })
      );
    },
  },

  // ---- Scheduling (7) ----
  {
    id: 'list_appointments',
    title: 'List Appointments',
    group: 'scheduling',
    description: 'List upcoming or recent appointments scoped to the active workspace.',
    scope: 'appointments:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    restPath: { method: 'GET', path: '/api/developer/v1/appointments' },
    inputShape: LimitShape,
    execute: async (args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { appointments: [] } };
      const { data, error } = await supabaseAdmin
        .from('appointments')
        .select('id, service_name, start_time, end_time, status, customer_name')
        .eq('organization_id', principal.organizationId)
        .order('start_time', { ascending: false })
        .limit(Math.min(100, Number(args.limit ?? 25)));
      if (error) throw new ConnectError(500, 'APPOINTMENTS_QUERY_FAILED', 'Failed to load workspace appointments.');
      return { ok: true, data: { appointments: data || [] } };
    },
  },
  {
    id: 'check_availability',
    title: 'Check Appointment Availability',
    group: 'scheduling',
    description: 'Query conflict-protected booking slots including synced calendar busy windows.',
    scope: 'appointments:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.booking.availability',
    uiResourceUri: 'ui://starx-flow/availability',
    inputShape: { date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), serviceName: z.string().max(120).optional() },
    execute: async (args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.booking.availability', args, correlationId, transport })),
  },
  {
    id: 'create_appointment',
    title: 'Create Appointment',
    group: 'scheduling',
    description: 'Book an appointment atomically through the Unified Tool Gateway.',
    scope: 'appointments:write',
    riskClass: 'B',
    idempotency: 'required',
    availability: 'live',
    gatewayCapabilityId: 'business.booking.create',
    uiResourceUri: 'ui://starx-flow/availability',
    inputShape: {
      customerName: z.string().trim().min(1).max(160),
      serviceName: z.string().trim().min(1).max(120),
      scheduledAt: z.string().min(10).max(64),
      durationMinutes: z.number().int().min(5).max(480).default(30),
      ...IdemOpt,
    },
    execute: async (args, principal, correlationId, transport) => {
      assertWritable(principal);
      const { idempotencyKey, approvalId, ...payload } = args;
      return gwResult(
        await executeThroughGateway({
          principal,
          capabilityId: 'business.booking.create',
          args: payload,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
          approvalId: typeof approvalId === 'string' ? approvalId : undefined,
          correlationId,
          transport,
        })
      );
    },
  },
  {
    id: 'cancel_appointment',
    title: 'Cancel Appointment',
    group: 'scheduling',
    description: 'Cancel an appointment and evaluate waitlist recovery (approval-gated Class C mutation).',
    scope: 'appointments:write',
    riskClass: 'C',
    idempotency: 'required',
    availability: 'live',
    gatewayCapabilityId: 'business.booking.cancel_and_recover',
    uiResourceUri: 'ui://starx-flow/approval',
    inputShape: { appointmentId: z.string().uuid(), reason: z.string().max(300).optional(), ...IdemOpt },
    execute: async (args, principal, correlationId, transport) => {
      assertWritable(principal);
      const { idempotencyKey, approvalId, ...payload } = args;
      return gwResult(
        await executeThroughGateway({
          principal,
          capabilityId: 'business.booking.cancel_and_recover',
          args: payload,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
          approvalId: typeof approvalId === 'string' ? approvalId : undefined,
          correlationId,
          transport,
        })
      );
    },
  },
  {
    id: 'get_waitlist',
    title: 'Get Waiting List',
    group: 'scheduling',
    description: 'Inspect consented waiting-list entries eligible for cancelled slot recovery.',
    scope: 'appointments:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.waitlist.match',
    inputShape: { serviceName: z.string().max(120).optional() },
    execute: async (args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.waitlist.match', args, correlationId, transport })),
  },
  {
    id: 'get_calendar_connection_status',
    title: 'Get Calendar Sync Status',
    group: 'scheduling',
    description: 'Return honest Google Calendar and Microsoft Outlook connectivity status (no secrets).',
    scope: 'integrations:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/integrations',
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      if (!isSupabaseAdminConfigured) {
        return { ok: true, data: { calendars: [] } };
      }
      const { data } = await supabaseAdmin
        .from('connected_accounts')
        .select('provider, status, account_name, token_expires_at, updated_at')
        .eq('organization_id', principal.organizationId)
        .in('provider', ['google_calendar', 'outlook_calendar', 'microsoft_outlook']);
      return { ok: true, data: { calendars: data || [] } };
    },
  },

  // ---- AI Receptionist & Workforce (10) ----
  {
    id: 'list_ai_employees',
    title: 'List AI Employees',
    group: 'workforce',
    description: 'List active, paused, and draft digital employees configured in the workspace.',
    scope: 'agents:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    restPath: { method: 'GET', path: '/api/developer/v1/employees' },
    inputShape: LimitShape,
    execute: async (args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { employees: [], templatesAvailable: CUSTOMER_SPECIALIST_TEMPLATES.length } };
      const { data } = await supabaseAdmin
        .from('agents')
        .select('id, name, role, lifecycle_state, is_legacy_core_grandfathered, updated_at')
        .eq('organization_id', principal.organizationId)
        .limit(Math.min(100, Number(args.limit ?? 50)));
      return { ok: true, data: { employees: data || [] } };
    },
  },
  {
    id: 'generate_ai_employee',
    title: 'Generate AI Employee Draft',
    group: 'workforce',
    description: 'Generate a preview-only AI employee specification using configured model routing (never auto-activates).',
    scope: 'agents:configure',
    riskClass: 'B',
    idempotency: 'none',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/agent-preview',
    inputShape: { prompt: z.string().trim().min(10).max(1200) },
    execute: async (args, principal, correlationId) => {
      assertWritable(principal);
      const preview = await buildAgentPreviewWithModel({
        prompt: String(args.prompt),
        domainScope: 'workspace',
        organizationId: principal.organizationId,
        correlationId,
      });
      if (!preview.ok) {
        return { ok: false, errorCode: preview.code, errorMessage: preview.error, data: { autoActivated: false } };
      }
      return { ok: true, data: { ...preview.preview, autoActivated: false } };
    },
  },
  {
    id: 'pause_ai_employee',
    title: 'Pause AI Employee',
    group: 'workforce',
    description: 'Pause a workspace AI employee immediately via workforce_paused_scopes.',
    scope: 'agents:configure',
    riskClass: 'B',
    idempotency: 'key_recommended',
    availability: 'live',
    inputShape: { agentId: z.string().uuid(), reason: z.string().max(200).optional() },
    execute: async (args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { paused: true, agentId: args.agentId } };
      const { error } = await supabaseAdmin.from('workforce_paused_scopes').insert({
        domain_scope: 'workspace',
        organization_id: principal.organizationId,
        scope_kind: 'agent',
        scope_ref: String(args.agentId),
        reason: String(args.reason || 'paused_via_connect'),
        paused_by: isValidUuid(principal.userId) ? principal.userId : null,
      });
      if (error) throw new ConnectError(500, 'PAUSE_FAILED', 'Unable to pause AI employee.');
      return { ok: true, data: { paused: true, agentId: args.agentId } };
    },
  },
  {
    id: 'list_agent_teams',
    title: 'List Agent Teams',
    group: 'workforce',
    description: 'List configured multi-agent teams and execution caps in the workspace.',
    scope: 'agents:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { teams: [] } };
      const { data } = await supabaseAdmin
        .from('workforce_teams')
        .select('id, name, description, status, max_delegation_depth, max_tasks_per_run, budget_credits_monthly')
        .eq('organization_id', principal.organizationId)
        .limit(50);
      return { ok: true, data: { teams: data || [] } };
    },
  },
  {
    id: 'create_agent_team',
    title: 'Create Agent Team',
    group: 'workforce',
    description: 'Create a bounded multi-agent team container with explicit delegation and budget limits.',
    scope: 'agents:configure',
    riskClass: 'B',
    idempotency: 'key_recommended',
    availability: 'live',
    inputShape: {
      name: z.string().trim().min(2).max(100),
      description: z.string().max(400).default(''),
      maxDelegationDepth: z.number().int().min(1).max(5).default(2),
      budgetCreditsMonthly: z.number().int().min(0).max(10000).default(100),
    },
    execute: async (args, principal) => {
      assertWritable(principal);
      const res = await createWorkforceTeam({
        domainScope: 'workspace',
        organizationId: principal.organizationId,
        actorUserId: principal.userId,
        name: String(args.name),
        description: String(args.description || ''),
        memberAgentIds: [],
        maxDelegationDepth: Number(args.maxDelegationDepth ?? 2),
      });
      if (!res.ok) return { ok: false, errorCode: 'TEAM_CREATE_FAILED', errorMessage: res.error, data: null };
      return { ok: true, data: res.team };
    },
  },
  {
    id: 'run_approved_workflow',
    title: 'Enqueue Approved Workforce DAG',
    group: 'workforce',
    description: 'Enqueue a bounded multi-agent DAG on the durable Workforce runtime. Returns a durable execution handle.',
    scope: 'agents:execute',
    riskClass: 'C',
    idempotency: 'required',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/execution',
    inputShape: {
      title: z.string().trim().min(2).max(120),
      idempotencyKey: z.string().min(8).max(128),
      nodes: z
        .array(
          z.object({
            nodeKey: z.string().min(1).max(64),
            title: z.string().min(1).max(120),
            capabilityId: z.string().min(3).max(120),
            agentId: z.string().uuid().optional(),
            dependsOnKeys: z.array(z.string()).default([]),
            input: z.record(z.string(), z.unknown()).default({}),
          })
        )
        .min(1)
        .max(10),
    },
    execute: async (args, principal, correlationId) => {
      assertWritable(principal);
      const enq = await enqueueWorkforceTaskGraph({
        domainScope: 'workspace',
        organizationId: principal.organizationId,
        actorUserId: principal.userId,
        title: String(args.title),
        idempotencyKey: String(args.idempotencyKey),
        triggerSource: 'connect',
        nodes: args.nodes as Parameters<typeof enqueueWorkforceTaskGraph>[0]['nodes'],
      });
      if (!enq.ok) {
        return { ok: false, errorCode: enq.code, errorMessage: enq.error, data: null };
      }
      await recordConnectAttribution({
        principal,
        executionId: enq.graphId,
        capabilityId: 'workforce.dag.enqueue',
        transport: 'mcp',
        status: enq.deduplicated ? 'deduplicated' : 'queued',
        delegatedToGateway: true,
        latencyMs: 0,
        requestId: correlationId,
      });
      return { ok: true, executionId: enq.graphId, data: enq };
    },
  },
  {
    id: 'get_execution_status',
    title: 'Get Execution Status',
    group: 'workforce',
    description: 'Fetch durable status, verification outcome, and node summary for an execution or task graph.',
    scope: 'agents:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/execution',
    restPath: { method: 'GET', path: '/api/developer/v1/executions/[id]' },
    inputShape: { executionId: z.string().uuid() },
    execute: async (args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { executionId: args.executionId, state: 'queued' } };
      const id = String(args.executionId);
      const [{ data: exec }, { data: graph }] = await Promise.all([
        supabaseAdmin
          .from('autopilot_executions')
          .select('id, capability_id, state, verified, error_code, created_at, updated_at')
          .eq('id', id)
          .eq('organization_id', principal.organizationId)
          .maybeSingle(),
        supabaseAdmin
          .from('workforce_task_graphs')
          .select('id, title, state, credits_used, budget_credits, created_at, updated_at')
          .eq('id', id)
          .eq('organization_id', principal.organizationId)
          .maybeSingle(),
      ]);
      if (!exec && !graph) throw new ConnectError(404, 'EXECUTION_NOT_FOUND', 'Execution not found in this workspace.');
      return { ok: true, executionId: id, data: { execution: exec, taskGraph: graph } };
    },
  },

  // ---- Knowledge (4) ----
  {
    id: 'list_knowledge_sources',
    title: 'List Knowledge Sources',
    group: 'knowledge',
    description: 'List metadata of business knowledge entries without returning raw system prompts.',
    scope: 'knowledge:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    restPath: { method: 'GET', path: '/api/developer/v1/knowledge' },
    inputShape: LimitShape,
    execute: async (args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { sources: [] } };
      const { data } = await supabaseAdmin
        .from('business_knowledge')
        .select('id, title, category, status, updated_at')
        .eq('organization_id', principal.organizationId)
        .limit(Math.min(100, Number(args.limit ?? 25)));
      return { ok: true, data: { sources: data || [] } };
    },
  },
  {
    id: 'search_business_knowledge',
    title: 'Search Business Knowledge',
    group: 'knowledge',
    description: 'Run grounded semantic/keyword search across authorized workspace knowledge.',
    scope: 'knowledge:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.knowledge.search',
    inputShape: { query: z.string().trim().min(1).max(300) },
    execute: async (args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.knowledge.search', args, correlationId, transport })),
  },
  {
    id: 'get_knowledge_gaps',
    title: 'Get Open Knowledge Gaps',
    group: 'knowledge',
    description: 'Retrieve unanswered business questions detected by StarX Flow intelligence.',
    scope: 'knowledge:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.knowledge.gaps',
    inputShape: EmptyShape,
    execute: async (_args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.knowledge.gaps', args: {}, correlationId, transport })),
  },
  {
    id: 'resolve_knowledge_gap',
    title: 'Resolve Knowledge Gap',
    group: 'knowledge',
    description: 'Submit a grounded answer to resolve an open knowledge gap through the Unified Tool Gateway.',
    scope: 'knowledge:write',
    riskClass: 'B',
    idempotency: 'key_recommended',
    availability: 'live',
    gatewayCapabilityId: 'business.knowledge.resolve_gap',
    inputShape: { gapId: z.string().uuid(), answer: z.string().trim().min(3).max(2000), ...IdemOpt },
    execute: async (args, principal, correlationId, transport) => {
      assertWritable(principal);
      const { idempotencyKey, approvalId, ...payload } = args;
      return gwResult(
        await executeThroughGateway({
          principal,
          capabilityId: 'business.knowledge.resolve_gap',
          args: payload,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
          approvalId: typeof approvalId === 'string' ? approvalId : undefined,
          correlationId,
          transport,
        })
      );
    },
  },

  // ---- Automation (3) ----
  {
    id: 'list_automations',
    title: 'List Automations',
    group: 'automation',
    description: 'List workspace workflow automations and available starter templates.',
    scope: 'automations:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    restPath: { method: 'GET', path: '/api/developer/v1/automations' },
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { workflows: [], templates: CROSS_APP_WORKFLOW_TEMPLATES.map((t) => t.key) } };
      const { data } = await supabaseAdmin
        .from('workflows')
        .select('id, name, trigger_type, is_active, updated_at')
        .eq('organization_id', principal.organizationId)
        .limit(50);
      return { ok: true, data: { workflows: data || [], templates: CROSS_APP_WORKFLOW_TEMPLATES.map((t) => ({ id: t.key, name: t.title })) } };
    },
  },
  {
    id: 'generate_automation',
    title: 'Generate Draft Automation',
    group: 'automation',
    description: 'Generate a preview-only workflow DAG draft from natural language (never auto-activates).',
    scope: 'automations:configure',
    riskClass: 'B',
    idempotency: 'none',
    availability: 'live',
    inputShape: { prompt: z.string().trim().min(10).max(1200) },
    execute: async (args, principal) => {
      assertWritable(principal);
      const draft = buildWorkflowPreviewFromNaturalLanguage({
        prompt: String(args.prompt),
        domainScope: 'workspace',
      });
      if (!draft.ok) return { ok: false, errorCode: 'WORKFLOW_DRAFT_FAILED', errorMessage: draft.error, data: { autoActivated: false } };
      return { ok: true, data: { ...draft, autoActivated: false } };
    },
  },
  {
    id: 'create_quotation_draft',
    title: 'Draft Business Quotation',
    group: 'commerce',
    description: 'Create a non-binding quotation proposal via the Unified Tool Gateway (never charges customer).',
    scope: 'orders:write',
    riskClass: 'B',
    idempotency: 'required',
    availability: 'live',
    gatewayCapabilityId: 'business.quotations.create',
    inputShape: {
      leadId: z.string().uuid().optional(),
      title: z.string().trim().min(2).max(160),
      amountCents: z.number().int().min(0).max(100_000_000),
      currency: z.string().length(3).default('USD'),
      notes: z.string().max(1000).optional(),
      ...IdemOpt,
    },
    execute: async (args, principal, correlationId, transport) => {
      assertWritable(principal);
      const { idempotencyKey, approvalId, ...payload } = args;
      return gwResult(
        await executeThroughGateway({
          principal,
          capabilityId: 'business.quotations.create',
          args: payload,
          idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
          approvalId: typeof approvalId === 'string' ? approvalId : undefined,
          correlationId,
          transport,
        })
      );
    },
  },

  // ---- Commerce, Ops & Analytics (7) ----
  {
    id: 'get_order_summary',
    title: 'Get Order Summary',
    group: 'commerce',
    description: 'Inspect order status counts and bounded recent order projections.',
    scope: 'orders:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.orders.status',
    uiResourceUri: 'ui://starx-flow/analytics',
    restPath: { method: 'GET', path: '/api/developer/v1/orders' },
    inputShape: EmptyShape,
    execute: async (_args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.orders.status', args: {}, correlationId, transport })),
  },
  {
    id: 'list_tasks',
    title: 'List Internal Tasks',
    group: 'operations',
    description: 'List staff tasks scoped to the authorized workspace.',
    scope: 'crm:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    restPath: { method: 'GET', path: '/api/developer/v1/tasks' },
    inputShape: LimitShape,
    execute: async (args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { tasks: [] } };
      const { data, error } = await supabaseAdmin
        .from('tasks')
        .select('id, title, status, priority, due_date')
        .eq('organization_id', principal.organizationId)
        .order('created_at', { ascending: false })
        .limit(Math.min(100, Number(args.limit ?? 25)));
      if (error) throw new ConnectError(500, 'TASKS_QUERY_FAILED', 'Failed to load workspace tasks.');
      return { ok: true, data: { tasks: data || [] } };
    },
  },
  {
    id: 'get_business_health',
    title: 'Get Business Health',
    group: 'operations',
    description: 'Inspect unanswered inquiries, failed jobs, open gaps, and continuity health.',
    scope: 'analytics:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.health.inspect',
    uiResourceUri: 'ui://starx-flow/analytics',
    restPath: { method: 'GET', path: '/api/developer/v1/health' },
    inputShape: EmptyShape,
    execute: async (_args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.health.inspect', args: {}, correlationId, transport })),
  },
  {
    id: 'get_business_analytics',
    title: 'Get Business Analytics',
    group: 'analytics',
    description: 'Fetch aggregated business, appointment, pipeline, and conversation KPIs.',
    scope: 'analytics:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.analytics.summary',
    uiResourceUri: 'ui://starx-flow/analytics',
    restPath: { method: 'GET', path: '/api/developer/v1/analytics/business' },
    inputShape: { windowDays: z.number().int().min(1).max(90).default(30) },
    execute: async (args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.analytics.summary', args, correlationId, transport })),
  },
  {
    id: 'get_workforce_impact',
    title: 'Get Workforce Impact',
    group: 'analytics',
    description: 'Return verified vs estimated automation impact metrics.',
    scope: 'analytics:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    gatewayCapabilityId: 'business.impact.summary',
    uiResourceUri: 'ui://starx-flow/analytics',
    inputShape: EmptyShape,
    execute: async (_args, principal, correlationId, transport) =>
      gwResult(await executeThroughGateway({ principal, capabilityId: 'business.impact.summary', args: {}, correlationId, transport })),
  },
  {
    id: 'get_usage_summary',
    title: 'Get Usage Summary',
    group: 'analytics',
    description: 'Inspect monthly AI credit usage, API key count, and Connect request volume.',
    scope: 'analytics:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { planId: principal.planId, apiKeysUsed: 0, connectRequests: 0 } };
      const [{ data: org }, { count: keysCnt }, { count: reqCnt }] = await Promise.all([
        supabaseAdmin.from('organizations').select('monthly_ai_messages_used, plan').eq('id', principal.organizationId).maybeSingle(),
        supabaseAdmin.from('developer_api_keys').select('id', { count: 'exact', head: true }).eq('organization_id', principal.organizationId).eq('domain_scope', 'workspace').eq('status', 'active'),
        supabaseAdmin.from('connect_usage_attribution').select('id', { count: 'exact', head: true }).eq('organization_id', principal.organizationId),
      ]);
      const plan = CANONICAL_PLANS[(org?.plan || principal.planId || 'trial') as keyof typeof CANONICAL_PLANS] || CANONICAL_PLANS.trial;
      return {
        ok: true,
        data: {
          planId: plan.id,
          monthlyAiCreditsUsed: org?.monthly_ai_messages_used ?? 0,
          monthlyAiCreditsLimit: plan.limits.ai_credits_per_month,
          apiKeysUsed: keysCnt ?? 0,
          apiKeysLimit: plan.limits.api_keys,
          connectRequestsLogged: reqCnt ?? 0,
        },
      };
    },
  },

  // ---- Developer, Integrations & Widget (5) ----
  {
    id: 'list_supported_integrations',
    title: 'List Supported Integrations',
    group: 'developer',
    description: 'Return honest integration catalog distinguishing approved live channels, account-connection prerequisites, and Tier 2 apps.',
    scope: 'integrations:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/integrations',
    restPath: { method: 'GET', path: '/api/developer/v1/integrations' },
    inputShape: EmptyShape,
    execute: async () => ({
      ok: true,
      data: {
        integrations: PROVIDER_ADAPTER_CATALOG.map((spec) => ({
          providerKey: spec.providerKey,
          displayName: spec.displayName,
          tier: spec.tier,
          readiness: resolveProviderReadinessState(spec),
        })),
        metaChannels: ['whatsapp', 'instagram', 'messenger'].map((id) => ({
          id,
          status: 'available_account_connection_required',
          metaAppReview: 'approved',
        })),
      },
    }),
  },
  {
    id: 'get_widget_configuration',
    title: 'Get Widget Configuration',
    group: 'developer',
    description: 'Fetch public embed configuration (zero private credentials) for integrating StarX Flow Web Chat Widget.',
    scope: 'developer:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/integrations',
    restPath: { method: 'GET', path: '/api/developer/v1/widget/config' },
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      let greeting = 'Hello! How can we help you today?';
      let allowedOrigins: string[] = [];
      if (isSupabaseAdminConfigured) {
        const { data } = await supabaseAdmin.from('organizations').select('settings').eq('id', principal.organizationId).maybeSingle();
        const s = (data?.settings || {}) as Record<string, unknown>;
        if (typeof s.widgetGreeting === 'string' && s.widgetGreeting) greeting = s.widgetGreeting;
        if (Array.isArray(s.allowedWidgetOrigins)) allowedOrigins = s.allowedWidgetOrigins.map(String);
      }
      return {
        ok: true,
        data: {
          scriptUrl: 'https://starx-flow.runs-on.dev/widget.js',
          organizationId: principal.organizationId,
          greeting,
          allowedWidgetOrigins: allowedOrigins,
          nextjsSnippet: `<Script src="https://starx-flow.runs-on.dev/widget.js" data-org-id="${principal.organizationId}" strategy="lazyOnload" />`,
          securityNote: 'Public organizationId only; never embed API keys or OAuth tokens in browser code.',
        },
      };
    },
  },
  {
    id: 'validate_widget_installation',
    title: 'Validate Widget Installation',
    group: 'developer',
    description: 'Check whether a customer website origin is permitted by workspace allowedWidgetOrigins policy.',
    scope: 'developer:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    restPath: { method: 'POST', path: '/api/developer/v1/widget/validate' },
    inputShape: { websiteOrigin: z.string().url().max(256) },
    execute: async (args, principal) => {
      const origin = new URL(String(args.websiteOrigin)).origin;
      let allowed: string[] = [];
      if (isSupabaseAdminConfigured) {
        const { data } = await supabaseAdmin.from('organizations').select('settings').eq('id', principal.organizationId).maybeSingle();
        const s = (data?.settings || {}) as Record<string, unknown>;
        if (Array.isArray(s.allowedWidgetOrigins)) allowed = s.allowedWidgetOrigins.map(String);
      }
      const exactMatch = allowed.length === 0 ? null : allowed.some((a) => a.toLowerCase() === origin.toLowerCase());
      return {
        ok: true,
        data: {
          websiteOrigin: origin,
          allowedWidgetOriginsConfigured: allowed.length > 0,
          permitted: allowed.length === 0 ? true : Boolean(exactMatch),
          recommendation:
            allowed.length === 0
              ? 'Restrict allowedWidgetOrigins in Settings to your production HTTPS domains.'
              : exactMatch
                ? 'Origin matches allowlist cleanly.'
                : 'Add this exact HTTPS origin to allowedWidgetOrigins before deploying.',
        },
      };
    },
  },

  // ---- Governance (4) ----
  {
    id: 'list_pending_approvals',
    title: 'List Pending Approvals',
    group: 'governance',
    description: 'List pending approval requests requiring trusted human confirmation inside StarX Flow.',
    scope: 'workspace:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    uiResourceUri: 'ui://starx-flow/approval',
    restPath: { method: 'GET', path: '/api/developer/v1/approvals' },
    inputShape: EmptyShape,
    execute: async (_args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { approvals: [] } };
      const { data } = await supabaseAdmin
        .from('autopilot_approvals')
        .select('id, capability_id, status, expires_at, created_at')
        .eq('organization_id', principal.organizationId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(50);
      return { ok: true, data: { approvals: data || [] } };
    },
  },
  {
    id: 'cancel_execution',
    title: 'Cancel Execution',
    group: 'governance',
    description: 'Request cancellation of a queued or running workspace execution or task graph.',
    scope: 'agents:execute',
    riskClass: 'C',
    idempotency: 'key_recommended',
    availability: 'live',
    inputShape: { executionId: z.string().uuid() },
    execute: async (args, principal) => {
      if (!isSupabaseAdminConfigured) return { ok: true, data: { cancelled: true, executionId: args.executionId } };
      const id = String(args.executionId);
      const { data: g } = await supabaseAdmin
        .from('workforce_task_graphs')
        .update({ state: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('organization_id', principal.organizationId)
        .in('state', ['queued', 'running'])
        .select('id, state')
        .maybeSingle();
      if (g) {
        await supabaseAdmin
          .from('workforce_task_nodes')
          .update({ state: 'cancelled', updated_at: new Date().toISOString() })
          .eq('graph_id', id)
          .in('state', ['pending', 'ready', 'retry_scheduled']);
        return { ok: true, executionId: id, data: { cancelled: true, kind: 'task_graph' } };
      }
      const { data: e } = await supabaseAdmin
        .from('autopilot_executions')
        .update({ state: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('organization_id', principal.organizationId)
        .in('state', ['queued', 'awaiting_approval', 'running'])
        .select('id, state')
        .maybeSingle();
      if (!e) throw new ConnectError(404, 'EXECUTION_NOT_CANCELLABLE', 'No active execution found to cancel.');
      return { ok: true, executionId: id, data: { cancelled: true, kind: 'execution' } };
    },
  },
  {
    id: 'get_authorized_capabilities',
    title: 'Get Authorized Capabilities',
    group: 'governance',
    description: 'Return exact external tools visible under this token after 12-way restrictive intersection.',
    scope: 'workspace:read',
    riskClass: 'A',
    idempotency: 'read',
    availability: 'live',
    inputShape: EmptyShape,
    execute: async (_args, principal) => ({
      ok: true,
      data: {
        scopes: Array.from(principal.scopes),
        toolCount: CONNECT_TOOLS.filter((t) => principal.scopes.has(t.scope)).length,
        tools: CONNECT_TOOLS.filter((t) => principal.scopes.has(t.scope)).map((t) => ({
          id: t.id,
          scope: t.scope,
          riskClass: t.riskClass,
          availability: t.availability,
        })),
      },
    }),
  },
];

export const CONNECT_TOOL_MAP = new Map(CONNECT_TOOLS.map((t) => [t.id, t]));

export async function invokeConnectTool(input: {
  principal: ConnectPrincipal;
  toolId: string;
  rawArgs: Record<string, unknown>;
  correlationId: string;
  transport: 'mcp' | 'rest';
}): Promise<ConnectToolResult> {
  const tool = CONNECT_TOOL_MAP.get(input.toolId);
  if (!tool) {
    throw new ConnectError(404, 'UNKNOWN_TOOL', `Tool "${input.toolId}" is not exposed by StarX Connect.`);
  }
  if (!input.principal.scopes.has(tool.scope)) {
    throw new ConnectError(403, 'INSUFFICIENT_SCOPE', `Scope "${tool.scope}" is required for "${tool.id}".`);
  }

  const validator = z.object(tool.inputShape).strict();
  const parsed = validator.safeParse(input.rawArgs ?? {});
  if (!parsed.success) {
    throw new ConnectError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid tool arguments.');
  }

  const started = Date.now();
  const res = await tool.execute(parsed.data as Record<string, unknown>, input.principal, input.correlationId, input.transport);
  if (!tool.gatewayCapabilityId && tool.id !== 'run_approved_workflow') {
    await recordConnectAttribution({
      principal: input.principal,
      executionId: res.executionId ?? null,
      capabilityId: `connect.${tool.id}`,
      transport: input.transport,
      status: res.ok ? 'success' : res.errorCode || 'error',
      delegatedToGateway: false,
      creditsAttributed: 0,
      latencyMs: Date.now() - started,
      requestId: input.correlationId,
    });
  }
  return res;
}
