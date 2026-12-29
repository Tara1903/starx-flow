// M26.1 Authenticated Playwright visual, responsive, accessibility, workspace-switch & resource QA.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { ORG_A_ID, ORG_B_ID, USERS, authUserPayload, makeToken } from './fixture.mjs';

const APP_URL = process.env.M261_APP_URL || 'http://127.0.0.1:3253';
const FIXTURE_URL = process.env.M261_FIXTURE_URL || 'http://127.0.0.1:3252';
const EVIDENCE_DIR = process.env.M261_EVIDENCE_DIR || path.join(process.cwd(), 'docs/phase-6-customer-experience/evidence/m26.1');

await mkdir(path.join(EVIDENCE_DIR, 'screenshots'), { recursive: true });

const VIEWS = [
  { id: 'business-os', path: '/dashboard?section=overview' },
  { id: 'inbox', path: '/dashboard?section=conversations' },
  { id: 'crm', path: '/dashboard?section=crm' },
  { id: 'calendar', path: '/dashboard?section=calendar' },
  { id: 'orders', path: '/dashboard?section=orders' },
  { id: 'tasks', path: '/dashboard?section=tasks' },
  { id: 'workforce', path: '/dashboard/workforce' },
  { id: 'autopilot', path: '/dashboard/autopilot' },
  { id: 'automation', path: '/dashboard?section=workflows' },
  { id: 'knowledge', path: '/dashboard?section=knowledge' },
  { id: 'analytics', path: '/dashboard?section=analytics' },
  { id: 'connect', path: '/dashboard/connect' },
  { id: 'integrations', path: '/dashboard?section=integrations' },
  { id: 'settings', path: '/dashboard?section=settings' },
  { id: 'billing', path: '/dashboard?section=settings' },
  { id: 'onboarding', path: '/setup/account' },
];

const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900, allViews: true },
  { name: '1280x720', width: 1280, height: 720, allViews: false },
  { name: '768x1024', width: 768, height: 1024, allViews: false },
  { name: '390x844', width: 390, height: 844, allViews: false },
  { name: '360x740', width: 360, height: 740, allViews: false },
];
const CORE_VIEWS = ['business-os', 'inbox', 'workforce', 'autopilot', 'connect'];

async function seedBrowserSession(context, page, userKey, orgId, theme = 'dark') {
  const u = USERS[userKey];
  const tok = makeToken(userKey);
  const nowSec = Math.floor(Date.now() / 1000);
  const sessionObj = {
    access_token: tok,
    refresh_token: `refresh-${userKey}`,
    expires_in: 86400,
    expires_at: nowSec + 86400,
    token_type: 'bearer',
    user: authUserPayload(u),
  };
  await context.addCookies([
    { name: 'sb-access-token', value: tok, url: APP_URL, sameSite: 'Lax' },
    { name: 'starx-workspace', value: `${u.id}.${orgId}`, url: APP_URL, sameSite: 'Lax' },
  ]);
  await page.addInitScript(
    ({ sess, chosenTheme }) => {
      try {
        window.localStorage.setItem('sb-127-auth-token', JSON.stringify(sess));
        window.localStorage.setItem('starx_theme', chosenTheme);
      } catch {
        // ignore
      }
      const apply = () => {
        if (document.documentElement) {
          document.documentElement.classList.toggle('dark', chosenTheme === 'dark');
        }
      };
      if (document.documentElement) apply();
      else document.addEventListener('DOMContentLoaded', apply, { once: true });
    },
    { sess: sessionObj, chosenTheme: theme }
  );
}

async function applyTheme(page, theme) {
  await page.evaluate((t) => {
    try {
      window.localStorage.setItem('starx_theme', t);
    } catch {
      // ignore
    }
    if (document.documentElement) {
      document.documentElement.classList.toggle('dark', t === 'dark');
    }
  }, theme);
}

async function getFixtureStats() {
  const r = await fetch(`${FIXTURE_URL}/__fixture/stats`);
  return r.json();
}
async function resetFixtureStats() {
  await fetch(`${FIXTURE_URL}/__fixture/reset-stats`, { method: 'POST' });
}

const report = {
  captures: [],
  overflowFailures: [],
  consoleErrors: [],
  pageErrors: [],
  layoutChecks: {},
  a11yChecks: {},
  nonAdminNotifCheck: {},
  workspaceSwitchCheck: {},
  resourceMetrics: {},
};

const browser = await chromium.launch({ headless: true });

