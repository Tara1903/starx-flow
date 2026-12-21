/**
 * StarX Agentic Workforce V1 — Canonical Shared Types & Zod Schemas
 * Reuses Phase 3 Autopilot autonomy/risk/scope primitives without duplicating runtimes.
 * Designed transport-agnostically so Phase 5 StarX Connect can consume descriptors cleanly.
 */

import { z } from 'zod';
import type { AutonomyLevel, AutopilotScope } from '@/lib/autopilot/types';
import type { ExecutiveActionClass } from '@/lib/command/executive';

export const WORKFORCE_LIFECYCLE_STATES = [
  'draft',
  'validation',
  'testing',
  'approval',
  'activation',
  'active',
  'running',
  'paused',
  'suspended',
  'degraded',
  'archived',
  'version_replacement',
] as const;

export type WorkforceLifecycleState = (typeof WORKFORCE_LIFECYCLE_STATES)[number];

/** Canonical D-03 external connection states */
export const EXTERNAL_CONNECTION_STATES = [
  'requires_provider_app_setup',
  'requires_provider_review',
  'requires_customer_authorization',
  'requires_supported_plan',
  'not_configured',
  'degraded',
  'connected',
  'expired',
  'paused',
  'revoked',
] as const;

export type ExternalConnectionState = (typeof EXTERNAL_CONNECTION_STATES)[number];

export const AGENT_MESSAGE_TYPES = [
  'task_assignment',
  'context_reference',
  'information_request',
  'progress_update',
  'tool_request',
  'result_submission',
  'verification_request',
  'approval_request',
  'failure',
  'escalation',
  'cancellation',
  'completion',
] as const;

export type AgentMessageType = (typeof AGENT_MESSAGE_TYPES)[number];

export const WorkingHoursSchema = z
  .object({
    timezone: z.string().min(1).max(64).default('UTC'),
    startHour: z.number().int().min(0).max(23).default(9),
    endHour: z.number().int().min(1).max(24).default(18),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([1, 2, 3, 4, 5]),
  })
  .strict();

export const MemoryPolicySchema = z
  .object({
    canReadTeamMemory: z.boolean().default(true),
    canWriteTaskMemory: z.boolean().default(true),
    canWriteCustomerMemory: z.boolean().default(false),
    retentionDays: z.number().int().min(1).max(365).default(90),
    excludeSensitiveExternalDocs: z.boolean().default(true),
  })
  .strict();

export const ExecutionLimitsSchema = z
  .object({
    maxExecutionSteps: z.number().int().min(1).max(12).default(6),
    maxDelegationDepth: z.number().int().min(1).max(5).default(3),
    maxRetries: z.number().int().min(0).max(5).default(2),
    timeoutMs: z.number().int().min(1000).max(30000).default(10000),
    maxConcurrentTasks: z.number().int().min(1).max(5).default(1),
  })
  .strict();

export const BudgetLimitsSchema = z
  .object({
    monthlyCredits: z.number().int().min(0).max(100000).default(100),
    monthlyProviderRequests: z.number().int().min(0).max(50000).default(400),
    monthlyProviderTokens: z.number().int().min(0).max(50000000).default(400000),
    maxToolCallsPerRun: z.number().int().min(1).max(50).default(15),
    financialLimitCents: z.number().int().min(0).max(10000000).nullable().default(0),
  })
  .strict();

export const QualityCriteriaSchema = z
  .object({
    requireDeterministicVerification: z.boolean().default(true),
    requireSourceGrounding: z.boolean().default(true),
    minConfidence: z.number().min(0).max(1).default(0.75),
    requireHumanReviewForExternalWrites: z.boolean().default(true),
  })
  .strict();

export const RecoveryPolicySchema = z
  .object({
    onRetryableFailure: z.enum(['retry_backoff', 'pause_and_alert', 'escalate_human']).default('retry_backoff'),
    onUnknownExternalOutcome: z.literal('quarantine_no_blind_retry').default('quarantine_no_blind_retry'),
    onBudgetExhausted: z.enum(['pause_agent', 'fallback_deterministic']).default('pause_agent'),
  })
  .strict();

