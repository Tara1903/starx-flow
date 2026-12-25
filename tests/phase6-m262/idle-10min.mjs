// M26.2 Bounded >= 10-minute isolated local resource regression observation (visible + hidden tab separately).
// NEVER executes against production!
import { readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { ORG_A_ID, USERS, authUserPayload, makeToken } from '../phase6-m261/fixture.mjs';

const APP_URL = process.env.M262_APP_URL || 'http://127.0.0.1:3253';
const FIXTURE_URL = process.env.M262_FIXTURE_URL || 'http://127.0.0.1:3252';
const EVIDENCE_DIR = process.env.M262_EVIDENCE_DIR || path.join(process.cwd(), 'docs/phase-6-customer-experience/evidence/m26.2');
const BUILD_DIR = process.env.M262_BUILD_DIR || '';
const VISIBLE_MS = Number(process.env.M262_VISIBLE_MS || 300_000); // 5 minutes
const HIDDEN_MS = Number(process.env.M262_HIDDEN_MS || 300_000);   // 5 minutes

async function seedBrowserSession(context, page) {
  const u = USERS.owner;
  const tok = makeToken('owner');
  const nowSec = Math.floor(Date.now() / 1000);
  const sess = {
    access_token: tok,
    refresh_token: 'refresh-owner',
    expires_in: 86400,
    expires_at: nowSec + 86400,
    token_type: 'bearer',
    user: authUserPayload(u),
  };
  await context.addCookies([
    { name: 'sb-access-token', value: tok, url: APP_URL, sameSite: 'Lax' },
    { name: 'starx-workspace', value: `${u.id}.${ORG_A_ID}`, url: APP_URL, sameSite: 'Lax' },
  ]);
  await page.addInitScript((s) => {
    try {
      window.localStorage.setItem('sb-127-auth-token', JSON.stringify(s));
      window.localStorage.setItem('starx_theme', 'dark');
    } catch {
      // ignore
    }
  }, sess);
}

async function getFixtureStats() {
  const r = await fetch(`${FIXTURE_URL}/__fixture/stats`);
  return r.json();
}
async function resetFixtureStats() {
  await fetch(`${FIXTURE_URL}/__fixture/reset-stats`, { method: 'POST' });
}

function summarizeRequests(list) {
  const byPath = {};
  let authCalls = 0;
  let entitlementCalls = 0;
  let overviewCalls = 0;
  let writeCalls = 0;
  let wsAttempts = 0;
  for (const r of list) {
    byPath[r.path] = (byPath[r.path] || 0) + 1;
    if (r.type === 'ws') wsAttempts++;
    if (r.path.includes('/auth/')) authCalls++;
    if (r.path.includes('/entitlements')) entitlementCalls++;
    if (r.path.includes('/dashboard/overview')) overviewCalls++;
    if (r.method && !['GET', 'HEAD', 'OPTIONS'].includes(r.method)) writeCalls++;
  }
  const duplicates = Object.entries(byPath)
    .filter(([, c]) => c > 1)
    .reduce((acc, [p, c]) => ({ ...acc, [p]: c }), {});
  return {
    totalRequests: list.length,
    overviewCalls,
    authCalls,
    entitlementCalls,
    writeCalls,
    wsAttempts,
    byPath,
    duplicates,
  };
}

async function collectBundleSizes(buildRoot) {
  if (!buildRoot) return null;
  const staticChunksDir = path.join(buildRoot, '.next', 'static', 'chunks');
  try {
    const entries = await readdir(staticChunksDir, { withFileTypes: true });
    let totalJsBytes = 0;
    let jsFiles = 0;
    let largestChunk = { file: '', bytes: 0 };
    const walk = async (dir, rel = '') => {
      const items = await readdir(dir, { withFileTypes: true });
      for (const item of items) {
        const full = path.join(dir, item.name);
        const relName = path.join(rel, item.name);
        if (item.isDirectory()) {
          await walk(full, relName);
        } else if (item.name.endsWith('.js')) {
          const st = await stat(full);
          totalJsBytes += st.size;
          jsFiles++;
          if (st.size > largestChunk.bytes) largestChunk = { file: relName, bytes: st.size };
        }
      }
    };
    void entries;
    await walk(staticChunksDir);
    return { jsFiles, totalJsBytes, totalJsMiB: Number((totalJsBytes / (1024 * 1024)).toFixed(2)), largestChunk };
  } catch {
    return null;
  }
}

const startedAt = new Date().toISOString();
const browser = await chromium.launch({ headless: true });
let report;

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  const page = await ctx.newPage();
  await seedBrowserSession(ctx, page);

  const reqLog = [];
  let recording = false;
  page.on('request', (req) => {
    if (!recording) return;
    const url = req.url();
    if (url.startsWith(APP_URL) && url.includes('/api/')) {
      reqLog.push({ type: 'api', path: new URL(url).pathname, method: req.method(), ts: Date.now() });
    } else if (url.startsWith(FIXTURE_URL)) {
      reqLog.push({ type: 'supabase', path: new URL(url).pathname, method: req.method(), ts: Date.now() });
    }
  });
  page.on('websocket', (ws) => {
    if (!recording) return;
    reqLog.push({ type: 'ws', path: ws.url().split('?')[0], method: 'WS', ts: Date.now() });
  });

  // Initial load + settle
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(2000);

  // ── Phase A: Visible Tab Idle (5 minutes) ──
  console.log(`[M26.2 Idle] Starting VISIBLE tab observation (${VISIBLE_MS / 1000}s)...`);
  await resetFixtureStats();
  reqLog.length = 0;
  recording = true;
  const visStart = Date.now();
  await page.waitForTimeout(VISIBLE_MS);
  const visElapsedMs = Date.now() - visStart;
  recording = false;
  const visFixture = await getFixtureStats();
  const visibleSummary = {
    elapsedMs: visElapsedMs,
    elapsedMinutes: Number((visElapsedMs / 60000).toFixed(2)),
    ...summarizeRequests(reqLog),
    dbOps: visFixture.requests,
    dbByOp: visFixture.byOp,
    unchangedWrites: Object.entries(visFixture.byOp || {})
      .filter(([k]) => /^(POST|PATCH|PUT|DELETE)\b/i.test(k))
      .reduce((acc, [k, v]) => acc + Number(v), 0),
  };
  console.log(`[M26.2 Idle] VISIBLE complete: ${visibleSummary.totalRequests} reqs, ${visibleSummary.dbOps} DB ops, ${visibleSummary.wsAttempts} WS attempts.`);

  // ── Phase B: Hidden Tab Idle (5 minutes) ──
  console.log(`[M26.2 Idle] Starting HIDDEN tab observation (${HIDDEN_MS / 1000}s)...`);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(1000);
  await resetFixtureStats();
  reqLog.length = 0;
  recording = true;
  const hidStart = Date.now();
  await page.waitForTimeout(HIDDEN_MS);
  const hidElapsedMs = Date.now() - hidStart;
  recording = false;
  const hidFixture = await getFixtureStats();
  const hiddenSummary = {
    elapsedMs: hidElapsedMs,
    elapsedMinutes: Number((hidElapsedMs / 60000).toFixed(2)),
    ...summarizeRequests(reqLog),
    dbOps: hidFixture.requests,
    dbByOp: hidFixture.byOp,
    unchangedWrites: Object.entries(hidFixture.byOp || {})
      .filter(([k]) => /^(POST|PATCH|PUT|DELETE)\b/i.test(k))
      .reduce((acc, [k, v]) => acc + Number(v), 0),
  };
  console.log(`[M26.2 Idle] HIDDEN complete: ${hiddenSummary.totalRequests} reqs, ${hiddenSummary.dbOps} DB ops, ${hiddenSummary.wsAttempts} WS attempts.`);

  // Restore visibility & verify Conversations section respects hidden state (25s)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.goto(`${APP_URL}/dashboard?section=conversations`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await resetFixtureStats();
  reqLog.length = 0;
  recording = true;
  await page.waitForTimeout(25_000);
  recording = false;
  const convHiddenFixture = await getFixtureStats();
  const conversationsHidden25s = {
    elapsedMs: 25_000,
    ...summarizeRequests(reqLog),
    dbOps: convHiddenFixture.requests,
    dbByOp: convHiddenFixture.byOp,
  };

  await ctx.close();

  const bundleSizes = await collectBundleSizes(BUILD_DIR);

  report = {
    startedAt,
    completedAt: new Date().toISOString(),
    environment: 'isolated-local-pglite-no-prod',
    totalIdleMinutes: Number(((visElapsedMs + hidElapsedMs) / 60000).toFixed(2)),
    visibleOverview: visibleSummary,
    hiddenOverview: hiddenSummary,
    conversationsHidden25s,
    bundleSizes,
    phase51ComparisonNote:
      'Phase 5.1 T-07 targets: 0 hidden-tab presence/polling requests, 10s/30s adaptive inbox fallback when Realtime offline, 0 idle DB writes. Local fixture lacks /realtime/v1/websocket, so WS reconnect attempts occur unless hosted Supabase Realtime is connected.',
  };
} finally {
  await browser.close();
}

await writeFile(path.join(EVIDENCE_DIR, 'resource-10min-report.json'), JSON.stringify(report, null, 2));
console.log('[M26.2 Idle] Report written to resource-10min-report.json');
