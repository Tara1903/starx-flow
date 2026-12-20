/**
 * StarX Command 2.0 — Authoritative 9-Role × 12-Division Permission Catalog
 * Strictly separated from workspace organization_members.role, sales_agent_profiles,
 * AI execution identities, and PQC service identities.
 */

export const PLATFORM_ROLE_KEYS = [
  'founder_owner',
  'platform_admin',
  'operations_admin',
  'finance_admin',
  'ai_infra_admin',
  'security_admin',
  'support_operator',
  'analyst',
  'readonly_auditor',
] as const;

export type PlatformRoleKey = (typeof PLATFORM_ROLE_KEYS)[number];

export const PLATFORM_ROLE_LABELS: Record<PlatformRoleKey, string> = {
  founder_owner: 'Founder / Platform Owner',
  platform_admin: 'Platform Administrator',
  operations_admin: 'Operations Administrator',
  finance_admin: 'Finance Administrator',
  ai_infra_admin: 'AI Infrastructure Administrator',
  security_admin: 'Security Administrator',
  support_operator: 'Support Operator',
  analyst: 'Analyst',
  readonly_auditor: 'Read-only Auditor',
};

export type CommandPermissionKey =
  | 'overview.read'
  | 'actions.read'
  | 'actions.update'
  | 'ai.read'
  | 'ai.execute'
  | 'ai.configure'
  | 'fleet.read'
  | 'fleet.execute'
  | 'fleet.suspend'
  | 'fleet.restore'
  | 'fleet.approve'
  | 'sxie.read'
  | 'sxie.execute'
  | 'vault.read'
  | 'vault.rotate'
  | 'vault.revoke'
  | 'website.read'
  | 'website.update'
  | 'website.media'
  | 'website.publish'
  | 'commercial.read'
  | 'catalog.create'
  | 'catalog.update'
  | 'catalog.approve'
  | 'offers.approve'
  | 'offers.suspend'
  | 'billing.execute'
  | 'billing.export'
  | 'entitlements.configure'
  | 'customers.read'
  | 'customers.update'
  | 'customers.export'
  | 'workspaces.read'
  | 'workspaces.suspend'
  | 'workspaces.restore'
  | 'workspaces.delete'
  | 'support.access_sensitive'
  | 'support.approve'
  | 'growth.read'
  | 'growth.sales'
  | 'growth.marketing'
  | 'growth.approve'
  | 'infra.read'
  | 'releases.read'
  | 'releases.deploy'
  | 'releases.approve'
  | 'incidents.read'
  | 'incidents.create'
  | 'incidents.update'
  | 'integrations.read'
  | 'integrations.execute'
  | 'integrations.configure'
  | 'developer.read'
  | 'developer.manage'
  | 'config.read'
  | 'config.configure'
  | 'flags.read'
  | 'flags.configure'
  | 'automation.read'
  | 'automation.execute'
  | 'security.read'
  | 'security.rotate'
  | 'security.suspend'
  | 'roles.read'
  | 'roles.configure'
  | 'roles.delete'
  | 'audit.read'
  | 'audit.export'
  | 'gdpr.read'
  | 'gdpr.execute'
  | 'executive.read'
  | 'executive.ask'
  | 'executive.reports'
  | 'executive.approve';

const ALL_PERMISSIONS: readonly CommandPermissionKey[] = [
  'overview.read', 'actions.read', 'actions.update',
  'ai.read', 'ai.execute', 'ai.configure',
  'fleet.read', 'fleet.execute', 'fleet.suspend', 'fleet.restore', 'fleet.approve',
  'sxie.read', 'sxie.execute',
  'vault.read', 'vault.rotate', 'vault.revoke',
  'website.read', 'website.update', 'website.media', 'website.publish',
  'commercial.read', 'catalog.create', 'catalog.update', 'catalog.approve',
  'offers.approve', 'offers.suspend', 'billing.execute', 'billing.export', 'entitlements.configure',
  'customers.read', 'customers.update', 'customers.export',
  'workspaces.read', 'workspaces.suspend', 'workspaces.restore', 'workspaces.delete',
  'support.access_sensitive', 'support.approve',
  'growth.read', 'growth.sales', 'growth.marketing', 'growth.approve',
  'infra.read', 'releases.read', 'releases.deploy', 'releases.approve',
  'incidents.read', 'incidents.create', 'incidents.update',
  'integrations.read', 'integrations.execute', 'integrations.configure',
  'developer.read', 'developer.manage',
  'config.read', 'config.configure', 'flags.read', 'flags.configure',
  'automation.read', 'automation.execute',
  'security.read', 'security.rotate', 'security.suspend',
  'roles.read', 'roles.configure', 'roles.delete',
  'audit.read', 'audit.export',
  'gdpr.read', 'gdpr.execute',
  'executive.read', 'executive.ask', 'executive.reports', 'executive.approve',
];

export const STEP_UP_REQUIRED_PERMISSIONS: ReadonlySet<CommandPermissionKey> = new Set([
  'ai.configure',
  'fleet.suspend',
  'fleet.restore',
  'fleet.approve',
  'sxie.execute',
  'vault.rotate',
  'vault.revoke',
  'website.publish',
  'catalog.approve',
  'offers.approve',
  'offers.suspend',
  'billing.execute',
  'billing.export',
  'entitlements.configure',
  'customers.export',
  'workspaces.suspend',
  'workspaces.restore',
  'workspaces.delete',
  'support.access_sensitive',
  'support.approve',
  'growth.approve',
  'releases.deploy',
  'releases.approve',
  'integrations.configure',
  'developer.manage',
  'config.configure',
  'flags.configure',
  'automation.execute',
  'security.rotate',
  'security.suspend',
  'roles.configure',
  'roles.delete',
  'audit.export',
  'gdpr.execute',
  'executive.approve',
]);

