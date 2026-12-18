import { exerciseModules } from './modules.mjs';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { startFixture, email, password, failures, delays, tables, requests, inviteToken, invitedWorkspace, personalWorkspace } from './fixture.mjs';

const base = 'http://127.0.0.1:3243';
const output = 'test-results/user-behavior';
await mkdir(output, {recursive:true});
const server = await startFixture();
const browser = await chromium.launch();
const context = await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce',serviceWorkers:'block'});
await context.route('**/*', route => [base,'http://127.0.0.1:3242'].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort());
const page = await context.newPage();
page.setDefaultTimeout(10000);
page.setDefaultNavigationTimeout(100000);
const rows = [];
const failuresInPage = [];
page.on('pageerror', e => failuresInPage.push(e.message));
const visit = async path => {
  await page.goto(base + path, {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.__starx_auth_store && !window.__starx_auth_store.getState().isLoading, undefined, {timeout:60000});
  const consent = page.locator('#consent-essential-only');
  if(await consent.isVisible()) await consent.click();
};
const button = (name,p=page) => p.getByRole('button',{name,exact:true}).first();
const workspaceLabels = new Map([
  ['Home','Overview'], ['AI Receptionist','AI Workforce'], ['Customers','CRM & Leads'],
  ['Workflows','Automation'], ['Channels','Integrations'], ['Inbox','Unified Inbox'],
]);
const nav = async (name,p=page) => {
  const label = workspaceLabels.get(name) ?? name;
  const item = p.locator('button[data-nav-item]').filter({has:p.getByText(label,{exact:true})}).first();
  await item.click();
  await p.waitForFunction(() => document.querySelector('[aria-label="Dashboard workspace"]')?.innerText.trim().length > 10);
};
async function run(name, fn) {
  try { const detail = await fn(); rows.push({name,pass:true,detail}); }
  catch(e) { rows.push({name,pass:false,error:String(e.message).slice(0,800)}); }
  console.log(rows.at(-1).pass?'PASS':'FAIL',name,rows.at(-1).error ?? '');
  await writeFile(output+'/interactions.json',JSON.stringify(rows,null,2));
  return rows.at(-1).pass;
}
const fillDemo = async () => {
  await page.locator('[name=fullName]').fill('QA 👩🏽‍💻 Singh');
  await page.locator('[name=businessName]').fill('Étoile & मित्र');
  await page.locator('[name=workEmail]').fill(email);
  await page.locator('#demo-consent').check();
};
const submitDemo = () => page.locator('form:has([name=fullName]) button[type=submit]').click();
const awaitChange = async predicate => {
  for(let i=0;i<120;i++){if(predicate())return; await sleep(50);}
  assert.fail('Expected disposable storage change');
};
const workflowName = 'QA ✨ Workflow';
const startWizard = async () => {
  await nav('Home'); await button('Build Flow').click();
  await page.getByPlaceholder('E.g. Weekend Promotion Bot').fill(workflowName);
};
const wizard = () => page.getByRole('button',{name:'Close workflow wizard'}).locator('xpath=../..');
const wizardButton = (name) => wizard().getByRole('button',{name,exact:true});
const next = () => wizardButton('Continue').click();
const bookForm = async () => {
  await nav('Calendar'); await button('New Appointment').click();
  await page.getByPlaceholder('e.g. Maria Rossi').fill('QA booking 👩🏽‍💻');
};
try {
  await run('anonymous dashboard resolves to login with a return path',async()=>{
    await visit('/dashboard'); await page.waitForURL('**/login?returnUrl=/dashboard',{timeout:60000});
    await page.getByPlaceholder('Email or Username').first().waitFor();
  });
  await run('demo empty then corrected; no empty writes',async()=>{
    await visit('/demo'); await submitDemo();
    await page.getByText('Name must be at least 2 characters',{exact:true}).waitFor();
    await fillDemo(); assert.equal(tables.get('demo_requests')?.length ?? 0,0);
  });
  await run('phone contact with empty phone stays on demo form',async()=>{
    await page.locator('[name=preferredContact]').selectOption('phone'); await submitDemo();
    await page.getByText(/enter.*phone number|phone number.*required/i).first().waitFor();
    assert.equal(tables.get('demo_requests')?.length ?? 0,0);
  });
  await run('demo rejected write retains draft and shows a retry',async()=>{
    failures.add('POST demo_requests');
    try {await visit('/demo');await fillDemo();await submitDemo();
      await page.getByText(/could not save|couldn.t save|unable to save|could not reserve/i).first().waitFor();
      assert.equal(await page.locator('[name=fullName]').inputValue(),'QA 👩🏽‍💻 Singh');
    } finally { failures.delete('POST demo_requests'); }
  });
  await run('20 rapid demo submit clicks during a two-second write create one record',async()=>{
    await visit('/demo'); await fillDemo(); delays.set('POST demo_requests',2000);
    const before = tables.get('demo_requests')?.length ?? 0;
    try {await page.locator('form:has([name=fullName]) button[type=submit]').evaluate(el=>{for(let i=0;i<20;i++)el.click();});
      await page.getByText('Demonstration Request Received').waitFor({timeout:20000});
      assert.equal(tables.get('demo_requests').length-before,1);
    } finally {delays.delete('POST demo_requests');}
  });
  await run('password form rejects bad password, then signs into disposable account',async()=>{
    await visit('/login');
    await page.getByPlaceholder('Email or Username').first().fill(email);
    await page.getByPlaceholder('Password',{exact:true}).first().fill('wrong-value');
    await page.getByTestId('login-submit-btn').click();
    await page.getByText(/invalid login credentials|invalid_grant/i).first().waitFor();
    await page.getByPlaceholder('Password',{exact:true}).first().fill(password);
    await page.getByTestId('login-submit-btn').click();
    await page.waitForURL('**/dashboard',{timeout:60000});
    await button('Build Flow').waitFor({timeout:60000});
  });
  if (!page.url().endsWith('/dashboard')) throw Error('Fixture login failed; dependent checks not run');
  const modules = ['Home','Calendar','AI Playground','Knowledge','Orders','AI Receptionist','Voice AI','Business OS','Team','Tasks','Customers','Workflows','Channels','Analytics','Settings','Inbox'];
  for (const label of modules) await run('switch to '+label+' and read its workspace',async()=>{
    const before = await page.locator('[aria-label="Dashboard workspace"]').innerText();
    await nav(label);
    if(label!=='Home') await page.waitForFunction(prev => {const s=document.querySelector('[aria-label="Dashboard workspace"]')?.innerText.trim();return s && s.length>12 && s!==prev;},before);
    const text = await page.locator('[aria-label="Dashboard workspace"]').innerText(); return text.slice(0,100);
  });
  await run('inbox unread badge reflects persisted unread conversation count',async()=>{
    const conversations = tables.get('conversations') ?? [];
    tables.set('conversations', conversations);
    const userId = tables.get('profiles')[0].id;
    const row = (organization_id, customer_name) => ({id:randomUUID(),user_id:userId,organization_id,customer_name,channel:'Web',status:'active',unread_count:1,messages:[],updated_at:new Date().toISOString()});
    const selected = row(personalWorkspace.id,'Selected workspace fixture');
    const foreign = row(invitedWorkspace.id,'Other workspace fixture');
    const legacy = row(null,'Personal legacy fixture');
    conversations.push(selected,foreign,legacy);
    try {
      await visit('/dashboard?section=conversations');
      const list = await page.request.get(base+'/api/conversations');
      assert.equal(list.status(),200);
      const records = (await list.json()).conversations;
      assert.ok(records.some(item=>item.id===selected.id));
      assert.ok(records.every(item=>item.organization_id===personalWorkspace.id));
      for(const id of [foreign.id,legacy.id]) {
        const denied = await page.request.get(base+'/api/conversations/'+id);
        assert.equal(denied.status(),403);
      }
      await page.getByText(selected.customer_name,{exact:true}).waitFor();
      assert.equal(await page.getByText(foreign.customer_name,{exact:true}).count(),0);
      assert.equal(await page.getByText(legacy.customer_name,{exact:true}).count(),0);
      const badge = page.locator('[data-nav-item]').filter({hasText:/^Unified Inbox/});
      const expected = records.filter(item=>Number(item.unread_count)>0).length;
      let actual;
      for(let attempt=0;attempt<100;attempt++) {
        actual=Number((await badge.innerText()).match(/\d+/)?.[0]??0);
        if(actual===expected) break;
        await sleep(100);
      }
      assert.equal(actual,expected);
    } finally {
      for(const inserted of [selected,foreign,legacy]) conversations.splice(conversations.indexOf(inserted),1);
    }
  });
  await run('whitespace workflow name cannot advance',async()=>{
    await startWizard();await page.getByPlaceholder('E.g. Weekend Promotion Bot').fill('   ');
    assert(await wizardButton('Continue').isDisabled());
  });
  await page.keyboard.press('Escape');
  await run('no trigger selected cannot advance',async()=>{
    await startWizard();await next(); assert(await wizardButton('Continue').isDisabled());
  });
  await page.keyboard.press('Escape');
  await run('failed workflow deploy keeps draft; retry stores one workflow',async()=>{
    await startWizard();await next();await button('Website Chat Initiated').click();await next();
    await button('Generate AI Response').click();await next();
    failures.add('POST workflows');
    try {await wizardButton('Deploy Workflow').click();await page.getByRole('alert').filter({hasText:/workflow/i}).waitFor();}
    finally {failures.delete('POST workflows');}
    await wizardButton('Deploy Workflow').click();await page.getByText('Workflow Deployed!',{exact:true}).waitFor();
    assert.equal(tables.get('workflows').filter(r=>r.name===workflowName).length,1);
  });
  await page.keyboard.press('Escape');
  await run('end before start gives actionable appointment feedback',async()=>{
    await bookForm();await page.locator('input[type=time]').last().fill('08:00');await button('Confirm Slot').click();
    await page.getByText(/end time must be after start time/i).waitFor();
  });
  await page.keyboard.press('Escape');
  await run('appointment reject preserves draft and permits retry',async()=>{
    await bookForm(); await page.locator('input[type=time]').last().fill('11:00');
    failures.add('POST appointments');
    try {await button('Confirm Slot').click();await page.getByText(/could not save|couldn.t save|unable to save|could not reserve/i).first().waitFor();}
    finally {failures.delete('POST appointments');}
    assert.equal(await page.getByPlaceholder('e.g. Maria Rossi').inputValue(),'QA booking 👩🏽‍💻');
    await button('Confirm Slot').click();await awaitChange(() => tables.get('appointments')?.length===1);
  });
  await page.keyboard.press('Escape');
  await run('refresh during pending booking leaves one durable appointment',async()=>{
    await bookForm();await page.locator('input[type=time]').first().fill('15:00');await page.locator('input[type=time]').last().fill('15:30');
    const count=requests.filter(r=>r==='POST appointments').length;
    delays.set('POST appointments',1400);
    try {await button('Confirm Slot').click(); await awaitChange(()=>requests.filter(r=>r==='POST appointments').length>count);
      await page.reload({waitUntil:'domcontentloaded'}); await nav('Calendar');await awaitChange(()=>tables.get('appointments')?.some(r=>r.customer_name==='QA booking 👩🏽‍💻' && tables.get('appointments').length===2));
      await page.reload({waitUntil:'domcontentloaded'});await nav('Calendar');const visibleBookings = page.getByText('QA booking 👩🏽‍💻',{exact:true}).filter({visible:true});await visibleBookings.first().waitFor();assert.equal(await visibleBookings.count(),2);
    } finally {delays.delete('POST appointments');}
  });
  await run('staff cancellation preserves the appointment after reload and reports failed writes',async()=>{
    const cancel = () => page.getByRole('button',{name:'Cancel appointment for QA booking 👩🏽‍💻',exact:true}).first();
    const acceptDialog = () => page.once('dialog', dialog => void dialog.accept());
    failures.add('PATCH appointments');
    try {
      acceptDialog();
      await cancel().click();
      await page.getByText('Could not update appointment status',{exact:true}).waitFor();
      assert.equal(tables.get('appointments').filter(row=>row.status==='cancelled').length,0);
    } finally {failures.delete('PATCH appointments');}
    failures.add('GET external_calendar_events');
    try {
      acceptDialog();
      await cancel().click();
      await page.getByText(/External calendar sync needs attention/).waitFor();
    } finally {failures.delete('GET external_calendar_events');}
    await page.reload({waitUntil:'domcontentloaded'});
    await nav('Calendar');
    const statuses = page.getByLabel('Appointment status for QA booking 👩🏽‍💻',{exact:true}).filter({visible:true});
    await statuses.first().waitFor();
    assert.equal(await statuses.count(),2);
    assert.ok((await statuses.evaluateAll(elements=>elements.map(element=>element.value))).includes('cancelled'));
    await button('Retry calendar sync').click();
    await page.getByText('External calendar cancellation is up to date.',{exact:true}).waitFor();
  });
  await run('dashboard section survives refresh',async()=>{
    await nav('Tasks');await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Tasks',exact:true}).first().waitFor();
  });
  await run('dashboard Back returns to previous module',async()=>{
    await nav('Calendar');await nav('Workflows');await page.goBack({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Bookings',exact:true}).waitFor();
  });
  const recovered = await run('offline and reconnect indicator',async()=>{
    await visit('/dashboard');await button('Build Flow').waitFor();await context.setOffline(true);
    try {await page.getByRole('alert').filter({hasText:/offline/i}).waitFor();} finally {await context.setOffline(false);}
    await page.getByRole('alert').filter({hasText:/offline/i}).waitFor({state:'hidden'});
    const workspace = page.getByRole('region', {name:'Dashboard workspace'});
    const verificationError = page.getByRole('heading', {name:'Workspace check failed'});
    try {
      await workspace.or(verificationError).waitFor({timeout:20000});
      if (await verificationError.isVisible()) await button('Try again').click();
      await workspace.waitFor({timeout:20000});
      assert.equal(new URL(page.url()).pathname,'/dashboard');
    } catch(error) {
      const state = await page.evaluate(() => {const auth=window.__starx_auth_store?.getState();return {path:location.pathname,loggedIn:auth?.isLoggedIn,loading:auth?.isLoading,onboardingComplete:auth?.user?.onboardingComplete,heading:document.querySelector('h1,h2')?.textContent};});
      throw Error('Workspace did not resume after reconnect: '+JSON.stringify(state),{cause:error});
    }
  });
  if (!recovered) await visit('/dashboard');
  await exerciseModules({run,page,context,base,nav,visit,button});
  await run('independent admin sections on disposable admin session',async()=>{
    await visit('/admin');await page.locator('button[data-nav-item]').first().waitFor();
    const items=page.locator('button[data-nav-item]');const count=await items.count();
    for(let i=0;i<count;i++){await items.nth(i).click();await page.waitForTimeout(150);}
    assert(count>=5);return count+' sections';
  });
  await run('emailed invitation accepts, selects and restores the joined workspace',async()=>{
    const profile=tables.get('profiles')[0];
    const initialComplete=profile.onboarding_complete;
    profile.onboarding_complete=false;
    tables.set('organizations',[personalWorkspace, invitedWorkspace]);
    tables.set('organization_members',[{organization_id:personalWorkspace.id,user_id:profile.id,role:'owner'}]);
    try {
      await visit('/signup/invite?token='+inviteToken);
      await page.waitForURL('**/signup?invited=1');
      assert(!page.url().includes(inviteToken));
      const [acceptResponse] = await Promise.all([
        page.waitForResponse(response=>response.url().endsWith('/api/team/accept') && response.request().method()==='POST'),
        button('Accept invitation').click(),
      ]);
      assert.equal(acceptResponse.status(),200);
      await page.waitForURL('**/dashboard');
      const selector=page.getByRole('combobox',{name:'Workspace',exact:true});
      await selector.waitFor();
      assert.equal(await selector.inputValue(),invitedWorkspace.id);
      await page.reload({waitUntil:'domcontentloaded'});
      await selector.waitFor();
      assert.equal(await selector.inputValue(),invitedWorkspace.id);
      assert.equal(profile.onboarding_complete,false);
      profile.onboarding_complete=initialComplete;
      await Promise.all([
        page.waitForResponse(response=>response.url().endsWith('/api/team/workspaces') && response.request().method()==='POST' && response.ok()),
        selector.selectOption(personalWorkspace.id),
      ]);
      await page.waitForFunction(id => document.querySelector('[aria-label="Workspace"]')?.value === id, personalWorkspace.id);
      assert.equal(await selector.inputValue(),personalWorkspace.id);
    } finally {profile.onboarding_complete=initialComplete;}
  });
  await run('five tabs see logout without manual refresh',async()=>{
    const tabs=[page,...await Promise.all(Array.from({length:4},()=>context.newPage()))];
    try {
      await Promise.all(tabs.map(p=>p.goto(base+'/dashboard',{waitUntil:'domcontentloaded'})));
      await Promise.all(tabs.map(p=>p.getByRole('button',{name:'Log out',exact:true}).waitFor({timeout:60000})));
      await button('Log out').click();
      await Promise.all(tabs.slice(1).map(p=>p.waitForURL('**/login**',{timeout:12500})));
    } finally {await Promise.all(tabs.slice(1).map(p=>p.close()));}
  });
} finally {
  await writeFile(output+'/page-errors.json',JSON.stringify(failuresInPage,null,2));
  await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));
}
console.log(rows.length,'journeys;',rows.filter(r=>!r.pass).length,'failed;','page errors:',failuresInPage.length);
process.exitCode=rows.every(r=>r.pass) && failuresInPage.length===0 ? 0 : 1;
