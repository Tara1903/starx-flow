/**
 * StarX-Flow Read-Only Meta Token & Asset Capability Inspector (Phase 1)
 * - Reads META_DEV_SYSTEM_USER_TOKEN strictly from ignored local `.env.meta.local`
 * - Fails closed if NODE_ENV === 'production'
 * - Performs ONLY GET read-only Graph API inspection calls
 * - NEVER prints or persists raw tokens or page tokens anywhere
 */

import fs from 'node:fs';
import path from 'node:path';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run dev Meta token inspector in production mode.');
  process.exit(1);
}

const META_ENV_PATH = path.resolve(process.cwd(), '.env.meta.local');
const GRAPH_VERSION = 'v25.0';

function loadDevMetaToken(): string {
  if (!fs.existsSync(META_ENV_PATH)) {
    throw new Error('Missing local-only .env.meta.local file.');
  }
  const raw = fs.readFileSync(META_ENV_PATH, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key === 'META_DEV_SYSTEM_USER_TOKEN' && val) {
      return val;
    }
  }
  throw new Error('META_DEV_SYSTEM_USER_TOKEN not found in .env.meta.local');
}

function redactToken(token: string): string {
  if (!token || token.length < 12) return '***REDACTED***';
  return `${token.slice(0, 6)}...[REDACTED:${token.length}chars]...${token.slice(-4)}`;
}

function scrubTokensDeep(obj: unknown): unknown {
  if (Array.isArray(obj)) return obj.map(scrubTokensDeep);
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (k.toLowerCase().includes('token') && typeof v === 'string') {
        out[k] = redactToken(v);
      } else {
        out[k] = scrubTokensDeep(v);
      }
    }
    return out;
  }
  return obj;
}

async function graphGet(endpoint: string, token: string): Promise<{ status: number; data: any }> {
  const url = endpoint.startsWith('https://')
    ? endpoint
    : `https://graph.facebook.com/${GRAPH_VERSION}/${endpoint.replace(/^\/+/, '')}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const text = await res.text();
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { rawText: text.slice(0, 200) };
  }
  return { status: res.status, data: scrubTokensDeep(parsed) };
}

async function main() {
  const token = loadDevMetaToken();
  console.log(`Inspecting local Meta dev token (${redactToken(token)}) via Graph ${GRAPH_VERSION} (read-only GET only)\n`);

  const me = await graphGet('me?fields=id,name', token);
  const app = await graphGet('app?fields=id,name,category,link,namespace', token);
  const debugSelf = await graphGet(`debug_token?input_token=${encodeURIComponent(token)}`, token);
  const perms = await graphGet('me/permissions', token);
  const businesses = await graphGet('me/businesses?fields=id,name,verification_status,permitted_roles', token);
  const pages = await graphGet(
    'me/accounts?fields=id,name,category,tasks,instagram_business_account{id,username,name,followers_count}',
    token
  );
  const igMe = await graphGet('me?fields=id,name,accounts{id,name,instagram_business_account{id,username}}', token);

  const report: Record<string, any> = {
    inspectedAt: new Date().toISOString(),
    graphVersion: GRAPH_VERSION,
    identity: { status: me.status, data: me.data },
    application: { status: app.status, data: app.data },
    debugToken: { status: debugSelf.status, data: debugSelf.data },
    permissions: { status: perms.status, data: perms.data },
    businesses: { status: businesses.status, data: businesses.data },
    pagesAndInstagram: { status: pages.status, data: pages.data },
    whatsappBusinesses: [],
    systemUserWabasFallback: null,
  };

  const businessList: Array<{ id: string; name?: string }> = businesses.data?.data || [];
  for (const biz of businessList) {
    const ownedWabas = await graphGet(
      `${encodeURIComponent(biz.id)}/owned_whatsapp_business_accounts?fields=id,name,currency,timezone_id,account_review_status,business_verification_status`,
      token
    );
    const clientWabas = await graphGet(
      `${encodeURIComponent(biz.id)}/client_whatsapp_business_accounts?fields=id,name,currency,timezone_id,account_review_status`,
      token
    );
    const allWabas = [
      ...(ownedWabas.data?.data || []).map((w: any) => ({ ...w, ownership: 'owned' })),
      ...(clientWabas.data?.data || []).map((w: any) => ({ ...w, ownership: 'client' })),
    ];

    const wabaDetails = [];
    for (const w of allWabas) {
      const phones = await graphGet(
        `${encodeURIComponent(w.id)}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status,status,platform_type`,
        token
      );
      const subscribedApps = await graphGet(`${encodeURIComponent(w.id)}/subscribed_apps`, token);
      const templates = await graphGet(
        `${encodeURIComponent(w.id)}/message_templates?fields=name,status,language,category&limit=10`,
        token
      );
      wabaDetails.push({
        waba: w,
        phoneNumbers: phones,
        subscribedApps,
        templatesSummary: {
          status: templates.status,
          count: Array.isArray(templates.data?.data) ? templates.data.data.length : 0,
          names: (templates.data?.data || []).map((t: any) => ({
            name: t.name,
            status: t.status,
            language: t.language,
            category: t.category,
          })),
          error: templates.data?.error || null,
        },
      });
    }

    report.whatsappBusinesses.push({
      business: biz,
      ownedWabasStatus: ownedWabas.status,
      ownedWabasError: ownedWabas.data?.error || null,
      clientWabasStatus: clientWabas.status,
      clientWabasError: clientWabas.data?.error || null,
      wabas: wabaDetails,
    });
  }

  // Also check /me/assigned_whatsapp_business_accounts or granular_scopes from debug_token
  const granularScopes = debugSelf.data?.data?.granular_scopes || [];
  const wabaScope = Array.isArray(granularScopes)
    ? granularScopes.find((s: any) => String(s.scope || '').includes('whatsapp_business'))
    : null;
  if (wabaScope?.target_ids?.length) {
    const fallbackDetails = [];
    for (const wabaId of wabaScope.target_ids) {
      const phones = await graphGet(
        `${encodeURIComponent(String(wabaId))}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating,status`,
        token
      );
      const subscribedApps = await graphGet(`${encodeURIComponent(String(wabaId))}/subscribed_apps`, token);
      fallbackDetails.push({ wabaId, phones, subscribedApps });
    }
    report.systemUserWabasFallback = fallbackDetails;
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('Meta inspection error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
