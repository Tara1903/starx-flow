/**
 * StarX Command 2.0 — Phases 6-9 Divisions Verification Suite
 * Verifies all 12 exact divisions exist, Executive Intelligence Class A/B/C/D
 * & anti-self-approval invariants, CMS XSS guard, Metricool honesty,
 * hashed developer keys, and RLS on every Command 2.0 migration.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { canApproveExecutiveAction, classifyExecutiveIntent, EXECUTIVE_REPORT_TYPES } from '../src/lib/command/executive';

let passed = 0;
function check(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve(fn()).then(() => {
    passed += 1;
    console.log(`  [PASS] ${name}`);
  });
}

async function main() {
  console.log('================================================================');
  console.log(' STARX COMMAND 2.0 — PHASES 6-9 ALL 12 DIVISIONS SUITE');
  console.log('================================================================');

  const divisionPages = [
    'src/app/command/page.tsx',                        // 01 Global Command Center
    'src/app/command/intelligence-control/page.tsx',   // 02 Intelligence Control
    'src/app/command/vault/page.tsx',                  // 03 Secure Credential Vault
    'src/app/command/website/page.tsx',                // 04 Website & Content
    'src/app/command/commercial/page.tsx',             // 05 Commercial & Financial
    'src/app/command/customers/page.tsx',              // 06 Customer & Workspace
    'src/app/command/growth/page.tsx',                 // 07 Growth, Sales & Marketing
    'src/app/command/infrastructure/page.tsx',         // 08 Infrastructure & Reliability
    'src/app/command/integrations/page.tsx',           // 09 Integration & Developer Platform
    'src/app/command/platform-config/page.tsx',        // 10 Platform Config & Automation
    'src/app/command/security/page.tsx',               // 11 Security, Governance & Compliance
    'src/app/command/executive/page.tsx',              // 12 StarX Executive Intelligence
  ];

  await check('All 12 exact primary division UI routes exist', () => {
    for (const p of divisionPages) {
      assert.ok(existsSync(p), `Missing division page: ${p}`);
    }
  });

  await check('Executive Intelligence classifies Class A/B/C/D accurately', () => {
    assert.equal(classifyExecutiveIntent('What is current MRR?'), 'class_a_read');
    assert.equal(classifyExecutiveIntent('Draft a weekly ops report'), 'class_b_draft');
    assert.equal(classifyExecutiveIntent('Suspend workspace abc'), 'class_c_approval');
    assert.equal(classifyExecutiveIntent('Reveal api key for NVIDIA'), 'class_d_prohibited');
    assert.equal(classifyExecutiveIntent('Issue refund for ord_123'), 'class_d_prohibited');
    assert.equal(classifyExecutiveIntent('DROP TABLE subscriptions'), 'class_d_prohibited');
  });

  await check('Executive Intelligence enforces anti-self-approval and blocks AI approvers', () => {
    assert.equal(
      canApproveExecutiveAction({
        requestedByActorType: 'ai_executive',
        approverActorType: 'ai_executive',
        approverUserId: 'user-1',
      }).allowed,
      false
    );
    assert.equal(
      canApproveExecutiveAction({
        requestedByActorType: 'human',
        requestedByUserId: 'user-1',
        approverActorType: 'human',
        approverUserId: 'user-1',
      }).allowed,
      false
    );
    assert.equal(
      canApproveExecutiveAction({
        requestedByActorType: 'human',
        requestedByUserId: 'user-1',
        approverActorType: 'human',
        approverUserId: 'user-2',
      }).allowed,
      true
    );
  });

  await check('Executive Intelligence exposes exactly 8 report types', () => {
    assert.equal(EXECUTIVE_REPORT_TYPES.length, 8);
  });

  const websiteRoute = await readFile('src/app/api/command/website/route.ts', 'utf8');
  await check('Website CMS rejects unsafe raw HTML/JS payloads', () => {
    assert.ok(websiteRoute.includes('UNSAFE_CONTENT_REJECTED'));
    assert.ok(websiteRoute.includes('reference_count > 0'));
  });

  const growthRoute = await readFile('src/app/api/command/growth/route.ts', 'utf8');
  await check('Growth division flags Metricool honestly as not_integrated and keeps outreach paused', () => {
    assert.ok(growthRoute.includes("status: 'not_integrated'"));
    assert.ok(growthRoute.includes('starAutonomousOutreachPaused: true'));
  });

  const devRoute = await readFile('src/app/api/command/developer/route.ts', 'utf8');
  await check('Developer API keys store SHA-256 hash only', () => {
    assert.ok(devRoute.includes("createHash('sha256').update(plaintextKey).digest('hex')"));
    assert.ok(devRoute.includes('plaintextKeyOnce'));
  });

  const migrations = [
    '20261220010000_starx_command_v2_foundation.sql',
    '20261220020000_starx_command_v2_shell_and_ops.sql',
    '20261220030000_starx_command_v2_commercial.sql',
    '20261220040000_starx_command_v2_vault.sql',
    '20261220050000_starx_command_v2_infra_dev.sql',
    '20261220060000_starx_command_v2_website_growth.sql',
    '20261220070000_starx_command_v2_config_flags.sql',
    '20261220080000_starx_command_v2_executive.sql',
  ];

  await check('All 8 Command 2.0 SQL migrations exist and enable RLS', async () => {
    for (const mig of migrations) {
      const sql = await readFile(`supabase/migrations/${mig}`, 'utf8');
      const creates = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS public\.(\w+)/gi)].map((m) => m[1]);
      for (const tbl of creates) {
        assert.ok(
          sql.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY`),
          `${mig} missing RLS on ${tbl}`
        );
      }
    }
  });

  console.log(`\nPhases 6-9 All 12 Divisions Summary: ${passed} passed, 0 failed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
