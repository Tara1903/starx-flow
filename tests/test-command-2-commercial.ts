/**
 * StarX Command 2.0 — Phase 4 Commercial & Financial Verification
 * Verifies canonical Single Platform alignment, AI telemetry pricing,
 * AdminCharts synthetic-curve removal, BillingMarketplacePanel invoice rendering,
 * CSV neutralization, and PGlite schema checks for commercial migration.
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AI_REFERENCE_COSTS, CANONICAL_PLANS } from '../src/lib/plans';
import { getSettingsPlanActionMeta } from '../src/lib/billing/planButtons';
import { escapeCsvCell } from '../src/lib/command/csv';

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

async function main() {
  console.log('================================================================');
  console.log(' STARX COMMAND 2.0 — PHASE 4 COMMERCIAL SUITE');
  console.log('================================================================');

  check('CANONICAL_PLANS includes single_platform ($19/mo, $190/yr)', () => {
    assert.equal(CANONICAL_PLANS.single_platform.price, 19);
    assert.equal(CANONICAL_PLANS.single_platform.annualPrice, 190);
  });

  check('AI_REFERENCE_COSTS covers active NVIDIA and Gemini models', () => {
    assert.ok('nvidia/nemotron-3.5-lightning-30b-a3b' in AI_REFERENCE_COSTS);
    assert.ok('nvidia/nemotron-3.5-bolt-e4b' in AI_REFERENCE_COSTS);
    assert.ok('gemini-flash-lite-latest' in AI_REFERENCE_COSTS);
    assert.ok('gemini-3.8-flash' in AI_REFERENCE_COSTS);
  });

  check('planButtons displays accurate annual total label', () => {
    const meta = getSettingsPlanActionMeta({
      activePlanId: 'free',
      activeCycle: 'monthly',
      targetTierId: 'starter',
      targetCycle: 'annual',
      targetSinglePlatform: 'web_chat',
      hasActiveCreemSub: false,
    });
    assert.ok(meta.label.includes('$290/yr'), `Expected $290/yr in "${meta.label}"`);
  });

  check('CSV cell neutralizes spreadsheet formula injection', () => {
    const out = escapeCsvCell('=HYPERLINK("http://evil.example")');
    assert.ok(out.startsWith('"\'='));
  });

  const adminCharts = await readFile('src/components/admin/AdminCharts.tsx', 'utf8');
  check('AdminCharts removes hardcoded fake trend scales', () => {
    assert.ok(!adminCharts.includes('[0.42, 0.5, 0.58'));
    assert.ok(adminCharts.includes('Historical time-series unavailable'));
  });

  const billingPanel = await readFile('src/components/dashboard/BillingMarketplacePanel.tsx', 'utf8');
  check('BillingMarketplacePanel no longer hardcodes $0.00 USD invoice amount', () => {
    assert.ok(!billingPanel.includes('$0.00 USD'));
  });

  const adminPlans = await readFile('src/components/admin/AdminPlansView.tsx', 'utf8');
  check('AdminPlansView removes hardcoded Supabase project auth token key', () => {
    assert.ok(!adminPlans.includes('sb-iotuxpcqewdzvqzncpad-auth-token'));
  });

  const scopeDoc = await readFile('docs/development/APPROVED-1.0-SCOPE.md', 'utf8');
  check('APPROVED-1.0-SCOPE.md aligned to 7-day trial terms', () => {
    assert.ok(scopeDoc.includes('7-day trial terms'));
    assert.ok(!scopeDoc.includes('14-day trial terms'));
  });

  const commMigration = await readFile('supabase/migrations/20261220030000_starx_command_v2_commercial.sql', 'utf8');
  check('Commercial migration fixes 10→5 workspaces and enables RLS on new tables', () => {
    assert.ok(commMigration.includes('5 workspaces'));
    for (const tbl of ['catalog_price_versions', 'commercial_offers', 'commercial_offer_redemptions', 'commercial_reconciliation_runs']) {
      assert.ok(commMigration.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY`));
    }
  });

  const webhook = await readFile('src/lib/billing/creemWebhookHandler.ts', 'utf8');
  check('Creem webhook checks errors and reverses add-ons on refund/dispute', () => {
    assert.ok(webhook.includes("status: 'revoked'"));
    assert.ok(webhook.includes('graceRes?.error'));
    assert.ok(webhook.includes('addonCancelRes?.error'));
  });

  console.log(`\nPhase 4 Commercial Summary: ${passed} passed, 0 failed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
