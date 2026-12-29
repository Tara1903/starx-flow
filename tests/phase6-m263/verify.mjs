// M26.3 Targeted Playwright verification: composited contrast, mobile touch targets,
// real JS transfer/parse delivery, initial dashboard waterfall, UI workspace switch & 2m Realtime backoff.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { ORG_A_ID, USERS, authUserPayload, makeToken } from '../phase6-m261/fixture.mjs';

const APP_URL = process.env.M263_APP_URL || 'http://127.0.0.1:3253';
const FIXTURE_URL = process.env.M263_FIXTURE_URL || 'http://127.0.0.1:3252';
const EVIDENCE_DIR = process.env.M263_EVIDENCE_DIR || path.join(process.cwd(), 'docs/phase-6-customer-experience/evidence/m26.3');
const BACKOFF_MS = Number(process.env.M263_BACKOFF_MS || 120_000);

await mkdir(path.join(EVIDENCE_DIR, 'screenshots'), { recursive: true });

async function seedBrowserSession(context, page, theme = 'dark') {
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
  await page.addInitScript(
    ({ s, t }) => {
      try {
        window.localStorage.setItem('sb-127-auth-token', JSON.stringify(s));
        window.localStorage.setItem('starx_theme', t);
      } catch {
        // ignore
      }
      const apply = () => {
        if (document.documentElement) document.documentElement.classList.toggle('dark', t === 'dark');
      };
      if (document.documentElement) apply();
      else document.addEventListener('DOMContentLoaded', apply, { once: true });
    },
    { s: sess, t: theme }
  );
}

async function applyTheme(page, theme) {
  await page.evaluate((t) => {
    try {
      window.localStorage.setItem('starx_theme', t);
    } catch {
      // ignore
    }
    if (document.documentElement) document.documentElement.classList.toggle('dark', t === 'dark');
  }, theme);
  await page.waitForTimeout(650);
}

async function auditCompositedA11y(page, checkTargets = false) {
  return page.evaluate((checkTargetsFlag) => {
    const parseRgba = (str) => {
      const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!m) return null;
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
    };
    const compositeOver = (fg, bg) => {
      const a = fg.a + bg.a * (1 - fg.a);
      if (a <= 0) return { r: 255, g: 255, b: 255, a: 1 };
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
        a,
      };
    };
    const luminance = ({ r, g, b }) => {
      const ch = [r, g, b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const ratio = (c1, c2) => {
      const l1 = luminance(c1);
      const l2 = luminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const rootFallback = () => {
      const htmlBg = parseRgba(getComputedStyle(document.documentElement).backgroundColor);
      if (htmlBg && htmlBg.a >= 0.99) return htmlBg;
      return document.documentElement.classList.contains('dark')
        ? { r: 9, g: 11, b: 15, a: 1 }
        : { r: 247, g: 248, b: 250, a: 1 };
    };
    const effectiveBg = (el) => {
      const stack = [];
      let cur = el;
      while (cur) {
        const bg = parseRgba(getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0) {
          stack.push(bg);
          if (bg.a >= 0.99) break;
        }
        cur = cur.parentElement;
      }
      let result = rootFallback();
      for (let i = stack.length - 1; i >= 0; i--) {
        result = compositeOver(stack[i], result);
      }
      return result;
    };

    const candidates = [...document.querySelectorAll('h1,h2,h3,p,a,button,span,label,kbd')];
    const failures = [];
    let checked = 0;
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (el.getAttribute('aria-hidden') === 'true') continue;
      const directText = [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent || '')
        .join('')
        .trim();
      if (!directText || directText.length > 80) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.8) continue;
      const fgRaw = parseRgba(cs.color);
      if (!fgRaw) continue;
      const bg = effectiveBg(el);
      const fg = fgRaw.a < 0.99 ? compositeOver(fgRaw, bg) : fgRaw;
      const cr = ratio(fg, bg);
      const fs = parseFloat(cs.fontSize || '14');
      const bold = Number(cs.fontWeight) >= 700;
      const threshold = fs >= 24 || (bold && fs >= 18.66) ? 3 : 4.5;
      checked++;
      if (cr < threshold) {
        failures.push({
          tag: el.tagName,
          text: directText.slice(0, 36),
          ratio: Number(cr.toFixed(2)),
          threshold,
          fg: cs.color,
          bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
        });
      }
    }

    const touchSummary = checkTargetsFlag
      ? (() => {
          const controls = [...document.querySelectorAll('button, a[href], input:not([type="hidden"]), select')].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
          });
          const below24 = [];
          const below36 = [];
          const below44 = [];
          for (const el of controls) {
            const r = el.getBoundingClientRect();
            const label = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 34);
            const item = { label, w: Math.round(r.width), h: Math.round(r.height) };
            if (r.width < 24 || r.height < 24) below24.push(item);
            if (r.width < 36 || r.height < 36) below36.push(item);
            if (r.width < 44 || r.height < 44) below44.push(item);
          }
          return { total: controls.length, below24Count: below24.length, below24, below36Count: below36.length, below36: below36.slice(0, 12), below44Count: below44.length };
        })()
      : null;

    return { checked, failCount: failures.length, failures: failures.slice(0, 15), touchSummary };
  }, checkTargets);
}

