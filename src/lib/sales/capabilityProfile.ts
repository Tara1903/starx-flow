import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { authenticateStaffRequest, type AuthenticatedStaffSession } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

export type SalesProfileRole =
  | 'standard_staff'
  | 'sales_reader'
  | 'sales_proposer'
  | 'sales_editor'
  | 'founder_approver';

export type SalesScope =
  | 'sales.read'
  | 'crm.read'
  | 'crm.apply'
  | 'tasks.read'
  | 'offers.read'
  | 'offers.preview'
  | 'offers.approve'
  | 'offers.issue'
  | 'offers.revoke'
  | 'sales.report.read';

export type RestrictedCapabilityKey =
  | 'crm_read'
  | 'proposals'
  | 'apply_changes'
  | 'routine_crm'
  | 'destructive_crm'
  | 'outbound_messaging'
  | 'sequence_execution'
  | 'calendar_writes'
  | 'offer_preview'
  | 'offer_approval'
  | 'offer_issuance'
  | 'offer_revoke'
  | 'billing_checkout'
  | 'team_invites'
  | 'report_read';

export interface SalesWorkspacePolicy {
  organizationId: string;
  environment: 'staging' | 'production';
  internalSalesOpsEnabled?: boolean;
  allowExternalActions: boolean;
  founding100Live: boolean;
  checkoutLive: boolean;
  emergencyKillSwitch: boolean;
  autonomousRoutineCrm: boolean;
  maxDiscountBps: number;
  defaultDailyActionLimit: number;
}

export interface SalesAgentProfileRecord {
  id: string;
  organizationId: string;
  userId: string;
  profileRole: Exclude<SalesProfileRole, 'standard_staff'>;
  isActive: boolean;
  allowCrmRead: boolean;
  allowProposals: boolean;
  allowApplyChanges: boolean;
  allowRoutineCrm: boolean;
  allowOutboundMessaging: boolean;
  allowSequenceExecution: boolean;
  allowCalendarWrites: boolean;
  allowOfferPreview: boolean;
  allowOfferApproval: boolean;
  allowOfferIssuance: boolean;
  allowBillingCheckout: boolean;
  allowTeamInvites: boolean;
  maxDiscountBps: number;
  dailyActionLimit: number | null;
  dailyActionMode?: 'limited' | 'unlimited';
  emergencyKillSwitch: boolean;
  notes?: string | null;
}

export interface ResolvedSalesActor {
  organizationId: string;
  userId: string;
  userEmail?: string;
  staffRole: 'owner' | 'admin' | 'agent';
  actorProfile: SalesProfileRole;
  authMethod: 'session' | 'oauth_token';
  oauthClientId?: string | null;
  policy: SalesWorkspacePolicy;
  restrictedProfile: SalesAgentProfileRecord | null;
  scopes: Set<SalesScope>;
  capabilities: Record<RestrictedCapabilityKey, boolean>;
  requestId: string;
}

export interface SalesOAuthClientRecord {
  clientId: string;
  clientName: string;
  redirectUris: string[];
  resourceUri: string;
  allowedScopes: SalesScope[];
  pkceRequired: boolean;
  isActive: boolean;
}

export interface SalesOAuthTokenRecord {
  tokenHash: string;
  organizationId: string;
  userId: string;
  clientId: string;
  resourceUri: string;
  scopes: SalesScope[];
  expiresAt: string;
  revokedAt?: string | null;
}

const ALL_SALES_SCOPES: SalesScope[] = [
  'sales.read',
  'crm.read',
  'crm.apply',
  'tasks.read',
  'offers.read',
  'offers.preview',
  'offers.approve',
  'offers.issue',
  'offers.revoke',
  'sales.report.read',
];

const DEFAULT_POLICY_VALUES = {
  environment: (process.env.VERCEL_ENV === 'production' && process.env.STARX_STAGING_SALES_ENABLED !== 'true'
    ? 'production'
    : 'staging') as 'staging' | 'production',
  allowExternalActions: process.env.SALES_ALLOW_EXTERNAL_ACTIONS === 'true',
  founding100Live: process.env.FOUNDING100_LIVE === 'true',
  checkoutLive: process.env.CREEM_LIVE_ENABLED === 'true' && process.env.SALES_CHECKOUT_LIVE === 'true',
  emergencyKillSwitch: process.env.SALES_EMERGENCY_KILL_SWITCH === 'true',
  autonomousRoutineCrm: process.env.SALES_AUTONOMOUS_ROUTINE_CRM === 'true',
  maxDiscountBps: 2000,
  defaultDailyActionLimit: 100,
};

