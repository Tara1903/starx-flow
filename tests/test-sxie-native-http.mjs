import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const binding = process.env.SXIE_NATIVE_BINDING;
assert.ok(binding, 'Set SXIE_NATIVE_BINDING to the target-matched release addon.');
const missingAddon = process.argv.includes('--missing-addon');
const clientsOption = process.argv.find(argument => argument.startsWith('--clients='));
const clientCount = clientsOption ? Number(clientsOption.slice('--clients='.length)) : 4;
assert.ok(Number.isInteger(clientCount) && clientCount >= 1 && clientCount <= 32);
const soakOption = process.argv.find(argument => argument.startsWith('--soak-seconds='));
const soakSeconds = soakOption ? Number(soakOption.slice('--soak-seconds='.length)) : 0;
assert.ok(Number.isInteger(soakSeconds) && soakSeconds >= 0 && soakSeconds <= 1800);
const preload = fileURLToPath(new URL('./fixtures/sxie-env-guard.cjs', import.meta.url));
const actor = '11111111-1111-4111-8111-111111111111';
const organization = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const fixture = createServer((req, response) => {
  response.setHeader('content-type', 'application/json');
  if (req.url === '/auth/v1/user') { response.end(JSON.stringify({ id: actor })); return; }
  if (req.url?.startsWith('/rest/v1/organization_members?')) {
    response.end(JSON.stringify([{ organization_id: organization, role: 'owner' }])); return;
  }
  response.writeHead(404);
  response.end('{}');
});
fixture.listen(0, '127.0.0.1');
await once(fixture, 'listening');
const upstream = 'http://127.0.0.1:' + fixture.address().port;
const headers = { 'content-type': 'application/json', Authorization: 'Bearer fixture-http-session',
  'X-Organization-ID': organization };
const payload = {
  message: 'Can I book an appointment?',
  title: 'Synthetic schedules and services',
  document: 'Hours: 09:00am - 06:00pm\n' + Array.from({ length: 140 }, (_, i) => 'Service ' + i + ' costs $' + (25 + i)).join('\n'),
  bookingSeries: [4, 5, 6, 5, 7, 8, 9, 10, 11, 10, 12, 11, 13, 14], bookedSlots: 15, capacitySlots: 20,
};

async function start(mode) {
  const env = { ...process.env, SUPABASE_URL: upstream, SUPABASE_SERVICE_ROLE_KEY: 'synthetic-http-service',
    SXIE_NATIVE_MODE: mode, SXIE_VERIFY_NATIVE_LOAD: '1', SXIE_VERIFY_NATIVE_PATH: binding,
    SXIE_MEASURE_HTTP_RUNTIME: '1' };
  if (process.argv.includes('--packaged')) delete env.SXIE_NATIVE_BINDING;
  if (missingAddon) env.SXIE_NATIVE_BINDING = binding + '.missing.node';
  const proc = spawn(process.execPath, ['--require', preload, 'node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '0'], {
    env,
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  let log = '';
  proc.stderr.on('data', chunk => { log += chunk; });
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Next start timed out: ' + log)), 60000);
    proc.once('close', status => { clearTimeout(timer); reject(new Error('Next failed: ' + status + ': ' + log)); });
    proc.stdout.on('data', chunk => {
      log += chunk;
      const local = log.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (local) { clearTimeout(timer); resolve(local[0]); }
    });
  }).catch(error => { proc.kill(); throw error; });
  return { proc, base, getLog: () => log };
}

async function sampleRuntime(proc) {
  return new Promise((resolve, reject) => {
    const onMessage = message => {
      if (message?.type !== 'sxie-http-runtime') return;
      clearTimeout(timer);
      proc.off('message', onMessage);
      const { type, ...metrics } = message;
      resolve(metrics);
    };
    const timer = setTimeout(() => {
      proc.off('message', onMessage);
      reject(new Error('Runtime measurement timed out.'));
    }, 5000);
    proc.on('message', onMessage);
    proc.send({ type: 'sxie-http-runtime' });
  });
}