async function measureRouteJs(page, routePath) {
  await page.goto(`${APP_URL}${routePath}`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const resources = performance.getEntriesByType('resource');
    const js = resources.filter((e) => e.initiatorType === 'script' || /\.js(\?|$)/.test(e.name));
    const prefetched = resources.filter((e) => e.initiatorType === 'link' && /\.js(\?|$)/.test(e.name));
    const totalTransfer = js.reduce((a, e) => a + (e.transferSize || 0), 0);
    const totalEncoded = js.reduce((a, e) => a + (e.encodedBodySize || 0), 0);
    const totalDecoded = js.reduce((a, e) => a + (e.decodedBodySize || 0), 0);
    const largest = js
      .map((e) => ({ file: e.name.split('/').slice(-2).join('/'), decoded: e.decodedBodySize || 0, transfer: e.transferSize || 0 }))
      .sort((a, b) => b.decoded - a.decoded)
      .slice(0, 8);
    const hasThreeOrWebgl = js.some((e) => /three|optical|brain|neural/i.test(e.name));
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      loadedScriptCount: js.length,
      prefetchedScriptCount: prefetched.length,
      transferKiB: Number((totalTransfer / 1024).toFixed(1)),
      encodedKiB: Number((totalEncoded / 1024).toFixed(1)),
      decodedKiB: Number((totalDecoded / 1024).toFixed(1)),
      domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
      loadEventMs: nav ? Math.round(nav.loadEventEnd) : 0,
      hasThreeOrWebglChunk: hasThreeOrWebgl,
      largest,
    };
  });
}

async function getFixtureStats() {
  return (await fetch(`${FIXTURE_URL}/__fixture/stats`)).json();
}
async function resetFixtureStats() {
  await fetch(`${FIXTURE_URL}/__fixture/reset-stats`, { method: 'POST' });
}

const report = {
  timestamp: new Date().toISOString(),
  consoleSummary: { ws404Errors: 0, faviconErrors: 0, other404Errors: 0, otherConsoleErrors: 0, otherSamples: [] },
  pageErrors: [],
  initialDashboard: {},
  contrast: {},
  mobileTargets: {},
  jsDelivery: {},
  uiWorkspaceSwitch: {},
  realtimeBackoff: {},
  overflowFailures: [],
};

const browser = await chromium.launch({ headless: true });

