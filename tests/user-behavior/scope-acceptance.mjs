import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { startFixture, email, password, personalWorkspace, tables } from './fixture.mjs';

const base = 'http://127.0.0.1:3243';
const output = 'test-results/user-behavior';
await mkdir(output, { recursive: true });

const server = await startFixture();
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  reducedMotion: 'reduce',
  serviceWorkers: 'block',
});
await context.route('**/*', (route) =>
  [base, 'http://127.0.0.1:3242'].includes(new URL(route.request().url()).origin)
    ? route.continue()
    : route.abort()
);

const page = await context.newPage();
page.setDefaultTimeout(15000);
page.setDefaultNavigationTimeout(100000);

const rows = [];
const pageErrors = [];
page.on('pageerror', (err) => pageErrors.push(err.message));

const visit = async (urlPath) => {
  await page.goto(base + urlPath, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => window.__starx_auth_store && !window.__starx_auth_store.getState().isLoading,
    undefined,
    { timeout: 60000 }
  );
  const consent = page.locator('#consent-essential-only');
  if (await consent.isVisible()) await consent.click();
};

const nav = async (label) => {
  const item = page.locator('button[data-nav-item]').filter({ has: page.getByText(label, { exact: true }) }).first();
  await item.click();
  await page.waitForFunction(
    () => (document.querySelector('[aria-label="Dashboard workspace"]')?.innerText.trim().length || 0) > 10
  );
};

async function run(name, fn) {
  try {
    const detail = await fn();
    rows.push({ name, pass: true, detail });
    console.log('PASS', name);
  } catch (e) {
    rows.push({ name, pass: false, error: String(e?.message || e).slice(0, 800) });
    console.error('FAIL', name, e?.message || e);
  }
  await writeFile(output + '/scope-acceptance.json', JSON.stringify(rows, null, 2));
}

