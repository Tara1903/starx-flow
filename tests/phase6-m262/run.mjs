// Clean-copy M26.2 runtime runner: builds & runs Next without .env.local against isolated PGlite fixture.
// Executes: (1) 14 API/E2E checks, (2) 3rd Playwright visual/a11y matrix, (3) >=10m visible+hidden idle observation.
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { startFixture, FIXTURE_PORT, APP_PORT } from '../phase6-m261/fixture.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const evidenceDir = path.join(root, 'docs', 'phase-6-customer-experience', 'evidence', 'm26.2');
await mkdir(evidenceDir, { recursive: true });

const buildDir = await mkdtemp(path.join(tmpdir(), 'starx-m262-build-'));
const systemKeys = /^(path|pathext|systemroot|windir|temp|tmp|tmpdir|home|userprofile|appdata|localappdata|programfiles.*|systemdrive|comspec|number_of_processors|processor_architecture|lang|ssl_cert_file|node_extra_ca_certs|https?_proxy|no_proxy)$/i;
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => systemKeys.test(k)));
Object.assign(env, {
  NEXT_TELEMETRY_DISABLED: '1',
  NODE_ENV: 'production',
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${FIXTURE_PORT}`,
  SUPABASE_URL: `http://127.0.0.1:${FIXTURE_PORT}`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-m262-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'local-m262-service-role',
  CREEM_MODE: 'test',
  WHATSAPP_AUTONOMOUS_REPLY: 'false',
  ALLOW_LIVE_CREDENTIAL_TESTS: 'false',
  BOOKING_MANAGEMENT_SECRET: 'local-m262-booking-secret',
  CREDENTIAL_VAULT_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  CONNECT_OAUTH_SIGNING_SECRET: 'local-m262-oauth-signing-secret-32chars',
  WEB_CHAT_SESSION_SECRET: 'local-m262-web-chat-secret-32chars',
  GEMINI_API_KEY: '',
  NVIDIA_API_KEY: '',
  RESEND_API_KEY: '',
  NEXT_PUBLIC_ENABLE_VOICE_SIMULATION: 'false',
  M261_EVIDENCE_DIR: evidenceDir,
  M261_APP_URL: `http://127.0.0.1:${APP_PORT}`,
  M261_FIXTURE_URL: `http://127.0.0.1:${FIXTURE_PORT}`,
  M262_EVIDENCE_DIR: evidenceDir,
  M262_APP_URL: `http://127.0.0.1:${APP_PORT}`,
  M262_FIXTURE_URL: `http://127.0.0.1:${FIXTURE_PORT}`,
  M262_BUILD_DIR: buildDir,
});

function launch(args, cwd, extraEnv = {}) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...env, ...extraEnv },
    stdio: 'inherit',
    windowsHide: true,
  });
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
  return { child, done };
}

async function ensureFree(port) {
  const check = createServer();
  await new Promise((resolve, reject) => check.once('error', reject).listen(port, '127.0.0.1', resolve));
  await new Promise((resolve) => check.close(resolve));
}

const linked = [];
let fixture;
let app;

try {
  await Promise.all([ensureFree(FIXTURE_PORT), ensureFree(APP_PORT)]);
  fixture = await startFixture(FIXTURE_PORT);
  console.log(`[M26.2] Isolated PGlite fixture ready on http://127.0.0.1:${FIXTURE_PORT}`);

  for (const name of [
    'src',
    'tests/phase6-m261',
    'tests/phase6-m262',
    'supabase/migrations',
    'package.json',
    'package-lock.json',
    'next.config.js',
    'tsconfig.json',
    'next-env.d.ts',
    'postcss.config.mjs',
  ]) {
    await cp(path.join(root, name), path.join(buildDir, name), { recursive: true });
  }
  await mkdir(path.join(root, 'test-results'), { recursive: true });
  for (const name of ['node_modules', 'public', 'test-results']) {
    const link = path.join(buildDir, name);
    await symlink(path.join(root, name), link, process.platform === 'win32' ? 'junction' : 'dir');
    linked.push(link);
  }

  const nextBin = path.join(buildDir, 'node_modules/next/dist/bin/next');
  console.log('[M26.2] Building clean copy (no .env.local)...');
  const buildCode = await launch([nextBin, 'build', '--webpack'], buildDir).done;
  if (buildCode !== 0) throw new Error('Isolated M26.2 Next build failed');

  console.log(`[M26.2] Starting Next server on http://127.0.0.1:${APP_PORT}...`);
  app = launch([nextBin, 'start', '--hostname', '127.0.0.1', '--port', String(APP_PORT)], buildDir);

  let ready = false;
  for (let i = 0; i < 120 && app.child.exitCode === null; i++) {
    try {
      ready = (await fetch(`http://127.0.0.1:${APP_PORT}/robots.txt`)).ok;
    } catch {
      // retry
    }
    if (ready) break;
    await sleep(250);
  }
  if (!ready || app.child.exitCode !== null) {
    throw new Error('Isolated M26.2 Next server did not become ready');
  }

  const apiCode = await launch([path.join(root, 'tests/phase6-m261/api-and-e2e.mjs')], root).done;
  const uiCode = await launch([path.join(root, 'tests/phase6-m262/visual-a11y.mjs')], root).done;
  const idleCode = await launch([path.join(root, 'tests/phase6-m262/idle-10min.mjs')], root).done;

  await writeFile(
    path.join(evidenceDir, 'runner-summary.json'),
    JSON.stringify({ apiCode, uiCode, idleCode, timestamp: new Date().toISOString() }, null, 2)
  );
  process.exitCode = apiCode === 0 && uiCode === 0 && idleCode === 0 ? 0 : 1;
} finally {
  if (app) {
    app.child.kill();
    await app.done;
  }
  if (fixture) await fixture.close();
  for (const link of linked) {
    await unlink(link).catch(() => undefined);
  }
  if (path.dirname(buildDir) === tmpdir() && path.basename(buildDir).startsWith('starx-m262-build-')) {
    await rm(buildDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }).catch(() => undefined);
  }
}