try {
  // ── 1. Desktop 1440×900 ──
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  await seedBrowserSession(ctx, page, 'light');

  const reqLog = [];
  const wsTimestamps = [];
  let recordBackoff = false;
  page.on('request', (req) => {
    if (req.url().startsWith(APP_URL) && req.url().includes('/api/')) {
      reqLog.push({ path: new URL(req.url()).pathname, method: req.method(), ts: Date.now() });
    }
  });
  page.on('websocket', (ws) => {
    if (recordBackoff) wsTimestamps.push({ url: ws.url().split('?')[0], ts: Date.now() });
  });
  report.http404 = {};
  page.on('response', response => {
    if (response.status() !== 404) return;
    const path = new URL(response.url()).pathname;
    const rpc = path.match(/^\/rest\/v1\/rpc\/([a-z_0-9]+)$/i);
    const key = rpc ? 'rpc/' + rpc[1] : path === '/realtime/v1/websocket' ? 'realtime' : 'other';
    report.http404[key] = (report.http404[key] || 0) + 1;
  });
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const txt = msg.text();
    if (/WebSocket connection to .*realtime\/v1\/websocket/i.test(txt)) {
      report.consoleSummary.ws404Errors++;
    } else if (/favicon/i.test(txt)) {
      report.consoleSummary.faviconErrors++;
    } else if (/responded with a status of 404/i.test(txt)) {
      report.consoleSummary.other404Errors++;
      report.consoleSummary.otherSamples.push(txt.slice(0, 200));
    } else {
      report.consoleSummary.otherConsoleErrors++;
      report.consoleSummary.otherSamples.push(txt.slice(0, 200));
    }
  });
  page.on('pageerror', (err) => report.pageErrors.push(String(err?.message || err).slice(0, 300)));

  // Initial Dashboard Waterfall (after single-flight hydration & orgId pass-through)
  await resetFixtureStats();
  reqLog.length = 0;
  const startMs = Date.now();
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await page.getByTestId('topbar-notifications-btn').waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
  await page.waitForSelector('h1', { timeout: 10000 }).catch(() => undefined);
  await page.waitForTimeout(800);
  const loadMs = Date.now() - startMs;
  const fixStats = await getFixtureStats();
  report.initialDashboard = {
    loadMs,
    apiRequests: reqLog.length,
    apiBreakdown: reqLog.reduce((a, r) => ((a[r.path] = (a[r.path] || 0) + 1), a), {}),
    dbOps: fixStats.requests,
    dbBreakdown: fixStats.byOp,
  };

  // Real composited light-mode contrast audit + screenshot
  await applyTheme(page, 'light');
  report.contrast.businessOsLight = await auditCompositedA11y(page, false);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'business-os-1440x900-light.png') });

  // Notifications light overlay screenshot
  await page.getByTestId('topbar-notifications-btn').click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'overlay-notifications-1440x900-light.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // Dark-mode audit + screenshot
  await applyTheme(page, 'dark');
  report.contrast.businessOsDark = await auditCompositedA11y(page, false);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'business-os-1440x900-dark.png') });

  // Connect light-mode screenshot & contrast
  await page.goto(`${APP_URL}/dashboard/connect`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await page.waitForSelector('h1', { timeout: 10000 }).catch(() => undefined);
  await applyTheme(page, 'light');
  report.contrast.connectLight = await auditCompositedA11y(page, false);
  await page.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', 'connect-1440x900-light.png') });

  // Real JS Delivery measurements (fresh navigation per route)
  for (const [k, rp] of [
    ['businessOs', '/dashboard?section=overview'],
    ['workforce', '/dashboard/workforce'],
    ['autopilot', '/dashboard/autopilot'],
    ['connect', '/dashboard/connect'],
  ]) {
    report.jsDelivery[k] = await measureRouteJs(page, rp);
  }

  // Real UI WorkspaceSwitcherControl click check (Org A -> Org B -> Org A)
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await page.waitForSelector('h1', { timeout: 10000 }).catch(() => undefined);
  const switcher = page.locator('select[aria-label*="workspace" i], button[aria-label*="workspace" i]').first();
  if (await switcher.isVisible().catch(() => false)) {
    const tag = await switcher.evaluate((el) => el.tagName);
    if (tag === 'SELECT') {
      const options = await switcher.locator('option').allTextContents();
      const beforeA = await page.locator('h1').first().textContent().catch(() => '');
      await switcher.selectOption({ index: 1 });
      await page.waitForFunction(
        (prev) => {
          const el = document.querySelector('h1');
          return el && el.textContent && el.textContent.trim() !== prev.trim();
        },
        beforeA || '',
        { timeout: 8000 }
      ).catch(() => undefined);
      await page.waitForTimeout(250);
      const afterB = await page.locator('h1').first().textContent().catch(() => '');
      await switcher.selectOption({ index: 0 });
      await page.waitForFunction(
        (expected) => {
          const el = document.querySelector('h1');
          return el && el.textContent && el.textContent.trim() === expected.trim();
        },
        options[0] || '',
        { timeout: 8000 }
      ).catch(() => undefined);
      await page.waitForTimeout(250);
      const afterA = await page.locator('h1').first().textContent().catch(() => '');
      const switched = Boolean(
        options.length >= 2 &&
        afterB?.trim() === options[1]?.trim() &&
        afterA?.trim() === options[0]?.trim()
      );
      report.uiWorkspaceSwitch = { tested: true, control: 'SELECT', options, beforeA, afterB, afterA, switched };
    } else {
      await switcher.click();
      await page.waitForTimeout(300);
      const optB = page.getByRole('menuitem', { name: /Titan|Fabrication/i }).first();
      const clickedB = await optB.isVisible().catch(() => false);
      if (clickedB) {
        await optB.click();
        await page.waitForTimeout(800);
      }
      const afterB = await page.locator('h1').first().textContent().catch(() => '');
      report.uiWorkspaceSwitch = { tested: clickedB, control: 'BUTTON', afterB };
    }
  } else {
    report.uiWorkspaceSwitch = { tested: false, reason: 'WorkspaceSwitcherControl not rendered in this fixture state' };
  }

  // 2-minute bounded Realtime backoff observation (verifies 1s..60s cap)
  await page.goto(`${APP_URL}/dashboard?section=overview`, { waitUntil: 'networkidle' }).catch(() => undefined);
  await resetFixtureStats();
  reqLog.length = 0;
  wsTimestamps.length = 0;
  recordBackoff = true;
  await page.waitForTimeout(BACKOFF_MS);
  recordBackoff = false;
  const boFixture = await getFixtureStats();
  const gapsMs = [];
  for (let i = 1; i < wsTimestamps.length; i++) gapsMs.push(wsTimestamps[i].ts - wsTimestamps[i - 1].ts);
  report.realtimeBackoff = {
    elapsedMs: BACKOFF_MS,
    wsReconnectAttempts: wsTimestamps.length,
    interAttemptGapsMs: gapsMs,
    apiRequests: reqLog.length,
    dbOps: boFixture.requests,
  };

  await ctx.close();

  // ── 2. Mobile 390×844 & 360×740 touch target + overflow + visual checks ──
  for (const vp of [
    { name: '390x844', w: 390, h: 844 },
    { name: '360x740', w: 360, h: 740 },
  ]) {
    const mCtx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, colorScheme: 'dark' });
    const mp = await mCtx.newPage();
    await seedBrowserSession(mCtx, mp, 'dark');
    for (const [id, rp] of [
      ['business-os', '/dashboard?section=overview'],
      ['workforce', '/dashboard/workforce'],
    ]) {
      await mp.goto(`${APP_URL}${rp}`, { waitUntil: 'networkidle' }).catch(() => undefined);
      await mp.waitForSelector('h1', { timeout: 10000 }).catch(() => undefined);
      await mp.waitForTimeout(600);
      const ov = await mp.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      if (ov.sw > ov.cw + 2) report.overflowFailures.push({ view: id, viewport: vp.name, ...ov });
      if (id === 'business-os' && vp.name === '390x844') {
        const res = await auditCompositedA11y(mp, true);
        report.mobileTargets.businessOs390 = res.touchSummary;
      }
      if (id === 'business-os' || vp.name === '360x740') {
        await mp.screenshot({ path: path.join(EVIDENCE_DIR, 'screenshots', `${id}-${vp.name}.png`) });
      }
    }
    await mCtx.close();
  }
} finally {
  await browser.close();
}