// In-memory state for hermetic tests and local staging fixtures without DB writes
const inMemoryPolicies = new Map<string, SalesWorkspacePolicy>();
const inMemoryProfiles = new Map<string, SalesAgentProfileRecord>();
const inMemoryOAuthClients = new Map<string, SalesOAuthClientRecord>();
const inMemoryOAuthTokens = new Map<string, SalesOAuthTokenRecord>();
const inMemoryAuditLogs: Array<Record<string, unknown>> = [];
const inMemoryDailyActionCounts = new Map<string, number>();

export function clearSalesCapabilityInMemory(): void {
  inMemoryPolicies.clear();
  inMemoryProfiles.clear();
  inMemoryOAuthClients.clear();
  inMemoryOAuthTokens.clear();
  inMemoryAuditLogs.length = 0;
  inMemoryDailyActionCounts.clear();
}

export function setInMemoryWorkspacePolicy(policy: SalesWorkspacePolicy): void {
  inMemoryPolicies.set(policy.organizationId, policy);
}

export function setInMemorySalesProfile(profile: SalesAgentProfileRecord): void {
  inMemoryProfiles.set(`${profile.organizationId}:${profile.userId}`, profile);
}

export function registerInMemoryOAuthClient(client: SalesOAuthClientRecord): void {
  inMemoryOAuthClients.set(client.clientId, client);
}

export function registerInMemoryOAuthToken(rawToken: string, record: Omit<SalesOAuthTokenRecord, 'tokenHash'>): void {
  const tokenHash = hashToken(rawToken);
  inMemoryOAuthTokens.set(tokenHash, { ...record, tokenHash });
}

export function getInMemoryAuditLogs(organizationId?: string): Array<Record<string, unknown>> {
  return organizationId
    ? inMemoryAuditLogs.filter((entry) => entry.organization_id === organizationId)
    : [...inMemoryAuditLogs];
}

export function listInMemorySalesProfiles(organizationId: string): SalesAgentProfileRecord[] {
  return Array.from(inMemoryProfiles.values()).filter((p) => p.organizationId === organizationId);
}