export const ROLE_PERMISSION_MAP: Record<PlatformRoleKey, readonly CommandPermissionKey[]> = {
  founder_owner: ALL_PERMISSIONS,
  platform_admin: ALL_PERMISSIONS.filter(
    (p) =>
      p !== 'vault.rotate' &&
      p !== 'vault.revoke' &&
      p !== 'workspaces.delete' &&
      p !== 'catalog.approve' &&
      p !== 'billing.execute' &&
      p !== 'growth.approve' &&
      p !== 'security.rotate' &&
      p !== 'roles.configure' &&
      p !== 'roles.delete' &&
      p !== 'audit.export' &&
      p !== 'gdpr.execute' &&
      p !== 'executive.approve' &&
      p !== 'support.access_sensitive'
  ),
  operations_admin: [
    'overview.read', 'actions.read', 'actions.update',
    'ai.read', 'fleet.read', 'fleet.execute', 'fleet.suspend', 'fleet.restore', 'sxie.read',
    'website.read', 'website.update', 'website.media',
    'commercial.read',
    'customers.read', 'customers.update', 'workspaces.read', 'workspaces.suspend', 'workspaces.restore',
    'support.approve', 'growth.read',
    'infra.read', 'releases.read', 'incidents.read', 'incidents.create', 'incidents.update',
    'integrations.read', 'integrations.execute', 'integrations.configure',
    'config.read', 'flags.read', 'automation.read', 'automation.execute',
    'audit.read',
  ],
  finance_admin: [
    'overview.read', 'actions.read', 'actions.update',
    'ai.read',
    'commercial.read', 'catalog.create', 'catalog.update',
    'offers.approve', 'offers.suspend', 'billing.execute', 'billing.export', 'entitlements.configure',
    'customers.read', 'customers.export', 'workspaces.read',
    'growth.read', 'config.read', 'flags.read', 'audit.read', 'executive.reports',
  ],
  ai_infra_admin: [
    'overview.read', 'actions.read', 'actions.update',
    'ai.read', 'ai.execute', 'ai.configure',
    'fleet.read', 'fleet.execute', 'fleet.suspend', 'fleet.restore', 'fleet.approve',
    'sxie.read', 'sxie.execute',
    'vault.read', 'vault.rotate',
    'commercial.read', 'workspaces.read',
    'infra.read', 'releases.read', 'incidents.read', 'incidents.create', 'incidents.update',
    'integrations.read', 'integrations.execute', 'developer.read', 'developer.manage',
    'config.read', 'config.configure', 'flags.read', 'flags.configure',
    'automation.read', 'automation.execute', 'audit.read', 'executive.reports',
  ],
  security_admin: [
    'overview.read', 'actions.read', 'actions.update',
    'ai.read', 'sxie.read',
    'vault.read', 'vault.rotate', 'vault.revoke',
    'customers.read', 'workspaces.read', 'workspaces.suspend',
    'support.access_sensitive', 'support.approve',
    'infra.read', 'releases.read', 'incidents.read', 'incidents.create', 'incidents.update',
    'integrations.read', 'developer.read',
    'config.read', 'config.configure', 'flags.read',
    'security.read', 'security.rotate', 'security.suspend',
    'roles.read', 'roles.configure', 'roles.delete',
    'audit.read', 'audit.export', 'gdpr.read', 'gdpr.execute', 'executive.reports',
  ],
  support_operator: [
    'overview.read', 'actions.read', 'actions.update',
    'fleet.read', 'website.read', 'commercial.read',
    'customers.read', 'customers.update', 'workspaces.read',
    'support.access_sensitive', 'growth.read',
    'incidents.read', 'incidents.create', 'integrations.read', 'flags.read',
  ],
  analyst: [
    'overview.read', 'ai.read', 'fleet.read', 'sxie.read', 'website.read',
    'commercial.read', 'customers.read', 'workspaces.read', 'customers.export', 'billing.export',
    'growth.read', 'infra.read', 'incidents.read', 'flags.read', 'executive.reports',
  ],
  readonly_auditor: [
    'overview.read', 'ai.read', 'fleet.read', 'sxie.read', 'vault.read', 'website.read',
    'commercial.read', 'customers.read', 'workspaces.read', 'growth.read',
    'infra.read', 'releases.read', 'incidents.read', 'integrations.read', 'developer.read',
    'config.read', 'flags.read', 'automation.read',
    'security.read', 'roles.read', 'audit.read', 'audit.export', 'gdpr.read', 'executive.reports',
  ],
};

export function resolvePermissionsForRoles(roles: readonly string[]): Set<CommandPermissionKey> {
  const perms = new Set<CommandPermissionKey>();
  for (const r of roles) {
    if (r in ROLE_PERMISSION_MAP) {
      for (const p of ROLE_PERMISSION_MAP[r as PlatformRoleKey]) {
        perms.add(p);
      }
    }
  }
  return perms;
}

export function legacyRoleToPlatformRole(legacyRole?: string | null): PlatformRoleKey | null {
  if (legacyRole === 'super_admin') return 'founder_owner';
  if (legacyRole === 'admin') return 'platform_admin';
  return null;
}
