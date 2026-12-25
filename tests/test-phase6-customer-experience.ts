import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function walk(dir: string, exts: string[]): string[] {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const p = path.join(full, entry.name);
    if (entry.isDirectory()) out.push(...walk(path.relative(ROOT, p), exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(path.relative(ROOT, p).replace(/\\/g, '/'));
  }
  return out;
}

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

check('No direct browser supabase mutations remain in src/store/ for M05 migrated actions', () => {
  const migrated = [
    'src/store/onboardingStore.ts',
    'src/store/agentStore.ts',
    'src/store/businessStore.ts',
  ];
  for (const rel of migrated) {
    const src = read(rel);
    assert.ok(!src.includes('supabase.from('), `Unexpected direct supabase.from in ${rel}`);
  }
  const authSrc = read('src/store/authStore.ts');
  assert.ok(!authSrc.includes("from('connected_channels')\n        .upsert"), 'Raw channel credential upsert must not happen in browser');
  assert.ok(!authSrc.includes(".from('workflows')"), 'authStore.fetchWorkflows must use /api/workflows');
  assert.ok(read('src/app/api/voice/simulate/route.ts').includes('FEATURE_DISABLED'), 'Voice simulate API must gate disabled flag');
  assert.ok(read('src/components/dashboard/DashboardShell.tsx').indexOf('<style>') === -1, 'DashboardShell must not inject competing inline <style>');
  for (const rel of walk('src/store', ['.ts', '.tsx'])) {
    const src = read(rel);
    const lines = src.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (line.includes('.from(') && /\.(insert|update|upsert|delete)\s*\(/.test(line)) {
        throw new Error(`Direct browser mutation found at ${rel}:${idx + 1}: ${line.trim()}`);
      }
      if (/supabase\.from\([^)]+\)\s*$/.test(line.trim())) {
        const next = (lines[idx + 1] || '').trim();
        if (/^\.(insert|update|upsert|delete)\s*\(/.test(next)) {
          throw new Error(`Direct multiline browser mutation at ${rel}:${idx + 1}: ${next}`);
        }
      }
    });
  }
});

check('No unscoped public Realtime channels in customer stores', () => {
  for (const rel of walk('src/store', ['.ts', '.tsx'])) {
    const src = read(rel);
    assert.ok(!src.includes("supabase.channel('public:"), `Unscoped channel in ${rel}`);
    assert.ok(!src.includes('supabase.channel("public:'), `Unscoped channel in ${rel}`);
  }
});