export function getInMemoryOAuthClient(clientId: string): SalesOAuthClientRecord | undefined {
  return inMemoryOAuthClients.get(clientId);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function makeDefaultPolicy(organizationId: string): SalesWorkspacePolicy {
  return {
    organizationId,
    environment: DEFAULT_POLICY_VALUES.environment,
    allowExternalActions: false,
    founding100Live: false,
    checkoutLive: false,
    emergencyKillSwitch: DEFAULT_POLICY_VALUES.emergencyKillSwitch,
    autonomousRoutineCrm: false,
    maxDiscountBps: DEFAULT_POLICY_VALUES.maxDiscountBps,
    defaultDailyActionLimit: DEFAULT_POLICY_VALUES.defaultDailyActionLimit,
  };
}

export function buildProfileTemplate(params: {
  id?: string;
  organizationId: string;
  userId: string;
  profileRole: Exclude<SalesProfileRole, 'standard_staff'>;
  maxDiscountBps?: number;
  dailyActionLimit?: number | null;
  dailyActionMode?: 'limited' | 'unlimited';
}): SalesAgentProfileRecord {
  const role = params.profileRole;
  const base: SalesAgentProfileRecord = {
    id: params.id || crypto.randomUUID(),
    organizationId: params.organizationId,
    userId: params.userId,
    profileRole: role,
    isActive: true,
    allowCrmRead: true,
    allowProposals: role === 'sales_proposer' || role === 'sales_editor' || role === 'founder_approver',
    allowApplyChanges: role === 'sales_editor' || role === 'founder_approver',
    allowRoutineCrm: false,
    allowOutboundMessaging: false,
    allowSequenceExecution: false,
    allowCalendarWrites: false,
    allowOfferPreview: true,
    allowOfferApproval: role === 'founder_approver',
    allowOfferIssuance: role === 'founder_approver',
    allowBillingCheckout: role === 'founder_approver',
    allowTeamInvites: false,
    maxDiscountBps: params.maxDiscountBps ?? (role === 'founder_approver' ? 2000 : role === 'sales_proposer' ? 1500 : 0),
    dailyActionMode: params.dailyActionMode ?? (params.dailyActionLimit === null ? 'unlimited' : 'limited'),
    dailyActionLimit: params.dailyActionMode === 'unlimited' ? null : (params.dailyActionLimit ?? 100),
    emergencyKillSwitch: false,
  };
  return base;
}

const CAPABILITY_TO_SCOPE: Record<RestrictedCapabilityKey, SalesScope | null> = {
  crm_read: 'crm.read',
  proposals: 'sales.read',
  apply_changes: 'crm.apply',
  routine_crm: 'crm.apply',
  destructive_crm: null,
  outbound_messaging: null,
  sequence_execution: null,
  calendar_writes: null,
  offer_preview: 'offers.preview',
  offer_approval: 'offers.approve',
  offer_issuance: 'offers.issue',
  offer_revoke: 'offers.revoke',
  billing_checkout: null,
  team_invites: null,
  report_read: 'sales.report.read',
};

function computePermissionsForActor(params: {
  staffRole: 'owner' | 'admin' | 'agent';
  profile: SalesAgentProfileRecord | null;
  policy: SalesWorkspacePolicy;
  explicitOAuthScopes?: Set<SalesScope>;
}): {
  actorProfile: SalesProfileRole;
  scopes: Set<SalesScope>;
  capabilities: Record<RestrictedCapabilityKey, boolean>;
} {
  const { staffRole, profile, policy, explicitOAuthScopes } = params;

  const isKilled = policy.emergencyKillSwitch || Boolean(profile?.emergencyKillSwitch);

  // Ordinary StarX Flow owners/admins/members without a sales_agent_profiles restriction
  if (!profile) {
    const isFounderOrAdmin = staffRole === 'owner' || staffRole === 'admin';
    const actorProfile: SalesProfileRole = isFounderOrAdmin ? 'founder_approver' : 'sales_editor';
    const scopes = new Set<SalesScope>(
      isFounderOrAdmin
        ? ALL_SALES_SCOPES
        : ['sales.read', 'crm.read', 'crm.apply', 'tasks.read', 'offers.read', 'offers.preview', 'sales.report.read']
    );

    const caps: Record<RestrictedCapabilityKey, boolean> = {
      crm_read: true,
      proposals: !isKilled,
      apply_changes: !isKilled,
      routine_crm: !isKilled,
      destructive_crm: !isKilled,
      outbound_messaging: !isKilled,
      sequence_execution: !isKilled,
      calendar_writes: !isKilled,
      offer_preview: true,
      offer_approval: isFounderOrAdmin && !isKilled && (policy.environment === 'staging' || policy.founding100Live),
      offer_issuance: isFounderOrAdmin && !isKilled && (policy.environment === 'staging' || policy.founding100Live),
      offer_revoke: isFounderOrAdmin && !isKilled,
      billing_checkout: staffRole === 'owner' && !isKilled && (policy.environment === 'staging' || (policy.founding100Live && policy.checkoutLive)),
      team_invites: isFounderOrAdmin && !isKilled,
      report_read: true,
    };

    if (explicitOAuthScopes) {
      for (const s of Array.from(scopes)) {
        if (!explicitOAuthScopes.has(s)) scopes.delete(s);
      }
      for (const key of Object.keys(caps) as RestrictedCapabilityKey[]) {
        const mapped = CAPABILITY_TO_SCOPE[key];
        if (!mapped || !explicitOAuthScopes.has(mapped)) {
          caps[key] = false;
        }
      }
      // Future MCP adapter must never unlock external billing/invites/email/approval/revocation
      caps.destructive_crm = false;
      caps.outbound_messaging = false;
      caps.sequence_execution = false;
      caps.calendar_writes = false;
      caps.offer_approval = false;
      caps.offer_issuance = false;
      caps.offer_revoke = false;
      caps.billing_checkout = false;
      caps.team_invites = false;
    }

    return {
      actorProfile: profile ? actorProfile : isFounderOrAdmin ? 'founder_approver' : 'standard_staff',
      scopes,
      capabilities: caps,
    };
  }

  // Dedicated restricted sales-agent capability profile
  const active = profile.isActive && !isKilled;
  const externalAllowed = active && policy.allowExternalActions;
  const isFounderProfile = profile.profileRole === 'founder_approver';

  const scopes = new Set<SalesScope>();
  if (profile.allowCrmRead) {
    scopes.add('sales.read');
    scopes.add('crm.read');
    scopes.add('tasks.read');
    scopes.add('offers.read');
    scopes.add('sales.report.read');
  }
  if (profile.allowOfferPreview) scopes.add('offers.preview');
  if (active && (profile.allowApplyChanges || (policy.autonomousRoutineCrm && profile.allowRoutineCrm))) {
    scopes.add('crm.apply');
  }
  if (active && isFounderProfile && profile.allowOfferApproval) scopes.add('offers.approve');
  if (active && isFounderProfile && profile.allowOfferIssuance) scopes.add('offers.issue');
  if (active && isFounderProfile && profile.allowOfferIssuance) scopes.add('offers.revoke');

  const caps: Record<RestrictedCapabilityKey, boolean> = {
    crm_read: profile.isActive && profile.allowCrmRead,
    proposals: active && profile.allowProposals,
    apply_changes: active && profile.allowApplyChanges && profile.profileRole !== 'sales_proposer' && profile.profileRole !== 'sales_reader',
    routine_crm: active && policy.autonomousRoutineCrm && profile.allowRoutineCrm,
    destructive_crm: active && isFounderProfile,
    outbound_messaging: externalAllowed && profile.allowOutboundMessaging,
    sequence_execution: externalAllowed && profile.allowSequenceExecution,
    calendar_writes: externalAllowed && profile.allowCalendarWrites,
    offer_preview: profile.isActive && profile.allowOfferPreview,
    offer_approval: active && isFounderProfile && profile.allowOfferApproval && (policy.environment === 'staging' || policy.founding100Live),
    offer_issuance: active && isFounderProfile && profile.allowOfferIssuance && (policy.environment === 'staging' || policy.founding100Live),
    offer_revoke: active && isFounderProfile && profile.allowOfferApproval,
    billing_checkout: active && isFounderProfile && profile.allowBillingCheckout && (policy.environment === 'staging' || (policy.founding100Live && policy.checkoutLive)),
    team_invites: externalAllowed && isFounderProfile && profile.allowTeamInvites,
    report_read: profile.isActive && profile.allowCrmRead,
  };

  if (explicitOAuthScopes) {
    for (const s of Array.from(scopes)) {
      if (!explicitOAuthScopes.has(s)) scopes.delete(s);
    }
    for (const key of Object.keys(caps) as RestrictedCapabilityKey[]) {
      const mapped = CAPABILITY_TO_SCOPE[key];
      if (!mapped || !explicitOAuthScopes.has(mapped)) {
        caps[key] = false;
      }
    }
    caps.destructive_crm = false;
    caps.outbound_messaging = false;
    caps.sequence_execution = false;
    caps.calendar_writes = false;
    caps.offer_approval = false;
    caps.offer_issuance = false;
    caps.offer_revoke = false;
    caps.billing_checkout = false;
    caps.team_invites = false;
  }

  return {
    actorProfile: profile.profileRole,
    scopes,
    capabilities: caps,
  };
}

export async function loadWorkspaceSalesPolicy(organizationId: string): Promise<SalesWorkspacePolicy> {
  const mem = inMemoryPolicies.get(organizationId);
  if (mem) return mem;

  if (isSupabaseAdminConfigured) {
    try {
      const { data } = await supabaseAdmin
        .from('sales_workspace_policies')
        .select('*')
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (data) {
        const meta = (data.policy_metadata && typeof data.policy_metadata === 'object' ? data.policy_metadata : {}) as Record<string, unknown>;
        return {
          organizationId: data.organization_id,
          environment: data.environment === 'production' ? 'production' : 'staging',
          internalSalesOpsEnabled: Boolean(meta.internal_sales_ops_enabled),
          allowExternalActions: Boolean(data.allow_external_actions),
          founding100Live: Boolean(data.founding100_live),
          checkoutLive: Boolean(data.checkout_live),
          emergencyKillSwitch: Boolean(data.emergency_kill_switch),
          autonomousRoutineCrm: Boolean(data.autonomous_routine_crm),
          maxDiscountBps: Number(data.max_discount_bps ?? 2000),
          defaultDailyActionLimit: Number(data.default_daily_action_limit ?? 100),
        };
      }
    } catch {
      // Safe fallback to locked defaults
    }
  }

  return makeDefaultPolicy(organizationId);
}

export async function loadRestrictedSalesProfile(
  organizationId: string,
  userId: string
): Promise<SalesAgentProfileRecord | null> {
  const mem = inMemoryProfiles.get(`${organizationId}:${userId}`);
  if (mem) return mem;

  if (isSupabaseAdminConfigured) {
    try {
      const { data } = await supabaseAdmin
        .from('sales_agent_profiles')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .maybeSingle();

      if (data) {
        return {
          id: data.id,
          organizationId: data.organization_id,
          userId: data.user_id,
          profileRole: data.profile_role,
          isActive: Boolean(data.is_active),
          allowCrmRead: Boolean(data.allow_crm_read),
          allowProposals: Boolean(data.allow_proposals),
          allowApplyChanges: Boolean(data.allow_apply_changes),
          allowRoutineCrm: Boolean(data.allow_routine_crm),
          allowOutboundMessaging: Boolean(data.allow_outbound_messaging),
          allowSequenceExecution: Boolean(data.allow_sequence_execution),
          allowCalendarWrites: Boolean(data.allow_calendar_writes),
          allowOfferPreview: Boolean(data.allow_offer_preview),
          allowOfferApproval: Boolean(data.allow_offer_approval),
          allowOfferIssuance: Boolean(data.allow_offer_issuance),
          allowBillingCheckout: Boolean(data.allow_billing_checkout),
          allowTeamInvites: Boolean(data.allow_team_invites),
          maxDiscountBps: Number(data.max_discount_bps ?? 0),
          dailyActionMode:
            data.daily_action_mode === 'unlimited' || data.daily_action_limit === null
              ? 'unlimited'
              : 'limited',
          dailyActionLimit:
            data.daily_action_limit === null || data.daily_action_limit === undefined
              ? null
              : Number(data.daily_action_limit),
          emergencyKillSwitch: Boolean(data.emergency_kill_switch),
          notes: data.notes,
        };
      }
    } catch {
      // Preserve null when table/row absent
    }
  }

  return null;
}

const SENSITIVE_AUDIT_KEYS = /token|secret|signature|password|authorization|checkout_url|coupon|code|raw_body|cookie/i;

export function redactAuditDetails(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_AUDIT_KEYS.test(k)) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = redactAuditDetails(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function recordSalesAudit(entry: {
  organizationId: string;
  actorId: string;
  actorProfile: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  objectVersion?: number | null;
  requestId: string;
  correlationId?: string | null;
  permissionChecked: string;
  outcome: 'allowed' | 'denied' | 'conflict' | 'error';
  details?: Record<string, unknown>;
}): Promise<void> {
  const row = {
    organization_id: entry.organizationId,
    actor_id: entry.actorId,
    actor_profile: entry.actorProfile,
    action: entry.action,
    resource_type: entry.resourceType,
    resource_id: entry.resourceId ?? null,
    object_version: entry.objectVersion ?? null,
    request_id: entry.requestId,
    correlation_id: entry.correlationId ?? entry.requestId,
    permission_checked: entry.permissionChecked,
    outcome: entry.outcome,
    details: redactAuditDetails(entry.details || {}),
    created_at: new Date().toISOString(),
  };

  inMemoryAuditLogs.unshift(row);
  if (inMemoryAuditLogs.length > 500) {
    inMemoryAuditLogs.length = 500;
  }

  if (isSupabaseAdminConfigured) {
    try {
      await supabaseAdmin.from('sales_audit_logs').insert(row);
    } catch {
      // Keep non-blocking telemetry safe in local tests
    }
  }
}

const inMemoryBurstTimestamps = new Map<string, number[]>();

export function checkTechnicalBurstRateLimit(
  actor: ResolvedSalesActor,
  maxRequestsPerMinute = 120
): { allowed: boolean; used: number; limit: number; windowSeconds: number } {
  const now = Date.now();
  const windowMs = 60_000;
  const key = `${actor.organizationId}:${actor.userId}`;
  const recent = (inMemoryBurstTimestamps.get(key) || []).filter((ts) => now - ts < windowMs);
  recent.push(now);
  inMemoryBurstTimestamps.set(key, recent);
  return {
    allowed: recent.length <= maxRequestsPerMinute,
    used: recent.length,
    limit: maxRequestsPerMinute,
    windowSeconds: 60,
  };
}

export async function checkDailyActionQuota(
  actor: ResolvedSalesActor
): Promise<{ allowed: boolean; unlimited: boolean; used: number; limit: number | null }> {
  const profile = actor.restrictedProfile;
  const isUnlimited =
    Boolean(profile) && (profile!.dailyActionMode === 'unlimited' || profile!.dailyActionLimit === null);
  const limit = isUnlimited ? null : (profile?.dailyActionLimit ?? actor.policy.defaultDailyActionLimit);
  const dayKey = new Date().toISOString().slice(0, 10);
  const memKey = `${actor.organizationId}:${actor.userId}:${dayKey}`;

  if (isSupabaseAdminConfigured) {
    try {
      const startOfDay = `${dayKey}T00:00:00.000Z`;
      const { count } = await supabaseAdmin
        .from('sales_audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', actor.organizationId)
        .eq('actor_id', actor.userId)
        .eq('outcome', 'allowed')
        .gte('created_at', startOfDay);

      const used = Number(count || 0);
      return { allowed: isUnlimited || used < limit!, unlimited: isUnlimited, used, limit };
    } catch {
      // Fallback cleanly to memory counter
    }
  }

  const used = inMemoryDailyActionCounts.get(memKey) ?? 0;
  return { allowed: isUnlimited || used < limit!, unlimited: isUnlimited, used, limit };
}

export function incrementInMemoryActionCount(organizationId: string, userId: string): void {
  const dayKey = new Date().toISOString().slice(0, 10);
  const memKey = `${organizationId}:${userId}:${dayKey}`;
  inMemoryDailyActionCounts.set(memKey, (inMemoryDailyActionCounts.get(memKey) ?? 0) + 1);
}

/**
 * Verifies same-origin for cookie-authenticated browser writes.
 */
export function verifyBrowserSameOrigin(req: Request | NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (authHeader && /^Bearer\s+/i.test(authHeader)) return true;

  const cookieHeader = req.headers.get('cookie');
  if (!cookieHeader) return true; // Unit tests calling without cookies/origin headers

  const origin = req.headers.get('origin') || req.headers.get('referer');
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const host = (req.headers.get('host') || '').toLowerCase();
    const configuredApp = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || '').trim();
    const configuredHost = configuredApp ? new URL(configuredApp).host.toLowerCase() : '';
    return originHost === host || (Boolean(configuredHost) && originHost === configuredHost);
  } catch {
    return false;
  }
}

