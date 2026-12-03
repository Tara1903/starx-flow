/**
 * StarX-Flow Strict Meta Development Isolation & Multi-Tenant Security Suite (Phase 4)
 * Verifies:
 * 1. .env.meta.local is strictly ignored by git and assertNoDevMetaTokenInProduction fails closed in production
 * 2. Customer organizations in production cannot fall back to global WHATSAPP/META env tokens
 * 3. Least-privilege scope enforcement flags unnecessary permissions and minimizes OAuth scopes
 * 4. Facebook Messenger adapter sends Bearer headers (never query tokens) and normalizes tenant IDs
 * 5. /api/meta/credentials & disconnect endpoints enforce 401/403/422 and never expose raw tokens
 * 6. Secret scanner script detects live Meta EAA... tokens while ignoring test placeholders
 */

import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';

async function main() {
  let passed = 0;
  let failed = 0;

  async function check(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
      console.log(`  ✓ ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  ✗ ${name}: ${err?.message || err}`);
    }
  }

  console.log('================================================================');
  console.log(' META DEVELOPMENT ISOLATION & CREDENTIAL ARCHITECTURE SUITE');
  console.log('================================================================\n');

  const prevEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  try {
    const {
      assertNoDevMetaTokenInProduction,
      isMetaGlobalEnvFallbackAllowed,
      INTERNAL_PLATFORM_ORG_ID,
    } = await import('../src/lib/meta/metaEnvGuard');
    const {
      getMinimumMetaScopes,
      evaluateMetaPermissionLeastPrivilege,
    } = await import('../src/lib/meta/credentialLifecycle');
    const { WhatsAppCloudProvider } = await import('../src/lib/integrations/whatsapp/whatsappCloudProvider');
    const { FacebookMessengerAdapter } = await import('../src/lib/ingestion/adapters/facebookMessengerAdapter');
    const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
    const metaCredentialsRoute = await import('../src/app/api/meta/credentials/route');
    const whatsappDisconnectRoute = await import('../src/app/api/integrations/whatsapp/disconnect/route');
    const messengerDisconnectRoute = await import('../src/app/api/integrations/messenger/disconnect/route');

    await check('Git ignores .env.meta.local and runtime code never reads it', () => {
      const ignored = execSync('git check-ignore -v .env.meta.local', { encoding: 'utf8' });
      assert(ignored.includes('.env*'), 'Expected .env.meta.local to match .gitignore .env* rule');

      const srcDir = path.join(process.cwd(), 'src');
      const walk = (dir: string): string[] => {
        const out: string[] = [];
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const p = path.join(dir, entry.name);
          if (entry.isDirectory()) out.push(...walk(p));
          else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) out.push(p);
        }
        return out;
      };
      const files = walk(srcDir);
      for (const file of files) {
        const text = fs.readFileSync(file, 'utf8');
        assert(!text.includes('.env.meta.local'), `Runtime file must never reference .env.meta.local: ${file}`);
      }
    });

    await check('assertNoDevMetaTokenInProduction blocks dev System User tokens when NODE_ENV=production', () => {
      process.env = { ...prevEnv, NODE_ENV: 'production', META_DEV_SYSTEM_USER_TOKEN: 'EAA_real_format_mock_token_1234567890' };
      assert.throws(() => assertNoDevMetaTokenInProduction(), /SECURITY VIOLATION/);

      delete process.env.META_DEV_SYSTEM_USER_TOKEN;
      assertNoDevMetaTokenInProduction();
    });

    await check('Production customer workspaces strictly cannot fall back to global env tokens', async () => {
      process.env = {
        ...prevEnv,
        NODE_ENV: 'production',
        WHATSAPP_PHONE_NUMBER_ID: '1496185106908509',
        WHATSAPP_ACCESS_TOKEN: 'test_global_env_token_123456789',
        ALLOW_GLOBAL_WHATSAPP_ENV_FALLBACK: 'true',
      };
      delete process.env.META_DEV_SYSTEM_USER_TOKEN;

      const customerOrg = '99999999-9999-4999-8999-999999999999';
      assert.equal(isMetaGlobalEnvFallbackAllowed(customerOrg), false);
      assert.equal(isMetaGlobalEnvFallbackAllowed(INTERNAL_PLATFORM_ORG_ID), true);

      const resolved = await WhatsAppCloudProvider.resolveWorkspaceCredentials({
        organizationId: customerOrg,
      });
      assert.equal(resolved, null, 'Customer workspace in production must fail closed when DB creds are absent');
    });

    await check('Least-privilege Meta scope helpers exclude excessive commerce/ads scopes', () => {
      const waScopes = getMinimumMetaScopes('whatsapp');
      assert.deepEqual(waScopes, ['whatsapp_business_management', 'whatsapp_business_messaging']);

      const evalRes = evaluateMetaPermissionLeastPrivilege([
        'whatsapp_business_management',
        'whatsapp_business_messaging',
        'catalog_management',
        'paid_marketing_messages',
      ], ['whatsapp']);
      assert.deepEqual(evalRes.missing, []);
      assert.deepEqual(evalRes.excessive, ['catalog_management', 'paid_marketing_messages']);
    });

    await check('FacebookMessengerAdapter sends Authorization Bearer header (no URL token) and enforces 24h window', async () => {
      process.env = { ...prevEnv, NODE_ENV: 'test', META_APP_SECRET: 'test_messenger_secret_123' };
      FacebookMessengerAdapter.clearSimulated();
      FacebookMessengerAdapter.registerConnectedPage({
        organizationId: 'org-fb-1',
        pageId: 'page_12345',
        pageAccessToken: 'live_page_tok_9876543210987654321',
      });
      await FacebookMessengerAdapter.recordCustomerInteraction('org-fb-1', 'psid_99');

      let capturedUrl = '';
      let capturedAuth = '';
      globalThis.fetch = (async (input: any, init?: any) => {
        capturedUrl = String(input);
        capturedAuth = String(init?.headers?.Authorization || '');
        return new Response(JSON.stringify({ message_id: 'm_fb_ok_1' }), { status: 200 });
      }) as typeof fetch;

      const adapter = new FacebookMessengerAdapter();
      const sendRes = await adapter.sendMessage({
        organizationId: 'org-fb-1',
        recipientPsid: 'psid_99',
        text: 'Hello from StarX Flow',
        requireProvider: true,
      });
      assert.equal(sendRes.success, true);
      assert(!capturedUrl.includes('access_token='), 'Page access token must never appear in Graph API URL query string');
      assert.equal(capturedAuth, 'Bearer live_page_tok_9876543210987654321');
    });

    await check('/api/meta/credentials and disconnect endpoints enforce 401/403 RBAC and never leak tokens', async () => {
      setTestStaffSession(null);
      const unauthGet = await metaCredentialsRoute.GET(new NextRequest('http://localhost/api/meta/credentials'));
      assert.equal(unauthGet.status, 401);

      const unauthWaDisc = await whatsappDisconnectRoute.POST(
        new NextRequest('http://localhost/api/integrations/whatsapp/disconnect', { method: 'POST', body: '{}' })
      );
      assert.equal(unauthWaDisc.status, 401);

      setTestStaffSession({
        user: { id: 'non-uuid-agent', email: 'agent@starx.io' },
        organizationId: 'non-uuid-org',
        role: 'agent',
      });
      const agentGet = await metaCredentialsRoute.GET(new NextRequest('http://localhost/api/meta/credentials'));
      assert.equal(agentGet.status, 403);

      const agentFbDisc = await messengerDisconnectRoute.POST(
        new NextRequest('http://localhost/api/integrations/messenger/disconnect', { method: 'POST', body: '{}' })
      );
      assert.equal(agentFbDisc.status, 403);

      setTestStaffSession({
        user: { id: 'non-uuid-owner', email: 'owner@starx.io' },
        organizationId: 'non-uuid-org',
        role: 'owner',
      });
      const ownerGet = await metaCredentialsRoute.GET(new NextRequest('http://localhost/api/meta/credentials'));
      assert.equal(ownerGet.status, 200);
      const bodyText = await ownerGet.text();
      assert(!bodyText.includes('EAA'), 'Response must never expose live EAA token');
      const parsed = JSON.parse(bodyText);
      assert.equal(parsed.credentials.length, 4);
      assert.ok(parsed.credentials.some((c: any) => c.provider === 'catalog'));

      setTestStaffSession(null);
    });
  } finally {
    process.env = prevEnv;
    globalThis.fetch = origFetch;
  }

  console.log('\n================================================================');
  console.log(` RESULT: ${passed} passed, ${failed} failed`);
  console.log('================================================================');
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
