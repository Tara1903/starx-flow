import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const genuineEventFile = process.env.STARX_CREEM_SANDBOX_EVENT_FILE;
const genuineCheckoutId = process.env.STARX_CREEM_SANDBOX_CHECKOUT_ID;
const genuinePaidEventFile = process.env.STARX_CREEM_SANDBOX_PAID_EVENT_FILE;
const genuineLifecycleFile = process.env.STARX_CREEM_SANDBOX_LIFECYCLE_FILE;
const webhookSecret = genuineEventFile || genuineLifecycleFile ? process.env.STARX_CREEM_SANDBOX_SIGNING_SECRET : 'local-disposable-creem-signing-secret';
assert.ok(webhookSecret, 'Sandbox signing secret must be supplied for genuine provider verification');
process.env.CREEM_WEBHOOK_SECRET = webhookSecret;
process.env.CREEM_API_KEY = 'creem_test_placeholder_unit_key';
process.env.CREEM_MODE = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-disposable-service-role';

const owner1 = '11111111-1111-4111-8111-111111111111';
const owner2 = '22222222-2222-4222-8222-222222222222';
const outsider = '33333333-3333-4333-8333-333333333333';
const workspaceId = '44444444-4444-4444-8444-444444444444';
const otherWorkspaceId = '55555555-5555-4555-8555-555555555555';

const db = new PGlite();
const oldFetch = globalThis.fetch;

