import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Web Apps/starx-flow-phase53/node_modules/playwright');

const ROOT = 'C:/Web Apps/starx-flow-phase7';
const OUT_RENDERS = path.join(ROOT, 'docs/phase-7/liquid-v2/renders');
const OUT_MOTION = path.join(ROOT, 'docs/phase-7/liquid-v2/motion');
const FFMPEG = 'C:/Users/taras/AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe';
fs.mkdirSync(OUT_RENDERS, { recursive: true });
fs.mkdirSync(OUT_MOTION, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ttf': 'font/ttf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json'
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const full = path.join(ROOT, urlPath.replace(/^\/+/, ''));
  if (!full.startsWith(path.resolve(ROOT)) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;
console.log(`Serving ${ROOT} on ${baseUrl}`);

const SHOTS = [
  // Flagship A (Dark Home — 3 compositions)
  ['flagship-a1-home-dark-winner.png', 'flagship-a1', 'dark', 1440, 900],
  ['flagship-a2-home-dark-split.png', 'flagship-a2', 'dark', 1440, 900],
  ['flagship-a3-home-dark-bento.png', 'flagship-a3', 'dark', 1440, 900],
  // Flagship B (Light Porcelain Home — 3 compositions)
  ['flagship-b1-home-light-winner.png', 'flagship-b1', 'light', 1440, 900],
  ['flagship-b2-home-light-split.png', 'flagship-b2', 'light', 1440, 900],
  ['flagship-b3-home-light-bento.png', 'flagship-b3', 'light', 1440, 900],
  // Flagship C (Mobile 390×844 + Medium 700×900 + Density)
  ['flagship-c1-mobile-dark-winner.png', 'flagship-c1', 'dark', 390, 844],
  ['flagship-c1-mobile-light-winner.png', 'flagship-c1-light', 'light', 390, 844],
  ['flagship-c2-mobile-brief-first.png', 'flagship-c2', 'dark', 390, 844],
  ['flagship-c3-mobile-metrics-rejected.png', 'flagship-c3', 'dark', 390, 844],
  ['flagship-c-medium-700x900-dark.png', 'medium-700', 'dark', 700, 900],
  ['flagship-c-density-trio.png', 'flagship-c-density', 'dark', 1440, 900],
  // Flagship D (StarX Intelligence + Light + 5×10 Identity Sheet)
  ['flagship-d1-intelligence-winner.png', 'flagship-d1', 'dark', 1440, 900],
  ['flagship-d1-intelligence-light.png', 'flagship-d1-light', 'light', 1440, 900],
  ['flagship-d2-intelligence-canvas.png', 'flagship-d2', 'dark', 1440, 900],
  ['flagship-d3-intelligence-split.png', 'flagship-d3', 'dark', 1440, 900],
  ['intelligence-5-forms-10-states.png', 'intelligence-identities', 'dark', 1440, 900],
  // Flagship E (AI Workforce — 3 compositions)
  ['flagship-e1-workforce-map-winner.png', 'flagship-e1', 'dark', 1440, 900],
  ['flagship-e2-workforce-directory.png', 'flagship-e2', 'dark', 1440, 900],
  ['flagship-e3-workforce-timeline.png', 'flagship-e3', 'dark', 1440, 900],
  // Flagship F (Navigation & Shell — 3 compositions)
  ['flagship-f1-dock-launcher-winner.png', 'flagship-f1', 'dark', 1440, 900],
  ['flagship-f2-vertical-edge-dock.png', 'flagship-f2', 'dark', 1440, 900],
  ['flagship-f3-minimal-pill-spotlight.png', 'flagship-f3', 'dark', 1440, 900],
  // Flagship G (6 Materials + Components)
  ['flagship-g-materials-dark.png', 'flagship-g-materials', 'dark', 1440, 900],
  ['flagship-g-materials-light.png', 'flagship-g-materials-light', 'light', 1440, 900],
  ['flagship-g-components-dark.png', 'flagship-g-components', 'dark', 1440, 900],
  ['flagship-g-components-light.png', 'flagship-g-components', 'light', 1440, 900],
  // Core System Sheets
  ['system-icons-17x7-master.png', 'icons-sheet', 'dark', 1440, 900],
  ['system-typography-scale.png', 'typography-sheet', 'dark', 1440, 900],
  ['system-dynamic-type-2x.png', 'dynamic-type-2x', 'dark', 1440, 900],
  ['system-themes-8-and-5-accents.png', 'themes-sheet', 'dark', 1440, 900],
  // Core Module Blueprints (Dark + Porcelain Light Coverage!)
  ['module-inbox-dark.png', 'mod-inbox', 'dark', 1440, 900],
  ['module-inbox-light.png', 'mod-inbox', 'light', 1440, 900],
  ['module-crm-dark.png', 'mod-crm', 'dark', 1440, 900],
  ['module-crm-light.png', 'mod-crm', 'light', 1440, 900],
  ['module-calendar-dark.png', 'mod-calendar', 'dark', 1440, 900],
  ['module-automation-dark.png', 'mod-automation', 'dark', 1440, 900],
  ['module-connect-mcp-dark.png', 'mod-connect', 'dark', 1440, 900],
  ['module-tasks-dark.png', 'mod-tasks', 'dark', 1440, 900],
  ['module-orders-creem-dark.png', 'mod-orders', 'dark', 1440, 900],
  ['module-orders-creem-light.png', 'mod-orders', 'light', 1440, 900],
  ['module-analytics-dark.png', 'mod-analytics', 'dark', 1440, 900],
  ['module-settings-glass-lab-dark.png', 'mod-settings', 'dark', 1440, 900],
  ['module-settings-glass-lab-light.png', 'mod-settings', 'light', 1440, 900],
  ['module-auth-human-dark.png', 'mod-auth', 'dark', 1440, 900],
  ['module-auth-human-light.png', 'mod-auth', 'light', 1440, 900],
  ['module-auth-otp-step2-dark.png', 'mod-auth-otp', 'dark', 1440, 900],
  ['module-states-all.png', 'mod-states', 'dark', 1440, 900],
  // 13-Device Concepts
  ['devices-1-to-10-foldable.png', 'devices-all', 'dark', 1440, 900],
  ['devices-11-12-tv-10ft-void.png', 'device-tv', 'oled', 1920, 1080],
  ['devices-13-wear-os-apple-watch.png', 'device-wear', 'dark', 1440, 900]
];

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox']
});