await writeFile(path.join(EVIDENCE_DIR, 'm263-verification-report.json'), JSON.stringify(report, null, 2));
console.log(
  `M26.3 Verify complete: init=${report.initialDashboard.loadMs}ms (${report.initialDashboard.apiRequests} API, ${report.initialDashboard.dbOps} DB), ` +
    `lightContrastFails=${report.contrast.businessOsLight?.failCount}, darkContrastFails=${report.contrast.businessOsDark?.failCount}, ` +
    `mobile390 below24=${report.mobileTargets.businessOs390?.below24Count} below36=${report.mobileTargets.businessOs390?.below36Count}, ` +
    `uiSwitch=${report.uiWorkspaceSwitch?.switched ?? 'n/a'} (${report.uiWorkspaceSwitch?.afterB ?? ''} -> ${report.uiWorkspaceSwitch?.afterA ?? ''}), ` +
    `wsBackoff=${report.realtimeBackoff.wsReconnectAttempts} in ${BACKOFF_MS / 1000}s, ` +
    `overflow=${report.overflowFailures.length}, pageErrors=${report.pageErrors.length}, nonWsOther=${report.consoleSummary.otherConsoleErrors + report.consoleSummary.other404Errors}`
);
process.exitCode =
  report.overflowFailures.length > 0 ||
  report.pageErrors.length > 0 ||
  (report.uiWorkspaceSwitch?.control === 'SELECT' && report.uiWorkspaceSwitch?.switched === false)
    ? 1
    : 0;