export async function authenticateSalesRequest(
  req: Request | NextRequest,
  options?: {
    requiredScope?: SalesScope;
    requiredCapability?: RestrictedCapabilityKey;
    expectedResourceUri?: string;
    suppressDeniedAudit?: boolean;
  }
): Promise<
  | { ok: true; actor: ResolvedSalesActor }
  | { ok: false; status: number; code: string; message: string; requestId: string }
> {
  const requestId = req.headers.get('x-request-id')?.trim() || `req_${crypto.randomUUID()}`;

  if (!verifyBrowserSameOrigin(req)) {
    return {
      ok: false,
      status: 403,
      code: 'CSRF_ORIGIN_MISMATCH',
      message: 'Cross-origin browser write rejected.',
      requestId,
    };
  }

  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (authHeader && /^Bearer\s+sxf_mcp_/i.test(authHeader)) {
    const rawToken = authHeader.replace(/^Bearer\s+/i, '').trim();
    const hashed = hashToken(rawToken);
    let tokenRec: SalesOAuthTokenRecord | null = inMemoryOAuthTokens.get(hashed) || null;
    let clientRec: SalesOAuthClientRecord | null = tokenRec ? inMemoryOAuthClients.get(tokenRec.clientId) || null : null;

    if (!tokenRec && isSupabaseAdminConfigured) {
      const { data: dbToken } = await supabaseAdmin
        .from('sales_oauth_tokens')
        .select('*')
        .eq('token_hash', hashed)
        .maybeSingle();

      if (dbToken) {
        tokenRec = {
          tokenHash: dbToken.token_hash,
          organizationId: dbToken.organization_id,
          userId: dbToken.user_id,
          clientId: dbToken.client_id,
          resourceUri: dbToken.resource_uri,
          scopes: dbToken.scopes as SalesScope[],
          expiresAt: dbToken.expires_at,
          revokedAt: dbToken.revoked_at,
        };
        const { data: dbClient } = await supabaseAdmin
          .from('sales_oauth_clients')
          .select('*')
          .eq('client_id', dbToken.client_id)
          .maybeSingle();
        if (dbClient) {
          clientRec = {
            clientId: dbClient.client_id,
            clientName: dbClient.client_name,
            redirectUris: dbClient.redirect_uris,
            resourceUri: dbClient.resource_uri,
            allowedScopes: dbClient.allowed_scopes as SalesScope[],
            pkceRequired: Boolean(dbClient.pkce_required),
            isActive: Boolean(dbClient.is_active),
          };
        }
      }
    }

    if (
      !tokenRec ||
      tokenRec.revokedAt ||
      Date.parse(tokenRec.expiresAt) <= Date.now() ||
      !clientRec ||
      !clientRec.isActive
    ) {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_OAUTH_TOKEN',
        message: 'Scoped OAuth access token is expired, revoked, or unrecognized.',
        requestId,
      };
    }

    if (options?.expectedResourceUri && tokenRec.resourceUri !== options.expectedResourceUri) {
      return {
        ok: false,
        status: 403,
        code: 'INVALID_AUDIENCE',
        message: 'OAuth token audience does not match this protected resource.',
        requestId,
      };
    }

    // Re-check active workspace membership on every call
    let staffRole: 'owner' | 'admin' | 'agent' = 'agent';
    if (isSupabaseAdminConfigured) {
      const { data: memRow } = await supabaseAdmin
        .from('organization_members')
        .select('role')
        .eq('organization_id', tokenRec.organizationId)
        .eq('user_id', tokenRec.userId)
        .maybeSingle();
      if (!memRow) {
        return {
          ok: false,
          status: 403,
          code: 'MEMBERSHIP_REVOKED',
          message: 'Workspace membership is no longer active.',
          requestId,
        };
      }
      staffRole = memRow.role === 'owner' ? 'owner' : memRow.role === 'admin' ? 'admin' : 'agent';
    }

    const [policy, restrictedProfile] = await Promise.all([
      loadWorkspaceSalesPolicy(tokenRec.organizationId),
      loadRestrictedSalesProfile(tokenRec.organizationId, tokenRec.userId),
    ]);

    const computed = computePermissionsForActor({
      staffRole,
      profile: restrictedProfile,
      policy,
      explicitOAuthScopes: new Set(tokenRec.scopes),
    });

    const actor: ResolvedSalesActor = {
      organizationId: tokenRec.organizationId,
      userId: tokenRec.userId,
      staffRole,
      actorProfile: computed.actorProfile,
      authMethod: 'oauth_token',
      oauthClientId: clientRec.clientId,
      policy,
      restrictedProfile,
      scopes: computed.scopes,
      capabilities: computed.capabilities,
      requestId,
    };

    const gateFailure = checkActorGate(actor, options?.requiredScope, options?.requiredCapability);
    if (gateFailure) {
      await recordSalesAudit({
        organizationId: actor.organizationId,
        actorId: actor.userId,
        actorProfile: actor.actorProfile,
        action: 'sales.access.denied',
        resourceType: 'sales_api',
        requestId,
        permissionChecked: options?.requiredCapability || options?.requiredScope || 'auth',
        outcome: 'denied',
        details: { code: gateFailure.code, authMethod: 'oauth_token' },
      });
      return { ok: false, ...gateFailure, requestId };
    }

    return { ok: true, actor };
  }

  // Standard first-party cookie / Supabase Bearer authentication
  const staffAuth = await authenticateStaffRequest(req);
  if (!staffAuth.authenticated) {
    return {
      ok: false,
      status: staffAuth.status,
      code: staffAuth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
      message: staffAuth.error,
      requestId,
    };
  }

  const { organizationId, user, role } = staffAuth.session;
  const [policy, restrictedProfile] = await Promise.all([
    loadWorkspaceSalesPolicy(organizationId),
    loadRestrictedSalesProfile(organizationId, user.id),
  ]);

  const allowEnvIds = (process.env.INTERNAL_SALES_WORKSPACE_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const internalWorkspaceAuthorized =
    !isSupabaseAdminConfigured ||
    process.env.NODE_ENV === 'test' ||
    Boolean(policy.internalSalesOpsEnabled) ||
    allowEnvIds.includes(organizationId);

  if (!internalWorkspaceAuthorized) {
    if (!options?.suppressDeniedAudit) {
      await recordSalesAudit({
        organizationId,
        actorId: user.id,
        actorProfile: restrictedProfile?.profileRole || role,
        action: 'sales.workspace.denied',
        resourceType: 'sales_api',
        requestId,
        permissionChecked: 'internal_sales_workspace',
        outcome: 'denied',
        details: { reason: 'NOT_INTERNAL_SALES_WORKSPACE' },
      });
    }
    return {
      ok: false,
      status: 403,
      code: 'INTERNAL_SALES_WORKSPACE_REQUIRED',
      message: 'Sales Operations is restricted to authorized internal StarX Flow company workspaces.',
      requestId,
    };
  }

  const computed = computePermissionsForActor({
    staffRole: role,
    profile: restrictedProfile,
    policy,
  });

  const actor: ResolvedSalesActor = {
    organizationId,
    userId: user.id,
    userEmail: user.email,
    staffRole: role,
    actorProfile: computed.actorProfile,
    authMethod: 'session',
    policy,
    restrictedProfile,
    scopes: computed.scopes,
    capabilities: computed.capabilities,
    requestId,
  };

  const gateFailure = checkActorGate(actor, options?.requiredScope, options?.requiredCapability);
  if (gateFailure) {
    await recordSalesAudit({
      organizationId: actor.organizationId,
      actorId: actor.userId,
      actorProfile: actor.actorProfile,
      action: 'sales.access.denied',
      resourceType: 'sales_api',
      requestId,
      permissionChecked: options?.requiredCapability || options?.requiredScope || 'auth',
      outcome: 'denied',
      details: { code: gateFailure.code, authMethod: 'session' },
    });
    return { ok: false, ...gateFailure, requestId };
  }

  return { ok: true, actor };
}

