import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import {
  authenticateSalesRequest,
  buildProfileTemplate,
  checkDailyActionQuota,
  checkTechnicalBurstRateLimit,
  clearSalesCapabilityInMemory,
  guardRestrictedSalesAccess,
  incrementInMemoryActionCount,
  loadWorkspaceSalesPolicy,
  redactAuditDetails,
  setInMemorySalesProfile,
  setInMemoryWorkspacePolicy,
  type ResolvedSalesActor,
} from '../src/lib/sales/capabilityProfile';
import type { AuthenticatedStaffSession } from '../src/lib/auth/serverAuth';
import {
  clearFounding100InMemory,
  computeFounding100Pricing,
  createFounderOfferApproval,
  getCampaignState,
  issueFounding100OfferHold,
  previewFounding100Offer,
  processFounding100Webhook,
  reconcilePendingFounding100Offers,
  remainingSlots,
  revokeFounding100Offer,
  seedInMemoryCampaign,
} from '../src/lib/sales/founding100Engine';
import {
  Founding100CreemAdapter,
  resolveStagingTestMode,
  validateSuccessUrl,
} from '../src/lib/sales/founding100CreemAdapter';
import {
  applyReviewBatch,
  clearSalesServiceInMemory,
  createReviewBatch,
  createSalesFollowUp,
  createSalesLeadDirect,
  decodeSalesCursor,
  encodeSalesCursor,
  exportSalesSnapshot,
  extractCorporateDomain,
  getSalesReportSummary,
  listSalesLeads,
  patchSalesFollowUp,
  patchSalesLeadDirect,
  runDurableSalesIdempotency,
  seedInMemorySalesWorkspace,
  setInMemoryLeadConversionEvidence,
} from '../src/lib/sales/salesApiService';
import {
  exchangeOAuthAuthorizationCode,
  expectedMcpResourceUri,
  issueSignedAuthorizationCode,
  registerSalesOAuthClient,
} from '../src/lib/sales/oauthServer';
import { executeMcpToolCall } from '../src/lib/sales/mcpAdapter';
import { STAGING_SYNTHETIC_LEADS } from '../src/lib/sales/stagingFixtures';

const ORG_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FOUNDER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const STAR_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ORDINARY_MEMBER_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function makeActor(overrides: Partial<ResolvedSalesActor> & { userId: string }): ResolvedSalesActor {
  const defaultPolicy = {
    organizationId: ORG_ID,
    environment: 'staging' as const,
    allowExternalActions: false,
    founding100Live: false,
    checkoutLive: false,
    emergencyKillSwitch: false,
    autonomousRoutineCrm: false,
    maxDiscountBps: 2000,
    defaultDailyActionLimit: 100,
  };
  return {
    organizationId: ORG_ID,
    userId: overrides.userId,
    userEmail: 'test@starxflow.test',
    staffRole: overrides.staffRole || 'owner',
    actorProfile: overrides.actorProfile || 'founder_approver',
    authMethod: overrides.authMethod || 'session',
    policy: overrides.policy || defaultPolicy,
    restrictedProfile: overrides.restrictedProfile ?? null,
    scopes:
      overrides.scopes ||
      new Set([
        'sales.read',
        'crm.read',
        'crm.apply',
        'tasks.read',
        'offers.read',
        'offers.preview',
        'offers.approve',
        'offers.issue',
        'offers.revoke',
        'sales.report.read',
      ]),
    capabilities: overrides.capabilities || {
      crm_read: true,
      proposals: true,
      apply_changes: true,
      routine_crm: true,
      destructive_crm: true,
      outbound_messaging: false,
      sequence_execution: false,
      calendar_writes: false,
      offer_preview: true,
      offer_approval: true,
      offer_issuance: true,
      offer_revoke: true,
      billing_checkout: true,
      team_invites: false,
      report_read: true,
    },
    requestId: 'req_test_suite',
  };
}

function makeStaffSession(userId: string, role: 'owner' | 'admin' | 'agent'): AuthenticatedStaffSession {
  return {
    user: { id: userId, email: `${role}@starxflow.test`, emailConfirmed: true },
    organizationId: ORG_ID,
    role,
    memberships: [{ organization_id: ORG_ID, role }],
  };
}