check('No stale EU-Central / 100% SLA / Ready for M27 / reload() regressions in customer UI', () => {
  const targets = [
    ...walk('src/app/dashboard', ['.ts', '.tsx']),
    ...walk('src/components/dashboard', ['.ts', '.tsx']),
    'src/components/MobileFloatingNavigation.tsx',
    'src/screens/dashboard/SettingsSection.tsx',
  ];
  const forbidden = [
    /EU-Central/i,
    /100% SLA/i,
    /Ready for M27/i,
    /Package Validated/i,
    /window\.location\.reload\(/,
    /api\/sales\/v1\/capabilities\?probe=1/,
  ];
  for (const rel of targets) {
    const src = read(rel);
    for (const re of forbidden) {
      assert.ok(!re.test(src), `Forbidden pattern ${re} matched in ${rel}`);
    }
  }
});

check('D-601 dashboard layout loads Geist + Geist_Mono with data-surface="dashboard"', () => {
  const layout = read('src/app/dashboard/layout.tsx');
  assert.ok(layout.includes('Geist') && layout.includes('Geist_Mono'));
  assert.ok(layout.includes('data-surface="dashboard"'));
  const globals = read('src/app/globals.css');
  assert.ok(globals.includes('[data-surface="dashboard"]'));
  assert.ok(globals.includes('--font-dashboard-sans'));
});

check('D-602 single AutopilotAssistant mount and Business OS distinction', () => {
  assert.ok(!read('src/app/dashboard/autopilot/page.tsx').includes('<AutopilotAssistant'));
  assert.ok(!read('src/screens/dashboard/DashboardLayout.tsx').includes('<AutopilotAssistant'));
  assert.ok(read('src/components/dashboard/DashboardShell.tsx').includes('<AutopilotAssistant'));
  assert.ok(read('src/screens/dashboard/BusinessOSSection.tsx').includes('/dashboard/autopilot'));
});

check('D-603 Voice AI simulation hidden behind default-off feature flag', () => {
  const flag = read('src/lib/featureFlags.ts');
  assert.ok(flag.includes("NEXT_PUBLIC_ENABLE_VOICE_SIMULATION === 'true'"));
  assert.ok(read('src/components/dashboard/DashboardSidebar.tsx').includes('VOICE_AI_SIMULATION_ENABLED'));
  assert.ok(read('src/screens/dashboard/DashboardLayout.tsx').includes('VOICE_AI_SIMULATION_ENABLED'));
  assert.ok(read('src/components/MobileFloatingNavigation.tsx').includes('VOICE_AI_SIMULATION_ENABLED'));
});

check('D-604 legacy ?section=agents redirects to canonical /dashboard/workforce', () => {
  const layout = read('src/screens/dashboard/DashboardLayout.tsx');
  assert.ok(layout.includes("activeSection === 'agents'"));
  assert.ok(layout.includes('/dashboard/workforce?'));
  assert.ok(read('src/app/dashboard/workforce/page.tsx').includes('params.get("view")'));
  assert.ok(read('src/lib/onboarding/smartChecklistService.ts').includes('/dashboard/workforce?view=employees'));
});

check('Canonical schema tables and columns used across Phase 6 APIs and stores', () => {
  const notif = read('src/app/api/notifications/route.ts');
  assert.ok(notif.includes("from('workspace_insights')") && !notif.includes('sxie_proactive_insights'));
  assert.ok(notif.includes("requiredRole: 'admin'") && notif.includes('enforceEntitlement'));
  const overview = read('src/app/api/dashboard/overview/route.ts');
  assert.ok(overview.includes("from('workspace_knowledge_gaps')") && !overview.includes("from('knowledge_gaps')"));
  assert.ok(overview.includes(".neq('status', 'completed')"));
  assert.ok(!overview.includes("'confirmed', 'pending'])") && !overview.includes("'processing', 'confirmed'])"));
  const logs = read('src/app/api/dashboard/logs/route.ts');
  assert.ok(logs.includes('timestamp') && !logs.includes('created_at'));
  assert.ok(logs.includes('503'));
  const memories = read('src/app/api/agents/memories/route.ts');
  assert.ok(!memories.includes('organization_id.is.null,user_id.eq'));
  assert.ok(memories.includes('503'));
  const search = read('src/app/api/search/route.ts');
  assert.ok(!search.includes('trigger_type'));
  assert.ok(!search.includes('€'));
  const authStore = read('src/store/authStore.ts');
  const fetchLogsBlock = authStore.slice(authStore.indexOf('fetchLogs: async (organizationId) =>'));
  assert.ok(fetchLogsBlock.includes(".eq('organization_id', organizationId)"));
  assert.ok(!fetchLogsBlock.includes("order('created_at'") && fetchLogsBlock.includes("order('timestamp'"));
});

check('WorkspaceContextProvider race guards, locale contract, and workforce non-loop fetch', () => {
  const ctx = read('src/components/workspace/WorkspaceContextProvider.tsx');
  assert.ok(ctx.includes('switchGenRef') && ctx.includes('switchAbortRef') && ctx.includes('result.data?.workspace?.id'));
  const wsRoute = read('src/app/api/team/workspaces/route.ts');
  assert.ok(wsRoute.includes('timezone:') && wsRoute.includes('currency:'));
  const wf = read('src/app/dashboard/workforce/page.tsx');
  assert.ok(wf.includes('memAgentIdRef'));
  const bell = read('src/components/dashboard/NotificationBell.tsx');
  assert.ok(bell.includes('reqGenRef') && bell.includes('AbortController'));
});

check('M05 proxy covers /dashboard/:path* and connect page uses semantic light/dark tokens', () => {
  assert.ok(read('src/proxy.ts').includes("'/dashboard/:path*'"));
  const connect = read('src/app/dashboard/connect/page.tsx');
  assert.ok(!connect.includes('dark:bg-zinc-900'));
});

check('M03 GlassSheet and GlassTooltip accessibility contracts', () => {
  const sheet = read('src/components/ui/GlassSheet.tsx');
  assert.ok(sheet.includes('createPortal') && sheet.includes('role="dialog"') && sheet.includes('aria-modal="true"'));
  const tip = read('src/components/ui/GlassTooltip.tsx');
  assert.ok(tip.includes('aria-describedby') && tip.includes('Escape'));
});

console.log(`\n[PASS] Phase 6 customer experience verification: ${passed}/${passed} checks passed.`);