try {
  await run('sign into local disposable owner workspace and check password recovery route', async () => {
    await visit('/auth/reset-password');
    await page.getByText(/Reset password|Recovery/i).first().waitFor();

    await visit('/login');
    await page.getByPlaceholder('Email or Username').first().fill(email);
    await page.getByPlaceholder('Password', { exact: true }).first().fill(password);
    await page.getByTestId('login-submit-btn').click();
    await page.waitForURL('**/dashboard**', { timeout: 60000 });
    await page.waitForFunction(() => Boolean(window.__starx_auth_store?.getState().user));
  });

  await run('AI Fleet creates specialist agent and renders History & Analytics tab', async () => {
    await nav('AI Workforce');
    await page.getByRole('button', { name: 'Create specialist' }).click();
    await page.getByPlaceholder('e.g. Retention Concierge').fill('Retention QA Specialist');
    const createResponse = page.waitForResponse(response => response.url().endsWith('/api/agents') && response.request().method()==='POST');
    await page.getByRole('button', { name: 'Create agent' }).click();
    assert.equal((await createResponse).status(),201,'Specialist creation must persist with the selected plan');
    await page.getByText('Retention QA Specialist').first().waitFor();

    await page.getByRole('button', { name: /History & Analytics/i }).click();
    await page.getByText(/Total Traces|Execution History|Fleet/i).first().waitFor();
  });

  await run('CRM directory exposes segmentation filter, Lead Finder, and Sequences tabs', async () => {
    await nav('CRM & Leads');
    await page.getByRole('button', { name: 'Directory', exact: true }).click();
    const segSelect = page.getByLabel('Filter by segment');
    await segSelect.waitFor();
    await segSelect.selectOption('high_fit');
    await segSelect.selectOption('opted_in');
    await segSelect.selectOption('all');

    await page.getByRole('button', { name: /Lead Finder/i }).click();
    // Wait for the workspace-keyed Finder to resolve before interacting with its selector.
    await page.getByRole('button', { name: 'Find Leads', exact: true }).waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.innerText.trim() === 'Find Leads' && !button.disabled));
    const niche = page.getByRole('combobox', { name: /Business niche \/ industry/i });
    await niche.click();
    const search = page.getByRole('textbox', { name: 'Search industry or business subtype' });
    await search.focus();
    await search.pressSequentially('dentist');
    assert.equal(await search.inputValue(), 'dentist');
    const dentalOption = page.getByRole('option', { name: /dental clinic/i }).first();
    try { await dentalOption.waitFor({state:'visible'}); } catch (error) {
      console.error('Industry selector diagnostics:', await page.getByRole('listbox').allTextContents());
      await page.screenshot({path: output + '/industry-selector-failure.png'});
      throw error;
    }
    await dentalOption.click();
    assert.match(await niche.innerText(), /dental|dentist/i);
    await page.getByPlaceholder('e.g. Berlin').waitFor();

    await page.getByRole('button', { name: 'Sequences', exact: true }).click();
    await page.getByText(/Sequences|Follow-up/i).first().waitFor();
  });

  await run('AI Playground runs in isolated simulation mode without creating real appointments', async () => {
    const beforeBookings = (tables.get('appointments') || []).length;
    await nav('AI Playground');
    await page.getByText('Simulation Only · No Live Writes').waitFor();
    const input = page.getByLabel('Test customer message');
    await input.fill('Can I book a consultation tomorrow at 3pm?');
    await input.press('Enter');
    await page.getByText(/Assistant/i).first().waitFor({ timeout: 20000 });
    const afterBookings = (tables.get('appointments') || []).length;
    assert.equal(afterBookings, beforeBookings, 'Playground simulation must never write real appointments');
  });

  await run('Business OS overview renders live telemetry cockpit without crashes', async () => {
    await nav('Business OS');
    await page.getByText(/Cockpit|Business OS/i).first().waitFor();
  });

  await run('Digital Waivers & Health Intake publishes template, issues link, and enforces consent + signature on /intake/[token]', async () => {
    await nav('Settings');
    await page.getByText('Digital waivers & health intake').waitFor();
    await page.getByPlaceholder('Template title (e.g. Clinic Waiver)').fill('Synthetic Pre-Visit Waiver');
    const publishRespPromise = page.waitForResponse(
      (r) => r.url().includes('/api/intake/templates') && r.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Publish template' }).click();
    const publishResp = await publishRespPromise;
    assert.equal(publishResp.status(), 201, `Expected POST /api/intake/templates 201, got ${publishResp.status()}`);

    await page.getByPlaceholder('Customer name for link').waitFor({ timeout: 15000 });
    await page.getByPlaceholder('Customer name for link').fill('Jane Synthetic');
    await page.getByRole('button', { name: 'Issue intake link' }).click();

    const pathEl = page.locator('span.font-mono', { hasText: '/intake/' }).first();
    await pathEl.waitFor({ timeout: 15000 });
    const rawIntakeUrl = (await pathEl.innerText()).trim();
    const intakePath = rawIntakeUrl.startsWith('http') ? new URL(rawIntakeUrl).pathname : rawIntakeUrl;
    assert(intakePath.startsWith('/intake/'), `Expected /intake/... path, got ${rawIntakeUrl}`);

    // Test GDPR delete modal still fails safe on Cancel before leaving Settings
    await page.getByRole('button', { name: 'Erase All Data (Art. 17)' }).click();
    const dlg = page.getByRole('dialog').filter({ hasText: /erasure/i });
    await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();

    // Visit customer tokenized waiver signing page in browser
    await page.goto(base + intakePath, { waitUntil: 'domcontentloaded' });
    await page.getByText('Synthetic Pre-Visit Waiver').waitFor({ timeout: 15000 });

    const submitBtn = page.getByRole('button', { name: 'Sign & submit form' });
    await submitBtn.waitFor({ timeout: 15000 });

    const textInputs = page.locator('form input[type="text"]');
    if ((await textInputs.count()) > 1) {
      await textInputs.first().fill('Synthetic patient answer - no real PHI');
    }
    const textareas = page.locator('form textarea');
    if ((await textareas.count()) > 0) {
      await textareas.first().fill('Synthetic pre-visit notes - test fixture only');
    }

    await page.getByPlaceholder('Jane Synthetic').fill('Jane Synthetic');
    const readinessBox = page.getByLabel(/Yes, confirmed/i);
    if ((await readinessBox.count()) > 0) {
      await readinessBox.first().check();
    }
    // Must reject submission when explicit consent checkbox is unchecked
    await submitBtn.click();
    await page.getByText(/Please acknowledge the consent statement before signing/i).waitFor({ timeout: 10000 });

    await page.getByLabel(/I acknowledge and consent to the terms above/i).check();
    await submitBtn.click();

    await page.getByText('Form submitted & signed').waitFor({ timeout: 15000 });
  });

  await run('Removed Baileys/calling & deferred SMS/Voice/deposits are absent from UI and blocked by API', async () => {
    await visit('/dashboard');
    await nav('Integrations');
    const channelsText = await page.getByRole('region', { name: 'Dashboard workspace' }).innerText();
    assert(!/baileys|scan qr|qr pairing|whatsapp calling/i.test(channelsText), 'Channels workspace must not expose Baileys/QR/calling');
    assert(/SMS \/ Twilio Gateway/i.test(channelsText) && /Deferred/i.test(channelsText), 'Channels must label SMS/Twilio as Deferred');

    await nav('Voice AI');
    const voiceText = await page.getByRole('region', { name: 'Dashboard workspace' }).innerText();
    assert(/Live PSTN & Real-Time Voice AI Deferred/i.test(voiceText), 'Voice AI tab must disclose deferred live telephony status');
    assert(!/whatsapp calling/i.test(voiceText), 'Voice AI tab must not mention WhatsApp calling');

    const apiChecks = await page.evaluate(async () => {
      let accessToken = '';
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.includes('auth-token')) {
          try {
            const parsed = JSON.parse(localStorage.getItem(k) || '{}');
            if (parsed?.access_token) accessToken = parsed.access_token;
          } catch {}
        }
      }
      const headers = {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      };
      const smsRes = await fetch('/api/integrations/channels/connect', {
        method: 'POST',
        headers,
        body: JSON.stringify({ channelKey: 'SMS', credentials: { sid: 'AC123' } }),
      });
      const depositRes = await fetch('/api/automation/recovery', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: 'deposit_link',
          customerName: 'Test',
          serviceName: 'Consult',
          amountEur: 50,
        }),
      });
      return {
        smsStatus: smsRes.status,
        smsBody: await smsRes.json().catch(() => ({})),
        depositStatus: depositRes.status,
        depositBody: await depositRes.json().catch(() => ({})),
      };
    });
    assert.equal(apiChecks.smsStatus, 403, `Expected authenticated SMS connect 403 DEFERRED_FEATURE, got ${apiChecks.smsStatus}: ${JSON.stringify(apiChecks.smsBody)}`);
    assert.equal(apiChecks.depositStatus, 503, `Expected authenticated deposit link 503 unavailable, got ${apiChecks.depositStatus}: ${JSON.stringify(apiChecks.depositBody)}`);
  });

  await run('ordinary authenticated browser verifies plan limits, shared billing, downgrade and revoked membership', async () => {
    await visit('/dashboard');
    const request = (path, payload, org) => page.evaluate(async ({ path, payload, org }) => {
      const sessionKey = Object.keys(localStorage).find(key => key.includes('auth-token'));
      const session = JSON.parse(localStorage.getItem(sessionKey) || '{}');
      const headers = { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' };
      if (org) headers['x-organization-id'] = org;
      const result = await fetch(path, { method: payload ? 'POST' : 'GET', headers, ...(payload ? {body:JSON.stringify(payload)} : {}) });
      return { status: result.status, body: await result.json() };
    }, {path, payload, org});
    const parent = personalWorkspace.id;
    const sub = tables.get('subscriptions').find(row => row.organization_id === parent);
    const originalSub = {...sub};
    const originalPlan = personalWorkspace.plan;
    const setPlan = (plan, status = 'active') => {
      personalWorkspace.plan = plan;
      Object.assign(sub, {plan_id:plan, status, selected_platform:plan==='single_platform'?'web_chat':null,
        trial_ends_at:new Date(Date.now()+(status==='trialing' ? 86400000 : -86400000)).toISOString()});
    };
    const child = '4a9ed6ae-8ca8-46f6-962f-3c60a4a98d5a';
    const actor = tables.get('organization_members').find(row => row.organization_id === parent).user_id;
    try {
      for (const [plan, credits] of [['trial',100],['single_platform',2000],['starter',4000],['growth',10000],['pro',20000]]) {
        setPlan(plan, plan==='trial'?'trialing':'active');
        const wallet = await request('/api/entitlements', null, parent);
        assert.equal(wallet.status,200,JSON.stringify(wallet.body));
        assert.equal(wallet.body.entitlements.planId,plan);
        assert.equal(wallet.body.creditWallet.includedTotal,credits);
      }
      setPlan('starter');
      const create = await request('/api/team/workspaces',{action:'create',name:'Disallowed extra workspace'},parent);
      assert.equal(create.status,403);
      assert.equal(create.body.code,'PLAN_FEATURE_LOCKED');
      setPlan('growth');
      tables.get('organizations').push({id:child,name:'Synthetic inherited workspace',plan:'growth',settings:{billingOrganizationId:parent}});
      tables.get('organization_members').push({organization_id:child,user_id:actor,role:'owner'});
      assert.equal((await request('/api/team/workspaces',{action:'select',organizationId:child})).status,200);
      const inherited=await request('/api/entitlements',null,child);
      assert.equal(inherited.status,200);
      assert.equal(inherited.body.entitlements.planId,'growth');
      assert.equal(inherited.body.creditWallet.includedTotal,10000);
      setPlan('starter');
      const downgraded=await request('/api/entitlements',null,child);
      assert.equal(downgraded.status,200);
      assert.equal(downgraded.body.entitlements.isReadOnly,true);
      const blocked=await request('/api/ai/sandbox',{message:'Synthetic test'},child);
      assert.equal(blocked.status,403);
      assert.equal(blocked.body.code,'READ_ONLY_MODE');
      tables.set('organization_members',tables.get('organization_members').filter(row=>row.organization_id!==child));
      assert.equal((await request('/api/entitlements',null,child)).status,403);
      assert.equal((await request('/api/team/workspaces',{action:'select',organizationId:parent})).status,200);
      setPlan('trial','trialing');
      sub.trial_ends_at=new Date(Date.now()-86400000).toISOString();
      const expired=await request('/api/ai/sandbox',{message:'Synthetic test'},parent);
      assert.equal(expired.status,403);
      assert.equal(expired.body.code,'READ_ONLY_MODE');
      setPlan('starter','cancelled');
      const blockedTask=await request('/api/tasks',{title:'Synthetic read-only task'},parent);
      assert.equal(blockedTask.status,403);
      assert.equal(blockedTask.body.code,'READ_ONLY_MODE');
      const anonymous=await browser.newContext();
      try { assert.equal((await anonymous.request.get(base+'/api/entitlements')).status(),401); } finally { await anonymous.close(); }
    } finally {
      personalWorkspace.plan=originalPlan;
      Object.assign(sub,originalSub);
      tables.set('organizations',tables.get('organizations').filter(row=>row.id!==child));
      tables.set('organization_members',tables.get('organization_members').filter(row=>row.organization_id!==child));
    }
  });

  await run('zero uncaught browser page errors during acceptance run', async () => {
    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
  });
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

if (rows.some((r) => !r.pass)) {
  process.exit(1);
}
console.log(`\nSCOPE ACCEPTANCE BROWSER SUITE: ${rows.length} PASSED, 0 FAILED`);
