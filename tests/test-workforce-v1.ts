/**
 * StarX Agentic Workforce V1 — Comprehensive Unit, Security & Integration Suite
 * Covers D-01..D-05, F-02..F-11, SSRF/DNS-rebind/redirects, privilege intersection,
 * delegation cycles, NL builder preview-first, template integrity, evaluator QA, and catalog honesty.
 */

import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import {
  encryptCustomerCredentialV2,
  decryptCustomerCredential,
  isSupportedEncryptedEnvelope,
  scrubCredentialValues,
} from '../src/lib/workforce/credentialBroker';
import {
  isBlockedIpAddress,
  validateAndResolveEgressUrl,
  safeEgressFetch,
} from '../src/lib/workforce/egressGuard';
import { generatePkcePair, OAuthStateManager } from '../src/lib/security/oauthState';
import { GoogleCalendarAdapter } from '../src/lib/integrations/calendar/googleCalendarAdapter';
import { OutlookCalendarAdapter } from '../src/lib/integrations/calendar/outlookCalendarAdapter';
import { listTier2RootSecrets } from '../src/lib/command/vault';
import { mapPermissionsToAllowedTools } from '../src/lib/ai/agentFleetService';
import {
  evaluateWorkforcePermissionIntersection,
  verifyDelegationNonEscalation,
} from '../src/lib/workforce/permissions';
import {
  buildAgentPreviewFromNaturalLanguage,
  buildWorkflowPreviewFromNaturalLanguage,
} from '../src/lib/workforce/builder';
import {
  validateDelegationChain,
  validateSupervisorTaskGraph,
} from '../src/lib/workforce/supervisor';
import {
  CUSTOMER_SPECIALIST_TEMPLATES,
  FOUNDER_INTERNAL_TEMPLATES,
  INDUSTRY_TEAM_TEMPLATES,
  CROSS_APP_WORKFLOW_TEMPLATES,
} from '../src/lib/workforce/templates';
import { listAllAutopilotCapabilities } from '../src/lib/autopilot/capabilityRegistry';
import {
  PROVIDER_ADAPTER_CATALOG,
  resolveProviderReadinessState,
} from '../src/lib/workforce/adapters/catalog';
import { runDeterministicExecutionEvaluation } from '../src/lib/workforce/evaluator';
import { stripSecretsFromText } from '../src/lib/autopilot/contextAndMemory';

