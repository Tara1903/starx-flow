import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Web Apps/starx-flow-phase53/node_modules/playwright');

const V3_ROOT = 'C:/Web Apps/starx-flow-phase7/docs/phase-7/liquid-v3';
const REPO_ROOT = 'C:/Web Apps/starx-flow-phase7';
const OUT_R = path.join(V3_ROOT, 'renders');
const OUT_M = path.join(V3_ROOT, 'motion');
const FFMPEG = 'C:/Users/taras/AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe';
fs.mkdirSync(OUT_R, { recursive: true });
fs.mkdirSync(OUT_M, { recursive: true });

// Automated shader byte-parity gate: optics-lab.html MUST match shaders/*.glsl exactly!
const opticsHtml = fs.readFileSync(path.join(V3_ROOT, 'prototypes/optics-lab.html'), 'utf8');
const fragDisk = fs.readFileSync(path.join(V3_ROOT, 'shaders/starx-liquid-v3.frag.glsl'), 'utf8').replace(/\r\n/g, '\n').trim();
const vertDisk = fs.readFileSync(path.join(V3_ROOT, 'shaders/starx-liquid-v3.vert.glsl'), 'utf8').replace(/\r\n/g, '\n').trim();
const fragInline = (opticsHtml.match(/<script id="frag-src"[^>]*>([\s\S]*?)<\/script>/) || [])[1]?.replace(/\r\n/g, '\n').trim();
const vertInline = (opticsHtml.match(/<script id="vert-src"[^>]*>([\s\S]*?)<\/script>/) || [])[1]?.replace(/\r\n/g, '\n').trim();
if (fragDisk !== fragInline || vertDisk !== vertInline) {
  throw new Error(`SHADER PARITY FAILED: fragMatch=${fragDisk === fragInline}, vertMatch=${vertDisk === vertInline}`);
}
console.log('SHADER PARITY CHECK: PASS (byte-identical vert & frag)');

