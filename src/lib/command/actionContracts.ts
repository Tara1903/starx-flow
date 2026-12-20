/**
 * StarX Command 2.0 — Shared Typed Action Contract Registry
 * Architectural foundation reused by:
 *   - Phase 3: StarX Autopilot & Unified Tool Gateway
 *   - Phase 4: StarX Agentic Workforce
 *   - Phase 5: StarX Connect
 * Enforces uniform permission, scope, risk class, approval, idempotency, and audit metadata
 * across all callers without prematurely implementing future phases.
 */

import type { NextRequest, NextResponse } from 'next/server';
import type { CommandPermissionKey } from './permissions';
import type { ExecutiveActionClass } from './executive';
import { commandError, verifyCommandPermission, type CommandActor } from './auth';

export interface PlatformActionContract {
  id: string;
  version: string;
  division: string;
  description: string;
  requiredPermission: CommandPermissionKey;
  allowedScope: 'platform' | 'workspace' | 'both';
  riskClass: ExecutiveActionClass;
  approvalPolicy: 'none' | 'confirmation' | 'step_up' | 'human_approval_required' | 'prohibited';
  idempotencyPolicy: 'idempotent_read' | 'idempotency_key_required' | 'optimistic_version';
  auditRequired: boolean;
  reusableByFuturePhases: Array<'autopilot' | 'agentic_workforce' | 'starx_connect'>;
}

export const COMMAND_ACTION_CONTRACTS: readonly PlatformActionContract[] = [
  {
    id: 'command.overview.read',
    version: '1.0.0',
    division: '01',
    description: 'Read authoritative platform KPIs, incidents, and operational action queue.',
    requiredPermission: 'overview.read',
    allowedScope: 'platform',
    riskClass: 'class_a_read',
    approvalPolicy: 'none',
    idempotencyPolicy: 'idempotent_read',
    auditRequired: false,
    reusableByFuturePhases: ['autopilot', 'agentic_workforce'],
  },
  {
    id: 'intelligence.prompt.publish',
    version: '1.0.0',
    division: '02',
    description: 'Atomically publish a validated prompt version and invalidate runtime cache.',
    requiredPermission: 'ai.configure',
    allowedScope: 'platform',
    riskClass: 'class_c_approval',
    approvalPolicy: 'step_up',
    idempotencyPolicy: 'optimistic_version',
    auditRequired: true,
    reusableByFuturePhases: ['autopilot'],
  },
  {
    id: 'vault.credential.rotate',
    version: '1.0.0',
    division: '03',
    description: 'Probe and atomically swap a Tier 1 encrypted provider credential with 7-day grace rollback.',
    requiredPermission: 'vault.rotate',
    allowedScope: 'platform',
    riskClass: 'class_c_approval',
    approvalPolicy: 'step_up',
    idempotencyPolicy: 'idempotency_key_required',
    auditRequired: true,
    reusableByFuturePhases: ['starx_connect'],
  },
  {
    id: 'website.slot.publish',
    version: '1.0.0',
    division: '04',
    description: 'Publish or schedule a validated typed-slot CMS overlay protecting flagship 3D WebGL routes.',
    requiredPermission: 'website.publish',
    allowedScope: 'platform',
    riskClass: 'class_c_approval',
    approvalPolicy: 'step_up',
    idempotencyPolicy: 'idempotency_key_required',
    auditRequired: true,
    reusableByFuturePhases: ['autopilot', 'agentic_workforce'],
  },
  {
    id: 'commercial.reconcile.run',
    version: '1.0.0',
    division: '05',
    description: 'Execute read-only drift inspection across subscriptions, invoices, and add-ons.',
    requiredPermission: 'billing.execute',
    allowedScope: 'platform',
    riskClass: 'class_b_draft',
    approvalPolicy: 'confirmation',
    idempotencyPolicy: 'idempotency_key_required',
    auditRequired: true,
    reusableByFuturePhases: ['autopilot'],
  },
  {
    id: 'customers.workspace.suspend',
    version: '1.0.0',
    division: '06',
    description: 'Non-destructively suspend a workspace preserving all customer data.',
    requiredPermission: 'workspaces.suspend',
    allowedScope: 'platform',
    riskClass: 'class_c_approval',
    approvalPolicy: 'step_up',
    idempotencyPolicy: 'optimistic_version',
    auditRequired: true,
    reusableByFuturePhases: ['autopilot'],
  },
  {
    id: 'infra.fleet_job.replay',
    version: '1.0.0',
    division: '08',
    description: 'Idempotently replay an eligible failed durable Fleet job.',
    requiredPermission: 'fleet.execute',
    allowedScope: 'both',
    riskClass: 'class_c_approval',
    approvalPolicy: 'confirmation',
    idempotencyPolicy: 'idempotency_key_required',
    auditRequired: true,
    reusableByFuturePhases: ['autopilot', 'agentic_workforce'],
  },
  {
    id: 'config.entry.transition',
    version: '1.0.0',
    division: '10',
    description: 'Advance a typed platform config entry through the persisted 9-stage lifecycle.',
    requiredPermission: 'config.configure',
    allowedScope: 'platform',
    riskClass: 'class_c_approval',
    approvalPolicy: 'step_up',
    idempotencyPolicy: 'optimistic_version',
    auditRequired: true,
    reusableByFuturePhases: ['autopilot', 'starx_connect'],
  },
  {
    id: 'executive.proposal.approve',
    version: '1.0.0',
    division: '12',
    description: 'Human authorization gate for AI-proposed actions enforcing anti-self-approval.',
    requiredPermission: 'executive.approve',
    allowedScope: 'platform',
    riskClass: 'class_c_approval',
    approvalPolicy: 'human_approval_required',
    idempotencyPolicy: 'idempotency_key_required',
    auditRequired: true,
    reusableByFuturePhases: ['autopilot', 'agentic_workforce'],
  },
  {
    id: 'platform.prohibited.raw_sql_or_shell',
    version: '1.0.0',
    division: '11',
    description: 'Explicitly prohibited arbitrary SQL, shell execution, or secret exfiltration.',
    requiredPermission: 'security.suspend',
    allowedScope: 'platform',
    riskClass: 'class_d_prohibited',
    approvalPolicy: 'prohibited',
    idempotencyPolicy: 'idempotency_key_required',
    auditRequired: true,
    reusableByFuturePhases: [],
  },
];