let passed = 0;
async function check(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

async function main() {
  console.log('=== StarX Agentic Workforce V1 — Security, Policy & Functional Suite ===');

  // ── 1. D-02 / F-02 Credential Broker ──────────────────────────────────────
  await check('D-02/F-02: enc:v2 round-trip + AAD isolation + zero plaintext fallback', () => {
    const aadA = { domainScope: 'workspace' as const, organizationId: 'org-a', connectionId: 'conn-1', purpose: 'external_connection' as const };
    const aadB = { domainScope: 'workspace' as const, organizationId: 'org-b', connectionId: 'conn-1', purpose: 'external_connection' as const };
    const aadPurpose = { domainScope: 'workspace' as const, organizationId: 'org-a', connectionId: 'conn-1', purpose: 'mcp_auth' as const };
    const secretVal = 'tok_synthetic_example_998877';
    const enc = encryptCustomerCredentialV2({ bearerToken: secretVal }, aadA);
    assert.ok(enc.ciphertext.startsWith('enc:v2:'));
    assert.equal(isSupportedEncryptedEnvelope(enc.ciphertext), true);

    const dec = decryptCustomerCredential<{ bearerToken: string }>(enc.ciphertext, aadA);
    assert.equal(dec.bearerToken, secretVal);

    // Cross-tenant AAD mismatch MUST throw
    assert.throws(() => decryptCustomerCredential(enc.ciphertext, aadB));
    // Purpose AAD mismatch MUST throw
    assert.throws(() => decryptCustomerCredential(enc.ciphertext, aadPurpose));
    // Plaintext string MUST be rejected (never silently parsed!)
    assert.throws(() => decryptCustomerCredential('{"bearerToken":"plain"}', aadA), /PLAINTEXT/);
    // Tampered ciphertext tag MUST throw
    const tampered = enc.ciphertext.slice(0, -2) + (enc.ciphertext.endsWith('aa') ? 'bb' : 'aa');
    assert.throws(() => decryptCustomerCredential(tampered, aadA));
    // Secret scrubbing removes raw values
    assert.equal(scrubCredentialValues(`err=${secretVal}`, [secretVal]), 'err=[REDACTED_CREDENTIAL]');
  });

  await check('F-03: envelope detector recognizes v1 and v2, rejects plaintext', () => {
    assert.equal(isSupportedEncryptedEnvelope('enc:v1:aa:bb:cc'), true);
    assert.equal(isSupportedEncryptedEnvelope('enc:v2:aa:bb:cc'), true);
    assert.equal(isSupportedEncryptedEnvelope('plaintext-token'), false);
    assert.equal(isSupportedEncryptedEnvelope(null), false);
  });

  // ── 2. F-08 OAuth 2.1 PKCE + State Binding + Replay Rejection ─────────────
  await check('F-08: PKCE S256 verifier/challenge + OAuthStateManager session binding & replay block', async () => {
    const pkce = generatePkcePair();
    assert.equal(pkce.codeChallengeMethod, 'S256');
    assert.ok(pkce.codeVerifier.length >= 43);
    assert.ok(pkce.codeChallenge.length >= 43);
    assert.notEqual(pkce.codeVerifier, pkce.codeChallenge);

    const encVerifier = encryptCustomerCredentialV2(
      { codeVerifier: pkce.codeVerifier },
      { domainScope: 'workspace', organizationId: 'org-a', connectionId: 'slack', purpose: 'oauth_pkce' }
    ).ciphertext;
    OAuthStateManager.clearInMemory();
    const issued = await OAuthStateManager.generateStateWithBinding({
      organizationId: 'org-a',
      userId: 'user-a',
      provider: 'slack',
      redirectUri: 'https://starx-flow.runs-on.dev/api/workforce/connections/oauth/callback',
      codeChallenge: pkce.codeChallenge,
      codeChallengeMethod: 'S256',
      encryptedCodeVerifier: encVerifier,
      requestedScopes: ['channels:read'],
    });
    assert.equal(issued.codeChallenge, pkce.codeChallenge);
    assert.equal(issued.codeChallengeMethod, 'S256');
    // Missing session binding cookie rejected
    await assert.rejects(
      () => OAuthStateManager.verifyAndConsumeState({ stateParam: issued.state, expectedProvider: 'slack', expectedOrgId: 'org-a', expectedUserId: 'user-a' }),
      /session binding/
    );
    // Cross-org rejected
    await assert.rejects(
      () => OAuthStateManager.verifyAndConsumeState({ stateParam: issued.state, expectedProvider: 'slack', expectedOrgId: 'org-b', expectedUserId: 'user-a', sessionBindingSecret: issued.sessionBindingSecret }),
      /Cross-organization/
    );
    // Legitimate consume succeeds and returns PKCE challenge metadata (never plaintext verifier!)
    const consumed = await OAuthStateManager.verifyAndConsumeState({
      stateParam: issued.state,
      expectedProvider: 'slack',
      expectedOrgId: 'org-a',
      expectedUserId: 'user-a',
      sessionBindingSecret: issued.sessionBindingSecret,
    });
    assert.equal(consumed.codeChallenge, pkce.codeChallenge);
    // Replay rejected
    await assert.rejects(
      () => OAuthStateManager.verifyAndConsumeState({
        stateParam: issued.state,
        expectedProvider: 'slack',
        expectedOrgId: 'org-a',
        expectedUserId: 'user-a',
        sessionBindingSecret: issued.sessionBindingSecret,
      }),
      /Replayed/
    );
    OAuthStateManager.clearInMemory();
  });

  await check('F-01/F-04/D-02: Command fleet uses receptionist_jobs, role budget filters agent_role_key, shared key rejected', () => {
    const fleetSrc = readFileSync('src/app/api/command/fleet/route.ts', 'utf8');
    assert.ok(fleetSrc.includes("from('receptionist_jobs')"));
    assert.ok(!fleetSrc.includes("from('ai_fleet_jobs')"));

    const budgetSrc = readFileSync('src/lib/autopilot/budgetController.ts', 'utf8');
    assert.ok(budgetSrc.includes(".eq('agent_role_key', input.agentRoleKey)"));
    assert.ok(budgetSrc.includes("ROLE_USAGE_UNAVAILABLE"));

    const prevNodeEnv = process.env.NODE_ENV;
    const prevEnc = process.env.ENCRYPTION_KEY;
    const prevVault = process.env.VAULT_ENCRYPTION_KEY;
    Object.assign(process.env, { NODE_ENV: 'production' });
    process.env.ENCRYPTION_KEY = 'same-key-must-be-rejected-for-key-separation';
    process.env.VAULT_ENCRYPTION_KEY = 'same-key-must-be-rejected-for-key-separation';
    try {
      assert.throws(
        () => encryptCustomerCredentialV2({ token: 'x' }, { domainScope: 'workspace', organizationId: 'o', connectionId: 'c', purpose: 'external_connection' }),
        /SECURITY VIOLATION.*must differ/i
      );
      delete process.env.ENCRYPTION_KEY;
      assert.throws(
        () => encryptCustomerCredentialV2({ token: 'x' }, { domainScope: 'workspace', organizationId: 'o', connectionId: 'c', purpose: 'external_connection' }),
        /Dedicated ENCRYPTION_KEY/i
      );
    } finally {
      Object.assign(process.env, { NODE_ENV: prevNodeEnv });
      if (prevEnc === undefined) delete process.env.ENCRYPTION_KEY; else process.env.ENCRYPTION_KEY = prevEnc;
      if (prevVault === undefined) delete process.env.VAULT_ENCRYPTION_KEY; else process.env.VAULT_ENCRYPTION_KEY = prevVault;
    }
  });

  // ── 3. F-09 Calendar Adapters Fail Closed ─────────────────────────────────
  await check('F-09: Google & Outlook adapters never emit simulated URLs when unset', () => {
    const prevAllow = process.env.ALLOW_OAUTH_SIMULATION;
    const prevG = process.env.GOOGLE_CALENDAR_CLIENT_ID;
    const prevG2 = process.env.GOOGLE_CLIENT_ID;
    const prevM = process.env.MICROSOFT_CLIENT_ID;
    const prevM2 = process.env.AZURE_CLIENT_ID;
    delete process.env.ALLOW_OAUTH_SIMULATION;
    delete process.env.GOOGLE_CALENDAR_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.MICROSOFT_CLIENT_ID;
    delete process.env.AZURE_CLIENT_ID;
    try {
      const gcal = new GoogleCalendarAdapter();
      const ms = new OutlookCalendarAdapter();
      assert.throws(() => gcal.getAuthUrl({ organizationId: 'o1', redirectUri: 'https://starx-flow.runs-on.dev/cb' }), /UNAVAILABLE/);
      assert.throws(() => ms.getAuthUrl({ organizationId: 'o1', redirectUri: 'https://starx-flow.runs-on.dev/cb' }), /UNAVAILABLE/);
    } finally {
      if (prevAllow !== undefined) process.env.ALLOW_OAUTH_SIMULATION = prevAllow;
      if (prevG !== undefined) process.env.GOOGLE_CALENDAR_CLIENT_ID = prevG;
      if (prevG2 !== undefined) process.env.GOOGLE_CLIENT_ID = prevG2;
      if (prevM !== undefined) process.env.MICROSOFT_CLIENT_ID = prevM;
      if (prevM2 !== undefined) process.env.AZURE_CLIENT_ID = prevM2;
    }
  });

  // ── 4. F-11 Honest PQC Secret Reporting ───────────────────────────────────
  await check('F-11: GitHub Actions PQC secrets report unknown_external_store (never fake false)', () => {
    const secrets = listTier2RootSecrets();
    const ed = secrets.find((s) => s.key === 'HYBRID_CRON_ED25519_PRIVATE_KEY_B64');
    const ml = secrets.find((s) => s.key === 'HYBRID_CRON_MLDSA65_PRIVATE_KEY_B64');
    assert.equal(ed?.configured, null);
    assert.equal(ed?.availability, 'unknown_external_store');
    assert.equal(ml?.configured, null);
    assert.equal(ml?.availability, 'unknown_external_store');
  });

  // ── 5. SSRF / DNS Rebinding / Redirect / Byte-Limit Guards ────────────────
  await check('SSRF: private IPv4/IPv6, metadata, IPv4-mapped & obfuscated hosts blocked', async () => {
    for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.0.5', '192.168.1.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1', 'fc00::1', 'fe80::1']) {
      assert.equal(isBlockedIpAddress(ip, false), true, `Expected ${ip} blocked`);
    }
    assert.equal(isBlockedIpAddress('93.184.216.34', false), false);

    for (const badUrl of [
      'http://example.com/mcp',
      'https://127.0.0.1/mcp',
      'https://169.254.169.254/latest/meta-data/',
      'https://metadata.google.internal/',
      'https://2130706433/',
      'https://0x7f000001/',
      'https://user:pass@example.com/mcp',
      'https://service.internal/api',
    ]) {
      await assert.rejects(() => validateAndResolveEgressUrl(badUrl), /EGRESS_/, `Expected ${badUrl} blocked`);
    }

    // DNS rebinding defense: fake DNS returns loopback IP for public-looking hostname
    await assert.rejects(
      () =>
        validateAndResolveEgressUrl('https://rebind.attacker.example/mcp', {
          dnsResolver: async () => [{ address: '127.0.0.1', family: 4 }],
        }),
      /DNS_REBIND/
    );
  });

  await check('SSRF: cross-origin redirect strips Authorization & blocks oversized payload', async () => {
    let seenAuthOnTarget: string | undefined = 'INIT';
    const targetSrv = http.createServer((req, res) => {
      seenAuthOnTarget = req.headers.authorization;
      if (req.url === '/big') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('A'.repeat(20000));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise<void>((r) => targetSrv.listen(0, '127.0.0.1', r));
    const targetPort = (targetSrv.address() as { port: number }).port;

    const redirectSrv = http.createServer((req, res) => {
      if (req.url === '/to-meta') {
        res.writeHead(302, { Location: 'https://169.254.169.254/latest/meta-data/' });
        res.end();
        return;
      }
      res.writeHead(302, { Location: `http://127.0.0.1:${targetPort}/ok` });
      res.end();
    });
    await new Promise<void>((r) => redirectSrv.listen(0, '127.0.0.1', r));
    const redirPort = (redirectSrv.address() as { port: number }).port;

    try {
      // Redirect to metadata IP MUST be blocked
      await assert.rejects(
        () => safeEgressFetch(`http://127.0.0.1:${redirPort}/to-meta`, { allowTestLoopback: true }),
        /EGRESS_/
      );
      // Cross-origin redirect MUST strip Authorization header
      const res = await safeEgressFetch(`http://127.0.0.1:${redirPort}/go`, {
        allowTestLoopback: true,
        headers: { Authorization: 'Bearer super_secret_token_val' },
      });
      assert.equal(res.status, 200);
      assert.equal(seenAuthOnTarget, undefined);

      // Oversized payload rejected
      await assert.rejects(
        () => safeEgressFetch(`http://127.0.0.1:${targetPort}/big`, { allowTestLoopback: true, maxResponseBytes: 2048 }),
        /RESPONSE_TOO_LARGE/
      );
    } finally {
      targetSrv.close();
      redirectSrv.close();
    }
  });

  // ── 6. F-05 / F-06 Privilege Intersection & Wildcard Prohibition ──────────
  await check('F-05/F-06: wildcard blocked on external/MCP tools, explicit deny wins, delegation never escalates', () => {
    // Wildcard actor + agent MUST still be blocked for external/MCP if not explicitly listed
    const wildcardDenied = evaluateWorkforcePermissionIntersection({
      capabilityId: 'mcp.abcd1234.delete_all',
      riskClass: 'class_c_approval',
      requiredPermissions: ['workspace.write'],
      isExternalOrMcp: true,
      connectionId: 'conn-1',
      requiredAutonomyLevel: 3,
      actorPermissions: new Set(['*']),
      agentAllowedTools: [],
      agentPermissions: ['*'],
      agentProhibitedActions: [],
      agentAutonomyLevel: 5,
      parentCeilingAutonomy: 5,
      connectionStatus: 'connected',
    });
    assert.equal(wildcardDenied.allowed, false);

    // Explicit deny beats allow at department level
    const deptDenied = evaluateWorkforcePermissionIntersection({
      capabilityId: 'business.tasks.create',
      riskClass: 'class_b_draft',
      requiredPermissions: ['tasks.write'],
      isExternalOrMcp: false,
      requiredAutonomyLevel: 3,
      actorPermissions: new Set(['tasks.write']),
      departmentDeniedCapabilities: ['business.tasks.create'],
      agentAllowedTools: ['business.tasks.create'],
      agentPermissions: ['tasks.write'],
      agentProhibitedActions: [],
      agentAutonomyLevel: 4,
      parentCeilingAutonomy: 5,
    });
    assert.equal(deptDenied.allowed, false);
    assert.equal(deptDenied.code, 'EXPLICIT_DENY');

    // Legacy mapPermissionsToAllowedTools never returns undefined unbounded wildcard
    const mapped = mapPermissionsToAllowedTools(['*']);
    assert.ok(Array.isArray(mapped) && mapped.length > 0 && mapped.includes('lookupCustomer'));

    // Delegation non-escalation
    const del = verifyDelegationNonEscalation({
      supervisorAllowedTools: ['business.crm.list_leads'],
      supervisorAutonomy: 2,
      childAllowedTools: ['business.crm.list_leads', 'business.booking.create', '*'],
      childAutonomy: 5,
    });
    assert.equal(del.ok, false);
    assert.equal(del.effectiveChildAutonomy, 2);
    assert.deepEqual(del.effectiveChildTools, ['business.crm.list_leads']);
  });

  // ── 7. Scenarios A, R, AS: NL Builders & Cycle Prevention ─────────────────
  await check('Scenario A/AS/R: NL Agent preview-first, workflow DAG & circular delegation block', () => {
    const a = buildAgentPreviewFromNaturalLanguage({
      prompt: 'Create a sales manager that reviews new leads, prepares quotations from Google Sheets, checks availability, and asks me before sending discounts.',
      domainScope: 'workspace',
    });
    assert.equal(a.ok, true);
    if (a.ok) {
      assert.equal(a.preview.autoActivated, false);
      assert.equal(a.preview.definition.autonomyLevel, 2);
      assert.ok(a.preview.definition.allowedTools.includes('business.quotations.create'));
      assert.ok(a.preview.missingConnections.some((m) => m.includes('Google Sheets')));
    }

    const wf = buildWorkflowPreviewFromNaturalLanguage({
      prompt: 'When a new lead arrives, retrieve pricing, draft quote, check calendar availability, and create follow-up task.',
      domainScope: 'workspace',
    });
    assert.equal(wf.ok, true);
    if (wf.ok) {
      assert.equal(wf.validation.valid, true);
      assert.equal(wf.autoActivated, false);
    }

    // Circular delegation A -> B -> A MUST fail
    const cyc = validateDelegationChain(
      [{ fromAgentId: 'A', toAgentId: 'B' }, { fromAgentId: 'B', toAgentId: 'A' }],
      'A',
      3
    );
    assert.equal(cyc.valid, false);
    assert.match(cyc.error || '', /Circular delegation/);

    // Supervisor escalation blocked
    const sup = validateSupervisorTaskGraph({
      domainScope: 'workspace',
      supervisorAgentId: 'S',
      supervisorAllowedTools: ['business.crm.list_leads'],
      supervisorAutonomy: 2,
      maxTasks: 10,
      maxDelegationDepth: 3,
      nodes: [
        {
          nodeKey: 'n1',
          title: 'Escalate booking',
          agentId: 'C',
          agentAllowedTools: ['business.booking.create'],
          agentAutonomy: 4,
          capabilityId: 'business.booking.create',
          input: {},
          dependsOnKeys: [],
          riskClass: 'class_c_approval',
          requiresApproval: true,
        },
      ],
    });
    assert.equal(sup.valid, false);
    assert.ok(sup.errors.some((e) => e.includes('Delegation escalation')));
  });

  // ── 8. Templates & Catalog Integrity ──────────────────────────────────────
  await check('M11/M12/D-03: 12x3 templates reference real caps & unconfigured providers honest', () => {
    assert.equal(CUSTOMER_SPECIALIST_TEMPLATES.length, 12);
    assert.equal(INDUSTRY_TEAM_TEMPLATES.length, 12);
    assert.equal(FOUNDER_INTERNAL_TEMPLATES.length, 12);
    assert.equal(CROSS_APP_WORKFLOW_TEMPLATES.length, 6);

    const realCaps = new Set(listAllAutopilotCapabilities().map((c) => c.id));
    for (const tpl of [...CUSTOMER_SPECIALIST_TEMPLATES, ...FOUNDER_INTERNAL_TEMPLATES]) {
      for (const tool of tpl.allowedTools) {
        assert.ok(realCaps.has(tool), `Template ${tpl.key} references unknown capability ${tool}`);
      }
    }
    const devops = FOUNDER_INTERNAL_TEMPLATES.find((t) => t.key === 'founder_devops');
    assert.ok(devops?.prohibitedActions.includes('production_deploy'));
    assert.ok(devops?.prohibitedActions.includes('source_code_mutation'));

    const slack = PROVIDER_ADAPTER_CATALOG.find((p) => p.providerKey === 'slack')!;
    const slackState = resolveProviderReadinessState(slack);
    assert.equal(slackState.state, 'requires_provider_app_setup');
  });

  // ── 9. M19 Deterministic Evaluator Anti-Self-Certification ────────────────
  await check('Scenario AR: evaluator fails unverified output and arithmetic mismatch', async () => {
    const fail = await runDeterministicExecutionEvaluation({
      domainScope: 'workspace',
      organizationId: 'org-1',
      actorUserId: 'u1',
      stateVerifiedByGateway: false,
      policyPassed: true,
      arithmeticExpectedCents: 1000,
      arithmeticActualCents: 999,
      outputData: {},
      requiredFields: ['quoteId'],
    });
    assert.equal(fail.passed, false);
    assert.ok(fail.findings.length >= 2);
  });

  await check('Scenario AP/N: stripSecretsFromText redacts sk_live, ghp, xoxb, AKIA & JWT tokens', () => {
    for (const sample of [
      `key=${'sk_'}${'live_'}1234567890abcdef1234567890abcdef`,
      `gh=${'ghp_'}1234567890abcdefghijklmnop`,
      `slack=${'xoxb-'}1234567890-abcdef`,
      `aws=${'AKIA'}IOSFODNN7EXAMPLE`,
      `jwt=${'eyJ'}hbGciOiJIUzI1NiJ9.${'eyJ'}zdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U`,
    ]) {
      assert.ok(stripSecretsFromText(sample).includes('[REDACTED_SECRET]'), `Expected redaction for ${sample.slice(0, 10)}`);
    }
  });

  console.log(`\nALL ${passed}/${passed} WORKFORCE V1 UNIT & SECURITY CHECKS PASSED!`);
}

main().catch((err) => {
  console.error('WORKFORCE V1 SUITE FAILED:', err);
  process.exit(1);
});