async function runLifecycleSuite() {
  try {
    // 1. Replicate production billing schema state (with 2 unbound legacy active 'pro' rows + 1 free trial row)
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema if not exists auth;
      create or replace function auth.role() returns text language sql as $$ select current_user::text; $$;
      create table public.organizations (
        id uuid primary key,
        name text,
        slug text,
        plan text default 'free',
        updated_at timestamptz default now()
      );
      create table public.organization_members (
        organization_id uuid references public.organizations(id),
        user_id uuid,
        role text
      );
      create table public.subscriptions (
        id uuid default gen_random_uuid() primary key,
        user_id uuid not null,
        billing_provider text default 'polar',
        polar_customer_id text,
        polar_subscription_id text,
        polar_product_id text,
        polar_price_id text,
        stripe_customer_id text,
        stripe_subscription_id text,
        plan_id text default 'free',
        status text default 'trial',
        billing_cycle text default 'monthly',
        current_period_start timestamptz,
        current_period_end timestamptz,
        trial_end timestamptz,
        cancel_at timestamptz,
        cancelled_at timestamptz,
        cancellation_reason text,
        amount numeric default 0,
        currency text default 'usd',
        created_at timestamptz default now(),
        updated_at timestamptz default now(),
        constraint subscriptions_user_id_key unique (user_id)
      );
      create table public.invoices (
        id uuid default gen_random_uuid() primary key,
        user_id uuid,
        subscription_id uuid,
        billing_provider text default 'polar',
        polar_order_id text,
        polar_invoice_id text,
        stripe_invoice_id text,
        amount numeric default 0,
        currency text default 'usd',
        status text default 'open',
        period_start timestamptz,
        period_end timestamptz,
        paid_at timestamptz,
        hosted_invoice_url text,
        created_at timestamptz default now()
      );
      create table public.polar_webhook_events (
        id uuid default gen_random_uuid() primary key,
        event_id text not null unique,
        event_type text not null,
        status text default 'processing',
        received_at timestamptz default now(),
        processed_at timestamptz,
        error_message text
      );
      create unique index invoices_polar_order_unique on public.invoices (polar_order_id) where polar_order_id is not null;
    `);

    await db.query("insert into public.organizations(id, name, slug, plan) values ($1, 'Legacy Active Org', 'legacy-org', 'pro'), ($2, 'Clean Org', 'clean-org', 'free')", [workspaceId, otherWorkspaceId]);
    await db.query("insert into public.organization_members values ($1, $2, 'owner'), ($1, $3, 'owner'), ($4, $5, 'owner')", [workspaceId, owner1, owner2, otherWorkspaceId, outsider]);

    // Insert exact mirror of the two unbound legacy 'active' 'pro' records (polar_subscription_id IS NULL) + 1 free trial row
    await db.query(`
      insert into public.subscriptions (user_id, billing_provider, polar_subscription_id, plan_id, status)
      values
        ($1, 'polar', null, 'pro', 'active'),
        ($2, 'polar', null, 'pro', 'active'),
        ($3, 'polar', null, 'free', 'trial')
    `, [owner1, owner2, outsider]);

    // Verify reconciliation batch 20261202000004 resolves the 2 unbound legacy records safely without fabricating IDs or rolling back!
    const reconciliationSql = await readFile(
      new URL('../supabase/reconciliation/20261202000004_reconcile_verified_polar_workspaces.sql', import.meta.url),
      'utf8',
    );
    await db.exec(reconciliationSql);

    // Apply forward-only Creem architecture & Polar retirement migrations cleanly on top!
    const creemMigSql = await readFile(
      new URL('../supabase/migrations/20261202100000_creem_billing_architecture.sql', import.meta.url),
      'utf8',
    );
    await db.exec(creemMigSql);
    const polarRetireSql = await readFile(
      new URL('../supabase/migrations/20261202110000_retire_polar_provider_paths.sql', import.meta.url),
      'utf8',
    );
    await db.exec(polarRetireSql);

    await db.exec(await readFile(
      new URL('../supabase/migrations/20261203160000_creem_billing_finalization.sql', import.meta.url),
      'utf8',
    ));

    const firstCheckout = (await db.query<{ request_id: string; product_id: string }>(
      "select request_id, product_id from public.reserve_creem_workspace_checkout($1, $2, 'test', 'prod_first', null)",
      [otherWorkspaceId, outsider],
    )).rows[0];
    const competingCheckout = (await db.query<{ request_id: string; product_id: string }>(
      "select request_id, product_id from public.reserve_creem_workspace_checkout($1, $2, 'test', 'prod_second', null)",
      [otherWorkspaceId, outsider],
    )).rows[0];
    assert.deepEqual(competingCheckout, firstCheckout, 'A second checkout sees the workspace reservation');

    // Check legacy records resolution
    const { rows: legacyRows } = await db.query<{
      user_id: string;
      organization_id: string | null;
      billing_provider: string;
      polar_subscription_id: string | null;
      provider_subscription_id: string | null;
      plan_id: string;
      status: string;
    }>('select user_id, organization_id, billing_provider, polar_subscription_id, provider_subscription_id, plan_id, status from public.subscriptions order by user_id');

    assert.equal(legacyRows.length, 3, 'All 3 historical subscription records preserved');
    const [r1, r2, r3] = legacyRows;
    assert.equal(r1.billing_provider, 'legacy_manual');
    assert.equal(r1.organization_id, workspaceId);
    assert.equal(r1.polar_subscription_id, null, 'Never fabricated external polar_subscription_id');
    assert.equal(r1.provider_subscription_id, null, 'Never fabricated external provider_subscription_id');
    assert.equal(r1.plan_id, 'pro');

    assert.equal(r2.billing_provider, 'legacy_manual');
    assert.equal(r2.organization_id, workspaceId);

    assert.equal(r3.billing_provider, 'none');
    assert.equal(r3.plan_id, 'free');

    const { rows: [orgAfterMig] } = await db.query<{ plan: string }>('select plan from public.organizations where id = $1', [workspaceId]);
    assert.equal(orgAfterMig.plan, 'pro', 'Legacy active Pro entitlement preserved on workspace after migration');
    console.log('  ✓ Unbound legacy billing records resolved to legacy_manual without fabricating IDs or losing entitlements');

    if (genuineEventFile || genuineLifecycleFile) {
      for (const migration of ['20261206100000_commercial_architecture_v1.sql','20261207200000_enable_single_platform_billing.sql']) {
        await db.exec(await readFile(new URL(`../supabase/migrations/${migration}`,import.meta.url),'utf8'));
      }
      if (genuineEventFile) {
        const delivery = JSON.parse(await readFile(genuineEventFile,'utf8'));
        const checkout = JSON.parse(delivery.body).object;
        assert.equal(checkout.id,genuineCheckoutId);
        await db.query("update public.creem_workspace_checkouts set request_id=$1,product_id=$2,selected_platform='web_chat' where organization_id=$3 and mode='test'",[checkout.request_id,'prod_5neN390k7hQkmppeLLAtNd',otherWorkspaceId]);
      }
    }

    const paidDelivery = genuinePaidEventFile ? JSON.parse(await readFile(genuinePaidEventFile,'utf8')) : null;
    const paidEvent = paidDelivery ? JSON.parse(paidDelivery.body) : null;
    let genuineTransactionReads = 0;

    // 2. Wire PGlite REST/RPC bridge for processCreemWebhook
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      // The provider's second signed envelope supplies the raw transaction shape.
      // The acceptance runner independently retrieves and compares its immutable
      // identity, amount, subscription, order and mode through the test CLI.
      if (paidEvent && url.origin === 'https://test-api.creem.io' && url.pathname === '/v1/transactions' &&
          url.searchParams.get('transaction_id') === paidEvent.object.last_transaction.id && (!init?.method || init.method === 'GET')) {
        genuineTransactionReads++;
        return Response.json(paidEvent.object.last_transaction);
      }
      if (url.hostname !== '127.0.0.1') {
        throw new Error(`Unexpected external HTTP call in webhook test: ${url.href}`);
      }

      if (url.pathname === '/rest/v1/rpc/claim_creem_webhook_event') {
        const args = JSON.parse(String(init?.body));
        const { rows } = await db.query(
          'select * from public.claim_creem_webhook_event($1, $2)',
          [args.p_event_id, args.p_event_type],
        );
        return Response.json(rows);
      }

      if (url.pathname === '/rest/v1/rpc/finish_creem_webhook_event') {
        const args = JSON.parse(String(init?.body));
        const { rows } = await db.query<{ result: boolean }>(
          'select public.finish_creem_webhook_event($1, $2, $3) as result',
          [args.p_event_id, args.p_claim_token, args.p_error],
        );
        return Response.json(rows[0].result);
      }

      if (url.pathname === '/rest/v1/rpc/reconcile_creem_invoice_status') {
        const args = JSON.parse(String(init?.body));
        const { rows } = await db.query<{ result: string }>(
          'select public.reconcile_creem_invoice_status($1, $2, $3, $4, $5) as result',
          [args.p_order_id, args.p_transaction_id, args.p_subscription_id, args.p_status, args.p_refund_minor],
        );
        return Response.json(rows[0].result);
      }

      if (url.pathname === '/rest/v1/rpc/apply_verified_billing_subscription') {
        const args = JSON.parse(String(init?.body));
        const { rows } = await db.query<{ res: string }>(
          'select public.apply_verified_billing_subscription($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) as res',
          [
            args.p_provider, args.p_provider_subscription_id, args.p_organization_id, args.p_user_id,
            args.p_provider_customer_id, args.p_provider_product_id, args.p_plan_id, args.p_billing_cycle,
            args.p_status, args.p_amount_minor, args.p_period_start, args.p_period_end,
            args.p_cancel_at, args.p_cancel_at_period_end, args.p_event_at,
          ],
        );
        return Response.json(rows[0].res);
      }

      if (url.pathname === '/rest/v1/rpc/record_verified_billing_order') {
        const args = JSON.parse(String(init?.body));
        const { rows } = await db.query<{ res: unknown }>(
          'select public.record_verified_billing_order($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as res',
          [
            args.p_provider, args.p_order_id, args.p_invoice_id, args.p_user_id, args.p_organization_id,
            args.p_provider_subscription_id, args.p_total_minor, args.p_currency, args.p_paid_at, args.p_receipt_url,
          ],
        );
        return Response.json(rows[0].res);
      }

      if (url.pathname === '/rest/v1/subscriptions') {
        const subIdFilter = url.searchParams.get('provider_subscription_id')?.replace(/^eq\./, '');
        if ((genuineEventFile || genuineLifecycleFile) && init?.method === 'PATCH') {
          const org = url.searchParams.get('organization_id')?.replace(/^eq\./, '');
          assert.equal(org,otherWorkspaceId);
          const update = JSON.parse(String(init.body));
          if ('selected_platform' in update) {
            assert.equal(update.selected_platform,genuineLifecycleFile?null:'web_chat');
            await db.query("update subscriptions set selected_platform=$1 where organization_id=$2 and provider_subscription_id=$3",[update.selected_platform,org,subIdFilter]);
          } else {
            assert.deepEqual(update,{grace_period_ends_at:null,read_only_since:null});
            await db.query("update subscriptions set grace_period_ends_at=null,read_only_since=null where organization_id=$1 and provider_subscription_id=$2",[org,subIdFilter]);
          }
          return new Response(null,{status:204});
        }
        const { rows } = await db.query(
          'select organization_id, user_id from public.subscriptions where provider_subscription_id = $1 limit 1',
          [subIdFilter],
        );
        return Response.json(rows[0] ?? null);
      }

      if (url.pathname === '/rest/v1/subscription_addons' && init?.method === 'PATCH') {
        const org = url.searchParams.get('organization_id')?.replace(/^eq\./, '');
        const orderId = url.searchParams.get('creem_order_id')?.replace(/^eq\./, '');
        const update = JSON.parse(String(init.body));
        const hasTable = (await db.query<{ oid: string | null }>("select to_regclass('public.subscription_addons') as oid")).rows[0]?.oid;
        if (orderId) {
          assert.ok(update.status === 'revoked');
          if (hasTable) {
            await db.query("update subscription_addons set status='revoked', remaining_quantity=0 where creem_order_id=$1 and status='active'", [orderId]);
          }
          return new Response(null, { status: 204 });
        }
        assert.equal(org, otherWorkspaceId);
        assert.ok(update.status === 'cancelled' || update.status === 'expired');
        if (hasTable) {
          await db.query("update subscription_addons set status=$2 where organization_id=$1 and kind='recurring_capacity' and status='active'", [org, update.status]);
        }
        return new Response(null, { status: 204 });
      }
      if (genuineEventFile && url.pathname === '/rest/v1/creem_workspace_checkouts') {
        const org = url.searchParams.get('organization_id')?.replace(/^eq\./, '');
        const mode = url.searchParams.get('mode')?.replace(/^eq\./, '');
        const requestId = url.searchParams.get('request_id')?.replace(/^eq\./, '');
        assert.equal(org, otherWorkspaceId);
        assert.equal(mode, 'test');
        if (init?.method === 'DELETE') {
          await db.query('delete from creem_workspace_checkouts where organization_id=$1 and mode=$2 and request_id=$3',[org,mode,requestId]);
          return new Response(null,{status:204});
        }
        const {rows} = await db.query('select selected_platform from creem_workspace_checkouts where organization_id=$1 and mode=$2 and request_id=$3',[org,mode,requestId]);
        return Response.json(rows[0] ?? null);
      }

      throw new Error(`Unhandled fixture path: ${url.pathname}`);
    };

    const { processCreemWebhook } = await import('@/lib/billing/creemWebhookHandler');

    if (genuineLifecycleFile) {
      const deliveries=JSON.parse(await readFile(genuineLifecycleFile,'utf8')) as Array<{body:string;headers:Record<string,string>}>;
      assert.equal(deliveries.length,4);
      const events=deliveries.map(item=>JSON.parse(item.body));
      const subscriptionId='sub_4CPdHlUIJj4BIAG7tEDr5s';
      const initialCustomer=events[0].object.customer.id;
      process.env.CREEM_SINGLE_PLATFORM_MONTHLY_PRODUCT_ID='prod_5neN390k7hQkmppeLLAtNd';
      process.env.CREEM_GROWTH_MONTHLY_PRODUCT_ID='prod_3sVc8sFcofooAFXo7Cp3VD';
      process.env.CREEM_STARTER_MONTHLY_PRODUCT_ID='prod_6XwdqvBylKkgBktIH2oS74';
      delete process.env.RESEND_API_KEY;
      // Restore the already-verified synthetic subscription state as an isolated
      // fixture. The following four events are the provider's original envelopes.
      const initialDate=new Date(Number(events[0].created_at)-1000).toISOString();
      const baseline=await db.query<{status:string}>('select public.apply_verified_billing_subscription($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) as status',
        ['creem',subscriptionId,otherWorkspaceId,outsider,initialCustomer,'prod_5neN390k7hQkmppeLLAtNd','single_platform','monthly','active',1900,events[0].object.current_period_start_date,events[0].object.current_period_end_date,null,false,initialDate]);
      assert.equal(baseline.rows[0].status,'applied');
      await db.query("update subscriptions set selected_platform='web_chat' where provider_subscription_id=$1",[subscriptionId]);
      const {resolveEffectiveEntitlements}=await import('../src/lib/entitlements/entitlementEngine');
      const expected=[
        {type:'subscription.update',plan:'growth',credits:10000,status:'active',cancel:false},
        {type:'subscription.update',plan:'starter',credits:4000,status:'active',cancel:false},
        {type:'subscription.scheduled_cancel',plan:'starter',credits:4000,status:'active',cancel:true},
        {type:'subscription.canceled',plan:'starter',credits:4000,status:'cancelled',cancel:false},
      ];
      for (let i=0;i<events.length;i++) {
        const event=events[i], expectation=expected[i];
        assert.equal(event.eventType,expectation.type);
        assert.equal(event.object.id,subscriptionId);
        assert.equal(event.object.mode,'test');
        assert.equal(event.object.metadata.organization_id,otherWorkspaceId);
        assert.equal(event.object.metadata.user_id,outsider);
        const item=deliveries[i];
        const reply=await processCreemWebhook(new Request('http://127.0.0.1/api/billing/webhook',{method:'POST',body:item.body,headers:item.headers}));
        assert.equal(reply.status,200,`${expectation.type} must be processed`);
        const {rows:[sub]}=await db.query('select * from subscriptions where provider_subscription_id=$1',[subscriptionId]);
        assert.equal(sub.plan_id,expectation.plan);
        assert.equal(sub.status,expectation.status);
        assert.equal(sub.cancel_at_period_end,expectation.cancel);
        assert.equal(sub.provider_customer_id,initialCustomer);
        assert.equal(sub.selected_platform,null);
        const ent=resolveEffectiveEntitlements({organizationId:otherWorkspaceId,planId:sub.plan_id,status:sub.status});
        assert.equal(ent.limits.ai_credits_per_month,expectation.credits);
        assert.equal(ent.isReadOnly,expectation.status==='cancelled','Immediate cancellation must deny continued paid write access');
        const {rows:[receipt]}=await db.query('select status from billing_webhook_events where event_id=$1',[event.id]);
        assert.equal(receipt.status,'processed');
        const replay=await processCreemWebhook(new Request('http://127.0.0.1/api/billing/webhook',{method:'POST',body:item.body,headers:item.headers}));
        assert.equal((await replay.json()).duplicate,true);
      }
      console.log('PASS: genuine signed upgrade, downgrade, scheduled cancellation and immediate cancellation with persisted entitlements, receipts and replay protection.');
      return;
    }

    if (genuineEventFile) {
      assert.ok(genuineCheckoutId);
      const delivery = JSON.parse(await readFile(genuineEventFile,'utf8')) as { body: string; headers: Record<string,string> };
      const event = JSON.parse(delivery.body);
      assert.equal(event.eventType,'checkout.completed');
      assert.equal(event.object.id,genuineCheckoutId);
      assert.equal(event.object.mode,'test');
      assert.equal(event.object.metadata.organization_id,otherWorkspaceId);
      assert.equal(event.object.metadata.user_id,outsider);
      process.env.CREEM_SINGLE_PLATFORM_MONTHLY_PRODUCT_ID='prod_5neN390k7hQkmppeLLAtNd';
      delete process.env.RESEND_API_KEY;
      const dispatch = (item: { body: string; headers: Record<string,string> }) => processCreemWebhook(new Request('http://127.0.0.1/api/billing/webhook',{method:'POST',body:item.body,headers:item.headers}));
      assert.ok(paidDelivery && paidEvent, 'Companion genuine subscription.paid event required');
      assert.equal(paidEvent.eventType,'subscription.paid');
      assert.equal(paidEvent.object.mode,'test');
      assert.equal(paidEvent.object.metadata.organization_id,otherWorkspaceId);
      assert.equal(paidEvent.object.metadata.user_id,outsider);
      const subscriptionId = typeof event.object.subscription==='string' ? event.object.subscription : event.object.subscription.id;
      assert.equal(paidEvent.object.id,subscriptionId);
      assert.equal(paidEvent.object.last_transaction.id,event.object.order.transaction);
      assert.equal(paidEvent.object.last_transaction.amount_paid,1900);
      assert.equal(paidEvent.object.last_transaction.currency,'USD');
      const tampered=await dispatch({...delivery,body:delivery.body+' '});
      assert.equal(tampered.status,403,'Modified genuine payload must fail signature verification');
      // The independent queue may deliver payment before checkout completion. Verify
      // this real order, then replay each unchanged signed message for deduplication.
      for (const item of [paidDelivery,delivery]) {
        const response=await dispatch(item);
        assert.equal(response.status,200,'Provider-generated event must be accepted by the real handler');
        assert.equal((await response.json()).received,true);
        const replay=await dispatch(item);
        assert.equal(replay.status,200);
        assert.equal((await replay.json()).duplicate,true);
      }
      assert.equal(genuineTransactionReads,1,'Checkout fetches the verified transaction once');
      const {rows:[subscription]}=await db.query('select organization_id,user_id,plan_id,status,provider_customer_id,selected_platform,billing_cycle from subscriptions where provider_subscription_id=$1',[subscriptionId]);
      assert.equal(subscription?.organization_id,otherWorkspaceId);
      assert.equal(subscription?.user_id,outsider);
      assert.equal(subscription?.plan_id,'single_platform');
      assert.equal(subscription?.status,'active');
      assert.equal(subscription?.selected_platform,'web_chat');
      assert.equal(subscription?.provider_customer_id,event.object.customer.id);
      assert.equal(subscription?.billing_cycle,'monthly');
      const {rows:receipts}=await db.query('select event_id,status from billing_webhook_events where event_id in ($1,$2)',[event.id,paidEvent.id]);
      assert.equal(receipts.length,2);
      assert.ok(receipts.every(row=>row.status==='processed'));
      const {rows:invoices}=await db.query('select organization_id,user_id,provider_invoice_id,provider_order_id,amount,currency,status from invoices where provider_subscription_id=$1',[subscriptionId]);
      assert.equal(invoices.length,1,'The two provider events must create one invoice');
      assert.equal(invoices[0].organization_id,otherWorkspaceId);
      assert.equal(invoices[0].user_id,outsider);
      assert.equal(invoices[0].provider_invoice_id,paidEvent.object.last_transaction.id);
      assert.equal(invoices[0].provider_order_id,event.object.order.id);
      assert.equal(Number(invoices[0].amount),19);
      assert.equal(String(invoices[0].currency).toUpperCase(),'USD');
      assert.equal(invoices[0].status,'paid');
      const {rows:[workspace]}=await db.query('select plan from organizations where id=$1',[otherWorkspaceId]);
      assert.equal(workspace?.plan,'single_platform');
      const { resolveEffectiveEntitlements,isPlatformAllowed } = await import('../src/lib/entitlements/entitlementEngine');
      const entitlements=resolveEffectiveEntitlements({organizationId:otherWorkspaceId,planId:subscription.plan_id,status:subscription.status,selectedPlatform:subscription.selected_platform});
      assert.equal(entitlements.limits.ai_credits_per_month,2000);
      assert.equal(entitlements.isReadOnly,false);
      assert.ok(isPlatformAllowed(entitlements,'web_chat'));
      assert.equal(isPlatformAllowed(entitlements,'whatsapp'),false);
      // Exercise the current real quota functions against the subscription just
      // activated from the two provider envelopes, including the exact final slot.
      await db.exec(`alter table organizations add column settings jsonb default '{}';
        create table usage_records(id uuid primary key default gen_random_uuid(),user_id uuid,organization_id uuid,metric_type text,quantity integer,recorded_at timestamptz default now(),idempotency_key text);`);
      for (const migration of ['20261219020000_shared_ai_admission.sql','20261219030000_ai_turn_settlement.sql']) {
        await db.exec(await readFile(new URL(`../supabase/migrations/${migration}`,import.meta.url),'utf8'));
      }
      await db.query(`insert into usage_records(user_id,organization_id,metric_type,quantity) values
        ($1,$2,'ai_requests',1999),($1,$2,'ai_conversations',1999)`,[outsider,otherWorkspaceId]);
      const admit = async () => (await db.query<{status:string}>(
        'select public.admit_workspace_ai_turn($1,$2,$3,$4,$5) as status',
        [otherWorkspaceId,outsider,workspace.plan,entitlements.limits.ai_requests,entitlements.limits.ai_conversations])).rows[0].status;
      assert.equal(await admit(),'admitted');
      assert.equal(await admit(),'limit_reached');
      const duplicatePaid=await dispatch(paidDelivery);
      assert.equal((await duplicatePaid.json()).duplicate,true);
      assert.equal(await admit(),'limit_reached','Provider event replay must never reset current-month usage');
      const {rows:totals}=await db.query<{metric_type:string;total:number}>(
        `select * from public.get_billed_ai_period_totals($1,date_trunc('month',now()),date_trunc('month',now())+interval '1 month')`,[otherWorkspaceId]);
      assert.equal(Number(totals.find(row=>row.metric_type==='ai_requests')?.total),2000);
      assert.equal(Number(totals.find(row=>row.metric_type==='ai_conversations')?.total),2000);
      const {rows:[legacy]}=await db.query('select plan from organizations where id=$1',[workspaceId]);
      assert.equal(legacy.plan,'pro');
      console.log('PASS: two genuine signed sandbox events, tampered payload denial, duplicate replay, durable receipts, exact one $19 invoice, scoped customer/subscription linkage, active Web Chat entitlement, exact 2,000 AI-credit quota, final-slot admission and replay-safe usage.');
      return;
    }

    const sendSignedWebhook = async (envelope: Record<string, unknown>, sigOverride?: string) => {
      const body = JSON.stringify(envelope);
      const signature = sigOverride ?? crypto.createHmac('sha256', webhookSecret).update(body, 'utf8').digest('hex');
      return processCreemWebhook(
        new Request('http://127.0.0.1/api/billing/webhook', {
          method: 'POST',
          headers: { 'creem-signature': signature, 'Content-Type': 'application/json' },
          body,
        }),
      );
    };

    // Ownership mismatch test: outsider tries claiming workspaceId
    const mismatchRes = await sendSignedWebhook({
      id: 'evt_mismatch',
      eventType: 'subscription.active',
      created_at: 1796100000000,
      object: {
        id: 'sub_creem_bad_owner',
        status: 'active',
        customer: { id: 'cust_bad', email: 'outsider@example.com' },
        product: { id: 'prod_1', external_id: 'starx-flow-starter-monthly', price: 2900, currency: 'USD' },
        current_period_start_date: '2026-12-01T00:00:00Z',
        current_period_end_date: '2027-01-01T00:00:00Z',
        metadata: { organization_id: workspaceId, user_id: outsider, plan_id: 'starter', billing_cycle: 'monthly' },
      },
    });
    assert.equal(mismatchRes.status, 422, 'Cross-tenant ownership mismatch rejected cleanly');

    // Real clean org checkout + payment lifecycle
    const subId = 'sub_creem_clean_001';
    const orderId = 'ord_creem_clean_001';

    const invalidPaidCheckout = await sendSignedWebhook({
      id: 'evt_checkout_wrong_currency',
      eventType: 'checkout.completed',
      created_at: '2026-12-01T09:59:00Z',
      object: {
        id: 'ch_wrong_currency',
        customer: 'cust_creem_clean_001',
        product: { id: 'prod_starter_m', external_id: 'starx-flow-starter-monthly', price: 2900, currency: 'USD' },
        subscription: { id: subId, status: 'active' },
        order: { id: 'ord_wrong_currency', amount_paid: 2900, currency: 'EUR' },
        metadata: { organization_id: otherWorkspaceId, user_id: outsider },
      },
    });
    assert.equal(invalidPaidCheckout.status, 422);
    assert.equal((await db.query('select 1 from public.subscriptions where provider_subscription_id = $1', [subId])).rows.length, 0);

    const paidCheckout = await sendSignedWebhook({
      id: 'evt_checkout_001',
      eventType: 'checkout.completed',
      created_at: '2026-12-01T10:00:00Z',
      object: {
        id: 'ch_001',
        customer: { id: 'cust_creem_clean_001', email: 'founder@clean.io', name: 'Founder' },
        product: { id: 'prod_starter_m', external_id: 'starx-flow-starter-monthly', price: 2900, currency: 'USD' },
        subscription: {
          id: subId,
          status: 'active',
          current_period_start_date: '2026-12-01T10:00:00Z',
          current_period_end_date: '2027-01-01T10:00:00Z',
        },
        order: { id: orderId, amount_paid: 2900, currency: 'USD', receipt_url: 'https://creem.io/receipts/ord_1' },
        metadata: { referenceId: otherWorkspaceId, organization_id: otherWorkspaceId, user_id: outsider, plan_id: 'starter', billing_cycle: 'monthly' },
      },
    });
    assert.equal(paidCheckout.status, 200);

    // Duplicate delivery replay
    const dupRes = await sendSignedWebhook({
      id: 'evt_checkout_001',
      eventType: 'checkout.completed',
      created_at: '2026-12-01T10:00:00Z',
      object: { id: 'ch_001', metadata: { organization_id: otherWorkspaceId, user_id: outsider } },
    });
    assert.deepEqual(await dupRes.json(), { received: true, duplicate: true }, 'Duplicate webhook ID idempotently skipped');

    // Stale older event timestamp must NOT regress state
    const staleRes = await sendSignedWebhook({
      id: 'evt_stale_001',
      eventType: 'subscription.canceled',
      created_at: '2026-12-01T09:00:00Z',
      object: {
        id: subId,
        status: 'canceled',
        customer: 'cust_creem_clean_001',
        product: { id: 'prod_starter_m', external_id: 'starx-flow-starter-monthly', price: 2900 },
        current_period_start_date: '2026-12-01T10:00:00Z',
        current_period_end_date: '2027-01-01T10:00:00Z',
        metadata: { organization_id: otherWorkspaceId, user_id: outsider },
      },
    });
    assert.equal(staleRes.status, 200);
    assert.equal((await db.query<{ plan: string }>('select plan from public.organizations where id=$1', [otherWorkspaceId])).rows[0].plan, 'starter', 'Stale cancellation did not downgrade active workspace');

    // Upgrade to Growth Annual + renewal invoice
    const upgradeRes = await sendSignedWebhook({
      id: 'evt_upgrade_002',
      eventType: 'subscription.paid',
      created_at: '2026-12-01T11:00:00Z',
      object: {
        id: subId,
        status: 'active',
        customer: 'cust_creem_clean_001',
        product: { id: 'prod_growth_a', external_id: 'starx-flow-growth-annual', price: 59000 },
        current_period_start_date: '2026-12-01T11:00:00Z',
        current_period_end_date: '2027-12-01T11:00:00Z',
        last_transaction: { id: 'tx_upgrade_002', order: 'ord_upgrade_002', amount_paid: 56100, currency: 'USD', created_at: '2026-12-01T11:00:00Z' },
        metadata: { organization_id: otherWorkspaceId, user_id: outsider },
      },
    });
    assert.equal(upgradeRes.status, 200);
    const { rows: [upgradedSub] } = await db.query<{ plan_id: string; billing_cycle: string }>(
      'select plan_id, billing_cycle from public.subscriptions where provider_subscription_id = $1',
      [subId],
    );
    assert.deepEqual(upgradedSub, { plan_id: 'growth', billing_cycle: 'annual' }, 'Upgraded workspace to Growth Annual');

    // Scheduled cancellation keeps active access while flagging cancel_at_period_end = true
    const schedCancelRes = await sendSignedWebhook({
      id: 'evt_sched_cancel_003',
      eventType: 'subscription.scheduled_cancel',
      created_at: '2026-12-01T12:00:00Z',
      object: {
        id: subId,
        status: 'scheduled_cancel',
        customer: 'cust_creem_clean_001',
        product: { id: 'prod_growth_a', external_id: 'starx-flow-growth-annual', price: 59000 },
        current_period_start_date: '2026-12-01T11:00:00Z',
        current_period_end_date: '2027-12-01T11:00:00Z',
        canceled_at: '2027-12-01T11:00:00Z',
        metadata: { organization_id: otherWorkspaceId, user_id: outsider },
      },
    });
    assert.equal(schedCancelRes.status, 200);
    const { rows: [schedSub] } = await db.query<{ status: string; cancel_at_period_end: boolean }>(
      'select status, cancel_at_period_end from public.subscriptions where provider_subscription_id = $1',
      [subId],
    );
    assert.deepEqual(schedSub, { status: 'active', cancel_at_period_end: true }, 'Scheduled cancel preserves access until period end');

    // Refund marks invoice refunded
    const refundRes = await sendSignedWebhook({
      id: 'evt_refund_004',
      eventType: 'refund.created',
      created_at: '2026-12-01T13:00:00Z',
      object: { id: 'ref_1', order_id: 'ord_upgrade_002', amount: 56100 },
    });
    assert.equal(refundRes.status, 200);
    const { rows: [invRefunded] } = await db.query<{ status: string }>(
      "select status from public.invoices where provider_order_id = 'ord_upgrade_002'",
    );
    assert.equal(invRefunded.status, 'refunded', 'Refund event marks invoice refunded');

    const disputed = await sendSignedWebhook({
      id: 'evt_disputed',
      eventType: 'dispute.created',
      created_at: '2026-12-01T13:15:00Z',
      object: { transaction: { id: 'tx_upgrade_002' }, subscription: { id: subId } },
    });
    assert.equal(disputed.status, 200, 'Dispute matches the transaction reference on the original invoice');
    assert.equal((await db.query<{ status: string }>(
      "select status from public.invoices where provider_order_id = 'ord_upgrade_002'",
    )).rows[0].status, 'disputed');

    await db.query(
      "insert into public.billing_webhook_events (event_id, event_type, received_at) values ('evt_abandoned', 'unhandled', clock_timestamp() - interval '3 minutes')",
    );
    const recovered = await sendSignedWebhook({
      id: 'evt_abandoned', eventType: 'unhandled', created_at: '2026-12-01T13:20:00Z', object: {},
    });
    assert.equal(recovered.status, 200, 'Abandoned event is reclaimed');

    // Final immediate cancel drops workspace back to 'free'
    const cancelRes = await sendSignedWebhook({
      id: 'evt_cancel_005',
      eventType: 'subscription.canceled',
      created_at: '2026-12-01T14:00:00Z',
      object: {
        id: subId,
        status: 'canceled',
        customer: 'cust_creem_clean_001',
        product: { id: 'prod_growth_a', external_id: 'starx-flow-growth-annual', price: 59000 },
        current_period_start_date: '2026-12-01T11:00:00Z',
        current_period_end_date: '2027-12-01T11:00:00Z',
        metadata: { organization_id: otherWorkspaceId, user_id: outsider },
      },
    });
    assert.equal(cancelRes.status, 200);
    const { rows: [finalOrg] } = await db.query<{ plan: string }>('select plan from public.organizations where id = $1', [otherWorkspaceId]);
    assert.equal(finalOrg.plan, 'free', 'Cancelled workspace reverts cleanly to free plan');

    // Verify retired Polar paths cannot execute or mutate state
    const { rows: [polarSubReject] } = await db.query<{ res: string }>(
      `select public.apply_verified_billing_subscription(
        'polar', 'sub_polar_forged', $1, $2, 'cust_p', 'prod_p', 'pro', 'monthly',
        'active', 9900, '2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z', null, false, '2026-12-02T00:00:00Z'
      ) as res`,
      [otherWorkspaceId, outsider],
    );
    assert.equal(polarSubReject.res, 'invalid', 'Retired Polar provider rejected by apply_verified_billing_subscription');

    const { rows: [polarOrderReject] } = await db.query<{ res: { status: string } }>(
      `select public.record_verified_billing_order(
        'polar', 'ord_polar_forged', 'inv_p', $2, $1, 'sub_polar_forged',
        9900, 'USD', '2026-12-02T00:00:00Z', null
      ) as res`,
      [otherWorkspaceId, outsider],
    );
    assert.equal(polarOrderReject.res.status, 'invalid', 'Retired Polar provider rejected by record_verified_billing_order');

    const { rows: [privs] } = await db.query<{ can_apply_polar: boolean; can_order_polar: boolean }>(
      `select
        has_function_privilege('service_role', 'public.apply_verified_polar_subscription(uuid,uuid,uuid,text,text,text,text,bigint,timestamp with time zone,timestamp with time zone,timestamp with time zone,timestamp with time zone)', 'execute') as can_apply_polar,
        has_function_privilege('service_role', 'public.record_verified_polar_workspace_order(text,uuid,uuid,uuid,uuid,bigint,text,timestamp with time zone)', 'execute') as can_order_polar`,
    );
    assert.deepEqual(privs, { can_apply_polar: false, can_order_polar: false }, 'Legacy Polar RPCs revoked from service_role');

    const { POST: polarWebhookPOST } = await import('@/app/api/webhook/polar/route');
    const polarHttpRes = await polarWebhookPOST();
    assert.equal(polarHttpRes.status, 410, 'Retired /api/webhook/polar returns 410 Gone');
    const polarHttpBody = await polarHttpRes.json() as { retired?: boolean; received?: boolean };
    assert.equal(polarHttpBody.retired, true);
    assert.equal(polarHttpBody.received, false);

    // Verify fail-closed Creem state without live keys preserves existing legacy_manual entitlement
    const prevCreemKey = process.env.CREEM_API_KEY;
    delete process.env.CREEM_API_KEY;
    const { resolveCreemConfig, CreemApiError } = await import('@/lib/billing/creemClient');
    assert.throws(
      () => resolveCreemConfig(),
      (err: unknown) => err instanceof CreemApiError && err.status === 503,
      'Missing CREEM_API_KEY fails closed with 503',
    );
    if (prevCreemKey !== undefined) process.env.CREEM_API_KEY = prevCreemKey;
    const { rows: [legacyStillActive] } = await db.query<{ plan: string }>(
      'select plan from public.organizations where id = $1',
      [workspaceId],
    );
    assert.equal(legacyStillActive.plan, 'pro', 'Legacy active Pro entitlement remains preserved while live Creem checkout is disabled');

    console.log('  ✓ Creem webhook lifecycle, Polar retirement guards, upgrade/annual, scheduled cancel, refund, replay, stale guard & tenant isolation passed');
    console.log('\n================================================================');
    console.log('CREEM LIFECYCLE & LEGACY RECONCILIATION SUITE PASSED');
    console.log('================================================================');
  } finally {
    globalThis.fetch = oldFetch;
    await db.close();
  }
}

runLifecycleSuite().catch((err) => {
  console.error('Creem lifecycle suite failed:', err);
  process.exit(1);
});
