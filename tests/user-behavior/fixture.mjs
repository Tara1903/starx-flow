// Disposable HTTP boundary used by the local Next server and browser. No upstream forwarding.
import http from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

export const email = 'owner@example.test';
export const password = 'Disposable-Test-136!';
const owner = { id: 'd2cc7bfe-89dc-445d-aac8-77bc221a5063', email, email_confirmed_at: '2026-01-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
export const invitedWorkspace = { id: '309784cf-f262-4ada-8927-c133ce62289c', name: 'Invited QA Workspace' };
export const personalWorkspace = { id: '6f776991-d656-4627-9b11-c4f17e14eba5', name: 'Original QA Workspace', plan: 'starter' };
export const inviteToken = 'a'.repeat(48);
const profile = { id: owner.id, email, owner_name: 'QA Owner', business_name: 'QA Studio', business_type: 'Beauty & Wellness', role: 'admin', onboarding_complete: true };
export const tables = new Map([
  ['profiles', [profile]],
  ['organizations', [personalWorkspace]],
  ['organization_members', [{organization_id: personalWorkspace.id, user_id: owner.id, role:'owner'}]],
  ['subscriptions', [{id:'93e39ef7-a667-4d0f-a99b-4af706e26f61',organization_id:personalWorkspace.id,user_id:owner.id,
    plan_id:'starter',status:'active',billing_cycle:'monthly',updated_at:'2026-01-01T00:00:00Z'}]],
]);
export const requests = [];
export const failures = new Set();
export const delays = new Map();
const tokenPart = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
const token = [tokenPart({alg:'HS256',typ:'JWT'}), tokenPart({sub:owner.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+86400,iat:Math.floor(Date.now()/1000)}), 'bG9jYWw'].join('.');
export let db;
export async function startFixture(port = 3242) {
  db = new PGlite();
  await db.exec(`create schema auth; create role authenticated; create role anon; create role service_role;
    create table auth.users(id uuid primary key);
    create table public.workflows (id uuid primary key, user_id uuid, name text, description text,
      trigger text, action text, is_active boolean, channel text, ai_tone text, custom_prompt text, config jsonb);`);
  await db.query('insert into auth.users values ($1)',[owner.id]);
  for (const name of ['20261122214758_mobile_push_devices','20261122214915_workflow_edit_version']) {
    await db.exec(await readFile('supabase/migrations/'+name+'.sql','utf8'));
  }
  await db.query("insert into workflows(id, user_id, name) values($1,$2,'initial')",[randomUUID(),owner.id]);
  const first = await db.query("update workflows set name='first' where edit_version=0 returning edit_version");
  const stale = await db.query("update workflows set name='stale' where edit_version=0 returning edit_version");
  if(Number(first.rows[0]?.edit_version)!==1 || stale.rows.length) throw Error('Postgres workflow revision guard failed');

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1:3242');
    const path = url.pathname;
    res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:3243');
    res.setHeader('Access-Control-Allow-Headers',req.headers['access-control-request-headers'] || '*');
    res.setHeader('Access-Control-Allow-Methods','GET,HEAD,OPTIONS,POST,PATCH,DELETE,PUT');
    res.setHeader('Access-Control-Expose-Headers','Content-Range');
    const send = (status, body) => { res.writeHead(status,{'Content-Type':'application/json'}); res.end(body === undefined ? undefined : JSON.stringify(body)); };
    if (req.method === 'OPTIONS') return send(204);
    let raw = ''; for await (const chunk of req) raw += chunk;
    let body; try {body = raw ? JSON.parse(raw) : {};} catch {return send(400,{message:'Invalid JSON'});}
    if (path === '/auth/v1/token') {
      if (!(body.email === email && body.password === password) && body.refresh_token !== 'local-refresh') return send(400,{error:'invalid_grant',error_description:'Invalid login credentials',message:'Invalid login credentials'});
      return send(200,{access_token:token,refresh_token:'local-refresh',expires_in:86400,token_type:'bearer',user:owner});
    }
    if (path === '/auth/v1/user') return send(200,owner);
    if (path === '/auth/v1/logout') return send(204);
    if (!path.startsWith('/rest/v1/')) return send(404,{message:'Fixture endpoint unavailable'});
    const table = path.slice('/rest/v1/'.length);
    const operation = req.method + ' ' + (table === 'rpc/book_appointment_atomic' ? 'appointments' : table);
    requests.push(operation);
    if (delays.has(operation)) await sleep(delays.get(operation));
    if (failures.has(operation)) return send(400,{message:'Test storage unavailable',code:'QA_REJECTED'});
    if (table === 'rpc/get_organization_entitlements_snapshot' && req.method === 'POST') {
      return send(404, { code: 'PGRST202', message: 'not implemented in fixture' });
    }
    if (table === 'rpc/admit_lead_finder_search' && req.method === 'POST') {
      const rows = tables.get('usage_records') || [];
      const used = rows.filter(row => row.organization_id === body.p_organization_id && row.metric_type === 'lead_finder_searches')
        .reduce((sum, row) => sum + row.quantity, 0);
      if (body.p_monthly_limit >= 0 && used >= body.p_monthly_limit) return send(200, 'limit_reached');
      rows.push({
        user_id: body.p_owner_id,
        organization_id: body.p_organization_id,
        metric_type: 'lead_finder_searches',
        quantity: 1,
        recorded_at: new Date().toISOString(),
      });
      tables.set('usage_records', rows);
      return send(200, 'admitted');
    }
    if (table === 'rpc/admit_workspace_web_chat' && req.method === 'POST') {
      const rows = tables.get('usage_records') || [];
      const used = rows.filter(row => row.organization_id === body.p_organization_id && row.metric_type === 'web_chat_messages')
        .reduce((sum, row) => sum + row.quantity, 0);
      if (used >= body.p_monthly_limit) return send(200, 'limit_reached');
      rows.push({ user_id: body.p_owner_id, organization_id: body.p_organization_id, metric_type: 'web_chat_messages', quantity: 1, recorded_at: new Date().toISOString() });
      tables.set('usage_records', rows);
      return send(200, 'admitted');
    }
    if (['rpc/admit_workspace_ai_turn','rpc/admit_billed_ai_turn'].includes(table) && req.method === 'POST') {
      const actorId = body.p_actor_id ?? body.p_owner_id;
      const workspace = (tables.get('organizations') || []).find(row => row.id === body.p_organization_id);
      const ownerMember = (tables.get('organization_members') || []).some(row =>
        row.organization_id === body.p_organization_id && row.user_id === actorId && (row.role === 'owner' || body.p_staff && ['member','admin'].includes(row.role)));
      if (!workspace || !ownerMember || workspace.plan !== body.p_expected_plan) return send(200, 'workspace_changed');
      const rows = tables.get('usage_records') || [];
      const used = metric => rows.filter(row => row.organization_id === body.p_organization_id && row.metric_type === metric)
        .reduce((sum, row) => sum + row.quantity, 0);
      if ((body.p_requests_limit >= 0 && used('ai_requests') >= body.p_requests_limit) ||
          (body.p_conversations_limit >= 0 && used('ai_conversations') >= body.p_conversations_limit)) return send(200, 'limit_reached');
      for (const metric_type of ['ai_requests', 'ai_conversations']) rows.push({
        user_id: actorId, organization_id: body.p_organization_id,
        metric_type, quantity: 1, recorded_at: new Date().toISOString(),
      });
      tables.set('usage_records', rows);
      return send(200, 'admitted');
    }
    if (table === 'rpc/admit_bundled_ai_operation' && req.method === 'POST') {
      const rows = tables.get('ai_credit_reservations') || [];
      if (rows.some(row => row.id===body.p_operation_id)) return send(200,'duplicate');
      rows.push({id:body.p_operation_id,organization_id:body.p_organization_id,actor_user_id:body.p_actor_id,
        meter_resource:body.p_resource,status:'reserved'});
      tables.set('ai_credit_reservations',rows);
      return send(200,'admitted');
    }
    if (['rpc/begin_billed_ai_attempt','rpc/finish_billed_ai_attempt'].includes(table) && req.method === 'POST') return send(200,true);
    if (table === 'rpc/begin_billed_ai_execution' && req.method === 'POST') return send(200, 'started');
    if (table === 'rpc/settle_billed_ai_turn' && req.method === 'POST') {
      const receipt=(tables.get('ai_credit_reservations') || []).find(row=>row.id===body.p_operation_id);
      if (receipt?.status==='settled') return send(200,'duplicate');
      if (receipt) {
        Object.assign(receipt,{status:'settled',execution_outcome:body.p_outcome});
        if (receipt.meter_resource==='whatsapp_voice_notes' && body.p_outcome==='completed') {
          const records=tables.get('usage_records') || [];
          records.push({organization_id:receipt.organization_id,user_id:receipt.actor_user_id,metric_type:'voice_minutes',quantity:1,recorded_at:new Date().toISOString()});
          tables.set('usage_records',records);
        }
      }
      return send(200, 'settled');
    }
    if (table === 'rpc/get_billed_ai_reservation_totals' && req.method === 'POST') {
      return send(200, [{ reserved_total: 0, reserved_included: 0, legacy_unmetered: 0 }]);
    }
    if (['rpc/get_usage_period_totals','rpc/get_billed_ai_period_totals'].includes(table) && req.method === 'POST') {
      const totals = new Map();
      for (const row of tables.get('usage_records') || []) {
        const scoped = body.p_billing_id ? (row.billing_organization_id ?? row.organization_id) === body.p_billing_id
          : body.p_organization_id ? row.organization_id === body.p_organization_id
          : row.organization_id == null && row.user_id === body.p_user_id;
        if (scoped && Date.parse(row.recorded_at) >= Date.parse(body.p_start) && Date.parse(row.recorded_at) < Date.parse(body.p_end)) {
          totals.set(row.metric_type, (totals.get(row.metric_type) ?? 0) + Number(row.quantity));
        }
      }
      return send(200, [...totals].map(([metric_type, total]) => ({ metric_type, total })));
    }
    if (table === 'rpc/record_usage_event' && req.method === 'POST') {
      const { p_user_id: user_id, p_organization_id: organization_id, p_metric_type: metric_type,
        p_quantity: quantity, p_idempotency_key: idempotency_key } = body;
      const rows = tables.get('usage_records') || [];
      if (idempotency_key && rows.some(row => row.metric_type === metric_type && row.idempotency_key === idempotency_key &&
        (organization_id ? row.organization_id === organization_id : row.organization_id == null && row.user_id === user_id))) {
        return send(200, false);
      }
      rows.push({ user_id, organization_id, metric_type, quantity, idempotency_key, recorded_at: new Date().toISOString() });
      tables.set('usage_records', rows);
      return send(200, true);
    }
    if (table === 'rpc/book_appointment_atomic' && req.method === 'POST') {
      const row = {
        id: randomUUID(), user_id: body.p_user_id, organization_id: body.p_org_id,
        customer_name:body.p_customer_name, customer_email:body.p_customer_email, customer_phone:body.p_customer_phone,
        service_name:body.p_service_name, start_time:body.p_start_time, end_time:body.p_end_time,
        timezone:body.p_timezone, status:body.p_status, notes:body.p_notes,
        booking_request_key: body.p_request_key, booking_request_hash: body.p_request_hash,
      };
      const appointments = tables.get('appointments') ?? [];
      const active = appointments.filter(existing => existing.organization_id === row.organization_id);
      const original = row.booking_request_key && active.find(existing => existing.booking_request_key === row.booking_request_key);
      if (original) return send(200, original.booking_request_hash === row.booking_request_hash
        ? { success: true, appointment: original, deduplicated: true }
        : { success: false, error: 'IDEMPOTENCY_KEY_REUSED' });
      if (active.some(existing => ['confirmed','scheduled'].includes(existing.status) &&
        Date.parse(existing.start_time) < Date.parse(row.end_time) && Date.parse(existing.end_time) > Date.parse(row.start_time))) {
        return send(200, { success: false, error: 'SLOT_CONFLICT' });
      }
      appointments.push(row); tables.set('appointments', appointments);
      return send(200, { success: true, appointment: row });
    }
    if (table === 'rpc/accept_team_invitation' && req.method === 'POST') {
      if (body.p_token !== inviteToken || body.p_user_id !== owner.id || body.p_verified_email !== email) {
        return send(200, [{result_code:'NOT_FOUND'}]);
      }
      tables.get('organization_members').push({organization_id:invitedWorkspace.id,user_id:owner.id,role:'member'});
      return send(200, [{result_code:'ACCEPTED',workspace_id:invitedWorkspace.id,workspace_role:'member'}]);
    }
    if (table === 'rpc/reserve_team_invitation_seat' && req.method === 'POST') {
      const workspace = tables.get('organizations').find(row => row.id === body.p_organization_id);
      const members = tables.get('organization_members').filter(row => row.organization_id === workspace?.id);
      if (!workspace || !members.some(row => row.user_id === body.p_actor_id && ['owner','admin'].includes(row.role))) {
        return send(200, { code: 'FORBIDDEN' });
      }
      if (workspace.plan !== body.p_expected_plan) return send(200, { code: 'PLAN_CHANGED' });
      const invites = tables.get('team_invitations') || [];
      const pending = invites.filter(row => row.organization_id === workspace.id && row.status === 'pending' && Date.parse(row.expires_at) > Date.now());
      if (pending.some(row => row.email === body.p_email)) return send(200, { code: 'ALREADY_MEMBER' });
      if (members.length + pending.length >= body.p_seat_limit) return send(200, { code: 'PLAN_LIMIT_REACHED' });
      const id = randomUUID();
      const created_at = new Date().toISOString();
      invites.push({
        id, created_at, organization_id: workspace.id, email: body.p_email, full_name: body.p_full_name,
        role: body.p_role, token: body.p_token, status: 'pending', expires_at: new Date(Date.now() + 86400000 * 7).toISOString(),
      });
      tables.set('team_invitations', invites);
      return send(200, { code: 'CREATED', id, created_at });
    }
    if (table === 'mobile_push_devices'  && req.method === 'POST') {
      try {
        await db.query('insert into mobile_push_devices(platform,token,user_id) values($1,$2,$3) on conflict(platform,token) do update set user_id=excluded.user_id,updated_at=now()', [body.platform,body.token,body.user_id]);
        return send(201);
      } catch { return send(400,{message:'Registration rejected'}); }
    }
    const rows = tables.get(table) ?? [];
    tables.set(table, rows);
    const selected = rows.filter(row => [...url.searchParams].every(([key,value]) => {
      if (key === 'or' && table === 'provider_webhook_events') {
        const staleBefore = value.match(/processed_at\.lt\.([^)]*)/)?.[1];
        return row.status === 'failed' || (row.status === 'received' && Date.parse(row.processed_at) < Date.parse(staleBefore));
      }
      if (key.startsWith('conversations.') && table === 'messages') {
        const thread = tables.get('conversations')?.find(thread => thread.id === row.conversation_id);
        return String(thread?.[key.slice('conversations.'.length)]) === value.slice(3);
      }
      if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
      if (value.startsWith('gte.')) return Date.parse(row[key]) >= Date.parse(value.slice(4));
      if (value.startsWith('gt.')) return Date.parse(row[key]) > Date.parse(value.slice(3));
      if (value.startsWith('lt.')) return Date.parse(row[key]) < Date.parse(value.slice(3));
      if (value.startsWith('neq.')) return String(row[key]) !== value.slice(4);
      if (value.startsWith('cs.')) return Object.entries(JSON.parse(value.slice(3)))
        .every(([field, expected]) => row[key]?.[field] === expected);
      if (value === 'is.null') return row[key] == null;
      if (value.startsWith('in.(')) return value.slice(4,-1).split(',').includes(String(row[key]));
      return true;
    }));
    if (req.method === 'HEAD') {res.setHeader('Content-Range','*/'+selected.length);return send(200);}
    let result = selected;
    if (table === 'provider_webhook_events' && req.method === 'POST' &&
        rows.some(row => row.provider === body.provider && row.event_id === body.event_id)) {
      return send(409, { code: '23505' });
    }
    if (req.method === 'POST') {result = (Array.isArray(body) ? body : [body]).map(row => ({id:randomUUID(),created_at:new Date().toISOString(),...(table==='workflows'?{edit_version:0}:{}),...(table==='usage_records'?{recorded_at:new Date().toISOString()}:{}),...(table==='messages'?{is_internal:false}:{}),...row}));rows.push(...result);}
    if (req.method === 'PATCH') selected.forEach(row => { Object.assign(row,body); if(table==='workflows') row.edit_version++; });
    if (req.method === 'DELETE') tables.set(table,rows.filter(row => !selected.includes(row)));
    if (table === 'messages' && url.searchParams.get('order') === 'created_at.desc,id.desc') {
      result = result.sort((left, right) => right.created_at.localeCompare(left.created_at) || right.id.localeCompare(left.id));
    }
    if (req.headers.accept?.includes('vnd.pgrst.object')) return result.length === 1 ? send(200,result[0]) : send(406,{code:'PGRST116',message:'Expected one row'});
    return send(req.method === 'POST' ? 201 : 200,result);
  });
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  return server;
}