function signWebhookPayload(body: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

async function runTests() {
  console.log('1. Testing Founding 100 pricing math, exact 7.5% bps, caps & exclusions...');
  clearFounding100InMemory();
  clearSalesCapabilityInMemory();
  clearSalesServiceInMemory();
  seedInMemoryCampaign({ environment: 'staging', state: 'active' });

  const growthAnnual = computeFounding100Pricing({ tier: 'growth', interval: 'annual' });
  assert.equal(growthAnnual.discountBps, 750);
  assert.equal(growthAnnual.discountPercent, 7.5);
  assert.equal(growthAnnual.baseCents, 59000);
  assert.equal(growthAnnual.discountCents, 4425);
  assert.equal(growthAnnual.netCents, 54575);

  const starterMonthly = computeFounding100Pricing({ tier: 'starter', interval: 'monthly', requestedMonthlyBps: 1000 });
  assert.equal(starterMonthly.discountCents, 290);
  assert.equal(starterMonthly.netCents, 2610);

  assert.throws(
    () => computeFounding100Pricing({ tier: 'starter', interval: 'monthly', requestedMonthlyBps: 1500 }),
    /exceeds cap/i
  );
  assert.throws(
    () => computeFounding100Pricing({ tier: 'growth', interval: 'annual', requestedMonthlyBps: 500 }),
    /cannot be overridden/i
  );

  // Creem test-mode adapter decimal & safety verification
  assert.equal(resolveStagingTestMode().useLiveCreemTestApi, false);
  const simDiscount = await Founding100CreemAdapter.createOfferDiscount({
    offerId: '99999999-9999-4999-8999-999999999999',
    environment: 'staging',
    planId: 'growth',
    billingCycle: 'annual',
    discountBps: 750,
    expiresAtIso: new Date(Date.now() + 86400_000).toISOString(),
  });
  assert.equal(simDiscount.percentage, 7.5);
  assert.equal(simDiscount.duration, 'once');
  await assert.rejects(
    () =>
      Founding100CreemAdapter.createOfferDiscount({
        offerId: '99999999-9999-4999-8999-999999999998',
        environment: 'production',
        planId: 'growth',
        billingCycle: 'annual',
        discountBps: 750,
        expiresAtIso: new Date(Date.now() + 86400_000).toISOString(),
      }),
    /blocked/i
  );
  assert.throws(
    () => validateSuccessUrl('https://evil-phish.example/ok'),
    /not in the allowlist/i
  );

  console.log('2. Testing restricted sales_proposer capability profile & preserved ordinary staff permissions...');
  const starProfile = buildProfileTemplate({
    organizationId: ORG_ID,
    userId: STAR_ID,
    profileRole: 'sales_proposer',
  });
  setInMemorySalesProfile(starProfile);

  const starReq = new NextRequest('https://staging.starx.test/api/crm/leads', { method: 'POST' });
  const ordinarySession = makeStaffSession(ORDINARY_MEMBER_ID, 'agent');
  const starSession = makeStaffSession(STAR_ID, 'agent');

  // Ordinary workspace member without sales_agent_profiles restriction MUST keep existing access
  assert.equal(await guardRestrictedSalesAccess(starReq, ordinarySession, 'routine_crm'), null);
  assert.equal(await guardRestrictedSalesAccess(starReq, ordinarySession, 'outbound_messaging'), null);
  assert.equal(await guardRestrictedSalesAccess(starReq, ordinarySession, 'calendar_writes'), null);

  // Restricted Star sales_proposer MUST be blocked on all restricted capabilities
  for (const deniedCap of [
    'routine_crm',
    'outbound_messaging',
    'sequence_execution',
    'calendar_writes',
    'apply_changes',
    'offer_approval',
    'offer_issuance',
    'billing_checkout',
    'team_invites',
  ] as const) {
    const blocked = await guardRestrictedSalesAccess(starReq, starSession, deniedCap);
    assert.ok(blocked, `Expected 403 block for ${deniedCap}`);
    assert.equal(blocked.status, 403);
  }
  // Allowed for Star sales_proposer:
  assert.equal(await guardRestrictedSalesAccess(starReq, starSession, 'crm_read'), null);
  assert.equal(await guardRestrictedSalesAccess(starReq, starSession, 'proposals'), null);
  assert.equal(await guardRestrictedSalesAccess(starReq, starSession, 'offer_preview'), null);

  console.log('3. Testing Sales API Review Queue, suppression blocking, optimistic concurrency, conversion guard & idempotency...');
  seedInMemorySalesWorkspace(ORG_ID, FOUNDER_ID);
  const founderActor = makeActor({ userId: FOUNDER_ID, staffRole: 'owner', actorProfile: 'founder_approver' });
  const starActor = makeActor({
    userId: STAR_ID,
    staffRole: 'agent',
    actorProfile: 'sales_proposer',
    restrictedProfile: starProfile,
    scopes: new Set(['sales.read', 'crm.read', 'tasks.read', 'offers.read', 'offers.preview', 'sales.report.read']),
    capabilities: {
      crm_read: true,
      proposals: true,
      apply_changes: false,
      routine_crm: false,
      destructive_crm: false,
      outbound_messaging: false,
      sequence_execution: false,
      calendar_writes: false,
      offer_preview: true,
      offer_approval: false,
      offer_issuance: false,
      offer_revoke: false,
      billing_checkout: false,
      team_invites: false,
      report_read: true,
    },
  });

  // Conservative dedupe ignores free emails
  assert.equal(extractCorporateDomain('patel.physio.demo@gmail.com'), null);
  assert.equal(extractCorporateDomain('https://apexdental.example/book'), 'apexdental.example');

  // Signed cursor integrity
  const validCursor = encodeSalesCursor(25);
  assert.equal(decodeSalesCursor(validCursor), 25);
  await assert.rejects(async () => decodeSalesCursor(`${validCursor}tamper`), /signature|malformed|decoded/i);

  const leadsRes = await listSalesLeads(starActor, { limit: 25 });
  assert.equal(leadsRes.items.length, STAGING_SYNTHETIC_LEADS.length);

  // Direct follow-up on suppressed lead rejected 409 LEAD_SUPPRESSED
  const suppressedLead = STAGING_SYNTHETIC_LEADS[2];
  await assert.rejects(
    () =>
      createSalesFollowUp(founderActor, {
        lead_id: suppressedLead.id,
        due_at: '2026-12-20T12:00:00Z',
        summary: 'Should block',
      }),
    /suppressed/i
  );

  // Stale version & conversion evidence checks
  const contactableLead = STAGING_SYNTHETIC_LEADS[0];
  await assert.rejects(
    () => patchSalesLeadDirect(founderActor, contactableLead.id, { stage: 'qualified', version: 99 }, '99'),
    /Expected lead version 99/
  );
  await assert.rejects(
    () => patchSalesLeadDirect(founderActor, contactableLead.id, { stage: 'converted', version: 1 }, '1'),
    /without verified checkout/i
  );

  // Snapshot + Review Queue proposal batch (zero direct mutation before Apply)
  const snapshot = await exportSalesSnapshot(starActor);
  assert.equal(snapshot.schema, 'sales-snapshot.v1');

  const batchPayload = {
    schema: 'sales-proposals.v1',
    snapshot_id: snapshot.snapshot_id,
    source_mode: 'api',
    proposals: [
      {
        client_ref: crypto.randomUUID(),
        action: 'propose_note',
        input: {
          lead_id: contactableLead.id,
          kind: 'demo_outcome',
          summary: 'Qualified 4-chair clinic, interested in Founding 100 Growth Annual',
          evidence_ref: 'call-rec-101',
        },
      },
      {
        client_ref: crypto.randomUUID(),
        action: 'propose_follow_up',
        input: {
          lead_id: suppressedLead.id,
          due_at: '2026-12-20T15:00:00Z',
          summary: 'Attempt follow-up on suppressed lead',
        },
      },
      {
        client_ref: crypto.randomUUID(),
        action: 'offer_preview',
        input: {
          business_id: contactableLead.business_id,
          lead_id: contactableLead.id,
          tier: 'growth',
          interval: 'annual',
        },
      },
    ],
  };

  // Oversize payload (> 1 MiB) rejected
  await assert.rejects(
    () => createReviewBatch(starActor, batchPayload, 1024 * 1024 + 5),
    /exceeds 1 MiB/
  );

  const batch = await createReviewBatch(starActor, batchPayload, 1024);
  assert.equal(batch.items.length, 3);
  assert.equal(batch.items[0].status, 'pending_review');
  assert.equal(batch.items[1].status, 'conflict');
  assert.ok(batch.items[1].conflict_reasons.includes('LEAD_SUPPRESSED'));
  assert.equal((batch.items[2].diff_summary as Record<string, unknown>).net_amount_cents, 54575);

  const applyOut = await applyReviewBatch(founderActor, batch.batch_id, {
    expected_batch_version: batch.version,
    proposal_ids: batch.items.map((i) => i.proposal_id),
  });
  assert.equal(applyOut.applied_ids.length, 2); // note + preview marked reviewed; suppressed follow-up stayed conflict
  assert.equal(applyOut.conflict_ids.length, 1);

  // Authoritative conversion evidence allows converted stage transition
  setInMemoryLeadConversionEvidence(contactableLead.id, true);
  const convertedLead = await patchSalesLeadDirect(founderActor, contactableLead.id, {
    stage: 'converted',
    version: contactableLead.version,
  });
  assert.equal(convertedLead.stage, 'converted');

  // Durable idempotency replay & conflict check
  let counter = 0;
  const r1 = await runDurableSalesIdempotency({
    organizationId: ORG_ID,
    actorUserId: FOUNDER_ID,
    operation: 'test.op',
    idempotencyKey: 'idem-abc-1',
    payload: { a: 1 },
    execute: async () => ({ statusCode: 201, body: { n: ++counter } }),
  });
  const r2 = await runDurableSalesIdempotency({
    organizationId: ORG_ID,
    actorUserId: FOUNDER_ID,
    operation: 'test.op',
    idempotencyKey: 'idem-abc-1',
    payload: { a: 1 },
    execute: async () => ({ statusCode: 201, body: { n: ++counter } }),
  });
  assert.equal(r1.body.n, 1);
  assert.equal(r2.replayed, true);
  assert.equal(r2.body.n, 1);
  await assert.rejects(
    () =>
      runDurableSalesIdempotency({
        organizationId: ORG_ID,
        actorUserId: FOUNDER_ID,
        operation: 'test.op',
        idempotencyKey: 'idem-abc-1',
        payload: { a: 2 },
        execute: async () => ({ statusCode: 201, body: { n: 99 } }),
      }),
    /different request payload/i
  );

  // Report bounded to 90 days
  await assert.rejects(
    () => getSalesReportSummary(starActor, { from: '2026-01-01T00:00:00Z', to: '2026-06-01T00:00:00Z' }),
    /cannot exceed 90 days/i
  );

  // Audit secret redaction
  const redacted = redactAuditDetails({ token: 'secret', checkout_url: 'https://creem', okField: 'visible' });
  assert.equal(redacted.token, '[REDACTED]');
  assert.equal(redacted.checkout_url, '[REDACTED]');
  assert.equal(redacted.okField, 'visible');

  console.log('4. Testing Founding 100 105-way concurrency slot cap, webhooks, mismatches, revoke & kill switch...');
  // Non-binding preview vs add-on/stacking blockers
  const badPreview = await previewFounding100Offer({
    actor: starActor,
    businessId: contactableLead.business_id!,
    leadId: contactableLead.id,
    tier: 'growth',
    interval: 'annual',
    addonIds: ['addon_voice'],
    couponCode: 'EXTRA50',
  });
  assert.equal(badPreview.eligible, false);
  assert.ok(badPreview.blockers.some((b) => b.includes('ADDONS_NOT_ELIGIBLE')));
  assert.ok(badPreview.blockers.some((b) => b.includes('STACKING_PROHIBITED')));

  // Concurrency test across 105 distinct businesses
  const approvals = await Promise.all(
    Array.from({ length: 105 }, () =>
      createFounderOfferApproval({
        actor: founderActor,
        businessId: crypto.randomUUID(),
        leadId: contactableLead.id,
        tier: 'growth',
        interval: 'annual',
      })
    )
  );
  const issueResults = await Promise.allSettled(
    approvals.map((apr) =>
      issueFounding100OfferHold({
        actor: founderActor,
        approvalId: apr.id,
        termsHash: apr.termsHash,
      })
    )
  );
  const succeededOffers = issueResults
    .filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof issueFounding100OfferHold>>> => r.status === 'fulfilled')
    .map((r) => r.value);
  const rejectedOffers = issueResults.filter((r) => r.status === 'rejected');
  assert.equal(succeededOffers.length, 100);
  assert.equal(rejectedOffers.length, 5);

  const fullCampaign = await getCampaignState('staging');
  assert.equal(remainingSlots(fullCampaign), 0);

  // Webhook signature + redemption + duplicate idempotency
  const secret = 'whsec_test_staging_123';
  const targetOffer = succeededOffers[0];
  const paidPayload = JSON.stringify({
    id: 'evt_f100_paid_1',
    eventType: 'checkout.completed',
    created_at: Date.now(),
    object: {
      id: 'chk_sim_1',
      order: { id: 'ord_sim_1', amount: 54575, currency: 'USD' },
      metadata: {
        offer_id: targetOffer.id,
        organization_id: ORG_ID,
        business_id: targetOffer.businessId,
        environment: 'staging',
        policy_version: 'f100-policy-v1',
      },
    },
  });

  const badSigRes = await processFounding100Webhook({
    rawBody: paidPayload,
    signatureHeader: 'invalid_sig',
    webhookSecret: secret,
    expectedEnvironment: 'staging',
  });
  assert.equal(badSigRes.status, 403);

  const okSig = signWebhookPayload(paidPayload, secret);
  const redeemRes = await processFounding100Webhook({
    rawBody: paidPayload,
    signatureHeader: okSig,
    webhookSecret: secret,
    expectedEnvironment: 'staging',
  });
  assert.equal(redeemRes.status, 200);
  assert.equal(redeemRes.body.status, 'redeemed');

  // Duplicate webhook replay is idempotent and does not double-count
  const dupRes = await processFounding100Webhook({
    rawBody: paidPayload,
    signatureHeader: okSig,
    webhookSecret: secret,
    expectedEnvironment: 'staging',
  });
  assert.equal(dupRes.body.duplicate, true);
  assert.equal((await getCampaignState('staging')).committedCount, 1);

  // Revoking a redeemed offer MUST fail; revoking an unredeemed offer frees 1 slot
  await assert.rejects(
    () => revokeFounding100Offer({ actor: founderActor, offerId: targetOffer.id, reason: 'Cancel' }),
    /cannot be revoked/i
  );
  const secondOffer = succeededOffers[1];
  const revOut = await revokeFounding100Offer({ actor: founderActor, offerId: secondOffer.id, reason: 'Lead declined' });
  assert.equal(revOut.state, 'revoked');
  assert.equal(remainingSlots(await getCampaignState('staging')), 1);

  // Paid amount mismatch quarantine test
  const thirdOffer = succeededOffers[2];
  const mismatchPayload = JSON.stringify({
    id: 'evt_f100_mismatch_1',
    eventType: 'checkout.completed',
    created_at: Date.now(),
    object: {
      id: 'chk_sim_3',
      order: { id: 'ord_sim_3', amount: 100, currency: 'USD' },
      metadata: {
        offer_id: thirdOffer.id,
        organization_id: ORG_ID,
        business_id: thirdOffer.businessId,
        environment: 'staging',
      },
    },
  });
  const mismatchRes = await processFounding100Webhook({
    rawBody: mismatchPayload,
    signatureHeader: signWebhookPayload(mismatchPayload, secret),
    webhookSecret: secret,
    expectedEnvironment: 'staging',
  });
  assert.equal(mismatchRes.body.status, 'reconciliation_required');

  // Expired hold reconciliation test
  thirdOffer.expiresAt = new Date(Date.now() - 10_000).toISOString();
  await reconcilePendingFounding100Offers(ORG_ID, 'staging');
  assert.equal(thirdOffer.state, 'expired');

  // Emergency kill switch test
  const pol = await loadWorkspaceSalesPolicy(ORG_ID);
  setInMemoryWorkspacePolicy({ ...pol, emergencyKillSwitch: true });
  await assert.rejects(
    () =>
      createFounderOfferApproval({
        actor: { ...founderActor, policy: { ...pol, emergencyKillSwitch: true } },
        businessId: crypto.randomUUID(),
        leadId: contactableLead.id,
        tier: 'growth',
        interval: 'annual',
      }),
    /kill switch/i
  );
  setInMemoryWorkspacePolicy({ ...pol, emergencyKillSwitch: false });

  console.log('5. Testing Scoped OAuth PKCE S256 & MCP adapter tool execution and audience rejection...');
  const origin = 'https://staging.starx.test';
  const mcpResource = expectedMcpResourceUri(origin);
  await assert.rejects(
    () =>
      registerSalesOAuthClient(origin, {
        client_name: 'Bad Client',
        redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
        grant_types: ['password'],
      }),
    /prohibited/i
  );

  const client = await registerSalesOAuthClient(origin, {
    client_name: 'Star ChatGPT Connector',
    redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'],
    resource_uri: mcpResource,
    scope: 'sales.read crm.read offers.preview',
  });
  const codeVerifier = 'v'.repeat(48);
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  const authCode = issueSignedAuthorizationCode({
    clientId: client.clientId,
    redirectUri: client.redirectUris[0],
    organizationId: ORG_ID,
    userId: STAR_ID,
    resourceUri: mcpResource,
    scopes: ['sales.read', 'crm.read', 'offers.preview'],
    codeChallenge,
    codeChallengeMethod: 'S256',
  });

  await assert.rejects(
    () =>
      exchangeOAuthAuthorizationCode(origin, {
        grant_type: 'authorization_code',
        code: authCode,
        client_id: client.clientId,
        redirect_uri: client.redirectUris[0],
        code_verifier: 'wrong'.repeat(12),
      }),
    /S256 check/i
  );

  const tokenOut = await exchangeOAuthAuthorizationCode(origin, {
    grant_type: 'authorization_code',
    code: authCode,
    client_id: client.clientId,
    redirect_uri: client.redirectUris[0],
    code_verifier: codeVerifier,
    resource: mcpResource,
  });
  assert.ok(tokenOut.access_token.startsWith('sxf_mcp_'));

  // Authenticate MCP request with correct audience vs wrong audience
  const goodReq = new NextRequest(`${origin}/api/mcp`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenOut.access_token}` },
  });
  const okAuth = await authenticateSalesRequest(goodReq, { expectedResourceUri: mcpResource });
  assert.equal(okAuth.ok, true);

  const wrongAudienceAuth = await authenticateSalesRequest(goodReq, { expectedResourceUri: 'https://other.service/api/mcp' });
  assert.equal(wrongAudienceAuth.ok, false);
  if (!wrongAudienceAuth.ok) assert.equal(wrongAudienceAuth.status, 403);

  if (okAuth.ok) {
    const mcpList = (await executeMcpToolCall(okAuth.actor, 'crm.leads.list', { limit: 10 })) as { items: unknown[] };
    assert.ok(mcpList.items.length >= 4);
    const mcpPreview = (await executeMcpToolCall(okAuth.actor, 'founding100.offer.preview', {
      business_id: contactableLead.business_id,
      lead_id: contactableLead.id,
      tier: 'growth',
      interval: 'annual',
    })) as { net_cents: number };
    assert.equal(mcpPreview.net_cents, 54575);
  }

  console.log('6. Testing Autonomous Routine CRM, Explicit Unlimited Daily Quota, Technical Burst Limit & 2000 bps Pro Preview...');
  const autoPol = await loadWorkspaceSalesPolicy(ORG_ID);
  setInMemoryWorkspacePolicy({
    ...autoPol,
    environment: 'production',
    autonomousRoutineCrm: true,
    allowExternalActions: false,
    founding100Live: false,
    checkoutLive: false,
    maxDiscountBps: 2000,
    internalSalesOpsEnabled: true,
  });
  const unlimitedStarProfile = {
    ...buildProfileTemplate({
      organizationId: ORG_ID,
      userId: STAR_ID,
      profileRole: 'sales_proposer',
      maxDiscountBps: 2000,
      dailyActionLimit: null,
      dailyActionMode: 'unlimited',
    }),
    allowRoutineCrm: true,
  };
  setInMemorySalesProfile(unlimitedStarProfile);

  // Autonomous routine_crm is permitted while destructive_crm & external/live capabilities stay 403!
  assert.equal(await guardRestrictedSalesAccess(starReq, starSession, 'routine_crm'), null);
  for (const lockedCap of [
    'destructive_crm',
    'apply_changes',
    'outbound_messaging',
    'sequence_execution',
    'calendar_writes',
    'offer_approval',
    'offer_issuance',
    'billing_checkout',
    'team_invites',
  ] as const) {
    const blocked = await guardRestrictedSalesAccess(starReq, starSession, lockedCap);
    assert.ok(blocked, `Expected 403 block for ${lockedCap} under autonomous routine CRM`);
    assert.equal(blocked.status, 403);
  }

  const autoStarActor = makeActor({
    userId: STAR_ID,
    staffRole: 'agent',
    actorProfile: 'sales_proposer',
    policy: { ...autoPol, environment: 'production', autonomousRoutineCrm: true, founding100Live: false, checkoutLive: false },
    restrictedProfile: unlimitedStarProfile,
    scopes: new Set(['sales.read', 'crm.read', 'crm.apply', 'tasks.read', 'offers.read', 'offers.preview', 'sales.report.read']),
    capabilities: {
      crm_read: true,
      proposals: true,
      apply_changes: false,
      routine_crm: true,
      destructive_crm: false,
      outbound_messaging: false,
      sequence_execution: false,
      calendar_writes: false,
      offer_preview: true,
      offer_approval: false,
      offer_issuance: false,
      offer_revoke: false,
      billing_checkout: false,
      team_invites: false,
      report_read: true,
    },
  });

  // Explicit unlimited daily actions (> 200 simulated actions still allowed, limit === null)
  for (let i = 0; i < 200; i++) incrementInMemoryActionCount(ORG_ID, STAR_ID);
  const quotaCheck = await checkDailyActionQuota(autoStarActor);
  assert.equal(quotaCheck.unlimited, true);
  assert.equal(quotaCheck.limit, null);
  assert.equal(quotaCheck.allowed, true);

  // Technical per-minute burst limit still protects against runaway loops (> 120 req/min blocked)
  let burstBlocked = false;
  for (let i = 0; i < 125; i++) {
    const b = checkTechnicalBurstRateLimit(autoStarActor, 120);
    if (!b.allowed) burstBlocked = true;
  }
  assert.equal(burstBlocked, true);

  // Direct create, duplicate prevention, direct edit, and follow-up completion
  const createdLead = await createSalesLeadDirect(autoStarActor, {
    display_name: 'Dr. Nina Shah',
    company_name: 'Harbor Dental Care',
    company_domain: 'harbordental.example',
    email: 'nina@harbordental.example',
    stage: 'qualified',
    qualification_score: 88,
    source_ref: 'autonomous-research:2026-12-07',
  });
  assert.equal(createdLead.stage, 'qualified');
  await assert.rejects(
    () =>
      createSalesLeadDirect(autoStarActor, {
        display_name: 'Dr. Nina Shah Duplicate',
        email: 'nina@harbordental.example',
        source_ref: 'dup-check',
      }),
    /already exists/i
  );
  const fuCreated = await createSalesFollowUp(autoStarActor, {
    lead_id: createdLead.lead_id,
    due_at: '2026-12-18T12:00:00Z',
    summary: 'Prepare Pro annual ROI deck',
    priority: 'high',
  });
  const fuDone = await patchSalesFollowUp(autoStarActor, fuCreated.task_id, { status: 'completed' });
  assert.equal(fuDone.status, 'completed');

  // Pro monthly preview reaches 2000 bps (20%), Starter capped at 1000 bps
  const proPreview = await previewFounding100Offer({
    actor: autoStarActor,
    businessId: contactableLead.business_id!,
    leadId: contactableLead.id,
    tier: 'pro',
    interval: 'monthly',
    monthlyDiscountBps: 2000,
  });
  assert.equal(proPreview.discount_bps, 2000);
  assert.equal(proPreview.discount_percent, 20);
  await assert.rejects(
    () =>
      previewFounding100Offer({
        actor: autoStarActor,
        businessId: contactableLead.business_id!,
        leadId: contactableLead.id,
        tier: 'starter',
        interval: 'monthly',
        monthlyDiscountBps: 1500,
      }),
    /exceeds cap/i
  );

  console.log('ALL SALES OPS & FOUNDING 100 VERIFICATION CHECKS PASSED!');
}

runTests().catch((err) => {
  console.error('SALES OPS TEST SUITE FAILED:', err);
  process.exit(1);
});
