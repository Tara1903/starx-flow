import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';
import { ADDON_PRODUCTS, CANONICAL_PLANS } from '@/lib/plans';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'commercial.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const versionsRes = await supabaseAdmin
    .from('catalog_price_versions')
    .select('id, item_type, item_key, version_tag, monthly_cents, annual_cents, currency, status, effective_at, creem_product_id, notes, created_at')
    .order('created_at', { ascending: false })
    .limit(100);

  return commandOk(
    {
      plans: Object.values(CANONICAL_PLANS).map((p) => ({
        id: p.id,
        name: p.name,
        priceMonthlyUsd: p.price,
        priceAnnualUsd: p.annualPrice,
        priceInCents: p.priceInCents,
        annualPriceInCents: p.annualPriceInCents,
      })),
      addons: ADDON_PRODUCTS.map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        kind: a.kind,
        priceUsd: a.priceUsd,
        annualPriceUsd: a.annualPriceUsd ?? null,
        expiryMonths: a.expiryMonths ?? null,
        enabled: a.enabled,
        launchTier: a.launchTier,
        creemProductIdConfigured: Boolean(a.creemProductId),
      })),
      versions: versionsRes.error ? [] : versionsRes.data || [],
      versionsUnavailable: Boolean(versionsRes.error),
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'catalog.create');
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const itemType = body?.itemType === 'addon' ? 'addon' : body?.itemType === 'plan' ? 'plan' : null;
  const itemKey = typeof body?.itemKey === 'string' ? body.itemKey.trim() : '';
  const versionTag = typeof body?.versionTag === 'string' ? body.versionTag.trim() : '';
  const monthlyCents = Number(body?.monthlyCents);
  const annualCents = body?.annualCents === null || body?.annualCents === undefined ? null : Number(body.annualCents);
  const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 1000) : null;

  if (!itemType || !itemKey || !versionTag || !Number.isInteger(monthlyCents) || monthlyCents < 0) {
    return commandError(400, 'INVALID_CATALOG_VERSION', 'Provide valid itemType, itemKey, versionTag, and non-negative integer monthlyCents.', actor.correlationId);
  }
  if (annualCents !== null && (!Number.isInteger(annualCents) || annualCents < 0)) {
    return commandError(400, 'INVALID_ANNUAL_PRICE', 'annualCents must be a non-negative integer or null.', actor.correlationId);
  }

  const { data, error } = await supabaseAdmin
    .from('catalog_price_versions')
    .insert({
      item_type: itemType,
      item_key: itemKey,
      version_tag: versionTag,
      monthly_cents: monthlyCents,
      annual_cents: annualCents,
      currency: 'USD',
      status: 'draft',
      notes,
      created_by: actor.userId,
    })
    .select('id, item_type, item_key, version_tag, monthly_cents, annual_cents, status, created_at')
    .single();

  if (error) {
    return commandError(error.code === '23505' ? 409 : 500, 'CATALOG_VERSION_FAILED', 'Could not create draft catalog price version.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'commercial.catalog.draft_created',
    targetType: 'catalog_price_version',
    targetId: data.id,
    outcome: 'succeeded',
    after: data,
    correlationId: actor.correlationId,
  });

  return commandOk({ version: data }, { correlationId: actor.correlationId });
}
