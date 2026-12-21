/**
 * StarX-Flow Autonomous AI Agent Fleet Service
 * Provides workspace-scoped agent management, runtime activation enforcement,
 * bounded inter-agent coordination, permission-to-tool filtering, execution history,
 * micro-cost metering, and fleet analytics.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { isValidUuid, resolveValidOrganizationId } from '../crm/organizationHelper';
import { DEFAULT_AGENT_CONFIGS } from './prompts';
import type { AgentRole } from './types';
import type { ToolName } from './tools/schemas';
import {
  normalizePersonalityConfig,
  normalizePersonalityTone,
  normalizeSupportedLanguages,
  type AIPersonalityConfig,
  type AIPersonalityTone,
} from './personality';

export interface FleetAgentRecord {
  id: string;
  organizationId: string | null;
  userId: string;
  name: string;
  role: AgentRole;
  description: string;
  isActive: boolean;
  systemPrompt: string;
  permissions: string[];
  knowledgeCategories: string[];
  allowedHandoffRoles: string[];
  maxExecutionSteps: number;
  requireHumanApproval: boolean;
  tone?: AIPersonalityTone | null;
  personalityConfig?: AIPersonalityConfig;
  supportedLanguages?: string[];
  schedule?: { time: string; timeZone: string; message: string } | null;
  fleetStatus?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentExecutionHistoryItem {
  id: string;
  agentId: string | null;
  agentName: string | null;
  intent: string;
  delegatedFromRole: string | null;
  hopCount: number;
  channel: string;
  provider: string;
  model: string;
  ragChunksCount: number;
  memoriesCount: number;
  toolNamesUsed: string[];
  requiresHandoff: boolean;
  latencyMs: number;
  estimatedCostUsd: number;
  status: string;
  errorMessage: string | null;
  createdAt: string;
}

export interface AgentFleetAnalytics {
  totalAgents: number;
  activeAgents: number;
  totalExecutions: number;
  handoffCount: number;
  failureCount: number;
  avgLatencyMs: number;
  totalCostUsd: number;
  byRole: Record<
    string,
    { executions: number; handoffs: number; failures: number; avgLatencyMs: number; costUsd: number }
  >;
}

export interface RuntimeAgentPlan {
  hasConfiguredFleet: boolean;
  blockedByDeactivation: boolean;
  reason?: string;
  agent: FleetAgentRecord | null;
  targetRole: AgentRole;
  delegatedFromRole?: AgentRole;
  hopCount: number;
  allowedTools?: ToolName[];
  knowledgeCategories?: string[];
  requireHumanApproval: boolean;
  maxExecutionSteps: number;
}

const VALID_ROLES: AgentRole[] = [
  'receptionist',
  'sales',
  'support',
  'appointment',
  'order',
  'followup',
  'marketing',
  'analyst',
];

const CORE_SEED_ROLES: AgentRole[] = ['receptionist', 'appointment', 'sales', 'support'];

const PERMISSION_TOOL_MAP: Record<string, ToolName[]> = {
  read_crm: ['lookupCustomer', 'saveCustomerPreference'],
  write_crm: ['lookupCustomer', 'updateCustomerProfile', 'saveCustomerPreference'],
  write_calendar: ['checkCalendarAvailability', 'bookAppointment', 'modifyAppointment', 'cancelAppointment'],
  write_tasks: ['escalateToHuman'],
  send_messages: ['escalateToHuman'],
  read_knowledge: ['lookupCustomer'],
  read_orders: ['getOrderStatus'],
  check_calendar: ['checkCalendarAvailability'],
  create_appointment: ['bookAppointment', 'checkCalendarAvailability'],
  book_appointment: ['bookAppointment', 'checkCalendarAvailability'],
  manage_bookings: ['checkCalendarAvailability', 'bookAppointment', 'modifyAppointment', 'cancelAppointment'],
  modify_appointment: ['modifyAppointment', 'cancelAppointment', 'checkCalendarAvailability'],
  cancel_appointment: ['cancelAppointment', 'checkCalendarAvailability'],
  create_lead: ['lookupCustomer', 'updateCustomerProfile'],
  update_lead_score: ['lookupCustomer', 'updateCustomerProfile'],
  manage_crm: ['lookupCustomer', 'updateCustomerProfile', 'saveCustomerPreference'],
  save_memory: ['saveCustomerPreference'],
  create_order: ['getOrderStatus'],
  check_inventory: ['getOrderStatus'],
  flag_for_human: ['escalateToHuman'],
  route_conversation: ['escalateToHuman'],
};

const ALWAYS_ALLOWED_SAFE_TOOLS: ToolName[] = ['lookupCustomer', 'escalateToHuman'];

export function mapPermissionsToAllowedTools(permissions: string[] | undefined): ToolName[] | undefined {
  if (!Array.isArray(permissions)) return undefined;
  // Security hardening (F-06): legacy wildcard '*' never grants unrestricted new/external tools.
  // Expand strictly to the finite set of mapped internal receptionist tools when legacy '*' is present.
  const allowed = new Set<ToolName>(ALWAYS_ALLOWED_SAFE_TOOLS);
  if (permissions.includes('*')) {
    for (const mapped of Object.values(PERMISSION_TOOL_MAP)) {
      for (const tool of mapped) allowed.add(tool);
    }
    return Array.from(allowed);
  }
  for (const perm of permissions) {
    const mapped = PERMISSION_TOOL_MAP[perm];
    if (mapped) {
      for (const tool of mapped) allowed.add(tool);
    }
  }
  return Array.from(allowed);
}

export function estimateTurnCostUsd(params: {
  provider: string;
  inputChars: number;
  outputChars: number;
}): number {
  if (params.provider === 'fallback' || params.provider === 'none') return 0;
  const estInputTokens = Math.max(10, Math.ceil(params.inputChars / 4));
  const estOutputTokens = Math.max(10, Math.ceil(params.outputChars / 4));
  // Conservative blended token estimate for Gemini Flash / NVIDIA NIM
  const inputRatePerToken = params.provider === 'nvidia' ? 0.00000015 : 0.0000001;
  const outputRatePerToken = params.provider === 'nvidia' ? 0.0000006 : 0.0000004;
  const raw = estInputTokens * inputRatePerToken + estOutputTokens * outputRatePerToken;
  return Number(raw.toFixed(6));
}

function rowToFleetAgent(row: Record<string, any>): FleetAgentRecord {
  const role = VALID_ROLES.includes(row.role) ? (row.role as AgentRole) : 'receptionist';
  const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  const personalityConfig = normalizePersonalityConfig(row.personality_config ?? meta.personalityConfig);
  const tone = normalizePersonalityTone(row.tone ?? personalityConfig.tone ?? meta.tone) ?? null;
  const supportedLanguages = Array.isArray(row.supported_languages) && row.supported_languages.length > 0
    ? normalizeSupportedLanguages(row.supported_languages)
    : personalityConfig.supportedLanguages && personalityConfig.supportedLanguages.length > 0
      ? personalityConfig.supportedLanguages
      : [];

  return {
    id: String(row.id),
    organizationId: row.organization_id ? String(row.organization_id) : null,
    userId: String(row.user_id),
    name: String(row.name || DEFAULT_AGENT_CONFIGS[role].name),
    role,
    description: String(row.description || ''),
    isActive: row.is_active !== false,
    systemPrompt: String(row.system_prompt || DEFAULT_AGENT_CONFIGS[role].systemPrompt),
    permissions: Array.isArray(row.permissions) ? row.permissions.map(String) : [],
    knowledgeCategories: Array.isArray(row.knowledge_categories)
      ? row.knowledge_categories.map(String)
      : [],
    allowedHandoffRoles: Array.isArray(row.allowed_handoff_roles)
      ? row.allowed_handoff_roles.map(String)
      : [],
    maxExecutionSteps: Math.min(6, Math.max(1, Number(row.max_execution_steps) || 4)),
    requireHumanApproval: row.require_human_approval === true,
    tone,
    personalityConfig,
    supportedLanguages,
    schedule: meta.schedule || null,
    fleetStatus: meta.fleetStatus ? String(meta.fleetStatus) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

export class AgentFleetService {
  static async resolveScope(userId: string, organizationId?: string | null): Promise<{
    orgId: string | null;
    userId: string | null;
  }> {
    const validUser = isValidUuid(userId) ? userId : null;
    const validOrg = isValidUuid(organizationId)
      ? organizationId!
      : validUser
        ? await resolveValidOrganizationId(validUser, organizationId)
        : null;
    return { orgId: validOrg && isValidUuid(validOrg) ? validOrg : null, userId: validUser };
  }

  static async fetchWorkspaceAgents(
    organizationId?: string | null,
    userId?: string | null
  ): Promise<FleetAgentRecord[]> {
    if (!isSupabaseAdminConfigured) return [];
    const orgValid = isValidUuid(organizationId) ? organizationId! : null;
    const userValid = isValidUuid(userId) ? userId! : null;
    if (!orgValid && !userValid) return [];

    let query = supabaseAdmin.from('agents').select('*').order('created_at', { ascending: true });
    if (orgValid && userValid && orgValid !== userValid) {
      query = query.or(`organization_id.eq.${orgValid},and(organization_id.is.null,user_id.eq.${userValid})`);
    } else if (orgValid) {
      query = query.eq('organization_id', orgValid);
    } else if (userValid) {
      query = query.eq('user_id', userValid);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) return [];
    return data.map(rowToFleetAgent);
  }

  /**
   * Ensures a workspace has the 4 core specialist agents when first opened in the console.
   */
  static async ensureDefaultFleet(organizationId: string, userId: string): Promise<FleetAgentRecord[]> {
    const existing = await this.fetchWorkspaceAgents(organizationId, userId);
    if (existing.length > 0 || !isSupabaseAdminConfigured || !isValidUuid(userId)) {
      return existing;
    }

    const orgValid = isValidUuid(organizationId) ? organizationId : null;
    const rows = CORE_SEED_ROLES.map((role) => {
      const cfg = DEFAULT_AGENT_CONFIGS[role];
      return {
        user_id: userId,
        organization_id: orgValid,
        name: cfg.name,
        role: cfg.role,
        description: cfg.description,
        is_active: true,
        system_prompt: cfg.systemPrompt,
        permissions: cfg.permissions,
        knowledge_categories: [],
        allowed_handoff_roles:
          role === 'receptionist' ? ['appointment', 'sales', 'support'] : ['receptionist'],
        max_execution_steps: 4,
        require_human_approval: false,
      };
    });

    const { data, error } = await supabaseAdmin.from('agents').insert(rows).select('*');
    if (error || !Array.isArray(data)) {
      return existing;
    }
    return data.map(rowToFleetAgent);
  }

  /**
   * Resolves runtime agent activation, permissions, knowledge scope, and bounded inter-agent routing.
   */
  static async resolveRuntimeExecutionPlan(params: {
    organizationId?: string | null;
    userId?: string | null;
    requestedRole: AgentRole;
    maxHops?: number;
  }): Promise<RuntimeAgentPlan> {
    const agents = await this.fetchWorkspaceAgents(params.organizationId, params.userId);
    if (agents.length === 0) {
      return {
        hasConfiguredFleet: false,
        blockedByDeactivation: false,
        agent: null,
        targetRole: params.requestedRole,
        hopCount: 0,
        requireHumanApproval: false,
        maxExecutionSteps: 4,
      };
    }

    const maxHops = Math.min(2, Math.max(1, params.maxHops ?? 2));
    const visited = new Set<string>();
    const direct = agents.find((a) => a.role === params.requestedRole);

    if (direct && direct.isActive) {
      return {
        hasConfiguredFleet: true,
        blockedByDeactivation: false,
        agent: direct,
        targetRole: direct.role,
        hopCount: 0,
        allowedTools: mapPermissionsToAllowedTools(direct.permissions),
        knowledgeCategories: direct.knowledgeCategories,
        requireHumanApproval: direct.requireHumanApproval,
        maxExecutionSteps: direct.maxExecutionSteps,
      };
    }

    // Bounded inter-agent coordination when direct specialist is deactivated or absent
    visited.add(params.requestedRole);
    let hopCount = 0;
    let candidate: FleetAgentRecord | undefined;

    const activeCoordinator = agents.find(
      (a) =>
        a.isActive &&
        !visited.has(a.role) &&
        (a.role === 'receptionist' || a.allowedHandoffRoles.includes(params.requestedRole))
    );

    if (activeCoordinator && hopCount < maxHops) {
      hopCount += 1;
      visited.add(activeCoordinator.role);
      candidate = activeCoordinator;
    }

    if (!candidate) {
      return {
        hasConfiguredFleet: true,
        blockedByDeactivation: true,
        reason: direct
          ? `Specialist agent "${direct.name}" (${direct.role}) is deactivated and no active coordinator is enabled`
          : `No active AI fleet agent is enabled for role "${params.requestedRole}"`,
        agent: direct || null,
        targetRole: params.requestedRole,
        hopCount: 0,
        requireHumanApproval: true,
        maxExecutionSteps: 1,
      };
    }

    return {
      hasConfiguredFleet: true,
      blockedByDeactivation: false,
      agent: candidate,
      targetRole: candidate.role,
      delegatedFromRole: params.requestedRole,
      hopCount,
      allowedTools: mapPermissionsToAllowedTools(candidate.permissions),
      knowledgeCategories: candidate.knowledgeCategories,
      requireHumanApproval: candidate.requireHumanApproval,
      maxExecutionSteps: candidate.maxExecutionSteps,
    };
  }

  static async listWorkspaceFleet(params: {
    organizationId: string;
    userId: string;
  }): Promise<{
    agents: FleetAgentRecord[];
    executionHistory: AgentExecutionHistoryItem[];
    analytics: AgentFleetAnalytics;
  }> {
    const agents = await this.ensureDefaultFleet(params.organizationId, params.userId);
    const orgValid = isValidUuid(params.organizationId) ? params.organizationId : null;

    let executionHistory: AgentExecutionHistoryItem[] = [];
    if (isSupabaseAdminConfigured && orgValid) {
      const { data: traces } = await supabaseAdmin
        .from('ai_intelligence_traces')
        .select('*')
        .eq('organization_id', orgValid)
        .order('created_at', { ascending: false })
        .limit(50);

      if (Array.isArray(traces)) {
        executionHistory = traces.map((t: any) => ({
          id: String(t.id),
          agentId: t.agent_id ? String(t.agent_id) : null,
          agentName: t.agent_name ? String(t.agent_name) : null,
          intent: String(t.intent || 'receptionist'),
          delegatedFromRole: t.delegated_from_role ? String(t.delegated_from_role) : null,
          hopCount: Number(t.hop_count || 0),
          channel: String(t.channel || 'Sandbox'),
          provider: String(t.provider || 'fallback'),
          model: String(t.model || ''),
          ragChunksCount: Number(t.rag_chunks_count || 0),
          memoriesCount: Number(t.memories_count || 0),
          toolNamesUsed: Array.isArray(t.tool_names_used) ? t.tool_names_used.map(String) : [],
          requiresHandoff: Boolean(t.requires_handoff),
          latencyMs: Number(t.latency_ms || 0),
          estimatedCostUsd: Number(t.estimated_cost_usd || 0),
          status: String(t.status || 'completed'),
          errorMessage: t.error_message ? String(t.error_message) : null,
          createdAt: String(t.created_at || new Date().toISOString()),
        }));
      }
    }

    const byRole: AgentFleetAnalytics['byRole'] = {};
    let handoffCount = 0;
    let failureCount = 0;
    let totalLatency = 0;
    let totalCostUsd = 0;

    for (const item of executionHistory) {
      if (item.requiresHandoff) handoffCount++;
      if (item.status === 'failed') failureCount++;
      totalLatency += item.latencyMs;
      totalCostUsd += item.estimatedCostUsd;

      const bucket = byRole[item.intent] || {
        executions: 0,
        handoffs: 0,
        failures: 0,
        avgLatencyMs: 0,
        costUsd: 0,
      };
      bucket.executions += 1;
      if (item.requiresHandoff) bucket.handoffs += 1;
      if (item.status === 'failed') bucket.failures += 1;
      bucket.avgLatencyMs += item.latencyMs;
      bucket.costUsd = Number((bucket.costUsd + item.estimatedCostUsd).toFixed(6));
      byRole[item.intent] = bucket;
    }

    for (const key of Object.keys(byRole)) {
      const b = byRole[key];
      b.avgLatencyMs = b.executions > 0 ? Math.round(b.avgLatencyMs / b.executions) : 0;
    }

    const analytics: AgentFleetAnalytics = {
      totalAgents: agents.length,
      activeAgents: agents.filter((a) => a.isActive).length,
      totalExecutions: executionHistory.length,
      handoffCount,
      failureCount,
      avgLatencyMs:
        executionHistory.length > 0 ? Math.round(totalLatency / executionHistory.length) : 0,
      totalCostUsd: Number(totalCostUsd.toFixed(6)),
      byRole,
    };

    return { agents, executionHistory, analytics };
  }

  static async createAgent(params: {
    organizationId: string;
    userId: string;
    name: string;
    role: AgentRole;
    description?: string;
    systemPrompt?: string;
    permissions?: string[];
    knowledgeCategories?: string[];
    allowedHandoffRoles?: string[];
    maxExecutionSteps?: number;
    requireHumanApproval?: boolean;
    tone?: AIPersonalityTone | null;
    personalityConfig?: AIPersonalityConfig;
    supportedLanguages?: string[];
    isActive?: boolean;
  }): Promise<FleetAgentRecord> {
    const cfg = DEFAULT_AGENT_CONFIGS[params.role] || DEFAULT_AGENT_CONFIGS.receptionist;
    const normPersonality = normalizePersonalityConfig(params.personalityConfig);
    const normTone = normalizePersonalityTone(params.tone ?? normPersonality.tone) ?? null;
    const normLangs =
      Array.isArray(params.supportedLanguages) && params.supportedLanguages.length > 0
        ? normalizeSupportedLanguages(params.supportedLanguages)
        : normPersonality.supportedLanguages || [];

    const baseInsert = {
      user_id: params.userId,
      organization_id: isValidUuid(params.organizationId) ? params.organizationId : null,
      name: params.name.trim(),
      role: params.role,
      description: (params.description ?? cfg.description).trim(),
      system_prompt: (params.systemPrompt ?? cfg.systemPrompt).trim(),
      permissions: params.permissions ?? cfg.permissions,
      knowledge_categories: params.knowledgeCategories ?? [],
      allowed_handoff_roles: params.allowedHandoffRoles ?? [],
      max_execution_steps: Math.min(6, Math.max(1, params.maxExecutionSteps ?? 4)),
      require_human_approval: params.requireHumanApproval ?? false,
      is_active: params.isActive ?? true,
      metadata: {
        ...(normTone ? { tone: normTone } : {}),
        ...(Object.keys(normPersonality).length > 0 ? { personalityConfig: normPersonality } : {}),
      },
      updated_at: new Date().toISOString(),
    };

    let { data, error } = await supabaseAdmin
      .from('agents')
      .insert({
        ...baseInsert,
        tone: normTone,
        personality_config: normPersonality,
        supported_languages: normLangs,
      })
      .select('*')
      .single();

    if (error && /column .* does not exist/i.test(error.message || '')) {
      ({ data, error } = await supabaseAdmin.from('agents').insert(baseInsert).select('*').single());
    }

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create specialist agent');
    }
    return rowToFleetAgent(data);
  }

  static async updateAgent(params: {
    id: string;
    organizationId: string;
    userId: string;
    updates: Partial<{
      name: string;
      role: AgentRole;
      description: string;
      isActive: boolean;
      systemPrompt: string;
      permissions: string[];
      knowledgeCategories: string[];
      allowedHandoffRoles: string[];
      maxExecutionSteps: number;
      requireHumanApproval: boolean;
      tone: AIPersonalityTone | null;
      personalityConfig: AIPersonalityConfig;
      supportedLanguages: string[];
      schedule: { time: string; timeZone: string; message: string } | null;
      fleetStatus: string | null;
    }>;
  }): Promise<FleetAgentRecord | null> {
    const scopeQuery = () => {
      let q = supabaseAdmin.from('agents').select('*').eq('id', params.id);
      if (isValidUuid(params.organizationId) && params.organizationId !== params.userId) {
        q = q.eq('organization_id', params.organizationId);
      } else {
        q = q.eq('user_id', params.userId);
      }
      return q;
    };

    const { data: existingRow } = await scopeQuery().maybeSingle();
    const existingMeta =
      existingRow?.metadata && typeof existingRow.metadata === 'object' ? { ...existingRow.metadata } : {};

    const dbUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
    const u = params.updates;
    if (u.name !== undefined) dbUpdates.name = u.name.trim();
    if (u.role !== undefined) dbUpdates.role = u.role;
    if (u.description !== undefined) dbUpdates.description = u.description.trim();
    if (u.isActive !== undefined) dbUpdates.is_active = u.isActive;
    if (u.systemPrompt !== undefined) dbUpdates.system_prompt = u.systemPrompt;
    if (u.permissions !== undefined) dbUpdates.permissions = u.permissions;
    if (u.knowledgeCategories !== undefined) dbUpdates.knowledge_categories = u.knowledgeCategories;
    if (u.allowedHandoffRoles !== undefined) dbUpdates.allowed_handoff_roles = u.allowedHandoffRoles;
    if (u.maxExecutionSteps !== undefined) {
      dbUpdates.max_execution_steps = Math.min(6, Math.max(1, u.maxExecutionSteps));
    }
    if (u.requireHumanApproval !== undefined) dbUpdates.require_human_approval = u.requireHumanApproval;

    let metaChanged = false;
    if (u.tone !== undefined) {
      const normTone = normalizePersonalityTone(u.tone) ?? null;
      dbUpdates.tone = normTone;
      existingMeta.tone = normTone;
      metaChanged = true;
    }
    if (u.personalityConfig !== undefined) {
      const mergedPersonality = normalizePersonalityConfig({
        ...(existingRow?.personality_config ?? existingMeta.personalityConfig ?? {}),
        ...u.personalityConfig,
      });
      dbUpdates.personality_config = mergedPersonality;
      if (mergedPersonality.tone && u.tone === undefined) {
        dbUpdates.tone = mergedPersonality.tone;
        existingMeta.tone = mergedPersonality.tone;
      }
      existingMeta.personalityConfig = mergedPersonality;
      metaChanged = true;
    }
    if (u.supportedLanguages !== undefined) {
      dbUpdates.supported_languages =
        u.supportedLanguages.length > 0 ? normalizeSupportedLanguages(u.supportedLanguages) : [];
    }
    if (u.schedule !== undefined) {
      existingMeta.schedule = u.schedule;
      metaChanged = true;
    }
    if (u.fleetStatus !== undefined) {
      existingMeta.fleetStatus = u.fleetStatus;
      metaChanged = true;
    }
    if (metaChanged) {
      dbUpdates.metadata = existingMeta;
    }

    const runUpdate = (payload: Record<string, any>) => {
      let query = supabaseAdmin.from('agents').update(payload).eq('id', params.id);
      if (isValidUuid(params.organizationId) && params.organizationId !== params.userId) {
        query = query.eq('organization_id', params.organizationId);
      } else {
        query = query.eq('user_id', params.userId);
      }
      return query.select('*').maybeSingle();
    };

    let { data, error } = await runUpdate(dbUpdates);
    if (error && /column .* does not exist/i.test(error.message || '')) {
      const fallbackUpdates = { ...dbUpdates };
      delete fallbackUpdates.tone;
      delete fallbackUpdates.personality_config;
      delete fallbackUpdates.supported_languages;
      ({ data, error } = await runUpdate(fallbackUpdates));
    }
    if (error || !data) return null;
    return rowToFleetAgent(data);
  }

  static async deleteAgent(params: {
    id: string;
    organizationId: string;
    userId: string;
  }): Promise<boolean> {
    let query = supabaseAdmin.from('agents').delete().eq('id', params.id);
    if (isValidUuid(params.organizationId) && params.organizationId !== params.userId) {
      query = query.eq('organization_id', params.organizationId);
    } else {
      query = query.eq('user_id', params.userId);
    }
    const { data, error } = await query.select('id');
    return !error && Array.isArray(data) && data.length > 0;
  }
}
