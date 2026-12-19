import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { openStandalonePg } from './fixtures/sxie-standalone-pg.mjs';

const db = await openStandalonePg();
const owner = randomUUID(), parent = randomUUID(), childA = randomUUID(), childB = randomUUID(), independent = randomUUID();
const clients = [];
async function connect() { const client = await db.connect(); clients.push(client); return client; }
async function value(client, sql, args) { return Object.values((await client.query(sql, args)).rows[0])[0]; }
const admit = (client, org, limit = 1) => value(client, 'select public.admit_workspace_ai_turn($1,$2,$3,$4,$4)', [org, owner, 'growth', limit]);
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table organizations(id uuid primary key, plan text, settings jsonb default '{}');
    create table organization_members(organization_id uuid, user_id uuid, role text, created_at timestamptz default now());
    create table subscriptions(organization_id uuid, status text, trial_ends_at timestamptz, grace_period_ends_at timestamptz, is_reviewer_exempt boolean, updated_at timestamptz default now());
    create table usage_records(id uuid primary key default gen_random_uuid(), user_id uuid, organization_id uuid, metric_type text, quantity integer, recorded_at timestamptz default now(), idempotency_key text);
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261201071450_admit_workspace_ai_turns.sql', import.meta.url), 'utf8'));
  for (const id of [parent, childA, childB, independent]) {
    await db.query('insert into organizations(id,plan,settings) values ($1,$2,$3)', [id, 'growth', JSON.stringify([childA, childB].includes(id) ? { billingOrganizationId: parent } : {})]);
    await db.query("insert into organization_members(organization_id,user_id,role) values ($1,$2,'owner')", [id, owner]);
  }
  const a = await connect(), b = await connect();
  assert.notEqual(await value(a, 'select pg_backend_pid()'), await value(b, 'select pg_backend_pid()'));
  const baseline = await Promise.all([admit(a, childA), admit(b, childB)]);
  assert.deepEqual(baseline, ['admitted','admitted']);
  console.log('BASELINE REPRODUCED: both independently connected children admitted against the same intended one-turn parent allowance.');
  await db.exec(await readFile(new URL('../supabase/migrations/20261206100000_commercial_architecture_v1.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261219020000_shared_ai_admission.sql', import.meta.url), 'utf8'));
  assert.equal(await admit(a, parent, 2), 'limit_reached', 'legacy child turns count against the parent');
  const corrected = await Promise.all([
    admit(a, childA, 3),
    value(b, 'select public.admit_billed_ai_turn($1,$2,$3,3,3,$4,true)', [childB,owner,'growth',randomUUID()]),
  ]);
  assert.deepEqual(corrected.sort(), ['admitted','limit_reached']);
  assert.equal(await admit(a, independent), 'admitted');
  const operation = randomUUID();
  const reserve = client => value(client, 'select public.admit_billed_ai_turn($1,$2,$3,10,10,$4,true)', [childA, owner, 'growth', operation]);
  assert.deepEqual((await Promise.all([reserve(a),reserve(b)])).sort(), ['admitted','duplicate']);
  assert.equal(await value(a, 'select count(*)::int from usage_records where billing_organization_id=$1 and metric_type=$2', [parent,'ai_requests']), 2);
  assert.equal(await value(a, 'select public.admit_billed_ai_turn($1,$2,$3,10,10,$4,true)', [childA,randomUUID(),'growth',randomUUID()]), 'workspace_changed');
  await db.query("insert into subscriptions(organization_id,status) values ($1,'expired')", [parent]);
  assert.equal(await admit(a, childB, 10), 'workspace_changed');
  await db.query("update subscriptions set status='active' where organization_id=$1", [parent]);
  assert.equal(await admit(a, childB, 10), 'admitted');
  await db.query("insert into entitlement_overrides(organization_id,resource,override_value,reason) values ($1,'ai_credits_per_month','5','synthetic fixture')", [parent]);
  const pack = await value(a, "insert into subscription_addons(organization_id,addon_id,kind,resource,initial_quantity,remaining_quantity,unit_price_cents) values ($1,'fixture','consumption_pack','ai_credits',1,1,0) returning id", [parent]);
  const packRace = await Promise.all([admit(a, childA, 10), admit(b, childB, 10)]);
  assert.deepEqual(packRace.sort(), ['admitted','limit_reached']);
  assert.equal(await value(a, 'select remaining_quantity from subscription_addons where id=$1', [pack]), 0);
  assert.equal(await value(a, 'select status from subscription_addons where id=$1', [pack]), 'exhausted');
  assert.equal(await value(a, "select count(*)::int from usage_ledger where organization_id=$1 and source='addon_pack' and reference_id=$2", [parent,pack]), 1);
  assert.equal(await value(a, "select sum(delta)::int from usage_ledger where organization_id=$1", [parent]), -4);
  const staff = randomUUID();
  await db.query("insert into organization_members(organization_id,user_id,role) values ($1,$2,'member')", [childA,staff]);
  await db.query("update entitlement_overrides set revoked_at=now() where organization_id=$1", [parent]);
  assert.equal(await value(a, 'select public.admit_billed_ai_turn($1,$2,$3,10,10,$4,true)', [childA,staff,'growth',randomUUID()]), 'admitted');
  assert.equal(await value(a, "select total::int from get_billed_ai_period_totals($1,date_trunc('month',now()),date_trunc('month',now())+interval '1 month') where metric_type='ai_requests'", [parent]), 7);
  assert.equal(await value(a, "select total::int from get_billed_ai_period_totals($1,date_trunc('month',now()),date_trunc('month',now())+interval '1 month') where metric_type='ai_requests'", [independent]), 1);
  await a.query('begin');
  assert.equal(await admit(a, childA, 10), 'admitted');
  await a.query('rollback');
  assert.equal(await value(a, "select total::int from get_billed_ai_period_totals($1,date_trunc('month',now()),date_trunc('month',now())+interval '1 month') where metric_type='ai_requests'", [parent]), 7);
  await db.query("update organizations set plan='starter' where id=$1", [parent]);
  assert.equal(await value(a, 'select public.admit_billed_ai_turn($1,$2,$3,10,10,$4,true)', [childA,staff,'starter',randomUUID()]), 'workspace_changed');
  await db.query("update organizations set settings=jsonb_build_object('billingOrganizationId',$2::uuid) where id=$1", [childB,randomUUID()]);
  assert.equal(await admit(a, childB, 10), 'workspace_changed', 'a broken inheritance link cannot create an independent allowance');
  console.log('PASS: real TCP shared quota and pack races, legacy accounting, independent billing, atomic ledger, overrides, staff authorization, duplicate denial, and downgrade/expiry fences.');

  await db.exec(await readFile(new URL('../supabase/migrations/20261219030000_ai_turn_settlement.sql', import.meta.url), 'utf8'));
  await db.query("update organizations set plan='growth' where id=$1", [parent]);
  await db.query("update organizations set settings=jsonb_build_object('billingOrganizationId',$2::uuid) where id=$1", [childB,parent]);
  const reserveTurn = (client, id, org=childA, limit=100) => value(client,'select public.admit_billed_ai_turn($1,$2,$3,$4,$4,$5,true)',[org,owner,'growth',limit,id]);
  const beginTurn = (client,id,org=childA) => value(client,'select public.begin_billed_ai_execution($1,$2,$3)',[id,org,owner]);
  const settleTurn = (client,id,outcome,org=childA) => value(client,'select public.settle_billed_ai_turn($1,$2,$3,$4)',[id,org,owner,outcome]);
  const releaseTurn = (client,id,org=childA) => value(client,'select public.release_unstarted_ai_turn($1,$2,$3)',[id,org,owner]);
  const receipt = randomUUID(), attempt = randomUUID(), fallback = randomUUID();
  assert.equal(await reserveTurn(a,receipt),'admitted');
  assert.equal(await value(a,'select organization_id from ai_credit_reservations where id=$1',[receipt]),parent);
  assert.equal(await reserveTurn(b,receipt,independent),'duplicate');
  assert.equal(await settleTurn(b,receipt,'completed',independent),'denied');
  assert.equal(await settleTurn(a,receipt,'completed'),'denied');
  assert.deepEqual((await Promise.all([beginTurn(a,receipt),beginTurn(b,receipt)])).sort(),['denied','started']);
  assert.equal(await releaseTurn(a,receipt),'denied');
  assert.equal(await value(a,"select begin_billed_ai_attempt($1,$2,$3,$4,'gemini','fixture')",[receipt,childA,owner,attempt]),true);
  assert.equal(await value(b,"select begin_billed_ai_attempt($1,$2,$3,$4,'gemini','fixture')",[receipt,childA,owner,attempt]),false);
  assert.equal(await value(a,"select finish_billed_ai_attempt($1,$2,$3,$4,'rejected',429)",[receipt,childA,owner,attempt]),true);
  assert.equal(await value(b,"select begin_billed_ai_attempt($1,$2,$3,$4,'nvidia','fixture')",[receipt,childA,owner,fallback]),true);
  assert.equal(await value(a,"select finish_billed_ai_attempt($1,$2,$3,$4,'response_received',200)",[receipt,childA,owner,fallback]),true);
  assert.deepEqual((await Promise.all([settleTurn(a,receipt,'completed'),settleTurn(b,receipt,'completed')])).sort(),['duplicate','settled']);
  assert.equal(await value(a,'select settled_credits from ai_credit_reservations where id=$1',[receipt]),1);
  assert.equal(await value(a,'select execution_outcome from ai_credit_reservations where id=$1',[receipt]),'completed');

  const pending=randomUUID(), started=randomUUID();
  assert.equal(await reserveTurn(a,pending),'admitted');
  assert.equal(await reserveTurn(b,started),'admitted');
  assert.equal(await beginTurn(b,started),'started');
  assert.equal(await value(b,"select begin_billed_ai_attempt($1,$2,$3,$4,'gemini','fixture')",[started,childA,owner,randomUUID()]),true);
  await db.query("update ai_credit_reservations set created_at=now()-interval '16 minutes' where id in ($1,$2)",[pending,started]);
  await Promise.all([value(a,'select reconcile_stale_ai_turns(10)'),value(b,'select reconcile_stale_ai_turns(10)')]);
  assert.equal(await value(a,'select status from ai_credit_reservations where id=$1',[pending]),'released');
  assert.equal(await value(a,'select execution_outcome from ai_credit_reservations where id=$1',[started]),'uncertain');
  assert.equal(await value(a,'select settled_credits from ai_credit_reservations where id=$1',[started]),1);
  assert.equal(await beginTurn(b,pending),'denied');
  assert.equal(await releaseTurn(b,pending),'duplicate');
  assert.equal(await releaseTurn(b,started),'denied');

  const pack2=await value(a,"insert into subscription_addons(organization_id,addon_id,kind,resource,initial_quantity,remaining_quantity,unit_price_cents) values ($1,'fixture2','consumption_pack','ai_credits',1,1,0) returning id",[parent]);
  const unstartedPack=randomUUID();
  assert.equal(await reserveTurn(a,unstartedPack,childA,0),'admitted');
  assert.equal(await value(a,'select remaining_quantity from subscription_addons where id=$1',[pack2]),0);
  assert.deepEqual((await Promise.all([releaseTurn(a,unstartedPack),releaseTurn(b,unstartedPack)])).sort(),['duplicate','released']);
  assert.equal(await value(a,'select remaining_quantity from subscription_addons where id=$1',[pack2]),1);
  assert.equal(await value(a,"select sum(delta)::int from usage_ledger where reference_id=$1",[pack2]),0);
  assert.equal(await value(a,"select has_function_privilege('authenticated','public.settle_billed_ai_turn(uuid,uuid,uuid,text)','EXECUTE')"),false);
  console.log('PASS: durable reservation, execution fence, provider fallback attempts, concurrent settlement, crash reconciliation, and one-time pack release.');

  await db.exec(await readFile(new URL('../supabase/migrations/20261219060000_shared_finder_admission.sql', import.meta.url), 'utf8'));
  const finder = (client,org,key) => value(client,'select admit_lead_finder_search($1,$2,$3,1,$4)',[org,owner,'growth',key]);
  assert.deepEqual((await Promise.all([finder(a,childA,'finder-a'),finder(b,childB,'finder-b')])).sort(),['admitted','limit_reached']);
  assert.equal(await finder(a,independent,'finder-c'),'admitted');
  assert.equal(await finder(a,independent,'finder-c'),'duplicate');
  assert.equal(await value(a,"select sum(quantity)::int from usage_records where billing_organization_id=$1 and metric_type='lead_finder_searches'",[parent]),1);
  const finderReceipt=randomUUID(), finderAttempt=randomUUID();
  const finderAdmission=(client,org,key,id)=>value(client,'select admit_lead_finder_search($1,$2,$3,2,$4,$5)',[org,owner,'growth',key,id]);
  assert.equal(await finderAdmission(a,childA,'finder-settlement',finderReceipt),'admitted');
  assert.equal(await finderAdmission(b,childA,'finder-settlement',finderReceipt),'duplicate');
  assert.equal(await finderAdmission(b,childB,'finder-over-limit',randomUUID()),'limit_reached');
  assert.equal(await value(a,'select meter_resource from ai_credit_reservations where id=$1',[finderReceipt]),'lead_finder_searches');
  assert.equal(await beginTurn(a,finderReceipt),'denied');
  assert.equal(await value(a,"select begin_billed_ai_attempt($1,$2,$3,$4,'gemini','fixture')",[finderReceipt,childA,owner,finderAttempt]),true);
  assert.equal(await value(a,"select finish_billed_ai_attempt($1,$2,$3,$4,'response_received',200)",[finderReceipt,childA,owner,finderAttempt]),true);
  assert.equal(Number(await value(a,"select reserved_total from get_billed_ai_reservation_totals($1,now()-interval '1 day',now()+interval '1 day')",[parent])),0);
  assert.deepEqual((await Promise.all([settleTurn(a,finderReceipt,'completed'),settleTurn(b,finderReceipt,'completed')])).sort(),['duplicate','settled']);
  assert.equal(await value(a,'select execution_outcome from ai_credit_reservations where id=$1',[finderReceipt]),'completed');
  assert.equal(await value(a,"select sum(quantity)::int from usage_records where billing_organization_id=$1 and metric_type='lead_finder_searches'",[parent]),2);
  console.log('PASS: separate Lead Finder quota, shared-parent competition, independent account isolation, and durable provider settlement without AI wallet debit.');

  await db.exec(await readFile(new URL('../supabase/migrations/20261219080000_knowledge_embedding_receipts.sql', import.meta.url), 'utf8'));
  const embeddingReceipt=randomUUID(), embeddingAttempt=randomUUID();
  const ledgerBefore=await value(a,'select count(*)::int from usage_ledger where organization_id=$1',[parent]);
  const embed=(client,id,org,actor,purpose)=>value(client,'select admit_knowledge_embedding($1,$2,$3,$4)',[id,org,actor,purpose]);
  assert.equal(await embed(a,embeddingReceipt,childA,owner,'index'),'admitted');
  assert.equal(await embed(b,embeddingReceipt,childB,owner,'query'),'duplicate');
  assert.equal(await embed(a,randomUUID(),childA,randomUUID(),'query'),'denied');
  assert.equal(await value(a,'select organization_id from ai_credit_reservations where id=$1',[embeddingReceipt]),parent);
  assert.equal(await value(a,"select begin_billed_ai_attempt($1,$2,$3,$4,'gemini','embedding-fixture')",[embeddingReceipt,childA,owner,embeddingAttempt]),true);
  assert.equal(await value(a,"select finish_billed_ai_attempt($1,$2,$3,$4,'response_received',200)",[embeddingReceipt,childA,owner,embeddingAttempt]),true);
  assert.equal(await settleTurn(a,embeddingReceipt,'completed'),'settled');
  assert.equal(await value(a,'select count(*)::int from usage_ledger where organization_id=$1',[parent]),ledgerBefore);
  assert.equal(await value(a,"select has_function_privilege('authenticated','public.admit_knowledge_embedding(uuid,uuid,uuid,text)','EXECUTE')"),false);
  console.log('PASS: bundled knowledge embedding uses shared billing, scoped provider receipt, and no additional AI debit.');

  await db.exec(`create table provider_webhook_events(id uuid primary key,organization_id uuid,provider text,event_type text,event_id text,status text);`);
  await db.exec(await readFile(new URL('../supabase/migrations/20261219090000_bundled_provider_receipts.sql', import.meta.url), 'utf8'));
  const crmReceipt=randomUUID(),voiceReceipt=randomUUID();
  const bundle=(client,id,org,actor,resource)=>value(client,'select admit_bundled_ai_operation($1,$2,$3,$4)',[id,org,actor,resource]);
  assert.equal(await bundle(a,crmReceipt,childA,owner,'crm_enrichment'),'admitted');
  assert.equal(await settleTurn(a,crmReceipt,'completed'),'settled');
  await a.query("insert into provider_webhook_events values($1,$2,'whatsapp','voice_note','wamid.synthetic','received')",[voiceReceipt,childA]);
  assert.equal(await bundle(a,voiceReceipt,childB,owner,'whatsapp_voice_notes'),'denied');
  assert.deepEqual((await Promise.all([bundle(a,voiceReceipt,childA,owner,'whatsapp_voice_notes'),bundle(b,voiceReceipt,childA,owner,'whatsapp_voice_notes')])).sort(),['admitted','duplicate']);
  const voiceAttempt=randomUUID();
  assert.equal(await value(a,"select begin_billed_ai_attempt($1,$2,$3,$4,'gemini','fixture')",[voiceReceipt,childA,owner,voiceAttempt]),true);
  assert.equal(await value(a,"select finish_billed_ai_attempt($1,$2,$3,$4,'response_received',200)",[voiceReceipt,childA,owner,voiceAttempt]),true);
  assert.deepEqual((await Promise.all([settleTurn(b,voiceReceipt,'completed'),settleTurn(a,voiceReceipt,'completed')])).sort(),['duplicate','settled']);
  assert.equal(await value(a,"select sum(quantity)::int from usage_records where billing_organization_id=$1 and metric_type='voice_minutes'",[parent]),1);
  assert.equal(await value(a,'select count(*)::int from usage_ledger where organization_id=$1',[parent]),ledgerBefore);
  assert.equal(await value(a,"select has_function_privilege('authenticated','public.admit_bundled_ai_operation(uuid,uuid,uuid,text)','EXECUTE')"),false);
  console.log('PASS: bundled CRM/voice receipts, no duplicate transcription, scoped claim and one atomic voice usage entry without double debit.');


} finally { clients.forEach(client => client.release()); await db.close(); }