function checkActorGate(
  actor: ResolvedSalesActor,
  requiredScope?: SalesScope,
  requiredCapability?: RestrictedCapabilityKey
): { status: number; code: string; message: string } | null {
  if (actor.policy.emergencyKillSwitch || actor.restrictedProfile?.emergencyKillSwitch) {
    if (requiredCapability !== 'crm_read' && requiredCapability !== 'report_read' && requiredScope !== 'sales.read' && requiredScope !== 'crm.read' && requiredScope !== 'offers.read') {
      return {
        status: 403,
        code: 'KILL_SWITCH_ACTIVE',
        message: 'Sales emergency kill switch is engaged. Write and offer operations are suspended.',
      };
    }
  }

  if (requiredScope && !actor.scopes.has(requiredScope)) {
    return {
      status: 403,
      code: 'INSUFFICIENT_SCOPE',
      message: `Scope "${requiredScope}" is not authorized for ${actor.actorProfile}.`,
    };
  }

  if (requiredCapability && !actor.capabilities[requiredCapability]) {
    if (
      ['outbound_messaging', 'sequence_execution', 'calendar_writes', 'team_invites'].includes(requiredCapability) &&
      !actor.policy.allowExternalActions
    ) {
      return {
        status: 403,
        code: 'EXTERNAL_ACTIONS_DISABLED',
        message: 'External actions are disabled by workspace staging policy (allow_external_actions=false).',
      };
    }
    return {
      status: 403,
      code: 'SALES_CAPABILITY_DENIED',
      message: `Capability "${requiredCapability}" is restricted for profile ${actor.actorProfile}.`,
    };
  }

  return null;
}