try {
  // ── 1. Desktop 1440×900 — ALL 16 route views + 3 overlays (Search, Notifications, AI Assistant) in Dark + Light ──
  const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  const page = await desktopCtx.newPage();
  page.setDefaultTimeout(15000);
  await seedBrowserSession(desktopCtx, page, 'owner', ORG_A_ID, 'dark');

  const reqLog = [];
  page.on('request', (req) => {
    if (req.url().startsWith(APP_URL) && req.url().includes('/api/')) {
      reqLog.push({ path: new URL(req.url()).pathname, method: req.method(), ts: Date.now() });
    }
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!/favicon|Failed to load resource: the server responded with a status of 404/i.test(txt)) {
        report.consoleErrors.push({ url: page.url(), text: txt.slice(0, 300) });
      }
    }
  });
  page.on('pageerror', (err) => {
    report.pageErrors.push({ url: page.url(), text: String(err.message || err).slice(0, 300) });
  });

  // Resource efficiency baseline on initial Business OS load
  await resetFixtureStats();
  reqLog.length = 0;
  const loadStart = Date.now();
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await page.waitForTimeout(800);
  const initialLoadMs = Date.now() - loadStart;
  const initialFixture = await getFixtureStats();
  report.resourceMetrics.initialDashboard = {
    loadMs: initialLoadMs,
    apiRequests: reqLog.length,
    apiBreakdown: reqLog.reduce((a, r) => ((a[r.path] = (a[r.path] || 0) + 1), a), {}),
    dbOps: initialFixture.requests,
    dbBreakdown: initialFixture.byOp,
  };

  // Canonical sidebar clearance check (collapsed / expanded)
  const clearance = await page.evaluate(() => {
    const el = document.querySelector('.dashboard-content-expanded, .dashboard-content-collapsed');
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { className: el.className, paddingLeft: cs.paddingLeft };
  });
  report.layoutChecks.desktopInitialClearance = clearance;

  // Check sidebar collapse toggle if present
  const collapseBtn = page.getByRole('button', { name: /collapse sidebar/i }).first();
  if (await collapseBtn.isVisible().catch(() => false)) {
    await collapseBtn.click();
    await page.waitForTimeout(300);
    report.layoutChecks.desktopCollapsedClearance = await page.evaluate(() => {
      const el = document.querySelector('.dashboard-content-collapsed');
      return el ? getComputedStyle(el).paddingLeft : null;
    });
    const expandBtn = page.getByRole('button', { name: /expand sidebar/i }).first();
    if (await expandBtn.isVisible().catch(() => false)) {
      await expandBtn.click();
      await page.waitForTimeout(300);
    }
  }

  // Capture all 16 route views (dark + light at 1440×900)
  for (const v of VIEWS) {
    await page.goto(`${APP_URL}${v.path}`, { waitUntil: 'domcontentloaded' });
    if (v.id !== 'onboarding') {
      await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
    }
    await page.waitForTimeout(700);
    for (const theme of ['dark', 'light']) {
      await applyTheme(page, theme);
      await page.waitForTimeout(450);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        hasH1: Boolean(document.querySelector('h1')),
        title: document.title,
      }));
      if (metrics.scrollWidth > metrics.clientWidth + 2) {
        report.overflowFailures.push({ view: v.id, viewport: '1440x900', theme, ...metrics });
      }
      const file = path.join(EVIDENCE_DIR, 'screenshots', `${v.id}-1440x900-${theme}.png`);
      await page.screenshot({ path: file, fullPage: false });
      report.captures.push({ view: v.id, viewport: '1440x900', theme, file: path.basename(file) });
    }
  }

  // Capture 3 interactive overlays on Business OS (Search, Notifications, AI Assistant)
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);
  await applyTheme(page, 'dark');

  // Notifications overlay + Escape check
  const bellBtn = page.getByTestId('topbar-notifications-btn');
  if (await bellBtn.isVisible().catch(() => false)) {
    await bellBtn.click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'overlay-notifications-1440x900-dark.png') });
    await applyTheme(page, 'light');
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'overlay-notifications-1440x900-light.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    report.a11yChecks.notificationEscapeClosed = !(await page.getByRole('dialog', { name: /workspace notifications/i }).isVisible().catch(() => false));
  }

  // Global Search (Command Center) overlay + Escape check
  await applyTheme(page, 'dark');
  const searchBtn = page.getByRole('button', { name: /search|command/i }).first();
  if (await searchBtn.isVisible().catch(() => false)) {
    await searchBtn.click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'overlay-search-1440x900-dark.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    report.a11yChecks.searchOverlayTested = true;
  }

  // AI Assistant overlay
  const assistantBtn = page.getByRole('button', { name: /autopilot|assistant|ask/i }).last();
  if (await assistantBtn.isVisible().catch(() => false)) {
    await assistantBtn.click().catch(() => undefined);
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'overlay-assistant-1440x900-dark.png') });
    await page.keyboard.press('Escape');
  }

  // Idle 5s resource measurement (no polling storm)
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await page.waitForTimeout(1500);
  await resetFixtureStats();
  reqLog.length = 0;
  await page.waitForTimeout(5000);
  const idleFixture = await getFixtureStats();
  report.resourceMetrics.idle5s = {
    apiRequests: reqLog.length,
    dbOps: idleFixture.requests,
  };

  // Aggressive workspace switching test (Org A → Org B → Org A) with zero deadlock & currency check
  await resetFixtureStats();
  reqLog.length = 0;
  await fetch(`${FIXTURE_URL}/__fixture/inject-delay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'GET leads', ms: 400 }),
  });
  const ownerTok = makeToken('owner');
  const switchResult = await page.evaluate(
    async ({ orgA, orgB, tok }) => {
      const doSwitch = async (id) => {
        const res = await fetch('/api/team/workspaces', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({ action: 'select', organizationId: id }),
        });
        return res.status;
      };
      const s1 = await doSwitch(orgB);
      const ovB = await fetch('/api/dashboard/overview', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${tok}`, 'x-organization-id': orgB },
      }).then((r) => r.json());
      const s2 = await doSwitch(orgA);
      const ovA = await fetch('/api/dashboard/overview', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${tok}`, 'x-organization-id': orgA },
      }).then((r) => r.json());
      return { s1, currencyB: ovB?.locale?.currency, s2, currencyA: ovA?.locale?.currency };
    },
    { orgA: ORG_A_ID, orgB: ORG_B_ID, tok: ownerTok }
  );
  await fetch(`${FIXTURE_URL}/__fixture/inject-delay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clear: true }),
  });
  report.workspaceSwitchCheck = switchResult;

  // Baseline a11y audit on Business OS
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(700);
  report.a11yChecks.businessOs = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button')];
    const unnamedButtons = buttons.filter((b) => {
      const text = (b.textContent || '').trim();
      const aria = b.getAttribute('aria-label') || b.getAttribute('aria-labelledby') || b.getAttribute('title') || '';
      return !text && !aria;
    }).length;
    const imgs = [...document.querySelectorAll('img')];
    const missingAlt = imgs.filter((i) => !i.hasAttribute('alt')).length;
    const landmarks = {
      nav: document.querySelectorAll('nav').length,
      main: document.querySelectorAll('main, [role="region"]').length,
      header: document.querySelectorAll('header').length,
    };
    const h1Count = document.querySelectorAll('h1').length;
    return { totalButtons: buttons.length, unnamedButtons, missingAlt, landmarks, h1Count };
  });

  await desktopCtx.close();

  // ── 2. Non-Admin (staff) Notification Click-Through Regression Check ──
  const staffCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, colorScheme: 'dark' });
  const staffPage = await staffCtx.newPage();
  await seedBrowserSession(staffCtx, staffPage, 'staff', ORG_A_ID, 'dark');
  await staffPage.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'domcontentloaded' });
  const staffBell = staffPage.getByTestId('topbar-notifications-btn');
  await staffBell.waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  if (await staffBell.isVisible().catch(() => false)) {
    await staffBell.click();
    await staffPage.waitForTimeout(600);
    const markAllVisible = await staffPage.getByRole('button', { name: /mark notices read/i }).isVisible().catch(() => false);
    const notifItem = staffPage.getByRole('button', { name: /Aurora cleaning slot follow-up queued/i });
    const itemVisible = await notifItem.isVisible().catch(() => false);
    let navigated = false;
    if (itemVisible) {
      await notifItem.click();
      await staffPage.waitForTimeout(600);
      navigated = staffPage.url().includes('/dashboard/autopilot');
    }
    report.nonAdminNotifCheck = { markAllHiddenForStaff: !markAllVisible, itemVisible, navigated, finalUrl: staffPage.url() };
  }
  await staffCtx.close();

  // ── 3. Responsive Matrix (1280×720, 768×1024, 390×844, 360×740) + Reduced Motion ──
  for (const vp of VIEWPORTS.filter((v) => !v.allViews)) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: vp.width <= 390 ? 'dark' : 'light',
      reducedMotion: vp.width === 360 ? 'reduce' : 'no-preference',
    });
    const p = await ctx.newPage();
    await seedBrowserSession(ctx, p, 'owner', ORG_A_ID, vp.width <= 390 ? 'dark' : 'light');
    for (const vid of CORE_VIEWS) {
      const target = VIEWS.find((x) => x.id === vid);
      await p.goto(`${APP_URL}${target.path}`, { waitUntil: 'domcontentloaded' });
      await p.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
      await p.waitForTimeout(800);
      const metrics = await p.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      if (metrics.scrollWidth > metrics.clientWidth + 2) {
        report.overflowFailures.push({ view: vid, viewport: vp.name, ...metrics });
      }
      const file = path.join(EVIDENCE_DIR, 'screenshots', `${vid}-${vp.name}.png`);
      await p.screenshot({ path: file, fullPage: false });
      report.captures.push({ view: vid, viewport: vp.name, file: path.basename(file) });
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}

await writeFile(path.join(EVIDENCE_DIR, 'visual-a11y-report.json'), JSON.stringify(report, null, 2));
console.log(
  `M26.1 Visual & A11y complete: ${report.captures.length} screenshots, ` +
    `${report.overflowFailures.length} overflow failures, ${report.consoleErrors.length} console errors, ${report.pageErrors.length} page errors.`
);
if (report.overflowFailures.length > 0) console.log('OVERFLOW:', report.overflowFailures);
if (report.pageErrors.length > 0) console.log('PAGE ERRORS:', report.pageErrors);
process.exitCode = report.overflowFailures.length > 0 || report.pageErrors.length > 0 ? 1 : 0;
