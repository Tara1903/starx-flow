/**
 * StarX Autopilot — Explicit 19-State Durable Execution State Machine & Lease Fencing
 */

import crypto from 'node:crypto';
import type { ExecutionState } from './types';

export const EXECUTION_TRANSITIONS: Record<ExecutionState, readonly ExecutionState[]> = {
  draft: ['validating', 'cancelled'],
  validating: ['awaiting_clarification', 'awaiting_approval', 'queued', 'failed', 'cancelled'],
  awaiting_clarification: ['validating', 'cancelled', 'expired'],
  awaiting_approval: ['approved', 'cancelled', 'expired', 'failed'],
  approved: ['queued', 'running', 'cancelled', 'expired'],
  queued: ['running', 'waiting_schedule', 'waiting_dependency', 'paused', 'cancelled', 'expired'],
  running: ['verifying', 'waiting_dependency', 'waiting_schedule', 'retry_scheduled', 'paused', 'partially_completed', 'recovery_required', 'unknown_external_outcome', 'failed', 'cancelled'],
  waiting_dependency: ['queued', 'running', 'paused', 'cancelled', 'expired'],
  waiting_schedule: ['queued', 'running', 'paused', 'cancelled', 'expired'],
  verifying: ['completed', 'partially_completed', 'recovery_required', 'unknown_external_outcome', 'failed'],
  retry_scheduled: ['queued', 'running', 'paused', 'failed', 'cancelled', 'expired'],
  paused: ['queued', 'running', 'cancelled', 'expired'],
  partially_completed: ['recovery_required', 'completed', 'failed', 'cancelled'],
  recovery_required: ['retry_scheduled', 'queued', 'paused', 'failed', 'cancelled'],
  unknown_external_outcome: ['verifying', 'completed', 'failed', 'paused'],
  completed: [],
  failed: ['retry_scheduled'],
  cancelled: [],
  expired: [],
};

export function canTransitionExecutionState(from: ExecutionState, to: ExecutionState): boolean {
  return EXECUTION_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isTerminalExecutionState(state: ExecutionState): boolean {
  return state === 'completed' || state === 'cancelled' || state === 'expired';
}

export function generateLeaseToken(workerId: string): { leaseOwner: string; leaseToken: string } {
  return {
    leaseOwner: workerId.slice(0, 80),
    leaseToken: crypto.randomBytes(16).toString('hex'),
  };
}

export function computeRetryBackoffMs(attempt: number, baseMs = 5_000, maxMs = 300_000): number {
  const safeAttempt = Math.max(1, Math.min(attempt, 8));
  return Math.min(maxMs, baseMs * Math.pow(2, safeAttempt - 1));
}
