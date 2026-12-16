import type { AgentRole } from '@/lib/ai/types';

export type SxieChannel =
  | 'WhatsApp'
  | 'Instagram'
  | 'Messenger'
  | 'Email'
  | 'Web'
  | 'SMS'
  | 'Phone'
  | 'Sandbox';

export type TaskComplexity = 'simple' | 'operational' | 'multi_step';

export type DecisionOutcome =
  | 'answer_directly'
  | 'retrieve_more'
  | 'request_clarification'
  | 'propose_action'
  | 'execute_action'
  | 'request_approval'
  | 'escalate_human'
  | 'reject_prohibited'
  | 'insufficient_evidence';

export type ActionRiskTier =
  | 'read_only'
  | 'internal_write'
  | 'external_comm'
  | 'booking_mutation'
  | 'financial'
  | 'destructive';

export type ActionApprovalStatus = 'not_required' | 'pending' | 'approved' | 'rejected';

export type MemoryTier = 'working' | 'semantic' | 'episodic' | 'customer' | 'operational';

export type KnowledgeSourceStatus = 'draft' | 'active' | 'stale' | 'archived';

export type KnowledgeEntityType =
  | 'operational_fact'
  | 'business'
  | 'location'
  | 'customer'
  | 'employee'
  | 'service'
  | 'product'
  | 'booking'
  | 'policy'
  | 'document'
  | 'conversation'
  | 'workflow'
  | 'agent'
  | 'operational_event';

export type KnowledgeRelationType =
  | 'supersedes'
  | 'offers_service'
  | 'offers_product'
  | 'works_at'
  | 'provides_service'
  | 'prefers_employee'
  | 'booked_service'
  | 'follows_policy'
  | 'supported_by'
  | 'handles_event'
  | 'authorized_for'
  | 'related_to';

export interface KnowledgeEntity {
  id: string;
  organizationId: string;
  entityType: KnowledgeEntityType;
  canonicalId?: string | null;
  canonicalTable?: string | null;
  name: string;
  slug: string;
  attributes: Record<string, unknown>;
  provenance: Record<string, unknown>;
  validFrom: string;
  validTo?: string | null;
  updatedAt: string;
}

export interface KnowledgeEdge {
  id: string;
  organizationId: string;
  fromEntityId: string;
  toEntityId: string;
  relationType: KnowledgeRelationType;
  weight: number;
  metadata: Record<string, unknown>;
  provenance: Record<string, unknown>;
  isActive: boolean;
  validFrom: string;
  validTo?: string | null;
  createdAt: string;
}

export interface KnowledgeConflictRecord {
  id: string;
  organizationId: string;
  factKey: string;
  docAId?: string | null;
  docBId?: string | null;
  summary: string;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'resolved' | 'dismissed';
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}

export interface SxieMemoryRecord {
  id: string;
  organizationId: string;
  tier: MemoryTier;
  leadId?: string | null;
  conversationId?: string | null;
  memoryKey: string;
  content: string;
  confidence: number;
  sourceRef?: string | null;
  consentRequired: boolean;
  expiresAt?: string | null;
  invalidatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlanStepSpec {
  id: string;
  title: string;
  actionName?: string;
  input?: Record<string, unknown>;
  dependsOn?: string[];
  status: 'pending' | 'running' | 'completed' | 'failed' | 'awaiting_approval' | 'skipped';
  resultSummary?: string;
  error?: string;
}

export interface ExecutionPlanRecord {
  id: string;
  organizationId: string;
  correlationId: string;
  agentId?: string | null;
  role: AgentRole;
  conversationId?: string | null;
  leadId?: string | null;
  objective: string;
  steps: PlanStepSpec[];
  status: 'pending' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'cancelled';
  currentStepIndex: number;
  budgetState: {
    maxSteps: number;
    stepsUsed: number;
    maxTokens: number;
    tokensUsed: number;
    maxCostUsd: number;
    costUsdUsed: number;
  };
  checkpoints: Array<{ stepId: string; at: string; note: string }>;
  errorSummary?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceEventRecord {
  id: string;
  organizationId: string;
  eventType: string;
  payloadVersion: number;
  correlationId: string;
  idempotencyKey?: string | null;
  payload: Record<string, unknown>;
  status: 'pending' | 'processing' | 'completed' | 'dead_letter' | 'cancelled';
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  deadLetterReason?: string | null;
  processedAt?: string | null;
  createdAt: string;
}

export interface WorkspaceInsightRecord {
  id: string;
  organizationId: string;
  category:
    | 'unanswered_inquiries'
    | 'unassigned_leads'
    | 'cancellations_spike'
    | 'knowledge_gap'
    | 'knowledge_conflict'
    | 'stale_leads'
    | 'handoff_spike'
    | 'failed_jobs'
    | 'quota_warning'
    | 'capacity_opportunity';
  dedupeKey: string;
  severity: 'low' | 'medium' | 'high';
  title: string;
  evidence: Record<string, unknown>;
  metricValue?: number | null;
  suggestedAction: string;
  requiresApproval: boolean;
  status: 'open' | 'dismissed' | 'resolved';
  firstDetectedAt: string;
  lastDetectedAt: string;
}

export interface LearningProposalRecord {
  id: string;
  organizationId: string;
  proposalType: 'faq_draft' | 'knowledge_update' | 'prompt_hint' | 'workflow_suggestion';
  title: string;
  evidenceRefs: string[];
  proposedPatch: Record<string, unknown>;
  evaluationScore: number;
  status: 'pending' | 'approved' | 'rejected' | 'rolled_back';
  reviewedBy?: string | null;
  appliedVersion?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PredictiveForecast {
  metric: 'inquiry_volume' | 'booking_demand' | 'utilization_pct' | 'pipeline_velocity';
  sufficientData: boolean;
  sampleCount: number;
  minimumRequiredSamples: number;
  method: 'moving_average_7d' | 'seasonal_weekday' | 'utilization_ratio' | 'insufficient_history';
  projectedNext7Days?: number;
  lowerBound?: number;
  upperBound?: number;
  trendDirection?: 'up' | 'flat' | 'down';
  caveat: string;
}