const errors = [];
let loadedFontsCount = 0;

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`PAGEERROR: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`CONSOLE: ${m.text()}`); });

  for (const [file, view, theme, w, h] of SHOTS) {
    await page.setViewportSize({ width: w, height: h });
    const url = `${baseUrl}/docs/phase-7/liquid-v2/prototypes/render.html?view=${encodeURIComponent(view)}&theme=${encodeURIComponent(theme)}`;
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ready === true, { timeout: 10000 });
    await page.waitForTimeout(120);
    if (file === 'system-typography-scale.png' || loadedFontsCount === 0) {
      loadedFontsCount = Math.max(loadedFontsCount, await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').length));
    }
    const imgCheck = await page.evaluate(() => [...document.querySelectorAll('img')].filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src));
    if (imgCheck.length) errors.push(`BROKEN_IMG(${file}): ${imgCheck.join(', ')}`);
    await page.screenshot({ path: path.join(OUT_RENDERS, file), fullPage: false });
  }
  await ctx.close();

  // Build 3 Side-by-Side V5 vs V6/V2 Comparison Boards (honestly labeled!)
  const COMPARISONS = [
    ['v5-vs-v6-light-mode.png', 'Light Mode Neutrality Fix (V5 Blue-Green Wash vs V6/V2 Neutral Porcelain)',
      '/docs/phase-7/evidence/liquid-vnext-v5/desktop-1440x900-light.png',
      '/docs/phase-7/liquid-v2/renders/flagship-b1-home-light-winner.png', '1440×900'],
    ['v5-vs-v6-mobile-priority.png', 'Mobile Priority Hierarchy (V5 Chart-First vs V6/V2 Decisions-First)',
      '/docs/phase-7/evidence/liquid-vnext-v5/phone-390x844-dark.png',
      '/docs/phase-7/liquid-v2/renders/flagship-c1-mobile-dark-winner.png', '390×844'],
    ['v5-vs-v6-intelligence-core.png', 'Intelligence Workspace & Core (V5 Golden Orb Form vs V6/V2 Crystal Prism Studio)',
      '/docs/phase-7/evidence/liquid-vnext-v5/vertical-playground-1440x900-dark.png',
      '/docs/phase-7/liquid-v2/renders/flagship-d1-intelligence-winner.png', '1440×900']
  ];
  const compCtx = await browser.newContext({ viewport: { width: 1600, height: 760 }, deviceScaleFactor: 2 });
  const cPage = await compCtx.newPage();
  for (const [outFile, title, leftSrc, rightSrc, dim] of COMPARISONS) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      body{margin:0;background:#090A0D;color:#F2F4F8;font-family:system-ui,sans-serif;padding:28px 34px;box-sizing:border-box;height:760px;display:flex;flex-direction:column;gap:18px}
      h1{margin:0;font-size:22px;font-weight:600;letter-spacing:-0.02em}
      .sub{font-size:12px;color:#A6B0BF;margin-top:4px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;flex:1;min-height:0}
      .col{display:flex;flex-direction:column;gap:10px;background:#101217;border:1px solid rgba(255,255,255,.1);border-radius:18px;padding:14px;min-height:0}
      .lbl{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600}
      .tag-old{color:#F2C067;background:rgba(242,192,103,.12);padding:4px 10px;border-radius:999px;font-size:10.5px}
      .tag-new{color:#4ADEA5;background:rgba(74,222,165,.12);padding:4px 10px;border-radius:999px;font-size:10.5px}
      .imgbox{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;background:#050608;border-radius:12px;overflow:hidden;padding:8px}
      img{max-width:100%;max-height:100%;object-fit:contain;border-radius:8px}
    </style></head><body>
      <div><h1>${title}</h1><div class="sub">Side-by-side comparison · Viewport ${dim} · Honest artifact provenance labels shown per pane</div></div>
      <div class="grid">
        <div class="col"><div class="lbl"><span>BEFORE · V5 Baseline</span><span class="tag-old">Existing application screenshot</span></div><div class="imgbox"><img src="${baseUrl}${leftSrc}"/></div></div>
        <div class="col"><div class="lbl"><span>AFTER · StarX Liquid V2 Proposal</span><span class="tag-new">Interactive design prototype · NOT native app</span></div><div class="imgbox"><img src="${baseUrl}${rightSrc}"/></div></div>
      </div>
    </body></html>`;
    await cPage.setContent(html, { waitUntil: 'networkidle' });
    await cPage.waitForTimeout(150);
    await cPage.screenshot({ path: path.join(OUT_RENDERS, outFile) });
  }
  await compCtx.close();

  // Record REAL 8.4s motion choreography video (.webm -> .mp4 + .gif)
  const vidCtx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: OUT_MOTION, size: { width: 1280, height: 720 } }
  });
  const vPage = await vidCtx.newPage();
  await vPage.goto(`${baseUrl}/docs/phase-7/liquid-v2/prototypes/motion.html`, { waitUntil: 'networkidle' });
  await vPage.waitForFunction(() => window.__loopStarted === true, { timeout: 10000 });
  await vPage.waitForTimeout(8200);
  const videoPath = await vPage.video().path();
  await vidCtx.close();

  const webmFinal = path.join(OUT_MOTION, 'starx-liquid-v2-motion.webm');
  const mp4Final = path.join(OUT_MOTION, 'starx-liquid-v2-motion.mp4');
  const gifFinal = path.join(OUT_MOTION, 'starx-liquid-v2-motion.gif');
  if (fs.existsSync(webmFinal)) fs.unlinkSync(webmFinal);
  fs.renameSync(videoPath, webmFinal);

  execFileSync(FFMPEG, ['-y', '-i', webmFinal, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4Final], { stdio: 'ignore' });
  execFileSync(FFMPEG, ['-y', '-i', webmFinal, '-vf', 'fps=12,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse', '-loop', '0', gifFinal], { stdio: 'ignore' });

  const manifest = {
    generatedAt: new Date().toISOString(),
    provenance: 'Interactive design prototype (HTML/CSS/SVG + bundled repo OFL TTFs) — NOT implemented native app',
    loadedFontsCount,
    totalRenders: SHOTS.length + COMPARISONS.length,
    renders: [...SHOTS.map(s => s[0]), ...COMPARISONS.map(c => c[0])],
    motion: ['starx-liquid-v2-motion.webm', 'starx-liquid-v2-motion.mp4', 'starx-liquid-v2-motion.gif'],
    errors
  };
  fs.writeFileSync(path.join(OUT_RENDERS, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({ ok: errors.length === 0, loadedFontsCount, totalRenders: manifest.totalRenders, errors }, null, 2));
} finally {
  await browser.close();
  server.close();
}