export function getActionContract(id: string): PlatformActionContract | undefined {
  return COMMAND_ACTION_CONTRACTS.find((c) => c.id === id);
}

/**
 * Runtime authorization gate backed by the shared Action Contract Registry.
 * Unconditionally blocks Class D prohibited actions, derives requiredPermission,
 * and enforces step-up verification whenever approvalPolicy === 'step_up'.
 */
export async function enforceActionContract(
  req: NextRequest,
  contractId: string,
  options?: { auditDenied?: boolean; requireStepUp?: boolean; stepUpScopeOverride?: string }
): Promise<
  | { ok: true; actor: CommandActor; contract: PlatformActionContract }
  | { ok: false; res: NextResponse }
> {
  const contract = getActionContract(contractId);
  if (!contract) {
    return {
      ok: false,
      res: commandError(
        403,
        'UNKNOWN_ACTION_CONTRACT',
        `Action contract "${contractId}" is not registered.`,
        req.headers.get('x-correlation-id') || 'unknown'
      ),
    };
  }

  if (contract.riskClass === 'class_d_prohibited' || contract.approvalPolicy === 'prohibited') {
    return {
      ok: false,
      res: commandError(
        403,
        'PROHIBITED_ACTION_CONTRACT',
        `Action "${contract.id}" is strictly prohibited by platform safety policy.`,
        req.headers.get('x-correlation-id') || 'unknown'
      ),
    };
  }

  const requireStepUp = options?.requireStepUp ?? contract.approvalPolicy === 'step_up';
  const auth = await verifyCommandPermission(
    req,
    contract.requiredPermission,
    {
      auditDenied: options?.auditDenied,
      requireStepUp,
      stepUpScope: requireStepUp ? options?.stepUpScopeOverride ?? contract.id : undefined,
    }
  );
  if (!auth.ok) return auth;
  return { ok: true, actor: auth.actor, contract };
}