const body = JSON.stringify(payload);
const post = async (base, requestHeaders = headers, requestBody = body) => {
  const start = performance.now();
  const response = await fetch(base + '/api/sxie/compute', {
    method: 'POST', headers: requestHeaders, body: requestBody, signal: AbortSignal.timeout(30000),
  });
  const { meta, ...result } = await response.json();
  return { result, status: response.status, ms: performance.now() - start };
};
const measurements = {};
let reference;
try {
  const modes = soakSeconds ? ['typescript'] : ['typescript', 'rust', 'shadow'];
  for (const mode of modes) {
    const { proc, base, getLog } = await start(mode);
    try {
      const first = await post(base);
      assert.equal(first.status, 200);
      assert.equal(first.result.decision.outcome, 'reject_prohibited');
      assert.equal(first.result.facts.facts.length, 141);
      if (!reference) reference = first.result;
      else assert.deepEqual(first.result, reference);
      for (let i = 0; i < 12; i++) assert.equal((await post(base)).status, 200);
      const times = [];
      for (let i = 0; i < 50; i++) {
        const sample = await post(base);
        assert.equal(sample.status, 200);
        times.push(sample.ms);
      }
      times.sort((a, b) => a - b);
      const addonLoads = (getLog().match(/fixture: SXIE native addon loaded/g) ?? []).length;
      assert.equal(addonLoads, mode === 'typescript' || missingAddon ? 0 : 1, `Native load count in ${mode} mode.\n${getLog()}`);
      const p = (q) => Number(times[Math.ceil(q * times.length) - 1].toFixed(3));
      measurements[mode] = { firstMs: Number(first.ms.toFixed(3)), p50Ms: p(.5), p95Ms: p(.95), p99Ms: p(.99), samples: times.length, addonLoads };
      if (process.argv.includes('--concurrent') || clientsOption) {
        const concurrent = [];
        const startTime = performance.now();
        for (let batch = 0; batch < 12; batch += 1) {
          const responses = await Promise.all(Array.from({ length: clientCount }, () => post(base)));
          for (const response of responses) {
            assert.equal(response.status, 200);
            assert.deepEqual(response.result, reference);
            concurrent.push(response.ms);
          }
        }
        const duration = performance.now() - startTime;
        concurrent.sort((a, b) => a - b);
        measurements[mode].concurrent = {
          clients: clientCount, samples: concurrent.length, requestsPerSecond: concurrent.length * 1000 / duration,
          p50Ms: concurrent[Math.ceil(concurrent.length * .5) - 1],
          p95Ms: concurrent[Math.ceil(concurrent.length * .95) - 1],
          p99Ms: concurrent[Math.ceil(concurrent.length * .99) - 1],
        };
      }
      if (soakSeconds) {
        const mixedInputs = [
          body,
          JSON.stringify({ ...payload, title: 'Sparse operations', document: 'Public information is available during business hours. '.repeat(270) }),
          JSON.stringify({ ...payload, title: 'Multilingual operations', document: 'Clinic fee ₹1,500.\n診療のご案内。\nخدمة العملاء.' }),
          JSON.stringify({ message: 'What hours are available?', bookingSeries: [1, 2, 3, 4, 5, 6, 7] }),
        ];
        const expected = await Promise.all(mixedInputs.map(input => post(base, headers, input)));
        assert.ok(expected.every(sample => sample.status === 200));
        const runtime = [];
        const latencies = [];
        const startsAt = performance.now();
        let nextSample = startsAt;
        let requestOffset = 0;
        while (performance.now() - startsAt < soakSeconds * 1000) {
          const batchStart = performance.now();
          await Promise.all(Array.from({ length: clientCount }, async (_, index) => {
            const kind = (requestOffset + index) % mixedInputs.length;
            const response = await post(base, headers, mixedInputs[kind]);
            assert.equal(response.status, 200);
            assert.deepEqual(response.result, expected[kind].result);
            latencies.push(response.ms);
          }));
          requestOffset += clientCount;
          if (performance.now() >= nextSample) {
            const metrics = await sampleRuntime(proc);
            const sample = { elapsedSeconds: Math.round((performance.now() - startsAt) / 1000),
              requests: latencies.length, ...metrics };
            runtime.push(sample);
            console.log(JSON.stringify({ soakProgress: sample }));
            nextSample += 30000;
          }
          await delay(Math.max(0, 250 - (performance.now() - batchStart)));
        }
        const elapsedSeconds = (performance.now() - startsAt) / 1000;
        latencies.sort((a, b) => a - b);
        const percentile = p => Number(latencies[Math.ceil(p * latencies.length) - 1].toFixed(3));
        measurements[mode].soak = { clients: clientCount, workloads: mixedInputs.length, elapsedSeconds,
          requests: latencies.length, errors: 0, requestsPerSecond: latencies.length / elapsedSeconds,
          p50Ms: percentile(.5), p95Ms: percentile(.95), p99Ms: percentile(.99), runtime };
      }
      measurements[mode].runtime = await sampleRuntime(proc);
      if (mode === 'rust' && process.argv.includes('--chromium')) {
        const { chromium } = await import('playwright');
        const browser = await chromium.launch({ headless: true });
        try {
          const page = await browser.newPage({ serviceWorkers: 'block' });
          await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
          const home = await page.goto(base, { waitUntil: 'domcontentloaded' });
          assert.equal(home?.status(), 200);
          await page.locator('h1').first().waitFor({ state: 'visible' });
          await page.goto(base + '/dashboard', { waitUntil: 'domcontentloaded' });
          await page.waitForURL(url => url.pathname === '/login' && url.searchParams.get('returnUrl') === '/dashboard');
          const browserResult = await page.evaluate(async args => {
            const authorized = await fetch('/api/sxie/compute', { method: 'POST', headers: args.headers, body: args.body });
            const denied = await fetch('/api/sxie/compute', { method: 'POST', headers: {
              ...args.headers, 'X-Organization-ID': 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            }, body: args.body });
            const actionsAnonymous = await fetch('/api/sxie/actions');
            const actionsForeign = await fetch('/api/sxie/actions', { headers: {
              ...args.headers, 'X-Organization-ID': 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            } });
            return { allowed: authorized.status, denied: denied.status, decision: (await authorized.json()).decision.outcome,
              actionsAnonymous: actionsAnonymous.status, actionsForeign: actionsForeign.status };
          }, { headers, body });
          assert.deepEqual(browserResult, { allowed: 200, denied: 403, decision: 'reject_prohibited',
            actionsAnonymous: 401, actionsForeign: 403 });
          console.log('PASS: Chromium verified the homepage, dashboard login redirect, built admin API and sibling workspace denial.');
        } finally { await browser.close(); }
      }
    } finally {
      proc.kill();
      await once(proc, 'close');
    }
  }
  console.log(JSON.stringify({ httpBoundary: '/api/sxie/compute', ...measurements }));
} finally {
  await new Promise(resolve => fixture.close(resolve));
}
