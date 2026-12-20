/**
 * StarX Command 2.0 — Server-Only Action Contract Enforcer
 * Split from actionContracts.ts so client pages can safely import the pure catalog
 * without bundling node:crypto / server auth modules.
 */

import type { NextRequest, NextResponse } from 'next/server';
import { commandError, verifyCommandPermission, type CommandActor } from './auth';
import { getActionContract, type PlatformActionContract } from './actionContracts';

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
  const auth = await verifyCommandPermission(req, contract.requiredPermission, {
    auditDenied: options?.auditDenied,
    requireStepUp,
    stepUpScope: requireStepUp ? options?.stepUpScopeOverride ?? contract.id : undefined,
  });
  if (!auth.ok) return auth;
  return { ok: true, actor: auth.actor, contract };
}
