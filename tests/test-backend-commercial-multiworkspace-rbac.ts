import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import {
  resolveEffectiveEntitlements,
  isPlatformAllowed,
  PROTECTED_REVIEWER_ORG_IDS,
} from '../src/lib/entitlements/entitlementEngine';
import { getRequiredPlanLabelForFeature } from '../src/lib/entitlements/enforceEntitlement';
import { CANONICAL_PLANS, PLATFORM_CHANNELS } from '../src/lib/plans';
import { resolveCreemConfig } from '../src/lib/billing/creemClient';
import { getSettingsPlanActionMeta } from '../src/lib/billing/planButtons';
import { IntegrationHealthService } from '../src/lib/integrations/healthService';
import { validateStrongPassword } from '../src/lib/auth/passwordStrength';
import { leadWorkspaceFilter } from '../src/lib/crm/leadScope';

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  ✗ ${name}:`, err?.stack || err?.message || err);
  }
}

async function main() {
  console.log('================================================================');
  console.log(' COMMERCIAL, MULTI-WORKSPACE, RBAC & INTEGRATION SEPARATION SUITE');
  console.log('================================================================');

  await check('1. All 5 plans & lifecycle states enforce feature, workspace, and add-on entitlements', () => {
    const trial = resolveEffectiveEntitlements({
      organizationId: 'org-trial',
      planId: 'trial',
      status: 'trialing',
    });
    assert.equal(trial.isReadOnly, false);
    assert.equal(trial.canPurchaseAddons, false);
    assert.equal(trial.limits.workspaces, 1);
    assert.equal(trial.featureFlags.multiple_workspaces, false);
    assert.equal(trial.featureFlags.digital_waivers, false);
    assert.equal(trial.featureFlags.health_intake_forms, false);

    const singleWa = resolveEffectiveEntitlements({
      organizationId: 'org-single',
      planId: 'single_platform',
      selectedPlatform: 'whatsapp',
      status: 'active',
    });
    assert.equal(singleWa.canPurchaseAddons, true);
    assert.equal(isPlatformAllowed(singleWa, 'whatsapp'), true);
    for (const ch of PLATFORM_CHANNELS) {
      if (ch !== 'whatsapp') {
        assert.equal(isPlatformAllowed(singleWa, ch), false, `Channel ${ch} must be blocked on whatsapp single_platform`);
      }
    }
    assert.equal(singleWa.featureFlags.unified_cross_channel_inbox, false);
    assert.equal(singleWa.featureFlags.cross_platform_automation, false);
    assert.equal(singleWa.featureFlags.digital_waivers, false);
    assert.equal(singleWa.featureFlags.multiple_workspaces, false);

    const starter = resolveEffectiveEntitlements({
      organizationId: 'org-starter',
      planId: 'starter',
      status: 'active',
    });
    assert.equal(starter.featureFlags.crm_sequences, true);
    assert.equal(starter.featureFlags.cross_platform_automation, true);
    assert.equal(starter.featureFlags.digital_waivers, true);
    assert.equal(starter.featureFlags.health_intake_forms, true);
    assert.equal(starter.featureFlags.multiple_workspaces, false);
    assert.equal(starter.limits.workspaces, 1);

    const growth = resolveEffectiveEntitlements({
      organizationId: 'org-growth',
      planId: 'growth',
      status: 'active',
    });
    assert.equal(growth.featureFlags.multiple_workspaces, true);
    assert.equal(growth.limits.workspaces, 3);
    assert.equal(growth.featureFlags.digital_waivers, true);
    assert.equal(growth.featureFlags.health_intake_forms, true);
    assert.equal(growth.featureFlags.advanced_analytics, true);
    assert.equal(growth.featureFlags.custom_reporting, false);

    const pro = resolveEffectiveEntitlements({
      organizationId: 'org-pro',
      planId: 'pro',
      status: 'active',
    });
    assert.equal(pro.limits.workspaces, 5);
    assert.equal(pro.featureFlags.custom_reporting, true);
    assert.equal(pro.featureFlags.highest_queue_priority, true);

    const expired = resolveEffectiveEntitlements({
      organizationId: 'org-expired',
      planId: 'growth',
      status: 'expired',
    });
    assert.equal(expired.isReadOnly, true);
    assert.equal(expired.canPurchaseAddons, false);

    const paidContext = { organizationId: 'org-paid', planId: 'growth', now: new Date('2026-12-19T00:00:00Z') } as const;
    for (const status of ['cancelled','canceled','paused','unpaid','revoked','incomplete','past_due','grace_period']) {
      const locked = resolveEffectiveEntitlements({...paidContext,status});
      assert.equal(locked.isReadOnly,true,`${status} must fail closed without active grace`);
      assert.equal(locked.canPurchaseAddons,false);
    }
    assert.equal(resolveEffectiveEntitlements({...paidContext,status:'past_due',gracePeriodEndsAt:'2026-12-19T00:00:00Z'}).isReadOnly,true);
    assert.equal(resolveEffectiveEntitlements({...paidContext,status:'past_due',gracePeriodEndsAt:'2026-12-20T00:00:00Z'}).isReadOnly,false);
    assert.equal(resolveEffectiveEntitlements({...paidContext,status:'active'}).isReadOnly,false);

    const reviewerOrgId = Array.from(PROTECTED_REVIEWER_ORG_IDS)[0];
    const reviewer = resolveEffectiveEntitlements({
      organizationId: reviewerOrgId,
      planId: 'trial',
      status: 'expired',
      isReviewerExempt: true,
    });
    assert.equal(reviewer.isReviewerProtected, true);
    assert.equal(reviewer.isReadOnly, false);

    assert.equal(getRequiredPlanLabelForFeature('multiple_workspaces'), 'Growth');
    assert.equal(getRequiredPlanLabelForFeature('custom_reporting'), 'Pro');
    assert.equal(CANONICAL_PLANS.growth.price, 59);
  });

  await check('2. Creem mode resolver fails closed on malformed CREEM_MODE and enforces test URL in sandbox mode', () => {
    const prevMode = process.env.CREEM_MODE;
    const prevKey = process.env.CREEM_API_KEY;
    const prevLive = process.env.CREEM_LIVE_ENABLED;
    const prevWebhook = process.env.CREEM_WEBHOOK_SECRET;
    try {
      process.env.CREEM_API_KEY = 'creem_live_dummy_key_for_unit_check';
      process.env.CREEM_LIVE_ENABLED = 'true';
      process.env.CREEM_WEBHOOK_SECRET = 'whsec_dummy_secret_for_unit_check';
      process.env.CREEM_MODE = 'luve';
      assert.throws(() => resolveCreemConfig(), /Invalid CREEM_MODE/);

      process.env.CREEM_MODE = 'live';
      assert.equal(resolveCreemConfig().mode, 'live');
      assert.equal(resolveCreemConfig().baseUrl, 'https://api.creem.io');

      process.env.CREEM_MODE = 'test';
      process.env.CREEM_API_KEY = 'creem_test_dummy_key_for_unit_check';
      assert.equal(resolveCreemConfig().mode, 'test');
      assert.equal(resolveCreemConfig().baseUrl, 'https://test-api.creem.io');
    } finally {
      if (prevMode === undefined) delete process.env.CREEM_MODE;
      else process.env.CREEM_MODE = prevMode;
      if (prevKey === undefined) delete process.env.CREEM_API_KEY;
      else process.env.CREEM_API_KEY = prevKey;
      if (prevLive === undefined) delete process.env.CREEM_LIVE_ENABLED;
      else process.env.CREEM_LIVE_ENABLED = prevLive;
      if (prevWebhook === undefined) delete process.env.CREEM_WEBHOOK_SECRET;
      else process.env.CREEM_WEBHOOK_SECRET = prevWebhook;
    }
  });

  await check('3. Hardened commercial, RBAC, workspace, GDPR, and admin routes enforce fail-closed 401 when unauthenticated', async () => {
    const routes = [
      { mod: await import('../src/app/api/intake/templates/route'), method: 'GET', path: '/api/intake/templates' },
      { mod: await import('../src/app/api/intake/templates/route'), method: 'POST', path: '/api/intake/templates' },
      { mod: await import('../src/app/api/intake/requests/route'), method: 'POST', path: '/api/intake/requests' },
      { mod: await import('../src/app/api/addons/checkout/route'), method: 'POST', path: '/api/addons/checkout' },
      { mod: await import('../src/app/api/analytics/summary/route'), method: 'GET', path: '/api/analytics/summary?scope=custom' },
      { mod: await import('../src/app/api/workflows/route'), method: 'GET', path: '/api/workflows' },
      { mod: await import('../src/app/api/workflows/route'), method: 'POST', path: '/api/workflows' },
      { mod: await import('../src/app/api/crm/sequences/route'), method: 'POST', path: '/api/crm/sequences' },
      { mod: await import('../src/app/api/team/route'), method: 'PATCH', path: '/api/team' },
      { mod: await import('../src/app/api/team/workspaces/route'), method: 'GET', path: '/api/team/workspaces' },
      { mod: await import('../src/app/api/team/workspaces/route'), method: 'POST', path: '/api/team/workspaces' },
      { mod: await import('../src/app/api/team/workspaces/route'), method: 'PATCH', path: '/api/team/workspaces' },
      { mod: await import('../src/app/api/team/workspaces/route'), method: 'DELETE', path: '/api/team/workspaces?organizationId=00000000-0000-4000-8000-000000000001' },
      { mod: await import('../src/app/api/integrations/health/route'), method: 'GET', path: '/api/integrations/health' },
      { mod: await import('../src/app/api/admin/integrations/health/route'), method: 'GET', path: '/api/admin/integrations/health' },
      { mod: await import('../src/app/api/admin/commercial/route'), method: 'GET', path: '/api/admin/commercial' },
      { mod: await import('../src/app/api/sxie/overview/route'), method: 'GET', path: '/api/sxie/overview' },
      { mod: await import('../src/app/api/gdpr/export/route'), method: 'GET', path: '/api/gdpr/export' },
      { mod: await import('../src/app/api/settings/profile/route'), method: 'PUT', path: '/api/settings/profile' },
    ];

    for (const r of routes) {
      const handler = (r.mod as any)[r.method];
      const req = new NextRequest(`http://localhost${r.path}`, {
        method: r.method,
        ...(r.method === 'POST' || r.method === 'PATCH' || r.method === 'PUT' ? { body: JSON.stringify({}) } : {}),
      });
      const res = await handler(req);
      assert.equal(res.status, 401, `${r.method} ${r.path} expected 401, got ${res.status}`);
    }

    const enrollRoute = await import('../src/app/api/crm/sequences/[id]/enroll/route');
    const enrollRes = await enrollRoute.POST(
      new NextRequest('http://localhost/api/crm/sequences/00000000-0000-4000-8000-000000000001/enroll', {
        method: 'POST',
        body: JSON.stringify({ leadIds: ['00000000-0000-4000-8000-000000000002'] }),
      }),
      { params: Promise.resolve({ id: '00000000-0000-4000-8000-000000000001' }) }
    );
    assert.equal(enrollRes.status, 401);

    const leadIdRoute = await import('../src/app/api/crm/leads/[id]/route');
    const patchLeadRes = await leadIdRoute.PATCH(
      new NextRequest('http://localhost/api/crm/leads/00000000-0000-4000-8000-000000000001', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'X' }),
      }),
      { params: Promise.resolve({ id: '00000000-0000-4000-8000-000000000001' }) }
    );
    assert.equal(patchLeadRes.status, 401);
  });

  await check('4. Integration health separation distinguishes dimensions and blocks platform infrastructure leakage', async () => {
    const cust = await IntegrationHealthService.getWorkspaceHealth({
      organizationId: '00000000-0000-4000-8000-000000000010',
      userId: '00000000-0000-4000-8000-000000000020',
      probe: false,
    });
    assert.equal(cust.scope, 'customer_workspace');
    assert.equal(cust.integrations.length, 9);
    const serialized = JSON.stringify(cust).toLowerCase();
    for (const forbidden of ['resend', 'aisilalune', 'nvidia', 'gemini', 'firebase_fcm', 'creem_billing', 'enc:v1:']) {
      assert(!serialized.includes(forbidden), `Customer health leaked platform detail: ${forbidden}`);
    }
    const wa = cust.integrations.find((i) => i.key === 'whatsapp_cloud');
    assert.equal(wa?.dimensions.externalApprovalRequired, false);
    assert.equal(wa?.status, 'disconnected');
    assert.equal(wa?.badgeLabel, 'Not connected');
    assert.equal(wa?.dimensions.accountConnection, 'not_connected');
    const ig = cust.integrations.find((i) => i.key === 'instagram_messaging');
    assert.equal(ig?.dimensions.externalApprovalRequired, false);
    assert.equal(ig?.status, 'disconnected');
    const fb = cust.integrations.find((i) => i.key === 'facebook_messenger');
    assert.equal(fb?.dimensions.externalApprovalRequired, false);
    assert.equal(fb?.status, 'disconnected');

    const plat = await IntegrationHealthService.getPlatformInfrastructureHealth({ probe: false });
    assert.equal(plat.scope, 'platform_infrastructure');
    assert.equal(plat.infrastructure.length, 8);
    const platJson = JSON.stringify(plat);
    assert(!platJson.includes('enc:v1:'));
  });

  await check('5. Tenant lead filter isolates org workspaces and protects legacy personal rows only in personal org', () => {
    const orgScope = leadWorkspaceFilter('org-uuid-1', 'user-uuid-1');
    assert.equal(orgScope, 'organization_id.eq.org-uuid-1');
    assert(!orgScope.includes('organization_id.is.null'));

    const personalScope = leadWorkspaceFilter('user-uuid-1', 'user-uuid-1');
    assert.equal(personalScope, 'organization_id.eq.user-uuid-1,and(organization_id.is.null,user_id.eq.user-uuid-1)');
  });

  await check('6. Compensating password strength guard rejects common/email-containing passwords cleanly', () => {
    assert.notEqual(validateStrongPassword('Password123!', 'owner@example.com'), null);
    assert.notEqual(validateStrongPassword('12345678'), null);
    assert.notEqual(validateStrongPassword('Qwerty123!'), null);
    assert.notEqual(validateStrongPassword('OwnerName99!', 'ownername@example.com'), null);
    assert.equal(validateStrongPassword('V9!kP2#mQx7$Rt4L', 'founder@example.com'), null);
  });

  await check('7. Billing button helper labels Upgrade, Downgrade, Current Plan, Cycle & Single Platform channel accurately', () => {
    const proCurr = getSettingsPlanActionMeta({
      activePlanId: 'pro',
      activeCycle: 'monthly',
      targetTierId: 'pro',
      targetCycle: 'monthly',
      targetSinglePlatform: 'web_chat',
      hasActiveCreemSub: true,
    });
    assert.equal(proCurr.isCurrent, true);
    assert.equal(proCurr.label, 'Current Plan ($99/mo)');

    const proAnnual = getSettingsPlanActionMeta({
      activePlanId: 'pro',
      activeCycle: 'monthly',
      targetTierId: 'pro',
      targetCycle: 'annual',
      targetSinglePlatform: 'web_chat',
      hasActiveCreemSub: true,
    });
    assert.equal(proAnnual.isCurrent, false);
    assert.equal(proAnnual.label, 'Switch to Annual ($990/yr)');

    const proToStarter = getSettingsPlanActionMeta({
      activePlanId: 'pro',
      activeCycle: 'monthly',
      targetTierId: 'starter',
      targetCycle: 'monthly',
      targetSinglePlatform: 'web_chat',
      hasActiveCreemSub: false,
    });
    assert.equal(proToStarter.action, 'downgrade');
    assert.equal(proToStarter.label, 'Downgrade to Starter ($29/mo)');

    const trialToGrowth = getSettingsPlanActionMeta({
      activePlanId: 'trial',
      activeCycle: 'monthly',
      targetTierId: 'growth',
      targetCycle: 'monthly',
      targetSinglePlatform: 'web_chat',
      hasActiveCreemSub: false,
    });
    assert.equal(trialToGrowth.action, 'upgrade');
    assert.equal(trialToGrowth.label, 'Upgrade to Growth ($59/mo)');

    const singleChannelSwitch = getSettingsPlanActionMeta({
      activePlanId: 'single_platform',
      activeCycle: 'monthly',
      activeSelectedPlatform: 'web_chat',
      targetTierId: 'single_platform',
      targetCycle: 'monthly',
      targetSinglePlatform: 'email',
      hasActiveCreemSub: true,
    });
    assert.equal(singleChannelSwitch.isCurrent, false);
    assert.equal(singleChannelSwitch.label, 'Switch to Single Platform · Email ($19/mo)');
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
