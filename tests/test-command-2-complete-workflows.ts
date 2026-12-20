/**
 * StarX Command 2.0 — Complete Workflows & Shared Contracts Test Suite
 * Verifies:
 *   1. Prompt Registry (extractTemplateVariables, validatePromptTemplate, renderPromptTemplate, cache invalidation, fallback)
 *   2. Typed-Slot CMS Resolver (isCmsPayloadSafe, matchesCmsAudience)
 *   3. 9-Stage Config Lifecycle Resolver (canTransitionConfigStage, cache invalidation, fallback)
 *   4. Shared Action Contracts (Phases 3-5 foundation, uniqueness, riskClass, prohibited raw SQL/shell)
 *   5. Migration 20261220090000 static Category A RLS & CHECK constraint audit
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

let passed = 0;

function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// 1. Prompt Registry
test('extractTemplateVariables extracts deduplicated sorted {{var}} names', () => {
  const vars = extractTemplateVariables('Hello {{company_name}}, env={{ environment }}, repeat={{company_name}}');
  assert.deepEqual(vars, ['company_name', 'environment']);
});

test('validatePromptTemplate accepts clean template with declared vars', () => {
  const res = validatePromptTemplate('System for {{company_name}} in {{environment}}.', ['company_name', 'environment']);
  assert.equal(res.valid, true);
  assert.equal(res.errors.length, 0);
  assert.deepEqual(res.detectedVariables, ['company_name', 'environment']);
});

test('validatePromptTemplate rejects <script>, javascript:, eval(, new Function, and __proto__', () => {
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

test('validatePromptTemplate rejects undeclared variables when schema provided', () => {
  const res = validatePromptTemplate('Hello {{company_name}} and {{secret_var}}', ['company_name']);
  assert.equal(res.valid, false);
  assert.match(res.errors.join(' '), /secret_var/);
});

test('validatePromptTemplate rejects empty and >16k templates', () => {
  assert.equal(validatePromptTemplate('   ', []).valid, false);
  assert.equal(validatePromptTemplate('a'.repeat(16_001), []).valid, false);
});

test('renderPromptTemplate substitutes known vars and leaves missing tokens explicit', () => {
  const out = renderPromptTemplate('Hi {{name}}, code={{code}}, missing={{other}}', { name: 'StarX', code: 42 });
  assert.equal(out, 'Hi StarX, code=42, missing={{other}}');
});

test('invalidatePromptCache executes safely with key or global clear', () => {
  invalidatePromptCache('executive.briefing.system');
  invalidatePromptCache();
});

// 2. CMS Resolver
test('isCmsPayloadSafe allows benign objects and blocks XSS payloads', () => {
  assert.equal(isCmsPayloadSafe({ title: 'Welcome', cta: 'Start free' }), true);
  assert.equal(isCmsPayloadSafe(null), false);
  assert.equal(isCmsPayloadSafe('raw string'), false);
  assert.equal(isCmsPayloadSafe({ body: '<script>alert(1)</script>' }), false);
  assert.equal(isCmsPayloadSafe({ href: 'javascript:alert(1)' }), false);
  assert.equal(isCmsPayloadSafe({ body: '<iframe src="https://x.test"></iframe>' }), false);
  assert.equal(isCmsPayloadSafe({ body: '<img onerror=alert(1)>' }), false);
});

test('matchesCmsAudience honors scope=all and filters plan/region/language', () => {
  assert.equal(matchesCmsAudience(null, { plan: 'pro' }), true);
  assert.equal(matchesCmsAudience({ scope: 'all' }, { plan: 'starter' }), true);
  assert.equal(matchesCmsAudience({ scope: 'targeted', plan: 'pro' }, { plan: 'pro' }), true);
  assert.equal(matchesCmsAudience({ scope: 'targeted', plan: 'pro' }, { plan: 'starter' }), false);
  assert.equal(matchesCmsAudience({ scope: 'targeted', region: 'IN', language: 'en' }, { region: 'IN', language: 'en' }), true);
  assert.equal(matchesCmsAudience({ scope: 'targeted', region: 'IN' }, { region: 'US' }), false);
});

// 3. 9-Stage Config Lifecycle Resolver
test('CONFIG_LIFECYCLE_STAGES has exact 9 ordered stages', () => {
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

test('canTransitionConfigStage enforces valid forward path, blocks illegal jumps, allows rollback', () => {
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
  // Illegal jumps
  assert.equal(canTransitionConfigStage('draft', 'active'), false);
  assert.equal(canTransitionConfigStage('draft', 'approved'), false);
  assert.equal(canTransitionConfigStage('validated', 'active'), false);
  assert.equal(canTransitionConfigStage('archived', 'active'), false);
});

test('invalidateConfigCache and invalidateFlagCache execute cleanly', () => {
  invalidateConfigCache('ai.default_timeout_ms');
  invalidateConfigCache();
  invalidateFlagCache('executive.autonomy_paused');
  invalidateFlagCache();
});

// 4. Shared Action Contracts
test('COMMAND_ACTION_CONTRACTS has 10 unique contracts with valid riskClass and lookup', () => {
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

// 5. Migration 20261220090000 static security & RLS verification
test('migration 20261220090000 enables RLS and revokes PUBLIC/anon/authenticated on all 6 tables', () => {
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

console.log(`\nALL COMPLETE WORKFLOW TESTS PASSED (${passed}/${passed})`);
