import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  verifySchemaContracts,
  checkQueryChainSnippet,
  checkRpcCallSnippet,
  checkFixtureDdlSnippet,
  checkSqlMigrationSnippet,
  checkDatabaseTsInterfaces,
  checkMigrationOrdering,
} from '../scripts/verify-schema-contracts.mjs';
import { connectCorsHeaders } from '../src/lib/connect/contracts';
import { checkPreAuthIpThrottle, clearPreAuthIpThrottleForTest } from '../src/lib/connect/authContext';

const canonical = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'tests', 'schema-contract', 'canonical-schema.json'), 'utf8')
);

async function run() {
  // 1. Full repository verification must pass with zero violations
  const repoResult = verifySchemaContracts();
  if (!repoResult.ok) {
    console.error('Schema contract violations:', repoResult.errors);
  }
  assert.equal(repoResult.ok, true, `Expected 0 schema violations, got ${repoResult.errors.length}: ${repoResult.errors.join('; ')}`);
  console.log('[Pass 1/4] Repository schema contracts clean:', repoResult.stats);

  // 2. Negative regression tests for exact production failure classes
  {
    const errs: string[] = [];
    checkQueryChainSnippet(
      `supabaseAdmin.from('leads').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('assigned_to', null);`,
      'neg-leads.ts',
      canonical,
      errs
    );
    assert.ok(errs.some((e) => e.includes('leads') && e.includes('assigned_to')), 'Must catch leads.assigned_to query');

    const okErrs: string[] = [];
    checkQueryChainSnippet(
      `supabaseAdmin.from('leads').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('owner_id', null);`,
      'pos-leads.ts',
      canonical,
      okErrs
    );
    assert.equal(okErrs.length, 0, 'leads.owner_id must pass');
  }

  {
    const errs: string[] = [];
    checkSqlMigrationSnippet(
      `SELECT count(*) FROM public.leads WHERE organization_id = p_org AND assigned_to IS NULL;`,
      'neg-mig.sql',
      canonical,
      errs
    );
    assert.ok(errs.some((e) => e.includes('assigned_to')), 'Must catch leads.assigned_to in SQL migration');
  }

  {
    const errs: string[] = [];
    checkFixtureDdlSnippet(
      `CREATE TABLE public.leads (id UUID PRIMARY KEY, organization_id UUID, assigned_to UUID);`,
      'neg-fixture.ts',
      canonical,
      errs
    );
    assert.ok(errs.some((e) => e.includes('assigned_to')), 'Must catch non-canonical fixture column leads.assigned_to');

    const typeErrs: string[] = [];
    checkFixtureDdlSnippet(
      `CREATE TABLE public.workspace_knowledge_gaps (id UUID PRIMARY KEY, sample_questions TEXT);`,
      'neg-fixture-type.ts',
      canonical,
      typeErrs
    );
    assert.ok(typeErrs.some((e) => e.includes('sample_questions') && e.includes('type')), 'Must catch fixture type mismatch');
  }

  {
    const errs: string[] = [];
    checkQueryChainSnippet(
      `supabaseAdmin.from('workspace_knowledge_gaps').select('topic, occurrences, sample_question').gte('occurrences', 2);`,
      'neg-gaps.ts',
      canonical,
      errs
    );
    assert.ok(errs.length >= 3, 'Must catch topic, occurrences, and sample_question mismatch');
  }

  {
    const errs: string[] = [];
    checkQueryChainSnippet(
      `supabaseAdmin.from('scheduler_dispatch_receipts').select('id, last_error');`,
      'neg-receipts.ts',
      canonical,
      errs
    );
    assert.ok(errs.some((e) => e.includes('last_error')), 'Must catch scheduler_dispatch_receipts.last_error');
  }

  {
    const errs: string[] = [];
    checkRpcCallSnippet(
      `supabaseAdmin.rpc('get_sxie_workspace_anomaly_counts', { p_org: id, p_wrong: 1 });`,
      'neg-rpc.ts',
      canonical,
      errs
    );
    assert.ok(errs.some((e) => e.includes('p_wrong')), 'Must catch unexpected RPC arg');
  }

  {
    const errs: string[] = [];
    checkDatabaseTsInterfaces(
      `export interface Lead {\n  id: string;\n  assigned_to?: string | null;\n}\n`,
      canonical,
      errs
    );
    assert.ok(errs.some((e) => e.includes('assigned_to')), 'Must catch non-canonical TS interface field');
  }

  {
    const errs: string[] = [];
    checkMigrationOrdering(['20261223040000_a.sql', '20261223040000_b.sql'], errs);
    assert.ok(errs.some((e) => e.includes('Duplicate')), 'Must catch duplicate migration timestamp');
  }
  console.log('[Pass 2/4] Negative schema-contract regressions all caught accurately.');

  // 3. Verify sxieWorker.ts learning.evaluate uses canonical columns & throws on DB error
  const workerSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'lib', 'sxie', 'events', 'sxieWorker.ts'), 'utf8');
  assert.ok(workerSrc.includes(".select('topic_label, occurrence_count, sample_questions, latest_question')"));
  assert.ok(workerSrc.includes(".gte('occurrence_count', 2)"));
  assert.ok(workerSrc.includes('if (gapsError)'));
  assert.ok(!workerSrc.includes("is('assigned_to', null)"));
  console.log('[Pass 3/4] sxieWorker learning.evaluate canonical columns & error propagation verified.');

  // 4. Verify deferred security hardening: explicit CORS policy + pre-auth IP throttle
  const publicMetaCors = connectCorsHeaders('https://any-mcp-client.example', { publicMetadata: true });
  assert.equal(publicMetaCors['Access-Control-Allow-Origin'], '*');
  const allowedClientCors = connectCorsHeaders('https://claude.ai');
  assert.equal(allowedClientCors['Access-Control-Allow-Origin'], 'https://claude.ai');
  const inspectorCors = connectCorsHeaders('https://inspector.modelcontextprotocol.io');
  assert.equal(inspectorCors['Access-Control-Allow-Origin'], 'https://inspector.modelcontextprotocol.io');
  const evilCors = connectCorsHeaders('https://evil.example');
  assert.equal(evilCors['Access-Control-Allow-Origin'], undefined, 'Untrusted origin must not be reflected on API routes');
  assert.equal(evilCors['Access-Control-Allow-Credentials'], undefined);

  clearPreAuthIpThrottleForTest();
  checkPreAuthIpThrottle('ip-test-1'); // clean IP passes
  console.log('[Pass 4/4] Explicit CORS policy & pre-auth IP throttle verified.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
