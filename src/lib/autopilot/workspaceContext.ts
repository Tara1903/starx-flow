/**
 * StarX Autopilot — Server-Side Trusted Context Builder
 * Maps verified authenticated sessions into TrustedExecutionContext.
 * NEVER trusts model-supplied roles, permissions, actor IDs, or tenant IDs.
 */

import crypto from 'node:crypto';
import type { AuthenticatedStaffSession } from '@/lib/auth/serverAuth';
import type { CommandActor } from '@/lib/command/auth';
import type { TrustedExecutionContext } from './types';

export function buildWorkspacePermissions(role: AuthenticatedStaffSession['role']): Set<string> {
  if (role === 'owner') {
    return new Set([
      'workspace.read',
      'workspace.write',
      'crm.read',
      'crm.write',
      'tasks.read',
      'tasks.write',
      'booking.read',
      'booking.write',
      'orders.read',
      'orders.write',
      'knowledge.read',
      'knowledge.write',
      'inbox.read',
      'inbox.write',
      'workflows.read',
      'workflows.write',
      'analytics.read',
      'autopilot.policy.manage',
      'autopilot.approvals.decide',
    ]);
  }
  if (role === 'admin') {
    return new Set([
      'workspace.read',
      'workspace.write',
      'crm.read',
      'crm.write',
      'tasks.read',
      'tasks.write',
      'booking.read',
      'booking.write',
      'orders.read',
      'knowledge.read',
      'knowledge.write',
      'inbox.read',
      'inbox.write',
      'workflows.read',
      'workflows.write',
      'analytics.read',
      'autopilot.approvals.decide',
    ]);
  }
  // 'agent' — restricted least-privilege staff permissions (cannot mutate org policies or approve Class C!)
  return new Set([
    'workspace.read',
    'crm.read',
    'tasks.read',
    'tasks.write',
    'booking.read',
    'orders.read',
    'knowledge.read',
    'inbox.read',
    'inbox.write',
    'analytics.read',
  ]);
}

export function buildWorkspaceAutopilotContext(
  session: AuthenticatedStaffSession,
  req: Request,
  options?: { agentRoleKey?: string; objectiveId?: string; simulationOnly?: boolean }
): TrustedExecutionContext {
  const corrHeader = req.headers.get('x-correlation-id')?.trim();
  const correlationId = corrHeader && /^[0-9a-f-]{8,64}$/i.test(corrHeader) ? corrHeader : crypto.randomUUID();
  return {
    actorUserId: session.user.id,
    actorType: 'human',
    domainScope: 'workspace',
    organizationId: session.organizationId,
    workspaceId: session.organizationId,
    roles: [session.role],
    permissions: buildWorkspacePermissions(session.role),
    isPlatformAdmin: false,
    correlationId,
    agentRoleKey: options?.agentRoleKey,
    objectiveId: options?.objectiveId,
    simulationOnly: options?.simulationOnly,
  };
}

export function buildPlatformAutopilotContext(
  actor: CommandActor,
  options?: { simulationOnly?: boolean }
): TrustedExecutionContext {
  return {
    actorUserId: actor.userId,
    actorType: 'human',
    domainScope: 'platform',
    organizationId: null,
    workspaceId: null,
    roles: actor.roles,
    permissions: new Set(actor.permissions),
    isPlatformAdmin: true,
    correlationId: actor.correlationId,
    sessionHash: actor.sessionHash,
    simulationOnly: options?.simulationOnly,
  };
}
