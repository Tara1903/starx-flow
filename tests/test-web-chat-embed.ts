import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { GET } from '../src/app/widget.js/route';

const workspace = '11111111-1111-4111-8111-111111111111';
const script = await (await GET()).text();
const requests: Array<Record<string, unknown>> = [];
let rejectNext = false;
const api = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
  if (req.url?.startsWith('/widget.js')) {
    res.setHeader('Content-Type', 'application/javascript');
    res.end(script); return;
  }
  if (req.url?.startsWith('/api/chat/config')) {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ businessName: 'Fixture Salon', greetingMessage: 'How can we help?' }));
    return;
  }
  if (req.url === '/api/chat' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      requests.push(JSON.parse(body));
      res.setHeader('Content-Type', 'application/json');
      if (rejectNext) {
        res.writeHead(503).end(JSON.stringify({ error: 'Delivery unavailable' }));
      } else {
        res.end(JSON.stringify({ success: true, reply: 'A team member can help.', guestToken: 'signed-fixture-token' }));
      }
    });
    return;
  }
  res.writeHead(404).end();
});
await new Promise<void>(resolve => api.listen(0, '127.0.0.1', resolve));
const apiPort = (api.address() as { port: number }).port;
const site = http.createServer((_req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.end(`<!doctype html><html><body><h1>Customer site</h1><script src="http://127.0.0.1:${apiPort}/widget.js" data-org-id="${workspace}"></script></body></html>`);
});
await new Promise<void>(resolve => site.listen(0, '127.0.0.1', resolve));
const sitePort = (site.address() as { port: number }).port;
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${sitePort}/`);
  const widget = page.locator('#starx-chat-widget-root');
  await widget.locator('button.toggle').click();
  await widget.locator('input.input').fill('Can I book?');
  await widget.locator('button.send').click();
  await widget.locator('.bubble').filter({ hasText: 'A team member can help.' }).waitFor();
  assert.equal(requests[0]?.organizationId, workspace);
  assert.equal(requests[0]?.guestToken, null);
  assert.equal(await page.locator('iframe').count(), 0);

  await page.reload();
  await widget.locator('button.toggle').click();
  await widget.locator('input.input').fill('And tomorrow?');
  await widget.locator('button.send').click();
  await widget.locator('.bubble').filter({ hasText: 'A team member can help.' }).waitFor();
  assert.equal(requests[1]?.guestToken, 'signed-fixture-token');

  rejectNext = true;
  await widget.locator('input.input').fill('This must fail');
  await widget.locator('button.send').click();
  await widget.locator('.status').filter({ hasText: 'Delivery unavailable' }).waitFor();
  assert.equal(await widget.locator('.bubble').filter({ hasText: 'This must fail' }).count(), 0);
  console.log('Web chat embed passed: cross-origin script, workspace, signed-token reuse, no iframe and honest delivery failure.');
} finally {
  await browser.close();
  site.close();
  api.close();
}
