import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';

if (fs.existsSync('.env')) {
  fs.readFileSync('.env', 'utf8')
    .split('\n')
    .forEach((line) => {
      const match = line.match(/^([A-Za-z0-9_]+)\s*=\s*(.*)$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
      }
    });
}

import { authenticateStaffRequest, setTestStaffSession } from '@/lib/auth/serverAuth';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { POST as billingCheckoutPOST } from '@/app/api/billing/checkout/route';
import { POST as billingPortalPOST } from '@/app/api/billing/portal/route';
import { GET as ordersGET, POST as ordersPOST } from '@/app/api/orders/route';
import { GET as knowledgeGET, DELETE as knowledgeDELETE } from '@/app/api/knowledge/route';
import { GET as receptionistGET, PUT as receptionistPUT } from '@/app/api/receptionist/settings/route';
import { POST as crmMergePOST } from '@/app/api/crm/customers/merge/route';
import { GET as adminDemoGET } from '@/app/api/admin/demo-requests/route';
import { GET as adminSupportGET, POST as adminSupportPOST } from '@/app/api/admin/support/route';
import { GET as metaAuthGET } from '@/app/api/meta/auth/route';
import { GET as metaCallbackGET } from '@/app/api/meta/callback/route';
import { POST as aiSandboxPOST } from '@/app/api/ai/sandbox/route';
import { FacebookMessengerAdapter } from '@/lib/ingestion/adapters/facebookMessengerAdapter';
import { InstagramAdapter } from '@/lib/integrations/instagram/instagramAdapter';
import { ResendEmailAdapter } from '@/lib/integrations/email/resendEmailAdapter';
import { ToolExecutor } from '@/lib/ai/tools/toolExecutor';
import { DocumentParser } from '@/lib/rag/documentParser';

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    console.log(`  [PASS] ${label}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${label}`);
    failed++;
  }
}

