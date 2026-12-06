import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

test('20261206100000_commercial_architecture_v1.sql replays cleanly in PGlite and enforces atomicity & idempotency', async () => {
  const db = new PGlite();

  // Minimal pre-existing subscriptions table + reviewer row
  await db.exec(`
    CREATE TABLE public.subscriptions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL,
      plan_id TEXT NOT NULL DEFAULT 'trial',
      status TEXT NOT NULL DEFAULT 'trialing',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    INSERT INTO public.subscriptions (organization_id, plan_id, status)
    VALUES ('16d2ff94-4ff4-4909-a93b-25ffcb12df29', 'trial', 'trialing');
  `);

  const migrationSql = fs.readFileSync(
    path.resolve('supabase/migrations/20261206100000_commercial_architecture_v1.sql'),
    'utf8',
  );
  await db.exec(migrationSql);

  // 1. Existing subscription preserved + reviewer exempt flag works
  await db.exec(`
    UPDATE public.subscriptions
    SET is_reviewer_exempt = TRUE
    WHERE organization_id = '16d2ff94-4ff4-4909-a93b-25ffcb12df29';
  `);
  const subRes = await db.query(
    `SELECT plan_id, plan_version, is_reviewer_exempt FROM public.subscriptions WHERE organization_id = '16d2ff94-4ff4-4909-a93b-25ffcb12df29';`,
  );
  assert.equal(subRes.rows[0].plan_version, '1.0.0');
  assert.equal(subRes.rows[0].is_reviewer_exempt, true);

  // 2. Atomic distributed rate-limit RPC (capacity=2, refill=0.1/sec)
  const r1 = await db.query(`SELECT * FROM public.consume_rate_limit_token('org:test:ai', 2, 0.1, 1);`);
  const r2 = await db.query(`SELECT * FROM public.consume_rate_limit_token('org:test:ai', 2, 0.1, 1);`);
  const r3 = await db.query(`SELECT * FROM public.consume_rate_limit_token('org:test:ai', 2, 0.1, 1);`);
  assert.equal(r1.rows[0].allowed, true);
  assert.equal(r2.rows[0].allowed, true);
  assert.equal(r3.rows[0].allowed, false);
  assert.ok(r3.rows[0].retry_after_seconds >= 1);

  // 3. Idempotent AI credit reservation & usage ledger
  await db.exec(`
    INSERT INTO public.ai_credit_reservations (organization_id, idempotency_key, model_id, reserved_credits)
    VALUES ('16d2ff94-4ff4-4909-a93b-25ffcb12df29', 'idem-ai-1', 'gemini-2.5-flash', 5);
  `);
  await assert.rejects(
    db.exec(`
      INSERT INTO public.ai_credit_reservations (organization_id, idempotency_key, model_id, reserved_credits)
      VALUES ('16d2ff94-4ff4-4909-a93b-25ffcb12df29', 'idem-ai-1', 'gemini-2.5-flash', 5);
    `),
  );

  // 4. Add-on pack insertion & expiry query
  await db.exec(`
    INSERT INTO public.subscription_addons (organization_id, addon_id, kind, resource, initial_quantity, remaining_quantity, unit_price_cents, billing_interval, expires_at)
    VALUES ('16d2ff94-4ff4-4909-a93b-25ffcb12df29', 'ai_credits_1000', 'consumption_pack', 'ai_credits', 1000, 1000, 500, 'one_time', NOW() + INTERVAL '365 days');
  `);
  const addonRes = await db.query(`SELECT addon_id, remaining_quantity FROM public.subscription_addons;`);
  assert.equal(addonRes.rows[0].addon_id, 'ai_credits_1000');
  assert.equal(addonRes.rows[0].remaining_quantity, 1000);
});