/**
 * Drop-in guard for existing StarX Flow backend routes.
 * Preserves 100% of existing permissions for ordinary customers and generic workspace members
 * who do NOT carry an active `sales_agent_profiles` restriction or OAuth-restricted session.
 */
export async function guardRestrictedSalesAccess(
  req: Request | NextRequest,
  session: AuthenticatedStaffSession,
  requiredCapability: RestrictedCapabilityKey
): Promise<NextResponse | null> {
  const [restrictedProfile, policy] = await Promise.all([
    loadRestrictedSalesProfile(session.organizationId, session.user.id),
    loadWorkspaceSalesPolicy(session.organizationId),
  ]);

  // If no dedicated sales_agent_profiles restriction is bound to this user, preserve existing customer/member behavior completely.
  if (!restrictedProfile) {
    if (
      policy.emergencyKillSwitch &&
      ['offer_issuance', 'offer_approval', 'billing_checkout'].includes(requiredCapability)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'KILL_SWITCH_ACTIVE',
            message: 'Emergency kill switch is active for this workspace.',
            retryable: false,
          },
        },
        { status: 403 }
      );
    }
    return null;
  }

  const computed = computePermissionsForActor({
    staffRole: session.role,
    profile: restrictedProfile,
    policy,
  });

  const actor: ResolvedSalesActor = {
    organizationId: session.organizationId,
    userId: session.user.id,
    userEmail: session.user.email,
    staffRole: session.role,
    actorProfile: computed.actorProfile,
    authMethod: 'session',
    policy,
    restrictedProfile,
    scopes: computed.scopes,
    capabilities: computed.capabilities,
    requestId: req.headers.get('x-request-id')?.trim() || `req_${crypto.randomUUID()}`,
  };

  const gateFailure = checkActorGate(actor, undefined, requiredCapability);
  if (!gateFailure) return null;

  await recordSalesAudit({
    organizationId: actor.organizationId,
    actorId: actor.userId,
    actorProfile: actor.actorProfile,
    action: `route_guard.${requiredCapability}`,
    resourceType: 'backend_route',
    requestId: actor.requestId,
    permissionChecked: requiredCapability,
    outcome: 'denied',
    details: { code: gateFailure.code, path: req.url },
  });

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: gateFailure.code,
        message: gateFailure.message,
        retryable: false,
      },
      request_id: actor.requestId,
    },
    { status: gateFailure.status }
  );
}