async function runTests() {
  console.log('================================================================');
  console.log(' SECURITY, RBAC & SECRET SANITIZATION REGRESSION SUITE');
  console.log('================================================================\n');

  try {
    // 1. Unauthenticated callers must receive 401 on every protected endpoint
    console.log('1. Unauthenticated Access Enforcement (401)');
    setTestStaffSession(null);

    const anonCheckout = await billingCheckoutPOST(
      new Request('http://localhost/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: 'pro' }),
      })
    );
    assert(anonCheckout.status === 401, 'POST /api/billing/checkout rejects anonymous caller (401)');

    const anonPortal = await billingPortalPOST(
      new Request('http://localhost/api/billing/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    );
    assert(anonPortal.status === 401, 'POST /api/billing/portal rejects anonymous caller (401)');

    const anonOrdersGet = await ordersGET(new NextRequest('http://localhost/api/orders'));
    assert(anonOrdersGet.status === 401, 'GET /api/orders rejects anonymous caller (401)');

    const anonOrdersPost = await ordersPOST(
      new NextRequest('http://localhost/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerName: 'Test', items: [{ name: 'Cut', quantity: 1, price: 30 }] }),
      })
    );
    assert(anonOrdersPost.status === 401, 'POST /api/orders rejects anonymous caller (401)');

    const anonKnowledgeGet = await knowledgeGET(new NextRequest('http://localhost/api/knowledge'));
    assert(anonKnowledgeGet.status === 401, 'GET /api/knowledge rejects anonymous caller (401)');

    const anonKnowledgeDel = await knowledgeDELETE(
      new NextRequest('http://localhost/api/knowledge?id=doc-1', { method: 'DELETE' })
    );
    assert(anonKnowledgeDel.status === 401, 'DELETE /api/knowledge rejects anonymous caller (401)');

    const anonRecGet = await receptionistGET(
      new NextRequest('http://localhost/api/receptionist/settings')
    );
    assert(anonRecGet.status === 401, 'GET /api/receptionist/settings rejects anonymous caller (401)');

    const anonRecPut = await receptionistPUT(
      new NextRequest('http://localhost/api/receptionist/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ greeting: 'Hi' }),
      })
    );
    assert(anonRecPut.status === 401, 'PUT /api/receptionist/settings rejects anonymous caller (401)');

    const anonCrmMerge = await crmMergePOST(
      new NextRequest('http://localhost/api/crm/customers/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ primaryId: 'a', secondaryId: 'b' }),
      })
    );
    assert(anonCrmMerge.status === 401, 'POST /api/crm/customers/merge rejects anonymous caller (401)');

    const anonAdminDemo = await adminDemoGET(
      new Request('http://localhost/api/admin/demo-requests')
    );
    assert(anonAdminDemo.status === 401, 'GET /api/admin/demo-requests rejects anonymous caller (401)');

    const anonAdminSupportGet = await adminSupportGET(
      new NextRequest('http://localhost/api/admin/support')
    );
    assert(anonAdminSupportGet.status === 401, 'GET /api/admin/support rejects anonymous caller (401)');

    const anonAdminSupportPost = await adminSupportPOST(
      new NextRequest('http://localhost/api/admin/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reply', conversationId: 'conv-1', content: 'Hi' }),
      })
    );
    assert(anonAdminSupportPost.status === 401, 'POST /api/admin/support rejects anonymous caller (401)');

    // 2. Role-based access control: non-admin 'agent' role receives 403 on admin/billing endpoints
    console.log('\n2. Non-Admin (agent role) RBAC Restriction (403)');
    setTestStaffSession({
      user: { id: 'agent-user-1', email: 'agent@starx.test' },
      organizationId: 'org-alpha',
      role: 'agent',
    });

    const agentCheckout = await billingCheckoutPOST(
      new Request('http://localhost/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: 'pro' }),
      })
    );
    assert(agentCheckout.status === 403, 'POST /api/billing/checkout denies agent role with 403');

    const agentPortal = await billingPortalPOST(
      new Request('http://localhost/api/billing/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    );
    assert(agentPortal.status === 403, 'POST /api/billing/portal denies agent role with 403');

    const agentKnowledgeDel = await knowledgeDELETE(
      new NextRequest('http://localhost/api/knowledge?id=doc-1', { method: 'DELETE' })
    );
    assert(agentKnowledgeDel.status === 403, 'DELETE /api/knowledge denies agent role with 403');

    const agentRecPut = await receptionistPUT(
      new NextRequest('http://localhost/api/receptionist/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ greeting: 'Hi' }),
      })
    );
    assert(agentRecPut.status === 403, 'PUT /api/receptionist/settings denies agent role with 403');

    const agentCrmMerge = await crmMergePOST(
      new NextRequest('http://localhost/api/crm/customers/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ primaryId: 'a', secondaryId: 'b' }),
      })
    );
    assert(agentCrmMerge.status === 403, 'POST /api/crm/customers/merge denies agent role with 403');

    // 3. Cross-tenant boundary verification
    console.log('\n3. Multi-Tenant Boundary Isolation');
    const crossTenantRes = await authenticateStaffRequest(
      new NextRequest('http://localhost/api/orders'),
      { targetOrganizationId: 'org-beta' }
    );
    assert(
      !crossTenantRes.authenticated && crossTenantRes.status === 403,
      'Cross-organization access rejected with 403'
    );

    // 4. Secret & Error Sanitization verification
    console.log('\n4. Secret & Internal Error Scrubbing Verification');
    const leakedBearer = sanitizeClientError(
      'Auth failed with Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.signature_here'
    );
    assert(!leakedBearer.includes('eyJ') && leakedBearer.includes('[redacted]'), 'Redacts Bearer tokens & JWTs');

    const leakedKeys = sanitizeClientError(
      'Upstream error for key sk_live_1234567890abcdef and creem_test_AbCdEfGh12345678 and whsec_supersecret12345'
    );
    assert(
      !leakedKeys.includes('sk_live_') && !leakedKeys.includes('creem_test_') && !leakedKeys.includes('whsec_'),
      'Redacts Stripe/Creem/webhook secret keys'
    );

    const leakedPostgres = sanitizeClientError(
      'Failed connecting postgresql://postgres:TopSecretPw@db.xyz.supabase.co:5432/postgres'
    );
    assert(
      !leakedPostgres.includes('TopSecretPw') && !leakedPostgres.includes('supabase.co'),
      'Redacts Postgres credentials and Supabase project hostnames'
    );

    const leakedStack = sanitizeClientError(
      new Error('relation "public.orders" does not exist\n    at executeQuery (src/db.ts:44:9)'),
      'Unable to load orders'
    );
    assert(leakedStack === 'Unable to load orders', 'Collapses raw SQL schema errors and stack frames');

    // 5. Meta OAuth CSRF/Auth & AI Sandbox & Fail-Closed Webhooks & SSRF & AI Tool Auth
    console.log('\n5. Hardening Regression Checks (Meta OAuth, AI Sandbox, Webhooks, SSRF, AI Tools)');
    setTestStaffSession(null);

    process.env.META_APP_ID = process.env.META_APP_ID || 'test-meta-app-id';
    const anonMetaAuth = await metaAuthGET(
      new NextRequest('http://localhost/api/meta/auth?userId=victim-id')
    );
    assert(anonMetaAuth.status === 401, 'GET /api/meta/auth rejects anonymous caller (401)');

    const forgedMetaCb = await metaCallbackGET(
      new NextRequest('http://localhost/api/meta/callback?code=evil&state=admin:victim-id')
    );
    assert(
      forgedMetaCb.status === 307 && forgedMetaCb.headers.get('location')?.includes('error='),
      'GET /api/meta/callback rejects unauthenticated/forged state'
    );

    const anonSandbox = await aiSandboxPOST(
      new NextRequest('http://localhost/api/ai/sandbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Hi' }),
      })
    );
    assert(anonSandbox.status === 401, 'POST /api/ai/sandbox rejects anonymous caller (401)');

    const fbAdapter = new FacebookMessengerAdapter();
    const fbNoSig = await fbAdapter.authenticate(
      new Request('http://localhost/api/integrations/facebook/webhook', { method: 'POST', body: '{}' }),
      '{}'
    );
    assert(fbNoSig.authorized === false, 'FacebookMessengerAdapter fails closed when signature is missing');

    const prevMetaSecret = process.env.META_APP_SECRET;
    delete process.env.META_APP_SECRET;
    const igNoSecret = new InstagramAdapter().verifySignature('{}', 'sha256=' + '0'.repeat(64));
    assert(igNoSecret === false, 'InstagramAdapter fails closed when META_APP_SECRET is unconfigured');
    if (prevMetaSecret) process.env.META_APP_SECRET = prevMetaSecret;

    const prevResendSecret = process.env.RESEND_WEBHOOK_SECRET;
    delete process.env.RESEND_WEBHOOK_SECRET;
    const resendNoSecret = new ResendEmailAdapter().verifyWebhookSignature('{}', {});
    assert(resendNoSecret === false, 'ResendEmailAdapter fails closed when RESEND_WEBHOOK_SECRET is unconfigured');
    if (prevResendSecret) process.env.RESEND_WEBHOOK_SECRET = prevResendSecret;

    const lookupBlocked = await ToolExecutor.executeTool(
      'lookupCustomer',
      { query: '@gmail.com' },
      { userId: 'tenant-1', organizationId: 'tenant-1', actorType: 'ai_agent' }
    );
    assert(
      !lookupBlocked.success && Boolean(lookupBlocked.error?.includes('restricted to authenticated staff')),
      'ToolExecutor blocks lookupCustomer from end-customer ai_agent sessions'
    );

    let ipv6MappedBlocked = false;
    try {
      await DocumentParser.parseUrl('http://[::ffff:127.0.0.1]/admin');
    } catch (err: any) {
      ipv6MappedBlocked = Boolean(err?.message?.includes('SSRF protection'));
    }
    assert(ipv6MappedBlocked, 'DocumentParser blocks IPv4-mapped IPv6 loopback SSRF (::ffff:127.0.0.1)');

    // 7. Database Migration Security Invariants (RLS + hardened search_path + no unguarded newly created public tables)
    const migrationFiles = fs
      .readdirSync('supabase/migrations')
      .filter((f) => f.endsWith('.sql'))
      .sort();
    const combinedSql = migrationFiles
      .map((f) => fs.readFileSync(path.join('supabase/migrations', f), 'utf8'))
      .join('\n');

    const createdPublicTables = new Set<string>();
    const createTableRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([a-zA-Z0-9_]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = createTableRe.exec(combinedSql)) !== null) {
      createdPublicTables.add(m[1].toLowerCase());
    }
    const tablesWithoutRls = Array.from(createdPublicTables).filter((tbl) => {
      const rlsRe = new RegExp(
        `ALTER\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?(?:public\\.)?${tbl}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`,
        'i'
      );
      const dynamicRlsListRe = /20261209030000_security_harden_info_tables_and_grants\.sql/;
      if (rlsRe.test(combinedSql)) return false;
      const infoSql = fs.readFileSync(
        'supabase/migrations/20261209030000_security_harden_info_tables_and_grants.sql',
        'utf8'
      );
      return !(dynamicRlsListRe.test('20261209030000_security_harden_info_tables_and_grants.sql') && new RegExp(`'${tbl}'`, 'i').test(infoSql));
    });
    assert(
      tablesWithoutRls.length === 0,
      `Every CREATE TABLE in supabase/migrations/ enables RLS (${tablesWithoutRls.join(', ')})`
    );

    const requiredHardeningMigrations = [
      '20261209010000_security_critical_commercial_rls_and_grants.sql',
      '20261209020000_security_harden_functions_and_private_helpers.sql',
      '20261209030000_security_harden_info_tables_and_grants.sql',
      '20261209040000_security_relocate_supported_extensions.sql',
      '20261209050000_security_default_privileges_hardening.sql',
      '20261209060000_security_leads_rls_strict_workspace_isolation.sql',
      '20261210010000_pqc_hybrid_service_auth.sql',
      '20261210020000_pqc_service_policies_and_ops.sql',
    ];
    for (const mf of requiredHardeningMigrations) {
      assert(migrationFiles.includes(mf), `Security remediation migration present: ${mf}`);
    }
    const helperMigrationSql = fs.readFileSync(
      'supabase/migrations/20261209020000_security_harden_functions_and_private_helpers.sql',
      'utf8'
    );
    assert(
      helperMigrationSql.includes("SET search_path = ''") && helperMigrationSql.includes('CREATE SCHEMA IF NOT EXISTS private'),
      'Security definer helpers live in private schema with empty search_path'
    );
  } finally {
    setTestStaffSession(null);
  }

  console.log(`\nSecurity & RBAC Regression Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Unhandled security suite error:', err);
  process.exit(1);
});
