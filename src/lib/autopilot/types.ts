/**
 * StarX Autopilot & Unified Tool Gateway — Canonical Shared Types (Phase 3)
 * Reusable by Customer Autopilot, Command Autopilot, future Agentic Workforce (Phase 4),
 * StarX Connect (Phase 5), and Kotlin Multiplatform clients (Phase 7).
 */

import type { z } from 'zod';
import type { ExecutiveActionClass } from '@/lib/command/executive';

export type AutonomyLevel = 1 | 2 | 3 | 4 | 5;

export const AUTONOMY_LEVEL_META: Record<AutonomyLevel, { label: string; summary: string; allowsMutations: boolean; requiresExplicitActivation: boolean }> = {
  1: { label: 'Level 1 · Manual / Assistant', summary: 'Answers questions, analyzes authorized data, and explains settings. Zero mutations.', allowsMutations: false, requiresExplicitActivation: false },
  2: { label: 'Level 2 · Copilot', summary: 'Prepares drafts, proposals, quotes, and plans. No external execution without approval.', allowsMutations: false, requiresExplicitActivation: false },
  3: { label: 'Level 3 · Supervised', summary: 'Executes approved actions and multi-step workflows, verifies results, and recovers within policy.', allowsMutations: true, requiresExplicitActivation: true },
  4: { label: 'Level 4 · Autonomous', summary: 'Independently runs explicitly preauthorized routine actions while keeping sensitive approvals gated.', allowsMutations: true, requiresExplicitActivation: true },
  5: { label: 'Level 5 · Proactive', summary: 'Monitors ongoing objectives, detects events/anomalies, initiates investigations, and runs preauthorized recovery.', allowsMutations: true, requiresExplicitActivation: true },
};

export type AutopilotScope = 'workspace' | 'platform';

export type PolicyHierarchyLevel =
  | 'platform'
  | 'organization'
  | 'workspace'
  | 'department'
  | 'role'
  | 'agent'
  | 'objective'
  | 'capability'
  | 'action';

export const POLICY_HIERARCHY_ORDER: readonly PolicyHierarchyLevel[] = [
  'platform',
  'organization',
  'workspace',
  'department',
  'role',
  'agent',
  'objective',
  'capability',
  'action',
] as const;

export type ExecutionState =
  | 'draft'
  | 'validating'
  | 'awaiting_clarification'
  | 'awaiting_approval'
  | 'approved'
  | 'queued'
  | 'running'
  | 'waiting_dependency'
  | 'waiting_schedule'
  | 'verifying'
  | 'retry_scheduled'
  | 'paused'
  | 'partially_completed'
  | 'recovery_required'
  | 'unknown_external_outcome'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'expired';

export type ObjectiveStatus =
  | 'draft'
  | 'active'
  | 'monitoring'
  | 'at_risk'
  | 'corrective_proposed'
  | 'corrective_running'
  | 'paused'
  | 'achieved'
  | 'failed'
  | 'cancelled'
  | 'expired';

export type UsageCategory =
  | 'interactive_turn'
  | 'planning_inference'
  | 'tool_execution'
  | 'scheduled_inference'
  | 'proactive_investigation'
  | 'objective_monitoring'
  | 'recovery_execution'
  | 'evaluation'
  | 'internal_platform';

export type GatewayResultStatus =
  | 'success'
  | 'validation_failure'
  | 'authorization_failure'
  | 'approval_required'
  | 'commercial_restriction'
  | 'budget_exceeded'
  | 'conflict'
  | 'provider_unavailable'
  | 'retryable_failure'
  | 'permanent_failure'
  | 'unknown_external_outcome'
  | 'partial_completion'
  | 'verification_failure'
  | 'cancelled'
  | 'expired';

export type CapabilityAvailability =
  | 'verified_existing'
  | 'new_internal'
  | 'partial'
  | 'external_dependency'
  | 'prohibited';

export interface TrustedExecutionContext {
  actorUserId: string;
  actorType: 'human' | 'autopilot_role' | 'proactive_engine' | 'self_healing' | 'cron' | 'system' | 'external_oauth_client' | 'developer_api_key';
  domainScope: AutopilotScope;
  organizationId: string | null;
  workspaceId: string | null;
  roles: string[];
  permissions: Set<string>;
  isPlatformAdmin: boolean;
  correlationId: string;
  sessionHash?: string;
  agentRoleKey?: string;
  agentId?: string;
  agentVersionId?: string;
  teamId?: string;
  departmentId?: string;
  delegationDepth?: number;
  parentExecutionId?: string;
  parentAllowedTools?: string[];
  connectionId?: string;
  objectiveId?: string;
  approvalId?: string;
  humanTakeoverActive?: boolean;
  consentGranted?: boolean;
  triggerDepth?: number;
  simulationOnly?: boolean;
  externalClientId?: string;
  connectGrantId?: string;
  connectApiKeyId?: string;
  connectScopes?: string[];
}

export interface CapabilityExecutionResult<T = unknown> {
  status: GatewayResultStatus;
  verified: boolean;
  data?: T;
  externalRef?: string;
  errorCode?: string;
  errorMessage?: string;
  verificationEvidence?: Record<string, unknown>;
}

export interface AutopilotCapability<TInput extends Record<string, unknown> = Record<string, unknown>, TOutput = unknown> {
  id: string;
  version: string;
  name: string;
  description: string;
  domain: string;
  supportedScopes: AutopilotScope[];
  supportedActorTypes: TrustedExecutionContext['actorType'][];
  requiredPermissions: string[];
  riskClass: ExecutiveActionClass;
  requiredAutonomyLevel: AutonomyLevel;
  approvalPolicy: 'none' | 'confirmation' | 'human_approval_required' | 'step_up' | 'prohibited';
  usageCategory: UsageCategory;
  estimatedCredits: number;
  availability: CapabilityAvailability;
  externalDependency?: string;
  idempotencyPolicy: 'idempotent_read' | 'idempotency_key_required' | 'optimistic_version';
  timeoutMs: number;
  maxRetries: number;
  reversible: boolean;
  sideEffects: string;
  redactionFields: string[];
  inputSchema: z.ZodType<TInput>;
  handler: (input: TInput, ctx: TrustedExecutionContext, executionId: string) => Promise<CapabilityExecutionResult<TOutput>>;
  verify?: (input: TInput, result: CapabilityExecutionResult<TOutput>, ctx: TrustedExecutionContext) => Promise<{ verified: boolean; evidence: Record<string, unknown> }>;
  compensate?: (input: TInput, result: CapabilityExecutionResult<TOutput>, ctx: TrustedExecutionContext) => Promise<{ compensated: boolean; note: string }>;
}

export interface GatewayResponse<T = unknown> {
  ok: boolean;
  status: GatewayResultStatus;
  verified: boolean;
  executionId: string;
  capabilityId: string;
  deduplicated: boolean;
  approvalId?: string;
  data?: T;
  errorCode?: string;
  errorMessage?: string;
  verificationEvidence?: Record<string, unknown>;
  correlationId: string;
}

export interface PlanStepDraft {
  id: string;
  title: string;
  capabilityId: string;
  input: Record<string, unknown>;
  dependsOn: string[];
  expectedEffect: string;
  riskClass: ExecutiveActionClass;
  requiresApproval: boolean;
  estimatedCredits: number;
}
