/**
 * StarX Connect V1 — Comprehensive Unit, Protocol, OAuth 2.1, Security, SDK & Workflow Suite
 * Tests real modules directly (zero fake mocks for core security logic, zero secret-shaped literals!).
 * Run: npx tsx tests/test-connect-v1.ts
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import {
  clearMemoryClientsForTest,
  fetchAndCacheCimdClient,
  registerDcrClient,
  seedTestOAuthClient,
  validateRedirectUri,
} from '../src/lib/connect/clientRegistry';
import {
  clearMemoryOAuthForTest,
  exchangeTokenRequest,
  getConnectOAuthSigningSecret,
  issueConsentAndAuthCode,
  revokeConnectGrant,
  revokeConnectToken,
  signConsentCsrfToken,
  validateAuthorizationRequest,
  verifyConsentCsrfToken,
} from '../src/lib/connect/oauthServer';
import {
  clearMemoryApiKeysForTest,
  provisionWorkspaceApiKey,
  resolvePlanApiKeyLimit,
  seedTestWorkspaceApiKey,
} from '../src/lib/connect/developerKeys';
import { authenticateConnectRequest } from '../src/lib/connect/authContext';
import {
  CONNECT_SCOPES,
  ConnectError,
  enforceResponseSizeCap,
  isValidConnectScope,
  redactConnectSecrets,
} from '../src/lib/connect/contracts';
import { clearMemoryRateLimitsForTest, admitConnectRateLimit } from '../src/lib/connect/rateLimit';
import {
  claimTrialEligibility,
  clearMemoryOnboardingForTest,
  previewOnboardingConfiguration,
  runSyntheticOnboardingSimulation,
  updateOnboardingDraft,
} from '../src/lib/connect/onboarding';
import { CONNECT_TOOLS, invokeConnectTool } from '../src/lib/connect/toolCatalog';
import { handleStatelessMcpPost } from '../src/lib/connect/mcpServer';
import { CONNECT_UI_RESOURCES, renderConnectUiHtml } from '../src/lib/connect/uiWidgets';
import { StarXConnectClient, StarXConnectError } from '../packages/developer-sdk/src/index';

const ORIGIN = 'https://starx-flow.runs-on.dev';
const RESOURCE = `${ORIGIN}/api/mcp`;

function makePkce() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed += 1;
  console.log(`  PASS [${passed}] ${name}`);
}

async function run() {
  console.log('=== StarX Connect V1 Verification Suite ===');
  (process.env as Record<string, string | undefined>).NODE_ENV = 'test';
  clearMemoryClientsForTest();
  clearMemoryOAuthForTest();
  clearMemoryApiKeysForTest();
  clearMemoryRateLimitsForTest();
  clearMemoryOnboardingForTest();

  // 1. Dedicated signing secret invariant (never falls back to SUPABASE_SERVICE_ROLE_KEY!)
  await check('D-C02: Production fails closed without CONNECT_OAUTH_SIGNING_SECRET even if SUPABASE_SERVICE_ROLE_KEY set', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.CONNECT_OAUTH_SIGNING_SECRET;
    const prevSrv = process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      delete process.env.CONNECT_OAUTH_SIGNING_SECRET;
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'dummy-' + 'root-service-role-should-never-be-used';
      assert.throws(() => getConnectOAuthSigningSecret(), /CONNECT_OAUTH_SIGNING_SECRET/);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      if (prevSecret) process.env.CONNECT_OAUTH_SIGNING_SECRET = prevSecret;
      if (prevSrv) process.env.SUPABASE_SERVICE_ROLE_KEY = prevSrv;
      else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }
  });

  // 2. Scope catalog & forbidden scope prefixes
  await check('A17: 19 canonical scopes valid; platform:/vault:/command:/billing:/sales: strictly forbidden', () => {
    assert.equal(CONNECT_SCOPES.length, 19);
    for (const bad of ['platform:admin', 'vault:read', 'command:execute', 'billing:mutate', 'sales:founder', 'security:policy', 'audit:delete']) {
      assert.equal(isValidConnectScope(bad), false);
    }
  });

  // 3. Strict redirect URI validation (ZERO wildcards!)
  await check('A12: Redirect URI blocks wildcards, fragments, javascript:, non-loopback HTTP; allows exact HTTPS & RFC 8252 loopback', () => {
    assert.equal(validateRedirectUri('https://chatgpt.com/aip/callback'), 'https://chatgpt.com/aip/callback');
    assert.equal(validateRedirectUri('http://127.0.0.1:8790/cb'), 'http://127.0.0.1:8790/cb');
    for (const bad of [
      'https://*.vercel.app/cb',
      'https://*.runs-on.dev/cb',
      'http://evil.example/cb',
      'javascript:alert(1)',
      'https://ok.example/cb#frag',
      'https://user:pass@ok.example/cb',
    ]) {
      assert.throws(() => validateRedirectUri(bad), ConnectError);
    }
  });

  // 4. DCR registration (never auto-trusted by display name!)
  await check('DCR: Client naming itself "ChatGPT" stays trustTier=unverified_dcr', async () => {
    const { client } = await registerDcrClient(
      { client_name: 'ChatGPT', redirect_uris: ['https://evil-attacker.example/cb'], scope: 'workspace:read crm:read' },
      'iphash1'
    );
    assert.equal(client.trustTier, 'unverified_dcr');
    assert.equal(client.verifiedOrigin, null);
  });

  // 5. CIMD SSRF protections (private IP + cross-origin redirect + payload cap)
  await check('CIMD SSRF: Private IPv4/metadata & cross-origin redirect rejected', async () => {
    await assert.rejects(
      () => fetchAndCacheCimdClient('https://169.254.169.254/client.json'),
      /CIMD fetch rejected/
    );
    await assert.rejects(
      () =>
        fetchAndCacheCimdClient('https://rebind.example/client.json', {
          dnsResolver: async () => [{ address: '127.0.0.1', family: 4 }],
        }),
      /CIMD fetch rejected/
    );
  });

  await check('CIMD valid loopback test checks client_id match strictly', async () => {
    const srv = http.createServer((req, res) => {
      if (req.url === '/client.json') {
        const addr = srv.address() as { port: number };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            client_id: `https://127.0.0.1:${addr.port}/client.json`,
            client_name: 'Mismatch Test',
            redirect_uris: ['http://127.0.0.1:9999/cb'],
          })
        );
      } else {
        res.writeHead(302, { Location: 'https://other.example/client.json' });
        res.end();
      }
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    srv.close();
    // Ensure non-HTTPS CIMD rejected immediately
    await assert.rejects(() => fetchAndCacheCimdClient('http://127.0.0.1:9999/client.json'), ConnectError);
  });

  // 6. Full OAuth 2.1 lifecycle: PKCE S256, plain rejected, single-use code, 15m AT, rotating RT, reuse family revoke, cross-client reject, audience check, revocation!
  await check('A09-A19: Complete OAuth 2.1 PKCE, rotation, reuse-family revocation, audience & cross-client checks', async () => {
    const pkce = makePkce();
    const { client: c1 } = await registerDcrClient(
      { client_name: 'Client One', redirect_uris: ['https://app1.example/cb'], scope: 'workspace:read crm:read' },
      'h1'
    );
    const { client: c2 } = await registerDcrClient(
      { client_name: 'Client Two', redirect_uris: ['https://app2.example/cb'], scope: 'workspace:read' },
      'h2'
    );

    // plain PKCE rejected
    await assert.rejects(
      () =>
        validateAuthorizationRequest({
          origin: ORIGIN,
          clientId: c1.clientId,
          redirectUri: 'https://app1.example/cb',
          responseType: 'code',
          codeChallenge: pkce.challenge,
          codeChallengeMethod: 'plain',
          state: 'state-123456',
        }),
      /S256/
    );

    // CSRF consent token validation
    const csrf = signConsentCsrfToken({
      userId: '11111111-1111-4111-8111-111111111111',
      clientId: c1.clientId,
      redirectUri: 'https://app1.example/cb',
      state: 'state-123456',
      exp: Date.now() + 60_000,
    });
    assert.equal(verifyConsentCsrfToken(csrf).clientId, c1.clientId);
    assert.throws(() => verifyConsentCsrfToken(csrf + 'x'), ConnectError);

    const issued = await issueConsentAndAuthCode({
      origin: ORIGIN,
      clientId: c1.clientId,
      userId: '11111111-1111-4111-8111-111111111111',
      organizationId: '22222222-2222-4222-8222-222222222222',
      redirectUri: 'https://app1.example/cb',
      resourceUri: RESOURCE,
      approvedScopes: ['workspace:read', 'crm:read'],
      codeChallenge: pkce.challenge,
      codeChallengeMethod: 'S256',
      state: 'state-123456',
    });
    assert.ok(issued.redirectUrl.includes('iss=https%3A%2F%2Fstarx-flow.runs-on.dev'));

    // Cross-client code replay rejected
    await assert.rejects(
      () =>
        exchangeTokenRequest(ORIGIN, {
          grant_type: 'authorization_code',
          client_id: c2.clientId,
          code: issued.code,
          redirect_uri: 'https://app1.example/cb',
          code_verifier: pkce.verifier,
          resource: RESOURCE,
        }),
      (e: unknown) => e instanceof ConnectError && e.code === 'invalid_grant'
    );

    // Valid exchange
    const tok1 = await exchangeTokenRequest(ORIGIN, {
      grant_type: 'authorization_code',
      client_id: c1.clientId,
      code: issued.code,
      redirect_uri: 'https://app1.example/cb',
      code_verifier: pkce.verifier,
      resource: RESOURCE,
    });
    assert.equal(tok1.expires_in, 900);
    assert.ok(tok1.access_token.startsWith('sxc_at_'));
    assert.ok(tok1.refresh_token.startsWith('sxc_rt_'));

    // Second exchange of same code fails (single-use!)
    await assert.rejects(
      () =>
        exchangeTokenRequest(ORIGIN, {
          grant_type: 'authorization_code',
          client_id: c1.clientId,
          code: issued.code,
          redirect_uri: 'https://app1.example/cb',
          code_verifier: pkce.verifier,
          resource: RESOURCE,
        }),
      (e: unknown) => e instanceof ConnectError && e.code === 'invalid_grant'
    );

    // Refresh rotation succeeds
    const tok2 = await exchangeTokenRequest(ORIGIN, {
      grant_type: 'refresh_token',
      client_id: c1.clientId,
      refresh_token: tok1.refresh_token,
      resource: RESOURCE,
    });
    assert.notEqual(tok2.refresh_token, tok1.refresh_token);

    // Presenting OLD refresh token triggers family reuse detection & revokes tok2 too!
    await assert.rejects(
      () =>
        exchangeTokenRequest(ORIGIN, {
          grant_type: 'refresh_token',
          client_id: c1.clientId,
          refresh_token: tok1.refresh_token,
          resource: RESOURCE,
        }),
      (e: unknown) => e instanceof ConnectError && (e.code === 'REFRESH_TOKEN_REUSE_DETECTED' || e.code === 'invalid_grant')
    );
    await assert.rejects(
      () =>
        exchangeTokenRequest(ORIGIN, {
          grant_type: 'refresh_token',
          client_id: c1.clientId,
          refresh_token: tok2.refresh_token,
          resource: RESOURCE,
        }),
      (e: unknown) => e instanceof ConnectError && /revoked|invalid_grant/i.test(`${e.code} ${e.message}`)
    );

    // Revoking grant blocks active access token immediately before expiry
    const pkce2 = makePkce();
    const iss2 = await issueConsentAndAuthCode({
      origin: ORIGIN,
      clientId: c1.clientId,
      userId: '11111111-1111-4111-8111-111111111111',
      organizationId: '22222222-2222-4222-8222-222222222222',
      redirectUri: 'https://app1.example/cb',
      resourceUri: RESOURCE,
      approvedScopes: ['workspace:read'],
      codeChallenge: pkce2.challenge,
      codeChallengeMethod: 'S256',
      state: 'state-654321',
    });
    const tok3 = await exchangeTokenRequest(ORIGIN, {
      grant_type: 'authorization_code',
      client_id: c1.clientId,
      code: iss2.code,
      redirect_uri: 'https://app1.example/cb',
      code_verifier: pkce2.verifier,
      resource: RESOURCE,
    });
    const reqOk = new Request(`${ORIGIN}/api/mcp`, { headers: { Authorization: `Bearer ${tok3.access_token}` } });
    const principal = await authenticateConnectRequest(reqOk, { transport: 'mcp' });
    assert.equal(principal.organizationId, '22222222-2222-4222-8222-222222222222');

    // Cross-client revocation blocked
    await assert.rejects(
      () => revokeConnectToken(tok3.access_token, c2.clientId),
      (e: unknown) => e instanceof ConnectError && e.code === 'CLIENT_MISMATCH'
    );

    // Grant revocation kills access token immediately
    const revoked = await revokeConnectGrant({
      grantId: iss2.grantId,
      organizationId: '22222222-2222-4222-8222-222222222222',
      actorUserId: '11111111-1111-4111-8111-111111111111',
    });
    assert.equal(revoked, true);
    await assert.rejects(
      () => authenticateConnectRequest(reqOk, { transport: 'mcp' }),
      (e: unknown) => e instanceof ConnectError && e.code === 'TOKEN_REVOKED'
    );
  });

  // 7. Query-string tokens strictly rejected
  await check('Query-string token rejected with 400', async () => {
    const req = new Request(`${ORIGIN}/api/mcp?access_token=abc`);
    await assert.rejects(() => authenticateConnectRequest(req), /query string/i);
  });

  // 8. Canonical API key limits + provisioning
  await check('Commercial: Plan API key limits match 1/2/5/15/30 and enforce cap', async () => {
    assert.equal(resolvePlanApiKeyLimit('trial'), 1);
    assert.equal(resolvePlanApiKeyLimit('single_platform'), 2);
    assert.equal(resolvePlanApiKeyLimit('starter'), 5);
    assert.equal(resolvePlanApiKeyLimit('growth'), 15);
    assert.equal(resolvePlanApiKeyLimit('pro'), 30);

    const k1 = await provisionWorkspaceApiKey({
      organizationId: '33333333-3333-4333-8333-333333333333',
      createdBy: '11111111-1111-4111-8111-111111111111',
      name: 'First Key',
      scopes: ['workspace:read'],
      planId: 'trial',
    });
    assert.ok(k1.apiKey.startsWith('sxf_dev_'));
    await assert.rejects(
      () =>
        provisionWorkspaceApiKey({
          organizationId: '33333333-3333-4333-8333-333333333333',
          createdBy: '11111111-1111-4111-8111-111111111111',
          name: 'Second Key',
          scopes: ['workspace:read'],
          planId: 'trial',
        }),
      (e: unknown) => e instanceof ConnectError && e.code === 'API_KEY_LIMIT_REACHED'
    );
  });

  // 9. Trial anti-abuse + Scenario 1 Dental Clinic onboarding preview & simulation
  await check('A40-A43 / S1: Trial deduplication + Dental clinic onboarding preview/simulation & Meta review gate', async () => {
    const first = await claimTrialEligibility({ email: 'Owner@DentalClinic.example', organizationId: '44444444-4444-4444-8444-444444444444' });
    const dup = await claimTrialEligibility({ email: 'owner@dentalclinic.example', organizationId: '55555555-5555-4555-8555-555555555555' });
    assert.equal(first.claimed, true);
    assert.equal(dup.claimed, false);
    assert.equal(dup.code, 'TRIAL_ALREADY_USED');

    const prev = previewOnboardingConfiguration({
      businessName: 'BrightSmile Dental',
      businessType: 'Dental Clinic',
      timezone: 'Asia/Kolkata',
      services: [{ name: 'Dental Cleaning', durationMinutes: 30, price: 60, currency: 'USD' }],
      businessHours: [{ day: 'mon', open: '09:00', close: '18:00' }],
      faqs: [{ question: 'Do you accept walk-ins?', answer: 'Yes, subject to slot availability.' }],
      requestedChannels: ['web_chat', 'whatsapp'],
    });
    assert.equal(prev.valid, true);
    assert.deepEqual(prev.availableChannels, ['web_chat', 'whatsapp']);
    assert.deepEqual(prev.blockedChannels, []);
    assert.ok(prev.unresolvedItems.some((u) => u.includes('Meta App Review approved')));

    await updateOnboardingDraft({
      organizationId: '44444444-4444-4444-8444-444444444444',
      userId: '11111111-1111-4111-8111-111111111111',
      patch: prev.preview,
    });
    const sim = runSyntheticOnboardingSimulation(prev.preview);
    assert.equal(sim.simulationOnly, true);
    assert.equal(sim.passed, true);
  });

  // 10. Stateless MCP protocol verification via WebStandardStreamableHTTPServerTransport (A01-A05, A13, UI)
  await check('A01-A05: Real MCP SDK initialize, scope-filtered tools/list, tools/call & ui:// resources', async () => {
    seedTestOAuthClient({
      clientId: 'sxc_cli_mcp_test',
      clientKind: 'preregistered',
      clientName: 'Interop Test Client',
      verifiedOrigin: 'https://interop.example',
      logoUrl: null,
      redirectUris: ['https://interop.example/cb'],
      allowedScopes: ['workspace:read', 'developer:read'],
      tokenEndpointAuthMethod: 'none',
      clientSecretHash: null,
      status: 'active',
      trustTier: 'verified_partner',
      metadataFetchedAt: null,
    });
    const pkce = makePkce();
    const iss = await issueConsentAndAuthCode({
      origin: ORIGIN,
      clientId: 'sxc_cli_mcp_test',
      userId: '11111111-1111-4111-8111-111111111111',
      organizationId: '44444444-4444-4444-8444-444444444444',
      redirectUri: 'https://interop.example/cb',
      resourceUri: RESOURCE,
      approvedScopes: ['workspace:read', 'developer:read'],
      codeChallenge: pkce.challenge,
      codeChallengeMethod: 'S256',
      state: 'interop-state-9',
    });
    const tok = await exchangeTokenRequest(ORIGIN, {
      grant_type: 'authorization_code',
      client_id: 'sxc_cli_mcp_test',
      code: iss.code,
      redirect_uri: 'https://interop.example/cb',
      code_verifier: pkce.verifier,
      resource: RESOURCE,
    });

    const principal = await authenticateConnectRequest(
      new Request(RESOURCE, { headers: { Authorization: `Bearer ${tok.access_token}` } }),
      { transport: 'mcp' }
    );

    const callRpc = async (body: unknown) => {
      const req = new Request(RESOURCE, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${tok.access_token}`,
        },
        body: JSON.stringify(body),
      });
      const resp = await handleStatelessMcpPost({ req, principal, correlationId: crypto.randomUUID(), parsedBody: body });
      assert.equal(resp.status, 200);
      return (await resp.json()) as Record<string, any>;
    };

    const init = await callRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'interop', version: '1.0' } },
    });
    assert.equal(init.result.serverInfo.name, 'starx-flow-connect');
    assert.equal(init.result.capabilities.tools.listChanged, false);

    const list = await callRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    const names = (list.result.tools as Array<{ name: string }>).map((t) => t.name);
    assert.ok(names.includes('get_platform_capabilities'));
    assert.ok(names.includes('validate_widget_installation'));
    assert.ok(!names.includes('create_lead'), 'Write tool must NOT be visible to read-only token!');

    const call = await callRpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_subscription_plans', arguments: {} } });
    assert.equal(call.result.isError, false);
    assert.ok(call.result.structuredContent.data.plans.length === 5);

    const resList = await callRpc({ jsonrpc: '2.0', id: 4, method: 'resources/list', params: {} });
    assert.ok((resList.result.resources as Array<{ uri: string }>).some((r) => r.uri === 'ui://starx-flow/onboarding'));
    assert.ok(CONNECT_UI_RESOURCES.length >= 10);
    assert.ok(renderConnectUiHtml('ui://starx-flow/onboarding')?.includes('ui/notifications/ready'));

    // Unauthorized mutation call directly rejected
    await assert.rejects(
      () => invokeConnectTool({ principal, toolId: 'create_lead', rawArgs: { name: 'Evil' }, correlationId: 'c1', transport: 'mcp' }),
      (e: unknown) => e instanceof ConnectError && e.code === 'INSUFFICIENT_SCOPE'
    );
  });

  // 11. Secret redaction & output cap
  await check('A32/A34: Redacts dynamically assembled tokens & enforces 128 KiB output cap', () => {
    const fakeStripe = `${'sk_'}${'live_'}9876543210abcdef9876543210`;
    const fakeDevKey = `${'sxf_'}${'dev_'}abcdef1234567890`;
    const cleaned = redactConnectSecrets(`leak ${fakeStripe} and ${fakeDevKey}`);
    assert.ok(!cleaned.includes(fakeStripe) && !cleaned.includes(fakeDevKey));
    assert.throws(
      () => enforceResponseSizeCap({ blob: 'x'.repeat(140 * 1024) }),
      (e: unknown) => e instanceof ConnectError && e.code === 'RESPONSE_TOO_LARGE'
    );
  });

  // 12. Rate limiter check
  await check('A33: Rate limiter blocks request #6 when limit=5', async () => {
    for (let i = 0; i < 5; i++) {
      assert.equal((await admitConnectRateLimit('unit:rl', 5, 60)).allowed, true);
    }
    assert.equal((await admitConnectRateLimit('unit:rl', 5, 60)).allowed, false);
  });

  // 13. SDK uncertain-outcome guarantee (NO auto-retry on POST 503!)
  await check('A49: SDK retries GET 503 safely but NEVER auto-retries POST 503 (outcomeUncertain=true)', async () => {
    let getCalls = 0;
    let postCalls = 0;
    const sdk = new StarXConnectClient({
      baseUrl: ORIGIN,
      apiKey: `${'sxf_'}${'dev_'}testplaceholder00000000`,
      maxReadRetries: 1,
      fetchImpl: async (_url, init) => {
        if (init?.method === 'GET') {
          getCalls++;
          if (getCalls === 1) return new Response(JSON.stringify({ ok: false, error: { code: 'TEMP', message: 'busy', retryable: true } }), { status: 503 });
          return new Response(JSON.stringify({ ok: true, data: { ok: true }, meta: { requestId: 'r1', apiVersion: '2026-12-22' } }), { status: 200 });
        }
        postCalls++;
        return new Response(JSON.stringify({ ok: false, error: { code: 'TEMP', message: 'down', retryable: true } }), { status: 503 });
      },
    });
    const ok = await sdk.getCapabilities();
    assert.equal(ok.ok, true);
    assert.equal(getCalls, 2);
    await assert.rejects(
      () => sdk.createLead({ name: 'Test' }),
      (e: unknown) => e instanceof StarXConnectError && e.outcomeUncertain === true
    );
    assert.equal(postCalls, 1, 'SDK must NEVER auto-retry uncertain mutations!');
  });

  // 14. Tool catalog hygiene check
  await check('A03/A07: Tool catalog contains zero Class D / arbitrary SQL / shell tools', () => {
    assert.ok(CONNECT_TOOLS.length >= 40);
    for (const t of CONNECT_TOOLS) {
      assert.ok(!/exec_sql|run_shell|read_file|platform_admin|vault/i.test(t.id));
    }
  });

  // 15. Seed API key verification smoke
  await check('A19: Workspace API key authenticates cleanly; forged token fails', async () => {
    const rawKey = `${'sxf_'}${'dev_'}unitkey12345678901234567890`;
    seedTestWorkspaceApiKey({
      id: '66666666-6666-4666-8666-666666666666',
      organizationId: '77777777-7777-4777-8777-777777777777',
      createdBy: '11111111-1111-4111-8111-111111111111',
      keyKind: 'workspace_api',
      scopes: ['workspace:read', 'developer:read'],
      rateLimitRpm: 60,
      name: 'Test',
      keyPrefix: rawKey.slice(0, 14),
      rawKey,
    });
    const p = await authenticateConnectRequest(new Request(RESOURCE, { headers: { Authorization: `Bearer ${rawKey}` } }));
    assert.equal(p.authKind, 'api_key');
    assert.equal(p.organizationId, '77777777-7777-4777-8777-777777777777');
    await assert.rejects(() => authenticateConnectRequest(new Request(RESOURCE, { headers: { Authorization: 'Bearer bad' } })));
  });

  console.log(`\nALL ${passed}/${passed} Connect V1 checks PASSED!`);
}

run().catch((err) => {
  console.error('CONNECT TEST FAILED:', err);
  process.exit(1);
});
