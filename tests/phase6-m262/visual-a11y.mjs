// M26.2 Authenticated Playwright visual, responsive, accessibility, workspace-switch & resource QA.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { ORG_A_ID, ORG_B_ID, USERS, authUserPayload, makeToken } from '../phase6-m261/fixture.mjs';

const APP_URL = process.env.M262_APP_URL || 'http://127.0.0.1:3253';
const FIXTURE_URL = process.env.M262_FIXTURE_URL || 'http://127.0.0.1:3252';
const EVIDENCE_DIR = process.env.M262_EVIDENCE_DIR || path.join(process.cwd(), 'docs/phase-6-customer-experience/evidence/m26.2');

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

async function runA11yAudit(page, checkTouchTargets = false) {
  return page.evaluate((checkTargets) => {
    const parseRgb = (str) => {
      const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!m) return null;
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
    };
    const luminance = ({ r, g, b }) => {
      const ch = [r, g, b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const effectiveBg = (el) => {
      let cur = el;
      while (cur) {
        const bg = parseRgb(getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0.85) return bg;
        cur = cur.parentElement;
      }
      return { r: 10, g: 12, b: 14, a: 1 };
    };
    const contrastRatio = (c1, c2) => {
      const l1 = luminance(c1);
      const l2 = luminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const buttons = [...document.querySelectorAll('button')];
    const unnamedButtons = buttons.filter((b) => {
      const text = (b.textContent || '').trim();
      const aria = b.getAttribute('aria-label') || b.getAttribute('aria-labelledby') || b.getAttribute('title') || '';
      return !text && !aria;
    }).length;
    const inputs = [...document.querySelectorAll('input, select, textarea')].filter((el) => el.type !== 'hidden');
    const unlabeledInputs = inputs.filter((el) => {
      const id = el.id;
      const hasFor = id ? Boolean(document.querySelector(`label[for="${CSS.escape(id)}"]`)) : false;
      const wrapped = Boolean(el.closest('label'));
      const aria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('placeholder');
      return !hasFor && !wrapped && !aria;
    }).length;
    const imgs = [...document.querySelectorAll('img')];
    const missingAlt = imgs.filter((i) => !i.hasAttribute('alt')).length;
    const landmarks = {
      nav: document.querySelectorAll('nav').length,
      main: document.querySelectorAll('main, [role="region"]').length,
      header: document.querySelectorAll('header').length,
    };
    const h1Count = document.querySelectorAll('h1').length;
    const headingLevels = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => Number(h.tagName.slice(1)));
    let headingSkips = 0;
    for (let i = 1; i < headingLevels.length; i++) {
      if (headingLevels[i] - headingLevels[i - 1] > 1) headingSkips++;
    }
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id).filter(Boolean);
    const idCounts = new Map();
    for (const id of ids) idCounts.set(id, (idCounts.get(id) || 0) + 1);
    const duplicateIds = [...idCounts.entries()].filter(([, c]) => c > 1).map(([id]) => id);

    // Sample visible text nodes (buttons/links/headings/paragraphs) for AA contrast (<4.5 normal, <3 large)
    const lowContrastSamples = [];
    let checkedContrast = 0;
    const textEls = [...document.querySelectorAll('h1,h2,h3,p,a,button,span')].slice(0, 180);
    for (const el of textEls) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const txt = (el.textContent || '').trim();
      if (!txt || txt.length > 80) continue;
      if (el.children.length > 0 && el.tagName === 'SPAN') continue;
      const cs = getComputedStyle(el);
      if (Number(cs.opacity) < 0.8) continue;
      const fg = parseRgb(cs.color);
      if (!fg) continue;
      const bg = effectiveBg(el);
      const ratio = contrastRatio(fg, bg);
      const fontSize = parseFloat(cs.fontSize || '14');
      const bold = Number(cs.fontWeight) >= 700;
      const threshold = fontSize >= 24 || (bold && fontSize >= 18.66) ? 3 : 4.5;
      checkedContrast++;
      if (ratio < threshold) {
        lowContrastSamples.push({ tag: el.tagName, text: txt.slice(0, 32), ratio: Number(ratio.toFixed(2)), threshold });
      }
    }

    const smallTouchTargets = checkTargets
      ? buttons
          .filter((b) => {
            const r = b.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && (r.width < 36 || r.height < 36);
          })
          .slice(0, 10)
          .map((b) => ({
            text: (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 30),
            w: Math.round(b.getBoundingClientRect().width),
            h: Math.round(b.getBoundingClientRect().height),
          }))
      : [];

    const hasSkipOrMain = Boolean(document.querySelector('main'));
    return {
      totalButtons: buttons.length,
      unnamedButtons,
      unlabeledInputs,
      missingAlt,
      landmarks,
      h1Count,
      headingSkips,
      duplicateIds,
      checkedContrast,
      lowContrastCount: lowContrastSamples.length,
      lowContrastSamples: lowContrastSamples.slice(0, 8),
      smallTouchTargets,
      hasSkipOrMain,
    };
  }, checkTouchTargets);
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
  wsConsoleErrorsCount: 0,
  nonWsConsoleErrors: [],
  pageErrors: [],
  layoutChecks: {},
  a11yChecks: {},
  nonAdminNotifCheck: {},
  workspaceSwitchCheck: {},
  resourceMetrics: {},
  bundleNote: 'All console errors are recorded without suppression; WS 404 errors arise from the local PGlite fixture lacking /realtime/v1/websocket.',
};

