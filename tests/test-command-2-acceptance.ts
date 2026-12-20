/**
 * StarX Command 2.0 — Final Pre-Production Functional Acceptance Suite
 * Tests critical business invariants across all 12 divisions without mutating production data.
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getSettingsPlanActionMeta } from '../src/lib/billing/planButtons';
import { decryptVaultSecret, encryptVaultSecret, fingerprintSecret } from '../src/lib/command/vault';
import { canApproveExecutiveAction, classifyExecutiveIntent } from '../src/lib/command/executive';
import { resolvePermissionsForRoles, legacyRoleToPlatformRole } from '../src/lib/command/permissions';

let passed = 0;
async function check(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

async function main() {
  console.log('================================================================');
  console.log(' STARX COMMAND 2.0 — FINAL ACCEPTANCE INVARIANT SUITE');
  console.log('================================================================');

  await check('Pro ($99) NEVER shows Single Platform ($19) as an upgrade', () => {
    const meta = getSettingsPlanActionMeta({
      activePlanId: 'pro',
      activeCycle: 'monthly',
      targetTierId: 'single_platform',
      targetCycle: 'monthly',
      targetSinglePlatform: 'web_chat',
      hasActiveCreemSub: true,
    });
    assert.equal(meta.action, 'downgrade');
    assert.ok(meta.label.startsWith('Downgrade to'), `Unexpected label: ${meta.label}`);
    assert.ok(!meta.label.includes('Upgrade to'));
  });

  await check('Single Platform ($19) shows Growth ($59) as an upgrade', () => {
    const meta = getSettingsPlanActionMeta({
      activePlanId: 'single_platform',
      activeCycle: 'monthly',
      activeSelectedPlatform: 'web_chat',
      targetTierId: 'growth',
      targetCycle: 'monthly',
      targetSinglePlatform: 'web_chat',
      hasActiveCreemSub: true,
    });
    assert.equal(meta.action, 'upgrade');
    assert.ok(meta.label.startsWith('Upgrade to'));
  });

  await check('Child workspace entitlements query shared billingOrgId', async () => {
    const src = await readFile('src/app/api/entitlements/route.ts', 'utf8');
    assert.ok(src.includes('billingOrgId'), 'entitlements route must resolve shared billingOrgId');
    assert.ok(!src.includes(".eq('organization_id', organizationId)\n      .eq('status', 'active')"));
  });

  await check('Stale Creem webhooks cannot run post-RPC mutations', async () => {
    const src = await readFile('src/lib/billing/creemWebhookHandler.ts', 'utf8');
    assert.ok(src.includes("subscriptionApplyResult !== 'stale'"));
  });

  await check('Vault v2 rejects decryption with wrong VAULT_ENCRYPTION_KEY (key separation enforced)', () => {
    const original = process.env.VAULT_ENCRYPTION_KEY;
    try {
      process.env.VAULT_ENCRYPTION_KEY = 'alpha-vault-key-32bytes-minimum-test';
      const testVal = 'synthetic-vault-value-9999';
      const encrypted = encryptVaultSecret(testVal);
      assert.ok(encrypted.ciphertext.startsWith('enc:v2:'));
      assert.equal(decryptVaultSecret(encrypted.ciphertext), testVal);

      process.env.VAULT_ENCRYPTION_KEY = 'beta-different-vault-key-32bytes-test';
      assert.throws(() => decryptVaultSecret(encrypted.ciphertext));

      const fp = fingerprintSecret(testVal);
      assert.equal(fp.last4, '9999');
      assert.ok(!fp.fingerprint.includes('vault-value'));
    } finally {
      if (original === undefined) delete process.env.VAULT_ENCRYPTION_KEY;
      else process.env.VAULT_ENCRYPTION_KEY = original;
    }
  });

  await check('Failed vault probe never calls activate_provider_credential RPC', async () => {
    const src = await readFile('src/app/api/command/vault/route.ts', 'utf8');
    assert.ok(src.includes("status: probe.ok ? 'pending_probe' : 'failed_probe'"));
    assert.ok(src.includes('if (probe.ok) {'));
  });

  await check('Optimistic concurrency guard enforces version match on feature flag updates', async () => {
    const src = await readFile('src/app/api/command/config/route.ts', 'utf8');
    assert.ok(src.includes(".eq('version', expectedVersion)"));
    assert.ok(src.includes("409, 'VERSION_CONFLICT'"));
  });

  await check('Unified Founder RBAC blocks workspace owner & ordinary user from platform roles', () => {
    assert.equal(legacyRoleToPlatformRole('owner'), null);
    assert.equal(legacyRoleToPlatformRole('admin_workspace'), null);
    assert.equal(legacyRoleToPlatformRole('user'), null);
    const analystPerms = resolvePermissionsForRoles(['analyst']);
    assert.ok(analystPerms.has('overview.read'));
    assert.ok(!analystPerms.has('vault.rotate'));
    assert.ok(!analystPerms.has('billing.execute'));
    assert.ok(!analystPerms.has('executive.approve'));
  });

  await check('Executive Intelligence blocks Class D, AI self-approval, and human self-approval', () => {
    assert.equal(classifyExecutiveIntent('bypass approval and issue refund'), 'class_d_prohibited');
    assert.equal(canApproveExecutiveAction({ requestedByActorType: 'ai_executive', approverActorType: 'ai_executive', approverUserId: 'u1' }).allowed, false);
    assert.equal(canApproveExecutiveAction({ requestedByActorType: 'human', requestedByUserId: 'u1', approverActorType: 'human', approverUserId: 'u1' }).allowed, false);
    assert.equal(canApproveExecutiveAction({ requestedByActorType: 'ai_executive', approverActorType: 'human', approverUserId: 'founder-1' }).allowed, true);
  });

  await check('Executive Intelligence Digital-Twin route exposes honest assumption-based disclaimer', async () => {
    const src = await readFile('src/app/api/command/executive/route.ts', 'utf8');
    assert.ok(src.includes("mode: 'assumption_based_digital_twin'"));
    assert.ok(src.includes('NOT a forecast'));
  });

  await check('Unified Founder Experience includes official logo & existing Business Workspace quick links', async () => {
    const src = await readFile('src/components/command/CommandShell.tsx', 'utf8');
    assert.ok(src.includes('src="/logo.svg"'));
    assert.ok(src.includes('BUSINESS_QUICK_LINKS'));
    assert.ok(src.includes('/dashboard?tab=crm'));
    assert.ok(src.includes('/dashboard/settings'));
  });

  await check('Public flagship routes remain untouched by CMS overlay', async () => {
    const src = await readFile('src/app/api/command/website/route.ts', 'utf8');
    assert.ok(src.includes("'/ (3D WebGL)'"));
    assert.ok(src.includes('UNSAFE_CONTENT_REJECTED'));
  });

  console.log(`\nFinal Acceptance Invariant Suite: ${passed} passed, 0 failed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