/** Full 22-field Workforce Agent Builder contract (Section 7) */
export const WorkforceAgentDefinitionSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).default(''),
    role: z.string().trim().min(2).max(48).default('custom'),
    departmentKey: z.string().trim().max(48).nullable().default(null),
    teamKey: z.string().trim().max(48).nullable().default(null),
    templateKey: z.string().trim().max(64).nullable().default(null),
    instructions: z.string().trim().min(10).max(8000),
    responsibilities: z.string().trim().max(2000).default(''),
    businessObjectives: z.array(z.string().trim().min(2).max(200)).max(10).default([]),
    communicationStyle: z.string().trim().max(120).default('professional, concise, grounded'),
    supportedLanguages: z.array(z.string().trim().min(2).max(12)).min(1).max(20).default(['en']),
    knowledgeSources: z.array(z.string().trim().min(1).max(120)).max(25).default([]),
    connectedAppKeys: z.array(z.string().trim().min(1).max(64)).max(20).default([]),
    permissions: z.array(z.string().trim().min(1).max(80)).max(40).default(['workspace.read', 'knowledge.read']),
    allowedTools: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
    prohibitedActions: z
      .array(z.string().trim().min(1).max(120))
      .max(40)
      .default([
        'platform.prohibited.raw_sql_or_shell',
        'platform.prohibited.self_policy_modify',
        'platform.prohibited.secret_exfiltration',
      ]),
    workingHours: WorkingHoursSchema.nullable().default(null),
    triggerConditions: z.array(z.string().trim().min(1).max(80)).max(15).default(['manual']),
    autonomyLevel: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).default(2),
    requireHumanApproval: z.boolean().default(true),
    escalationUserIds: z.array(z.string().uuid()).max(10).default([]),
    memoryPolicy: MemoryPolicySchema.default(() => MemoryPolicySchema.parse({})),
    executionLimits: ExecutionLimitsSchema.default(() => ExecutionLimitsSchema.parse({})),
    budgetLimits: BudgetLimitsSchema.default(() => BudgetLimitsSchema.parse({})),
    qualityCriteria: QualityCriteriaSchema.default(() => QualityCriteriaSchema.parse({})),
    completionCriteria: z.string().trim().max(500).default('All required checks verified deterministically.'),
    recoveryPolicy: RecoveryPolicySchema.default(() => RecoveryPolicySchema.parse({})),
  })
  .strict();

export type WorkforceAgentDefinition = z.infer<typeof WorkforceAgentDefinitionSchema>;

export interface WorkforceAgentRecord {
  id: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  userId: string;
  name: string;
  role: string;
  description: string;
  departmentKey: string | null;
  teamKey: string | null;
  templateKey: string | null;
  lifecycleState: WorkforceLifecycleState;
  activeVersionId: string | null;
  isActive: boolean;
  fleetPaused: boolean;
  autonomyLevel: AutonomyLevel;
  systemPrompt: string;
  communicationStyle: string | null;
  supportedLanguages: string[];
  permissions: string[];
  allowedTools: string[];
  prohibitedActions: string[];
  knowledgeCategories: string[];
  connectedAppKeys: string[];
  businessObjectives: string[];
  knowledgeSources: string[];
  workingHours: z.infer<typeof WorkingHoursSchema> | null;
  triggerConditions: string[];
  escalationUserIds: string[];
  memoryPolicy: Partial<z.infer<typeof MemoryPolicySchema>>;
  executionLimits: Partial<z.infer<typeof ExecutionLimitsSchema>>;
  budgetLimits: Partial<z.infer<typeof BudgetLimitsSchema>>;
  qualityCriteria: Partial<z.infer<typeof QualityCriteriaSchema>>;
  completionCriteria: string | null;
  recoveryPolicy: Partial<z.infer<typeof RecoveryPolicySchema>>;
  requireHumanApproval: boolean;
  maxExecutionSteps: number;
  isLegacyCoreGrandfathered: boolean;
  isCustomBillableSlot: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkforceAgentVersionRecord {
  id: string;
  agentId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  versionNum: number;
  lifecycleState: WorkforceLifecycleState;
  snapshotJson: Record<string, unknown>;
  configDigest: string;
  diffSummaryJson: Record<string, unknown>;
  changeNote: string | null;
  requiresReauth: boolean;
  reauthReason: string | null;
  validationResultJson: Record<string, unknown> | null;
  testResultJson: Record<string, unknown> | null;
  createdBy: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  activatedAt: string | null;
  createdAt: string;
}

export interface WorkforceConnectionGrant {
  id: string;
  agentId: string;
  connectionKind: 'legacy_connected_account' | 'workforce_external_connection';
  connectionId: string;
  allowedOperations: string[];
  deniedOperations: string[];
  allowedScopes: string[];
  maxRiskClass: Exclude<ExecutiveActionClass, 'class_d_prohibited'>;
  status: 'active' | 'paused' | 'revoked';
}

export interface WorkforceSlotSummary {
  planId: string;
  customLimit: number;
  customActiveCount: number;
  coreGrandfatheredCount: number;
  totalActiveCount: number;
  remainingCustomSlots: number;
}
