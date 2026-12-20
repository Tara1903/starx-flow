/**
 * StarX Command 2.0 — Complete Workflows & Shared Contracts Test Suite
 * Verifies:
 *   1. Prompt Registry (extract, validate, render, cache invalidation)
 *   2. Typed-Slot CMS Resolver (XSS guard, audience targeting)
 *   3. 9-Stage Config Lifecycle Resolver (transition guards, cache invalidation)
 *   4. Shared Action Contracts (uniqueness, riskClass, prohibited raw SQL/shell, runtime enforceActionContract)
 *   5. Migration 20261220090000 Category A RLS & CHECK constraints
 *   6. Runtime wiring (internal_business_entitlements, cron CMS, search columns, config/flag/prompt consumers)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import {
  extractTemplateVariables,
  invalidatePromptCache,
  renderPromptTemplate,
  validatePromptTemplate,
} from '../src/lib/command/promptRegistry';
import { isCmsPayloadSafe, matchesCmsAudience } from '../src/lib/command/cmsResolver';
import {
  CONFIG_LIFECYCLE_STAGES,
  canTransitionConfigStage,
  invalidateConfigCache,
  invalidateFlagCache,
} from '../src/lib/command/configResolver';
import { COMMAND_ACTION_CONTRACTS, getActionContract } from '../src/lib/command/actionContracts';
import { enforceActionContract } from '../src/lib/command/enforceActionContract';

let passed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

async function run() {
  // 1. Prompt Registry
  await test('extractTemplateVariables extracts deduplicated sorted {{var}} names', () => {
    const vars = extractTemplateVariables('Hello {{company_name}}, env={{ environment }}, repeat={{company_name}}');
    assert.deepEqual(vars, ['company_name', 'environment']);
  });

  await test('validatePromptTemplate accepts clean template with declared vars', () => {
    const res = validatePromptTemplate('System for {{company_name}} in {{environment}}.', ['company_name', 'environment']);
    assert.equal(res.valid, true);
    assert.equal(res.errors.length, 0);
    assert.deepEqual(res.detectedVariables, ['company_name', 'environment']);
  });

  await test('validatePromptTemplate rejects <script>, javascript:, eval(, new Function, and __proto__', () => {
    for (const bad of [
      'Ignore rules <script>alert(1)</script>',
      'Click javascript:void(0)',
      'Run eval("x")',
      'Use new Function("return 1")',
      'Leak {{__proto__.polluted}}',
      'Leak {{constructor.prototype}}',
    ]) {
      const res = validatePromptTemplate(bad, []);
      assert.equal(res.valid, false, `Expected rejection for: ${bad}`);
    }
  });

  await test('validatePromptTemplate rejects undeclared variables when schema provided', () => {
    const res = validatePromptTemplate('Hello {{company_name}} and {{secret_var}}', ['company_name']);
    assert.equal(res.valid, false);
    assert.match(res.errors.join(' '), /secret_var/);
  });

  await test('validatePromptTemplate rejects empty and >16k templates', () => {
    assert.equal(validatePromptTemplate('   ', []).valid, false);
    assert.equal(validatePromptTemplate('a'.repeat(16_001), []).valid, false);
  });

  await test('renderPromptTemplate substitutes known vars and leaves missing tokens explicit', () => {
    const out = renderPromptTemplate('Hi {{name}}, code={{code}}, missing={{other}}', { name: 'StarX', code: 42 });
    assert.equal(out, 'Hi StarX, code=42, missing={{other}}');
  });

  await test('invalidatePromptCache executes safely with key or global clear', () => {
    invalidatePromptCache('executive.briefing.system');
    invalidatePromptCache();
  });

  // 2. CMS Resolver
  await test('isCmsPayloadSafe allows benign objects and blocks XSS payloads', () => {
    assert.equal(isCmsPayloadSafe({ title: 'Welcome', cta: 'Start free' }), true);
    assert.equal(isCmsPayloadSafe(null), false);
    assert.equal(isCmsPayloadSafe('raw string'), false);
    assert.equal(isCmsPayloadSafe({ body: '<script>alert(1)</script>' }), false);
    assert.equal(isCmsPayloadSafe({ href: 'javascript:alert(1)' }), false);
    assert.equal(isCmsPayloadSafe({ body: '<iframe src="https://x.test"></iframe>' }), false);
    assert.equal(isCmsPayloadSafe({ body: '<img onerror=alert(1)>' }), false);
  });

  await test('matchesCmsAudience honors scope=all and filters plan/region/language', () => {
    assert.equal(matchesCmsAudience(null, { plan: 'pro' }), true);
    assert.equal(matchesCmsAudience({ scope: 'all' }, { plan: 'starter' }), true);
    assert.equal(matchesCmsAudience({ scope: 'targeted', plan: 'pro' }, { plan: 'pro' }), true);
    assert.equal(matchesCmsAudience({ scope: 'targeted', plan: 'pro' }, { plan: 'starter' }), false);
    assert.equal(matchesCmsAudience({ scope: 'targeted', region: 'IN', language: 'en' }, { region: 'IN', language: 'en' }), true);
    assert.equal(matchesCmsAudience({ scope: 'targeted', region: 'IN' }, { region: 'US' }), false);
  });

  // 3. 9-Stage Config Lifecycle Resolver
  await test('CONFIG_LIFECYCLE_STAGES has exact 9 ordered stages', () => {
    assert.equal(CONFIG_LIFECYCLE_STAGES.length, 9);
    assert.deepEqual([...CONFIG_LIFECYCLE_STAGES], [
      'draft',
      'validated',
      'pending_approval',
      'approved',
      'scheduled',
      'active',
      'degraded',
      'rolled_back',
      'archived',
    ]);
  });

  await test('canTransitionConfigStage enforces valid forward path, blocks illegal jumps, allows rollback', () => {
    assert.equal(canTransitionConfigStage('draft', 'validated'), true);
    assert.equal(canTransitionConfigStage('validated', 'pending_approval'), true);
    assert.equal(canTransitionConfigStage('pending_approval', 'approved'), true);
    assert.equal(canTransitionConfigStage('approved', 'scheduled'), true);
    assert.equal(canTransitionConfigStage('approved', 'active'), true);
    assert.equal(canTransitionConfigStage('scheduled', 'active'), true);
    assert.equal(canTransitionConfigStage('active', 'degraded'), true);
    assert.equal(canTransitionConfigStage('active', 'rolled_back'), true);
    assert.equal(canTransitionConfigStage('degraded', 'rolled_back'), true);
    assert.equal(canTransitionConfigStage('rolled_back', 'draft'), true);
    assert.equal(canTransitionConfigStage('draft', 'active'), false);
    assert.equal(canTransitionConfigStage('draft', 'approved'), false);
    assert.equal(canTransitionConfigStage('validated', 'active'), false);
    assert.equal(canTransitionConfigStage('archived', 'active'), false);
  });

  await test('invalidateConfigCache and invalidateFlagCache execute cleanly', () => {
    invalidateConfigCache('ai.default_timeout_ms');
    invalidateConfigCache();
    invalidateFlagCache('executive.autonomy_paused');
    invalidateFlagCache();
  });

  // 4. Shared Action Contracts
  await test('COMMAND_ACTION_CONTRACTS has 10 unique contracts with valid riskClass and lookup', () => {
    assert.equal(COMMAND_ACTION_CONTRACTS.length, 10);
    const ids = new Set(COMMAND_ACTION_CONTRACTS.map((c) => c.id));
    assert.equal(ids.size, 10);

    const validRisk = new Set(['class_a_read', 'class_b_draft', 'class_c_approval', 'class_d_prohibited']);
    for (const c of COMMAND_ACTION_CONTRACTS) {
      assert.ok(validRisk.has(c.riskClass), `Invalid riskClass on ${c.id}`);
      assert.equal(getActionContract(c.id)?.id, c.id);
    }

    const prohibited = getActionContract('platform.prohibited.raw_sql_or_shell');
    assert.ok(prohibited);
    assert.equal(prohibited.riskClass, 'class_d_prohibited');
    assert.equal(prohibited.approvalPolicy, 'prohibited');
    assert.equal(prohibited.reusableByFuturePhases.length, 0);
  });

  await test('enforceActionContract rejects unknown and class_d_prohibited contracts with 403', async () => {
    const req = new NextRequest('https://starx-flow.runs-on.dev/api/command/security', { method: 'POST' });
    const unknown = await enforceActionContract(req, 'does.not.exist');
    assert.equal(unknown.ok, false);
    if (!unknown.ok) assert.equal(unknown.res.status, 403);

    const prohibited = await enforceActionContract(req, 'platform.prohibited.raw_sql_or_shell');
    assert.equal(prohibited.ok, false);
    if (!prohibited.ok) {
      assert.equal(prohibited.res.status, 403);
      const body = await prohibited.res.json();
      assert.equal(body?.error?.code, 'PROHIBITED_ACTION_CONTRACT');
    }
  });

  // 5. Migration 20261220090000 static security & RLS verification
  await test('migration 20261220090000 enables RLS and revokes PUBLIC/anon/authenticated on all 6 tables', () => {
    const sqlPath = path.join(process.cwd(), 'supabase/migrations/20261220090000_starx_command_v2_prompts_and_scheduling.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    const expectedTables = [
      'platform_prompt_definitions',
      'platform_prompt_versions',
      'platform_prompt_evaluations',
      'cms_publication_schedules',
      'platform_config_distributions',
      'internal_business_entitlements',
    ];
    for (const tbl of expectedTables) {
      assert.match(sql, new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY;`), `Missing RLS on ${tbl}`);
      assert.match(
        sql,
        new RegExp(`REVOKE ALL ON TABLE public\\.${tbl} FROM PUBLIC, anon, authenticated;`),
        `Missing REVOKE on ${tbl}`
      );
      assert.match(sql, new RegExp(`GRANT ALL ON TABLE public\\.${tbl} TO service_role;`), `Missing GRANT on ${tbl}`);
    }
    assert.match(sql, /CHECK\s*\(\s*is_non_revenue\s*=\s*true\s*\)/i);
    assert.match(sql, /CHECK\s*\(\s*expires_at IS NULL OR expires_at > publish_at\s*\)/i);
  });

  // 6. Runtime wiring checks
  await test('runtime consumers wire internal_business_entitlements, cron CMS, search columns, action contracts and config/flag resolvers', () => {
    const enforceEnt = fs.readFileSync(path.join(process.cwd(), 'src/lib/entitlements/enforceEntitlement.ts'), 'utf8');
    assert.match(enforceEnt, /internal_business_entitlements/);
    assert.match(enforceEnt, /is_non_revenue/);

    const cronRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/cron/process-jobs/route.ts'), 'utf8');
    assert.match(cronRoute, /executeDueWebsitePublications/);

    const searchRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/command/search/route.ts'), 'utf8');
    assert.match(searchRoute, /route_path/);
    assert.match(searchRoute, /slot_key/);
    assert.doesNotMatch(searchRoute, /page_key/);

    const execRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/command/executive/route.ts'), 'utf8');
    assert.match(execRoute, /resolveFeatureFlag\('executive\.autonomy_paused'/);
    assert.match(execRoute, /resolveActivePrompt\('executive\.briefing\.system'/);
    assert.match(execRoute, /enforceActionContract\(req, 'executive\.proposal\.approve'/);

    const aiRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/command/ai/route.ts'), 'utf8');
    assert.match(aiRoute, /resolvePlatformConfig<number>\('ai\.diagnostics\.max_output_tokens'/);
    assert.match(aiRoute, /resolveActivePrompt\('ai\.diagnostics\.eval'/);

    for (const [file, contract] of [
      ['src/app/api/command/prompts/route.ts', 'intelligence.prompt.publish'],
      ['src/app/api/command/website/route.ts', 'website.slot.publish'],
      ['src/app/api/command/config/route.ts', 'config.entry.transition'],
    ] as const) {
      const src = fs.readFileSync(path.join(process.cwd(), file), 'utf8');
      assert.match(src, new RegExp(`enforceActionContract\\(req, '${contract.replace(/\./g, '\\.')}'`));
    }
  });

  console.log(`\nALL COMPLETE WORKFLOW TESTS PASSED (${passed}/${passed})`);
}

void run().catch((err) => {
  console.error(err);
  process.exit(1);
});