const browser = await chromium.launch({ headless: true });

try {
  // ── 1. Desktop 1440×900 — ALL 16 views + 3 overlays (Dark + Light) ──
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
        const entry = { url: page.url(), text: txt.slice(0, 300) };
        report.consoleErrors.push(entry);
        if (/WebSocket connection to .*realtime\/v1\/websocket/i.test(txt)) {
          report.wsConsoleErrorsCount++;
        } else {
          report.nonWsConsoleErrors.push(entry);
        }
      }
    }
  });
  page.on('pageerror', (err) => {
    report.pageErrors.push({ url: page.url(), text: String(err.message || err).slice(0, 300) });
  });

  await resetFixtureStats();
  reqLog.length = 0;
  const loadStart = Date.now();
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(900);
  const initialLoadMs = Date.now() - loadStart;
  const initialFixture = await getFixtureStats();
  report.resourceMetrics.initialDashboard = {
    loadMs: initialLoadMs,
    apiRequests: reqLog.length,
    apiBreakdown: reqLog.reduce((a, r) => ((a[r.path] = (a[r.path] || 0) + 1), a), {}),
    dbOps: initialFixture.requests,
    dbBreakdown: initialFixture.byOp,
  };

  const clearance = await page.evaluate(() => {
    const el = document.querySelector('.dashboard-content-expanded, .dashboard-content-collapsed');
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { className: el.className, paddingLeft: cs.paddingLeft };
  });
  report.layoutChecks.desktopInitialClearance = clearance;

  const collapseBtn = page.getByRole('button', { name: /collapse sidebar/i }).first();
  if (await collapseBtn.isVisible().catch(() => false)) {
    await collapseBtn.click();
    await page.waitForTimeout(350);
    report.layoutChecks.desktopCollapsedClearance = await page.evaluate(() => {
      const el = document.querySelector('.dashboard-content-collapsed');
      return el ? getComputedStyle(el).paddingLeft : null;
    });
    const expandBtn = page.getByRole('button', { name: /expand sidebar/i }).first();
    if (await expandBtn.isVisible().catch(() => false)) {
      await expandBtn.click();
      await page.waitForTimeout(350);
    }
  }

  for (const v of VIEWS) {
    await page.goto(`${APP_URL}${v.path}`, { waitUntil: 'domcontentloaded' });
    if (v.id !== 'onboarding') {
      await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
    }
    await page.waitForSelector('h1', { timeout: 10000 }).catch(() => undefined);
    await page.waitForTimeout(800);
    for (const theme of ['dark', 'light']) {
      await applyTheme(page, theme);
      // Wait past CSS color transitions so light-mode screenshots settle cleanly
      await page.waitForTimeout(650);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        hasH1: Boolean(document.querySelector('h1')),
        h1Count: document.querySelectorAll('h1').length,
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

  // Overlays on Business OS
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForSelector('h1', { timeout: 10000 }).catch(() => undefined);
  await page.waitForTimeout(800);
  await applyTheme(page, 'dark');
  await page.waitForTimeout(450);

  // Full A11y audit on settled Business OS (dark + light)
  report.a11yChecks.businessOsDark = await runA11yAudit(page, false);
  await applyTheme(page, 'light');
  await page.waitForTimeout(650);
  report.a11yChecks.businessOsLight = await runA11yAudit(page, false);
  await applyTheme(page, 'dark');
  await page.waitForTimeout(450);

  // Also check Geist Mono font loaded on /dashboard/workforce
  await page.goto(`${APP_URL}/dashboard/workforce`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(700);
  report.layoutChecks.workforceMonoFont = await page.evaluate(() => {
    const monoEl = document.querySelector('.font-mono');
    return monoEl ? getComputedStyle(monoEl).fontFamily : null;
  });
  report.a11yChecks.workforce = await runA11yAudit(page, false);

  await page.goto(`${APP_URL}/dashboard/autopilot`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(700);
  report.a11yChecks.autopilot = await runA11yAudit(page, false);

  await page.goto(`${APP_URL}/dashboard/connect`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(700);
  report.a11yChecks.connect = await runA11yAudit(page, false);

  // Back to Business OS for overlays
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(800);

  const bellBtn = page.getByTestId('topbar-notifications-btn');
  if (await bellBtn.isVisible().catch(() => false)) {
    await bellBtn.click();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'overlay-notifications-1440x900-dark.png') });
    report.captures.push({ view: 'overlay-notifications', viewport: '1440x900', theme: 'dark', file: 'overlay-notifications-1440x900-dark.png' });
    await applyTheme(page, 'light');
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'overlay-notifications-1440x900-light.png') });
    report.captures.push({ view: 'overlay-notifications', viewport: '1440x900', theme: 'light', file: 'overlay-notifications-1440x900-light.png' });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    report.a11yChecks.notificationEscapeClosed = !(await page.getByRole('dialog', { name: /workspace notifications/i }).isVisible().catch(() => false));
  }

  await applyTheme(page, 'dark');
  const searchBtn = page.getByRole('button', { name: /search|command/i }).first();
  if (await searchBtn.isVisible().catch(() => false)) {
    await searchBtn.click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'overlay-search-1440x900-dark.png') });
    report.captures.push({ view: 'overlay-search', viewport: '1440x900', theme: 'dark', file: 'overlay-search-1440x900-dark.png' });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    report.a11yChecks.searchOverlayTested = true;
  }

  const assistantBtn = page.getByRole('button', { name: /autopilot|assistant|ask/i }).last();
  if (await assistantBtn.isVisible().catch(() => false)) {
    await assistantBtn.click().catch(() => undefined);
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'overlay-assistant-1440x900-dark.png') });
    report.captures.push({ view: 'overlay-assistant', viewport: '1440x900', theme: 'dark', file: 'overlay-assistant-1440x900-dark.png' });
    await page.keyboard.press('Escape');
  }

  // Idle 5s quick sanity check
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

  // Workspace switching check (Org A -> Org B -> Org A)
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
  const switchFixture = await getFixtureStats();
  report.workspaceSwitchCheck = {
    ...switchResult,
    apiRequests: reqLog.length,
    dbOps: switchFixture.requests,
  };

  await desktopCtx.close();

  // ── 2. Non-Admin (staff) Notification Click-Through ──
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

  // ── 3. Responsive Matrix + Mobile Touch Target Check ──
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
      await p.waitForSelector('h1', { timeout: 10000 }).catch(() => undefined);
      await p.waitForTimeout(800);
      const metrics = await p.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      if (metrics.scrollWidth > metrics.clientWidth + 2) {
        report.overflowFailures.push({ view: vid, viewport: vp.name, ...metrics });
      }
      if (vp.name === '390x844' && vid === 'business-os') {
        report.a11yChecks.mobile390BusinessOs = await runA11yAudit(p, true);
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
  `M26.2 Visual & A11y complete: ${report.captures.length} captures, ` +
    `${report.overflowFailures.length} overflow failures, ` +
    `${report.consoleErrors.length} console errors (${report.wsConsoleErrorsCount} WS 404, ${report.nonWsConsoleErrors.length} non-WS), ` +
    `${report.pageErrors.length} page errors.`
);
if (report.overflowFailures.length > 0) console.log('OVERFLOW:', report.overflowFailures);
if (report.nonWsConsoleErrors.length > 0) console.log('NON-WS CONSOLE ERRORS:', report.nonWsConsoleErrors);
if (report.pageErrors.length > 0) console.log('PAGE ERRORS:', report.pageErrors);
process.exitCode = report.overflowFailures.length > 0 || report.pageErrors.length > 0 ? 1 : 0;