const MIME = { '.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.ttf':'font/ttf','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.glsl':'text/plain' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  const full = path.join(REPO_ROOT, u.replace(/^\/+/, ''));
  if (!full.startsWith(path.resolve(REPO_ROOT)) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const v3Base = `${base}/docs/phase-7/liquid-v3/prototypes`;

const SHOTS = [
  // Workstream A: 3 Desktop Concepts (Dark & Light) + Responsive + Theme Accessibility Proofs + Shell
  ['a1-spatial-bento-dark.png', 'home-bento', 'dark', 1440, 900],
  ['a1-spatial-bento-light.png', 'home-bento', 'light', 1440, 900],
  ['a1-spatial-bento-1280x720.png', 'home-bento', 'dark', 1280, 720],
  ['a1-spatial-bento-hc-dark.png', 'home-bento', 'hc-dark', 1440, 900],
  ['a1-spatial-bento-rt-light.png', 'home-bento', 'rt-light', 1440, 900],
  ['a2-command-workspace-dark.png', 'home-command', 'dark', 1440, 900],
  ['a2-command-workspace-light.png', 'home-command', 'light', 1440, 900],
  ['a3-living-canvas-dark.png', 'home-canvas', 'dark', 1440, 900],
  ['a3-living-canvas-light.png', 'home-canvas', 'light', 1440, 900],
  ['a-shell-immersive-dark.png', 'shell-immersive', 'dark', 1440, 900],
  ['a-shell-immersive-light.png', 'shell-immersive', 'light', 1440, 900],
  // Workstream C: 6 StarX Intelligence Modes (+ Light proofs)
  ['c1-ai-ambient-dark.png', 'ai-ambient', 'dark', 1440, 900],
  ['c1-ai-ambient-light.png', 'ai-ambient', 'light', 1440, 900],
  ['c2-ai-canvas-dark.png', 'ai-canvas', 'dark', 1440, 900],
  ['c3-ai-studio-dark.png', 'ai-studio', 'dark', 1440, 900],
  ['c3-ai-studio-light.png', 'ai-studio', 'light', 1440, 900],
  ['c4-ai-voice-dark.png', 'ai-voice', 'dark', 1440, 900],
  ['c5-ai-mission-control-dark.png', 'ai-mission', 'dark', 1440, 900],
  ['c6-ai-pip-companion-dark.png', 'ai-pip', 'dark', 1440, 900],
  ['c6-ai-pip-companion-light.png', 'ai-pip', 'light', 1440, 900],
  // Workstreams E & G (incl. 5x10 Intelligence Core Matrix!)
  ['e-personalization-studio-dark.png', 'personalization-studio', 'dark', 1440, 900],
  ['e-personalization-studio-light.png', 'personalization-studio', 'light', 1440, 900],
  ['g-assets-master-dark.png', 'assets-master', 'dark', 1440, 900],
  ['g-intelligence-5x10-matrix.png', 'intel-5x10-matrix', 'dark', 1440, 900],
  // Workstream F: High-Fidelity 13 Device Categories
  ['f-devices-desktops.png', 'dev-desktops', 'dark', 1440, 900],
  ['f-devices-phones-tablets-foldables.png', 'dev-phones-tablets', 'dark', 1440, 900],
  ['f-devices-tv-10ft-oled.png', 'dev-tv', 'oled', 1920, 1080],
  ['f-devices-watches-wear-apple.png', 'dev-wear', 'dark', 1440, 900],
  // Workstream H: All 21 Major Modules + Complete 14-State Matrix
  ['h-mod-inbox-dark.png', 'mod-inbox', 'dark', 1440, 900],
  ['h-mod-inbox-light.png', 'mod-inbox', 'light', 1440, 900],
  ['h-mod-crm-dark.png', 'mod-crm', 'dark', 1440, 900],
  ['h-mod-tasks-dark.png', 'mod-tasks', 'dark', 1440, 900],
  ['h-mod-automations-dark.png', 'mod-automations', 'dark', 1440, 900],
  ['h-mod-connect-dark.png', 'mod-connect', 'dark', 1440, 900],
  ['h-mod-analytics-dark.png', 'mod-analytics', 'dark', 1440, 900],
  ['h-mod-settings-dark.png', 'mod-settings', 'dark', 1440, 900],
  ['h-mod-approvals-dark.png', 'mod-approvals', 'dark', 1440, 900],
  ['h-mod-orders-creem-dark.png', 'mod-orders', 'dark', 1440, 900],
  ['h-mod-billing-creem-dark.png', 'mod-billing', 'dark', 1440, 900],
  ['h-mod-autopilot-dark.png', 'mod-autopilot', 'dark', 1440, 900],
  ['h-mod-knowledge-dark.png', 'mod-knowledge', 'dark', 1440, 900],
  ['h-mod-alerts-dark.png', 'mod-alerts', 'dark', 1440, 900],
  ['h-mod-onboarding-dark.png', 'mod-onboarding', 'dark', 1440, 900],
  ['h-mod-pairing-dark.png', 'mod-pairing', 'dark', 1440, 900],
  ['h-mod-calendar-dark.png', 'mod-calendar', 'dark', 1440, 900],
  ['h-mod-auth-flow-dark.png', 'mod-auth-flow', 'dark', 1440, 900],
  ['h-mod-states-14.png', 'mod-states-14', 'dark', 1440, 900]
];

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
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
    await page.goto(`${v3Base}/render.html?view=${view}&theme=${theme}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ready === true, { timeout: 10000 });
    await page.waitForTimeout(120);
    loadedFontsCount = Math.max(loadedFontsCount, await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').length));
    await page.screenshot({ path: path.join(OUT_R, file) });
  }
  await ctx.close();

  const glCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const gp = await glCtx.newPage();
  gp.on('pageerror', e => errors.push(`GL_PAGE: ${e.message}`));
  gp.on('console', m => { if (m.type() === 'error') errors.push(`GL_CON: ${m.text()}`); });
  const GL_SHOTS = [
    ['b-optics-5way-composite-dark.png', 'theme=dark&bg=composite&merge=0.22'],
    ['b-optics-5way-composite-light.png', 'theme=light&bg=composite&merge=0.22'],
    ['b-optics-5way-checker-dark.png', 'theme=dark&bg=checker&merge=0.05'],
    ['b-optics-5way-photo-dark.png', 'theme=dark&bg=photo&merge=0.35'],
    ['b-optics-5way-data-light.png', 'theme=light&bg=data&merge=0.80'],
    ['b-optics-hero-crystal-dark.png', 'theme=dark&view=hero&bg=composite&merge=0.18'],
    ['b-optics-hero-frost-light.png', 'theme=light&view=frost&bg=photo&merge=0.22']
  ];
  for (const [file, qs] of GL_SHOTS) {
    await gp.goto(`${v3Base}/optics-lab.html?${qs}`, { waitUntil: 'networkidle' });
    await gp.waitForFunction(() => window.__glReady === true, { timeout: 15000 });
    await gp.waitForTimeout(450);
    await gp.screenshot({ path: path.join(OUT_R, file) });
  }
  await glCtx.close();

  const cmpCtx = await browser.newContext({ viewport: { width: 1680, height: 640 }, deviceScaleFactor: 2 });
  const cp = await cmpCtx.newPage();
  const CMPS = [
    ['cmp-v5-v2-v3-desktop-dark.png', 'Desktop Evolution — V5 Baseline → V2 Horizon → V3 Spatial Intelligence Bento',
      '/docs/phase-7/evidence/liquid-vnext-v5/desktop-1440x900-dark.png',
      '/docs/phase-7/liquid-v2/renders/flagship-a1-home-dark-winner.png',
      '/docs/phase-7/liquid-v3/renders/a1-spatial-bento-dark.png'],
    ['cmp-v5-v2-v3-desktop-light.png', 'Light Mode Evolution — V5 Washed → V2 Porcelain → V3 Porcelain Bento',
      '/docs/phase-7/evidence/liquid-vnext-v5/desktop-1440x900-light.png',
      '/docs/phase-7/liquid-v2/renders/flagship-b1-home-light-winner.png',
      '/docs/phase-7/liquid-v3/renders/a1-spatial-bento-light.png']
  ];
  for (const [file, title, s1, s2, s3] of CMPS) {
    await cp.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
      body{margin:0;background:#08090C;color:#F2F4F8;font-family:system-ui,sans-serif;padding:24px 28px;height:640px;box-sizing:border-box;display:flex;flex-direction:column;gap:14px}
      h1{margin:0;font-size:21px;font-weight:600}
      .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;flex:1;min-height:0}
      .col{background:#101217;border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:8px;min-height:0}
      .hdr{display:flex;justify-content:space-between;font-size:11px;font-weight:600}
      img{width:100%;height:100%;object-fit:contain;border-radius:8px;background:#050608;min-height:0}
    </style></head><body><h1>${title}</h1><div class="grid">
      <div class="col"><div class="hdr"><span>V5 Baseline</span><span style="color:#F2C067">Existing screenshot</span></div><img src="${base}${s1}"/></div>
      <div class="col"><div class="hdr"><span>V2 Design Gate</span><span style="color:#7CC4FA">Prototype (CSS)</span></div><img src="${base}${s2}"/></div>
      <div class="col"><div class="hdr"><span>V3 Final Gate</span><span style="color:#4ADEA5">Bento CSS + Separate WebGL Lab</span></div><img src="${base}${s3}"/></div>
    </div></body></html>`, { waitUntil: 'networkidle' });
    await cp.waitForTimeout(150);
    await cp.screenshot({ path: path.join(OUT_R, file) });
  }
  await cmpCtx.close();

  const rec = async (url, durMs, outName, makeGif = false) => {
    const vCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: OUT_M, size: { width: 1280, height: 720 } } });
    const vp = await vCtx.newPage();
    await vp.goto(url, { waitUntil: 'networkidle' });
    await vp.waitForTimeout(durMs);
    const p = await vp.video().path();
    await vCtx.close();
    const webm = path.join(OUT_M, `${outName}.webm`), mp4 = path.join(OUT_M, `${outName}.mp4`);
    if (fs.existsSync(webm)) fs.unlinkSync(webm);
    fs.renameSync(p, webm);
    execFileSync(FFMPEG, ['-y','-i',webm,'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',mp4], { stdio:'ignore' });
    if (makeGif) execFileSync(FFMPEG, ['-y','-i',webm,'-vf','fps=8,scale=560:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96[p];[s1][p]paletteuse','-loop','0',path.join(OUT_M, `${outName}.gif`)], { stdio:'ignore' });
  };
  if (process.env.SKIP_VIDEO !== '1') {
    await rec(`${v3Base}/motion-v3.html`, 48500, 'starx-liquid-v3-integrated-48s', false);
    await rec(`${v3Base}/optics-lab.html?theme=dark&view=hero&bg=composite&anim=1`, 6500, 'starx-liquid-v3-optics-merge', true);
    await rec(`${v3Base}/motion-v3.html?rm=1&clip=short`, 9800, 'starx-liquid-v3-reduced-motion', false);
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    standalone: true,
    shaderParity: 'PASS (byte-identical vert & frag)',
    loadedFontsCount,
    totalRenders: SHOTS.length + GL_SHOTS.length + CMPS.length,
    webglRenders: GL_SHOTS.length,
    motionClips: ['starx-liquid-v3-integrated-48s.{mp4,webm}', 'starx-liquid-v3-optics-merge.{mp4,webm,gif}', 'starx-liquid-v3-reduced-motion.{mp4,webm}'],
    errors
  };
  fs.writeFileSync(path.join(OUT_R, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify(manifest, null, 2));
} finally {
  await browser.close();
  server.close();
}
