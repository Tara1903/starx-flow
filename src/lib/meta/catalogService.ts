/**
 * StarX-Flow Meta Product Catalog Integration Service
 * Strictly read-only Meta Graph API v25.0 Commerce Catalog discovery,
 * paginated synchronization, webhook reconciliation, scheduled refresh,
 * and tenant-isolated AI Workforce product retrieval.
 */

import crypto from 'crypto';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import {
  getWhatsAppGraphVersion,
  maskSecretToken,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import {
  assertNoDevMetaTokenInProduction,
  INTERNAL_PLATFORM_ORG_ID,
  isMetaGlobalEnvFallbackAllowed,
  recordMetaCredentialAudit,
} from './credentialLifecycle';
import { UsageService } from '@/lib/usage/usageService';

export interface MetaCatalogSummary {
  id: string;
  organizationId: string;
  externalCatalogId: string;
  name: string;
  businessId: string | null;
  businessName: string | null;
  vertical: string | null;
  productCountReported: number;
  isSelected: boolean;
  syncEnabled: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncIntervalMinutes: number;
  lastSyncedAt: string | null;
  lastWebhookAt: string | null;
  nextSyncAt: string | null;
  lastSyncCount: number;
  lastSyncError: string | null;
  updatedAt: string;
}

export interface MetaCatalogVariantAttr {
  attribute: string;
  value: string;
}

export interface MetaCatalogProductRecord {
  id: string;
  organizationId: string;
  catalogId: string;
  externalProductId: string;
  retailerId: string | null;
  itemGroupId: string | null;
  title: string;
  description: string | null;
  brand: string | null;
  category: string | null;
  availability: string;
  condition: string | null;
  priceAmount: number | null;
  salePriceAmount: number | null;
  currency: string | null;
  formattedPrice: string | null;
  productUrl: string | null;
  imageUrl: string | null;
  variants: MetaCatalogVariantAttr[];
  isActive: boolean;
  lastSyncedAt: string;
}

export interface CatalogCredentials {
  accessToken: string;
  connectedAccountId: string | null;
  tier: 'internal_platform' | 'tenant_oauth';
  scopes: string[];
}

const MAX_SYNC_PAGES = 100;
const PAGE_LIMIT = 50;
const STALE_CATALOG_THRESHOLD_HOURS = 48;

function sanitizeExternalHttpUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function parseMetaCatalogPrice(
  rawPrice: unknown,
  explicitCurrency?: unknown
): { amount: number | null; currency: string | null; formatted: string | null } {
  const currencyFallback =
    typeof explicitCurrency === 'string' && explicitCurrency.trim()
      ? explicitCurrency.trim().toUpperCase().slice(0, 8)
      : null;

  if (typeof rawPrice === 'number' && Number.isFinite(rawPrice)) {
    const amount = Math.round(rawPrice * 100) / 100;
    return {
      amount,
      currency: currencyFallback,
      formatted: currencyFallback ? `${amount.toFixed(2)} ${currencyFallback}` : amount.toFixed(2),
    };
  }

  if (typeof rawPrice !== 'string' || !rawPrice.trim()) {
    return { amount: null, currency: currencyFallback, formatted: null };
  }

  const text = rawPrice.trim();
  const isoMatch = text.match(/\b([A-Z]{3})\b/);
  let detectedCurrency = isoMatch?.[1] || currencyFallback;
  if (!detectedCurrency) {
    if (text.includes('$')) detectedCurrency = 'USD';
    else if (text.includes('€')) detectedCurrency = 'EUR';
    else if (text.includes('£')) detectedCurrency = 'GBP';
    else if (text.includes('₹')) detectedCurrency = 'INR';
  }

  const numMatch = text.replace(/,/g, '').match(/(-?\d+(?:\.\d+)?)/);
  const parsedNum = numMatch ? Number.parseFloat(numMatch[1]) : NaN;
  const amount = Number.isFinite(parsedNum) ? Math.round(parsedNum * 100) / 100 : null;

  return {
    amount,
    currency: detectedCurrency,
    formatted: text,
  };
}

export function normalizeCatalogProduct(
  raw: Record<string, any>,
  organizationId: string,
  catalogId: string,
  _syncToken: string,
  nowIso: string
): Omit<MetaCatalogProductRecord, 'id'> | null {
  const externalProductId = String(raw?.id || '').trim();
  const title = String(raw?.name || raw?.title || '').trim();
  if (!externalProductId || !title) return null;

  const basePrice = parseMetaCatalogPrice(raw?.price, raw?.currency);
  const salePrice = parseMetaCatalogPrice(raw?.sale_price, basePrice.currency || raw?.currency);

  const variantAttrs: MetaCatalogVariantAttr[] = [];
  for (const attr of ['color', 'size', 'material', 'pattern', 'gender', 'age_group']) {
    const val = typeof raw?.[attr] === 'string' ? raw[attr].trim() : '';
    if (val) variantAttrs.push({ attribute: attr, value: val });
  }

  const rawAvailability = typeof raw?.availability === 'string' ? raw.availability.trim().toLowerCase() : 'in stock';

  return {
    organizationId,
    catalogId,
    externalProductId,
    retailerId: typeof raw?.retailer_id === 'string' && raw.retailer_id.trim() ? raw.retailer_id.trim() : null,
    itemGroupId: typeof raw?.item_group_id === 'string' && raw.item_group_id.trim() ? raw.item_group_id.trim() : null,
    title: title.slice(0, 300),
    description:
      typeof raw?.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, 4000)
        : null,
    brand: typeof raw?.brand === 'string' && raw.brand.trim() ? raw.brand.trim().slice(0, 140) : null,
    category:
      typeof raw?.category === 'string' && raw.category.trim()
        ? raw.category.trim().slice(0, 200)
        : typeof raw?.product_type === 'string' && raw.product_type.trim()
          ? raw.product_type.trim().slice(0, 200)
          : null,
    availability: rawAvailability || 'in stock',
    condition: typeof raw?.condition === 'string' && raw.condition.trim() ? raw.condition.trim().toLowerCase() : null,
    priceAmount: basePrice.amount,
    salePriceAmount: salePrice.amount,
    currency: basePrice.currency || salePrice.currency,
    formattedPrice: salePrice.formatted || basePrice.formatted,
    productUrl: sanitizeExternalHttpUrl(raw?.url || raw?.product_url),
    imageUrl: sanitizeExternalHttpUrl(raw?.image_url),
    variants: variantAttrs,
    isActive: true,
    lastSyncedAt: nowIso,
  };
}

export class MetaCatalogService {
  // In-memory store for hermetic unit/regression suites when Supabase Admin is unavailable
  private static memCatalogs = new Map<string, MetaCatalogSummary>(); // `${orgId}:${externalCatalogId}`
  private static memProducts = new Map<string, MetaCatalogProductRecord>(); // `${orgId}:${catalogId}:${externalProductId}`
  private static memCredentials = new Map<string, CatalogCredentials>();

  static clearInMemory(): void {
    this.memCatalogs.clear();
    this.memProducts.clear();
    this.memCredentials.clear();
  }

  static registerInMemoryCredentials(organizationId: string, creds: CatalogCredentials): void {
    this.memCredentials.set(organizationId, creds);
  }

  static upsertInMemoryCatalog(catalog: MetaCatalogSummary): MetaCatalogSummary {
    this.memCatalogs.set(`${catalog.organizationId}:${catalog.externalCatalogId}`, catalog);
    return catalog;
  }

  static upsertInMemoryProduct(product: MetaCatalogProductRecord): MetaCatalogProductRecord {
    this.memProducts.set(`${product.organizationId}:${product.catalogId}:${product.externalProductId}`, product);
    return product;
  }

  /**
   * Resolves tenant-scoped credentials cleanly; never shares or leaks credentials across workspaces.
   */
  static async resolveWorkspaceCredentials(organizationId: string): Promise<CatalogCredentials | null> {
    if (!organizationId || typeof organizationId !== 'string') return null;

    assertNoDevMetaTokenInProduction();

    if (!isSupabaseAdminConfigured) {
      const mem = this.memCredentials.get(organizationId);
      if (mem) return mem;
      return null;
    }

    if (!isValidUuid(organizationId)) return null;

    const { data: catalogAcc } = await supabaseAdmin
      .from('connected_accounts')
      .select('id, status, encrypted_credentials, scopes, token_expires_at')
      .eq('organization_id', organizationId)
      .eq('provider', 'catalog')
      .eq('status', 'connected')
      .maybeSingle();

    if (catalogAcc?.encrypted_credentials) {
      try {
        const dec = CredentialEncryption.decrypt<Record<string, any>>(catalogAcc.encrypted_credentials) || {};
        const token = String(dec.accessToken || dec.access_token || dec.pageAccessToken || '').trim();
        if (token) {
          return {
            accessToken: token,
            connectedAccountId: catalogAcc.id,
            tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
            scopes: Array.isArray(catalogAcc.scopes) ? catalogAcc.scopes : ['catalog_management'],
          };
        }
      } catch {
        return null;
      }
    }

    // Same-organization fallback ONLY when that workspace already connected Meta with catalog_management granted
    const { data: peerAccounts } = await supabaseAdmin
      .from('connected_accounts')
      .select('id, provider, status, encrypted_credentials, scopes')
      .eq('organization_id', organizationId)
      .in('provider', ['messenger', 'whatsapp', 'instagram'])
      .eq('status', 'connected');

    for (const acc of peerAccounts || []) {
      const scopes = Array.isArray(acc.scopes) ? acc.scopes.map((s: any) => String(s)) : [];
      if (!scopes.includes('catalog_management')) continue;
      if (!acc.encrypted_credentials) continue;
      try {
        const dec = CredentialEncryption.decrypt<Record<string, any>>(acc.encrypted_credentials) || {};
        const token = String(dec.accessToken || dec.access_token || dec.pageAccessToken || '').trim();
        if (token) {
          return {
            accessToken: token,
            connectedAccountId: acc.id,
            tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
            scopes,
          };
        }
      } catch {
        continue;
      }
    }

    // Strictly internal platform org fallback when explicitly enabled
    if (isMetaGlobalEnvFallbackAllowed(organizationId)) {
      const envTok = (process.env.META_ACCESS_TOKEN || '').trim();
      if (envTok && !envTok.includes('placeholder')) {
        return {
          accessToken: envTok,
          connectedAccountId: null,
          tier: 'internal_platform',
          scopes: ['catalog_management'],
        };
      }
    }

    return null;
  }

  /**
   * Executes a read-only GET request to Meta Graph API with rate-limit (429 / 4 / 17 / 613) backoff retries.
   */
  private static async fetchGraphWithRetry(
    url: string,
    accessToken: string,
    maxRetries = 3
  ): Promise<{ ok: boolean; status: number; data?: any; error?: string; isAuthExpired?: boolean }> {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let res: Response;
      try {
        res = await fetch(url, {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(10000),
        });
      } catch (err: any) {
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, Math.min(4000, 300 * 2 ** attempt)));
          continue;
        }
        return { ok: false, status: 503, error: err?.message || 'Meta Graph API network failure' };
      }

      const json = await res.json().catch(() => ({}));
      const errCode = Number(json?.error?.code || 0);
      const isAuthExpired = res.status === 401 || errCode === 190;
      if (isAuthExpired) {
        return {
          ok: false,
          status: res.status,
          error: json?.error?.message || 'Meta access token expired or revoked',
          isAuthExpired: true,
        };
      }

      const isRateLimited =
        res.status === 429 ||
        res.status >= 500 ||
        [4, 17, 32, 613].includes(errCode);

      if (!res.ok && isRateLimited && attempt < maxRetries) {
        const retryAfterSec = Number(res.headers.get('retry-after') || '0');
        const delayMs = retryAfterSec > 0 ? Math.min(8000, retryAfterSec * 1000) : Math.min(4000, 400 * 2 ** attempt);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          error: json?.error?.message || `Meta Graph API error HTTP ${res.status}`,
        };
      }

      return { ok: true, status: res.status, data: json };
    }

    return { ok: false, status: 429, error: 'Meta Graph API retry budget exhausted' };
  }

  /**
   * Connects an authorized customer Meta catalog credential (AES-256-GCM encrypted) and discovers available catalogs.
   */
  static async connectWithToken(params: {
    organizationId: string;
    actorUserId: string;
    accessToken: string;
    tokenExpiresAt?: string | null;
    grantedScopes?: string[];
    catalogId?: string;
  }): Promise<{
    connectedAccountId: string | null;
    tokenMask: string;
    catalogs: MetaCatalogSummary[];
    scopes: string[];
  }> {
    const organizationId = String(params.organizationId || '').trim();
    const accessToken = String(params.accessToken || '').trim();
    if (!organizationId) throw new Error('Workspace organizationId is required');
    if (accessToken.length < 16) throw new Error('Valid Meta access token is required');

    assertNoDevMetaTokenInProduction();

    let resolvedScopes = params.grantedScopes || [];
    let resolvedExpiresAt = params.tokenExpiresAt || null;
    let subjectId = 'meta_catalog';
    const appId = process.env.META_APP_ID;
    const appSecret = process.env.META_APP_SECRET;

    // Validate live token when not a test credential
    if (
      !accessToken.startsWith('test_') &&
      !accessToken.startsWith('EAA_test') &&
      !accessToken.includes('simulated') &&
      appId &&
      appSecret
    ) {
      const graphVer = getWhatsAppGraphVersion();
      const dbg = await this.fetchGraphWithRetry(
        `https://graph.facebook.com/${graphVer}/debug_token?input_token=${encodeURIComponent(accessToken)}`,
        `${appId}|${appSecret}`,
        1
      );
      if (!dbg.ok || dbg.data?.data?.is_valid === false) {
        throw new Error(dbg.error || 'Meta access token failed validation');
      }
      if (Array.isArray(dbg.data?.data?.scopes)) {
        resolvedScopes = dbg.data.data.scopes;
      }
      if (!resolvedExpiresAt && Number(dbg.data?.data?.expires_at || 0) > 0) {
        resolvedExpiresAt = new Date(Number(dbg.data.data.expires_at) * 1000).toISOString();
      }
      if (dbg.data?.data?.user_id) {
        subjectId = String(dbg.data.data.user_id);
      }
    }

    const effectiveScopes = resolvedScopes.length > 0 ? resolvedScopes : ['catalog_management', 'business_management'];
    if (resolvedScopes.length > 0 && !resolvedScopes.includes('catalog_management')) {
      throw new Error('Authorized Meta token does not include catalog_management permission');
    }

    const tokenMask = maskSecretToken(accessToken) || '';
    let connectedAccountId: string | null = null;

    if (isSupabaseAdminConfigured && isValidUuid(organizationId)) {
      const encrypted = CredentialEncryption.encrypt({
        accessToken,
        access_token: accessToken,
      });
      const { data: accRow, error: accErr } = await supabaseAdmin
        .from('connected_accounts')
        .upsert(
          {
            organization_id: organizationId,
            user_id: isValidUuid(params.actorUserId) ? params.actorUserId : organizationId,
            provider: 'catalog',
            status: 'connected',
            account_identifier: subjectId,
            account_name: 'Meta Product Catalog',
            encrypted_credentials: encrypted,
            token_expires_at: resolvedExpiresAt,
            scopes: effectiveScopes,
            metadata: {
              token_masked: tokenMask,
              has_access_token: true,
              read_only_mode: true,
              connectedAt: new Date().toISOString(),
            },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'organization_id,provider' }
        )
        .select('id')
        .single();

      if (accErr) {
        throw new Error(`Failed to persist Meta catalog credentials: ${accErr.message}`);
      }
      connectedAccountId = accRow?.id || null;
    } else {
      connectedAccountId = `mem-cat-acc-${organizationId}`;
      this.registerInMemoryCredentials(organizationId, {
        accessToken,
        connectedAccountId,
        tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
        scopes: effectiveScopes,
      });
    }

    await recordMetaCredentialAudit({
      organizationId,
      actorUserId: params.actorUserId,
      provider: 'catalog',
      action: 'meta_credential_connected',
      accountIdentifier: subjectId,
      tokenMask,
      tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? 'internal_platform' : 'tenant_oauth',
      details: { scopes: effectiveScopes, readOnly: true },
    });

    const explicitCatalogIds = params.catalogId && /^\d+$/.test(params.catalogId.trim())
      ? [params.catalogId.trim()]
      : [];

    const catalogs = await this.discoverCatalogs({
      organizationId,
      actorUserId: params.actorUserId,
      overrideAccessToken: accessToken,
      connectedAccountId,
      explicitCatalogIds,
    });

    return {
      connectedAccountId,
      tokenMask,
      catalogs,
      scopes: effectiveScopes,
    };
  }

  /**
   * Discovers all authorized Meta Product Catalogs owned or shared with the customer's connected Meta account.
   */
  static async discoverCatalogs(params: {
    organizationId: string;
    actorUserId?: string;
    overrideAccessToken?: string;
    connectedAccountId?: string | null;
    explicitCatalogIds?: string[];
  }): Promise<MetaCatalogSummary[]> {
    const organizationId = String(params.organizationId || '').trim();
    if (!organizationId) throw new Error('Workspace organizationId is required');

    const creds = params.overrideAccessToken
      ? {
          accessToken: params.overrideAccessToken,
          connectedAccountId: params.connectedAccountId || null,
          tier: organizationId === INTERNAL_PLATFORM_ORG_ID ? ('internal_platform' as const) : ('tenant_oauth' as const),
          scopes: ['catalog_management'],
        }
      : await this.resolveWorkspaceCredentials(organizationId);

    if (!creds) {
      throw new Error('No connected Meta Product Catalog credential found for this workspace');
    }

    const graphVer = getWhatsAppGraphVersion();
    const discoveredMap = new Map<
      string,
      {
        externalCatalogId: string;
        name: string;
        businessId: string | null;
        businessName: string | null;
        vertical: string | null;
        productCountReported: number;
      }
    >();

    const bizRes = await this.fetchGraphWithRetry(
      `https://graph.facebook.com/${graphVer}/me/businesses?fields=id,name,owned_product_catalogs{id,name,vertical,product_count},client_product_catalogs{id,name,vertical,product_count}&limit=50`,
      creds.accessToken
    );

    if (bizRes.ok) {
      for (const biz of Array.isArray(bizRes.data?.data) ? bizRes.data.data : []) {
        const bizId = biz?.id ? String(biz.id) : null;
        const bizName = biz?.name ? String(biz.name) : null;
        const lists = [
          ...(Array.isArray(biz?.owned_product_catalogs?.data) ? biz.owned_product_catalogs.data : []),
          ...(Array.isArray(biz?.client_product_catalogs?.data) ? biz.client_product_catalogs.data : []),
        ];
        for (const cat of lists) {
          const extId = String(cat?.id || '').trim();
          if (!extId || discoveredMap.has(extId)) continue;
          discoveredMap.set(extId, {
            externalCatalogId: extId,
            name: String(cat?.name || `Catalog ${extId}`).trim(),
            businessId: bizId,
            businessName: bizName,
            vertical: cat?.vertical ? String(cat.vertical) : null,
            productCountReported: Number(cat?.product_count || 0),
          });
        }
      }
    }

    // Resolve explicit Catalog IDs (supports catalog_management-only tokens without business_management)
    for (const rawExtId of params.explicitCatalogIds || []) {
      const extId = String(rawExtId || '').trim();
      if (!/^\d+$/.test(extId) || discoveredMap.has(extId)) continue;
      const catRes = await this.fetchGraphWithRetry(
        `https://graph.facebook.com/${graphVer}/${encodeURIComponent(extId)}?fields=id,name,vertical,product_count`,
        creds.accessToken,
        1
      );
      if (catRes.ok && catRes.data?.id) {
        discoveredMap.set(extId, {
          externalCatalogId: extId,
          name: String(catRes.data.name || `Catalog ${extId}`),
          businessId: null,
          businessName: null,
          vertical: catRes.data.vertical ? String(catRes.data.vertical) : null,
          productCountReported: Number(catRes.data.product_count || 0),
        });
      }
    }

    // Fallback granular_scopes catalog IDs from debug_token if customer granted catalog-level SUAT
    const appId = process.env.META_APP_ID;
    const appSecret = process.env.META_APP_SECRET;
    if (discoveredMap.size === 0 && appId && appSecret) {
      const dbgRes = await this.fetchGraphWithRetry(
        `https://graph.facebook.com/${graphVer}/debug_token?input_token=${encodeURIComponent(creds.accessToken)}`,
        `${appId}|${appSecret}`,
        1
      );
      const gScopes = Array.isArray(dbgRes.data?.data?.granular_scopes) ? dbgRes.data.data.granular_scopes : [];
      const catScope = gScopes.find((s: any) => s?.scope === 'catalog_management' && Array.isArray(s?.target_ids));
      for (const tid of catScope?.target_ids || []) {
        const extId = String(tid || '').trim();
        if (!extId || discoveredMap.has(extId)) continue;
        const catRes = await this.fetchGraphWithRetry(
          `https://graph.facebook.com/${graphVer}/${encodeURIComponent(extId)}?fields=id,name,vertical,product_count`,
          creds.accessToken,
          1
        );
        if (catRes.ok && catRes.data?.id) {
          discoveredMap.set(extId, {
            externalCatalogId: extId,
            name: String(catRes.data.name || `Catalog ${extId}`),
            businessId: null,
            businessName: null,
            vertical: catRes.data.vertical ? String(catRes.data.vertical) : null,
            productCountReported: Number(catRes.data.product_count || 0),
          });
        }
      }
    }

    if (!bizRes.ok && discoveredMap.size === 0) {
      const existingCats = await this.listWorkspaceCatalogs(organizationId);
      if (existingCats.length > 0) {
        return existingCats;
      }
      throw new Error(bizRes.error || 'Failed to discover Meta businesses/catalogs');
    }

    const nowIso = new Date().toISOString();
    const results: MetaCatalogSummary[] = [];

    if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
      for (const item of discoveredMap.values()) {
        const existing = this.memCatalogs.get(`${organizationId}:${item.externalCatalogId}`);
        const summary: MetaCatalogSummary = {
          id: existing?.id || `mem-cat-${item.externalCatalogId}`,
          organizationId,
          externalCatalogId: item.externalCatalogId,
          name: item.name,
          businessId: item.businessId,
          businessName: item.businessName,
          vertical: item.vertical,
          productCountReported: item.productCountReported,
          isSelected: existing?.isSelected ?? false,
          syncEnabled: existing?.syncEnabled ?? true,
          syncStatus: existing?.syncStatus ?? 'idle',
          syncIntervalMinutes: existing?.syncIntervalMinutes ?? 360,
          lastSyncedAt: existing?.lastSyncedAt ?? null,
          lastWebhookAt: existing?.lastWebhookAt ?? null,
          nextSyncAt: existing?.nextSyncAt ?? null,
          lastSyncCount: existing?.lastSyncCount ?? 0,
          lastSyncError: existing?.lastSyncError ?? null,
          updatedAt: nowIso,
        };
        this.memCatalogs.set(`${organizationId}:${item.externalCatalogId}`, summary);
        results.push(summary);
      }
      return results;
    }

    for (const item of discoveredMap.values()) {
      const { data: upserted, error } = await supabaseAdmin
        .from('meta_catalogs')
        .upsert(
          {
            organization_id: organizationId,
            connected_account_id: creds.connectedAccountId,
            external_catalog_id: item.externalCatalogId,
            name: item.name,
            business_id: item.businessId,
            business_name: item.businessName,
            vertical: item.vertical,
            product_count_reported: item.productCountReported,
            created_by: params.actorUserId && isValidUuid(params.actorUserId) ? params.actorUserId : null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_id,external_catalog_id' }
        )
        .select('*')
        .single();

      if (!error && upserted) {
        results.push(this.mapCatalogRow(upserted));
      }
    }

    return results.length > 0 ? results : await this.listWorkspaceCatalogs(organizationId);
  }

  static mapCatalogRow(row: any): MetaCatalogSummary {
    return {
      id: String(row.id),
      organizationId: String(row.organization_id),
      externalCatalogId: String(row.external_catalog_id),
      name: String(row.name || `Catalog ${row.external_catalog_id}`),
      businessId: row.business_id || null,
      businessName: row.business_name || null,
      vertical: row.vertical || null,
      productCountReported: Number(row.product_count_reported || 0),
      isSelected: Boolean(row.is_selected),
      syncEnabled: Boolean(row.sync_enabled),
      syncStatus: row.sync_status || 'idle',
      syncIntervalMinutes: Number(row.sync_interval_minutes || 360),
      lastSyncedAt: row.last_synced_at || null,
      lastWebhookAt: row.last_webhook_at || null,
      nextSyncAt: row.next_sync_at || null,
      lastSyncCount: Number(row.last_sync_count || 0),
      lastSyncError: row.last_sync_error || null,
      updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
    };
  }

  static mapProductRow(row: any): MetaCatalogProductRecord {
    return {
      id: String(row.id),
      organizationId: String(row.organization_id),
      catalogId: String(row.catalog_id),
      externalProductId: String(row.external_product_id),
      retailerId: row.retailer_id || null,
      itemGroupId: row.item_group_id || null,
      title: String(row.title),
      description: row.description || null,
      brand: row.brand || null,
      category: row.category || null,
      availability: String(row.availability || 'in stock'),
      condition: row.condition || null,
      priceAmount: row.price_amount !== null && row.price_amount !== undefined ? Number(row.price_amount) : null,
      salePriceAmount:
        row.sale_price_amount !== null && row.sale_price_amount !== undefined ? Number(row.sale_price_amount) : null,
      currency: row.currency || null,
      formattedPrice: row.formatted_price || null,
      productUrl: row.product_url || null,
      imageUrl: row.image_url || null,
      variants: Array.isArray(row.variants) ? row.variants : [],
      isActive: row.is_active !== false,
      lastSyncedAt: row.last_synced_at || row.updated_at || new Date().toISOString(),
    };
  }

  static async listWorkspaceCatalogs(organizationId: string): Promise<MetaCatalogSummary[]> {
    if (!organizationId) return [];
    if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
      return Array.from(this.memCatalogs.values()).filter((c) => c.organizationId === organizationId);
    }

    const { data, error } = await supabaseAdmin
      .from('meta_catalogs')
      .select('*')
      .eq('organization_id', organizationId)
      .order('is_selected', { ascending: false })
      .order('name', { ascending: true });

    if (error || !Array.isArray(data)) return [];
    return data.map((row) => this.mapCatalogRow(row));
  }

  static async getWorkspaceStatus(organizationId: string): Promise<{
    connected: boolean;
    tokenMask: string | null;
    tokenExpiresAt: string | null;
    scopes: string[];
    catalogs: MetaCatalogSummary[];
    activeProductCount: number;
    recentProducts: MetaCatalogProductRecord[];
  }> {
    const catalogs = await this.listWorkspaceCatalogs(organizationId);
    let connected = false;
    let tokenMask: string | null = null;
    let tokenExpiresAt: string | null = null;
    let scopes: string[] = [];
    let activeProductCount = 0;
    let recentProducts: MetaCatalogProductRecord[] = [];

    if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
      const memCred = this.memCredentials.get(organizationId);
      connected = Boolean(memCred);
      tokenMask = memCred ? maskSecretToken(memCred.accessToken) : null;
      scopes = memCred?.scopes || [];
      const selectedIds = new Set(catalogs.filter((c) => c.isSelected).map((c) => c.id));
      const allActive = Array.from(this.memProducts.values()).filter(
        (p) => p.organizationId === organizationId && p.isActive && (selectedIds.size === 0 || selectedIds.has(p.catalogId))
      );
      activeProductCount = allActive.length;
      recentProducts = allActive.slice(0, 12);
      return { connected, tokenMask, tokenExpiresAt, scopes, catalogs, activeProductCount, recentProducts };
    }

    const { data: acc } = await supabaseAdmin
      .from('connected_accounts')
      .select('status, metadata, token_expires_at, scopes')
      .eq('organization_id', organizationId)
      .eq('provider', 'catalog')
      .eq('status', 'connected')
      .maybeSingle();

    if (acc) {
      connected = true;
      tokenMask = (acc.metadata?.token_masked as string | undefined) || null;
      tokenExpiresAt = acc.token_expires_at || null;
      scopes = Array.isArray(acc.scopes) ? acc.scopes : [];
    }

    const selectedCatalogIds = catalogs.filter((c) => c.isSelected).map((c) => c.id);
    if (selectedCatalogIds.length > 0) {
      const { count } = await supabaseAdmin
        .from('meta_catalog_products')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .in('catalog_id', selectedCatalogIds)
        .eq('is_active', true);

      activeProductCount = count || 0;

      const { data: prodRows } = await supabaseAdmin
        .from('meta_catalog_products')
        .select('*')
        .eq('organization_id', organizationId)
        .in('catalog_id', selectedCatalogIds)
        .eq('is_active', true)
        .order('updated_at', { ascending: false })
        .limit(12);

      recentProducts = (prodRows || []).map((r) => this.mapProductRow(r));
    }

    return {
      connected,
      tokenMask,
      tokenExpiresAt,
      scopes,
      catalogs,
      activeProductCount,
      recentProducts,
    };
  }

  /**
   * Selects/deselects a catalog for AI Workforce synchronization within the authenticated workspace.
   */
  static async selectCatalog(params: {
    organizationId: string;
    actorUserId: string;
    catalogId: string;
    isSelected: boolean;
    syncEnabled?: boolean;
    syncIntervalMinutes?: number;
  }): Promise<MetaCatalogSummary> {
    const nowIso = new Date().toISOString();
    const interval = Math.max(15, Math.min(10080, Number(params.syncIntervalMinutes || 360)));
    const nextSync = params.isSelected && (params.syncEnabled ?? true)
      ? new Date(Date.now() + interval * 60000).toISOString()
      : null;

    if (!isSupabaseAdminConfigured || !isValidUuid(params.organizationId)) {
      const found = Array.from(this.memCatalogs.values()).find(
        (c) => c.organizationId === params.organizationId && (c.id === params.catalogId || c.externalCatalogId === params.catalogId)
      );
      if (!found) throw new Error('Catalog not found in workspace');
      const updated: MetaCatalogSummary = {
        ...found,
        isSelected: params.isSelected,
        syncEnabled: params.syncEnabled ?? found.syncEnabled,
        syncIntervalMinutes: interval,
        nextSyncAt: nextSync,
        updatedAt: nowIso,
      };
      this.memCatalogs.set(`${found.organizationId}:${found.externalCatalogId}`, updated);
      return updated;
    }

    const matchCol = isValidUuid(params.catalogId) ? 'id' : 'external_catalog_id';
    const { data, error } = await supabaseAdmin
      .from('meta_catalogs')
      .update({
        is_selected: params.isSelected,
        sync_enabled: params.syncEnabled ?? true,
        sync_interval_minutes: interval,
        next_sync_at: nextSync,
        updated_at: nowIso,
      })
      .eq('organization_id', params.organizationId)
      .eq(matchCol, params.catalogId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error('Meta catalog was not found in the selected workspace');
    }

    return this.mapCatalogRow(data);
  }

  /**
   * Synchronizes products from a workspace catalog into `meta_catalog_products`.
   * Handles pagination, duplicate elimination, rate limits/retries, and removed-product deactivation.
   */
  static async syncCatalogProducts(params: {
    organizationId: string;
    actorUserId: string;
    catalogId?: string;
    reason?: 'initial' | 'manual' | 'webhook' | 'scheduled';
    bypassEntitlementCheck?: boolean;
  }): Promise<{
    syncedCatalogs: number;
    importedProducts: number;
    deactivatedProducts: number;
    errors: string[];
  }> {
    const organizationId = String(params.organizationId || '').trim();
    if (!organizationId) throw new Error('Workspace organizationId is required');

    if (!params.bypassEntitlementCheck) {
      const ent = await UsageService.checkEntitlement(
        params.actorUserId || organizationId,
        'knowledge_ingestion_mb',
        1,
        organizationId
      );
      if (!ent.allowed) {
        throw new Error(ent.reason || 'Knowledge & Catalog sync quota reached for current plan.');
      }
    }

    const creds = await this.resolveWorkspaceCredentials(organizationId);
    if (!creds) {
      throw new Error('Meta Product Catalog integration is not connected for this workspace');
    }

    const allCatalogs = await this.listWorkspaceCatalogs(organizationId);
    const targetCatalogs = params.catalogId
      ? allCatalogs.filter((c) => c.id === params.catalogId || c.externalCatalogId === params.catalogId)
      : allCatalogs.filter((c) => c.isSelected);

    if (targetCatalogs.length === 0) {
      throw new Error('No selected Meta Product Catalog found to synchronize');
    }

    const graphVer = getWhatsAppGraphVersion();
    let syncedCatalogs = 0;
    let importedProducts = 0;
    let deactivatedProducts = 0;
    const errors: string[] = [];

    for (const catalog of targetCatalogs) {
      const syncToken = `sync_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const nowIso = new Date().toISOString();

      await this.updateCatalogSyncState(organizationId, catalog.id, {
        sync_status: 'syncing',
        last_sync_error: null,
        updated_at: nowIso,
      });

      const fields = [
        'id',
        'retailer_id',
        'item_group_id',
        'name',
        'description',
        'brand',
        'category',
        'product_type',
        'availability',
        'condition',
        'price',
        'sale_price',
        'currency',
        'url',
        'image_url',
        'color',
        'size',
        'material',
        'pattern',
        'gender',
        'age_group',
      ].join(',');

      let nextUrl: string | null =
        `https://graph.facebook.com/${graphVer}/${encodeURIComponent(catalog.externalCatalogId)}/products?fields=${encodeURIComponent(fields)}&limit=${PAGE_LIMIT}`;

      const seenProducts = new Map<string, Omit<MetaCatalogProductRecord, 'id'>>();
      let pageCount = 0;
      let aborted = false;
      let abortReason = '';

      while (nextUrl && pageCount < MAX_SYNC_PAGES) {
        pageCount++;
        const res = await this.fetchGraphWithRetry(nextUrl, creds.accessToken, 3);
        if (!res.ok) {
          aborted = true;
          abortReason = res.error || `Failed on page ${pageCount}`;
          if (res.isAuthExpired && isSupabaseAdminConfigured && creds.connectedAccountId) {
            await supabaseAdmin
              .from('connected_accounts')
              .update({ status: 'expired', updated_at: new Date().toISOString() })
              .eq('id', creds.connectedAccountId)
              .eq('organization_id', organizationId);
          }
          break;
        }

        const rows = Array.isArray(res.data?.data) ? res.data.data : [];
        for (const raw of rows) {
          const norm = normalizeCatalogProduct(raw, organizationId, catalog.id, syncToken, nowIso);
          if (norm) {
            seenProducts.set(norm.externalProductId, norm);
          }
        }

        const candidateNext = typeof res.data?.paging?.next === 'string' ? res.data.paging.next : null;
        if (candidateNext && seenProducts.size < MAX_SYNC_PAGES * PAGE_LIMIT) {
          // Always verify paging URL stays strictly on official Meta Graph host
          try {
            const parsedNext = new URL(candidateNext);
            nextUrl = parsedNext.hostname === 'graph.facebook.com' ? parsedNext.toString() : null;
          } catch {
            nextUrl = null;
          }
        } else {
          nextUrl = null;
        }
      }

      if (aborted) {
        errors.push(`${catalog.name}: ${abortReason}`);
        await this.updateCatalogSyncState(organizationId, catalog.id, {
          sync_status: 'error',
          last_sync_error: abortReason.slice(0, 500),
          next_sync_at: new Date(Date.now() + 60 * 60000).toISOString(),
          updated_at: new Date().toISOString(),
        });
        continue;
      }

      const completedFullScan = nextUrl === null;
      const items = Array.from(seenProducts.values());

      if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
        for (const item of items) {
          this.memProducts.set(`${organizationId}:${catalog.id}:${item.externalProductId}`, {
            ...item,
            id: `mem-prod-${item.externalProductId}`,
          });
        }
        if (completedFullScan) {
          for (const [key, existing] of this.memProducts.entries()) {
            if (
              existing.organizationId === organizationId &&
              existing.catalogId === catalog.id &&
              existing.isActive &&
              !seenProducts.has(existing.externalProductId)
            ) {
              this.memProducts.set(key, { ...existing, isActive: false });
              deactivatedProducts++;
            }
          }
        }
      } else {
        // Chunked batch upsert for clean DB round-trips
        for (let i = 0; i < items.length; i += 100) {
          const chunk = items.slice(i, i + 100).map((item) => ({
            organization_id: item.organizationId,
            catalog_id: item.catalogId,
            external_product_id: item.externalProductId,
            retailer_id: item.retailerId,
            item_group_id: item.itemGroupId,
            title: item.title,
            description: item.description,
            brand: item.brand,
            category: item.category,
            availability: item.availability,
            condition: item.condition,
            price_amount: item.priceAmount,
            sale_price_amount: item.salePriceAmount,
            currency: item.currency,
            formatted_price: item.formattedPrice,
            product_url: item.productUrl,
            image_url: item.imageUrl,
            variants: item.variants,
            is_active: true,
            last_seen_sync_token: syncToken,
            last_synced_at: nowIso,
            updated_at: nowIso,
          }));

          const { error: upErr } = await supabaseAdmin
            .from('meta_catalog_products')
            .upsert(chunk, { onConflict: 'organization_id,catalog_id,external_product_id' });

          if (upErr) {
            throw new Error(`Failed saving catalog products: ${upErr.message}`);
          }
        }

        // Only deactivate removed items after a complete uninterrupted scan
        if (completedFullScan) {
          const { data: deactivatedRows } = await supabaseAdmin
            .from('meta_catalog_products')
            .update({ is_active: false, updated_at: nowIso })
            .eq('organization_id', organizationId)
            .eq('catalog_id', catalog.id)
            .eq('is_active', true)
            .neq('last_seen_sync_token', syncToken)
            .select('id');
          deactivatedProducts += Array.isArray(deactivatedRows) ? deactivatedRows.length : 0;
        }
      }

      const nextIntervalMs = Math.max(15, catalog.syncIntervalMinutes || 360) * 60000;
      await this.updateCatalogSyncState(organizationId, catalog.id, {
        sync_status: 'synced',
        last_synced_at: nowIso,
        next_sync_at: new Date(Date.now() + nextIntervalMs).toISOString(),
        last_sync_count: items.length,
        last_sync_error: null,
        updated_at: nowIso,
      });

      importedProducts += items.length;
      syncedCatalogs++;
    }

    if (syncedCatalogs > 0 && !params.bypassEntitlementCheck) {
      await UsageService.recordUsage({
        userId: params.actorUserId || organizationId,
        organizationId,
        metricType: 'knowledge_ingestion_mb',
        quantity: 1,
        metadata: {
          source: 'meta_catalog_sync',
          reason: params.reason || 'manual',
          syncedCatalogs,
          importedProducts,
        },
      });
    }

    return {
      syncedCatalogs,
      importedProducts,
      deactivatedProducts,
      errors,
    };
  }

  private static async updateCatalogSyncState(
    organizationId: string,
    catalogId: string,
    patch: Record<string, any>
  ): Promise<void> {
    if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
      for (const [k, v] of this.memCatalogs.entries()) {
        if (v.organizationId === organizationId && v.id === catalogId) {
          this.memCatalogs.set(k, {
            ...v,
            ...(patch.sync_status ? { syncStatus: patch.sync_status } : {}),
            ...(patch.last_synced_at !== undefined ? { lastSyncedAt: patch.last_synced_at } : {}),
            ...(patch.last_webhook_at !== undefined ? { lastWebhookAt: patch.last_webhook_at } : {}),
            ...(patch.next_sync_at !== undefined ? { nextSyncAt: patch.next_sync_at } : {}),
            ...(patch.last_sync_count !== undefined ? { lastSyncCount: patch.last_sync_count } : {}),
            ...(patch.last_sync_error !== undefined ? { lastSyncError: patch.last_sync_error } : {}),
            ...(patch.updated_at ? { updatedAt: patch.updated_at } : {}),
          });
        }
      }
      return;
    }

    await supabaseAdmin
      .from('meta_catalogs')
      .update(patch)
      .eq('organization_id', organizationId)
      .eq('id', catalogId);
  }

  /**
   * Processes Meta Commerce Catalog webhooks (`items_batch`, `product_feed`).
   * Strictly resolves catalog ownership before triggering bounded tenant reconciliation.
   */
  static async processWebhookPayload(payload: any): Promise<{
    ok: boolean;
    processed: number;
    ignored: number;
    details: Array<{ catalogId: string; status: string }>;
  }> {
    if (!payload || !Array.isArray(payload.entry)) {
      return { ok: true, processed: 0, ignored: 1, details: [] };
    }

    const supportedFields = new Set(['items_batch', 'product_feed']);
    const details: Array<{ catalogId: string; status: string }> = [];
    let processed = 0;
    let ignored = 0;

    for (const entry of payload.entry) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      const targetExternalCatalogIds = new Set<string>();

      for (const change of changes) {
        const field = String(change?.field || '').trim();
        if (!supportedFields.has(field)) {
          ignored++;
          continue;
        }
        const candidateCatId = String(change?.value?.catalog_id || entry?.id || '').trim();
        if (candidateCatId) targetExternalCatalogIds.add(candidateCatId);
      }

      if (targetExternalCatalogIds.size === 0) continue;

      for (const externalCatalogId of targetExternalCatalogIds) {
        const owners = await this.findCatalogOwners(externalCatalogId);
        if (owners.length === 0) {
          ignored++;
          details.push({ catalogId: externalCatalogId, status: 'ignored_unowned_catalog' });
          continue;
        }

        for (const owner of owners) {
          await this.updateCatalogSyncState(owner.organizationId, owner.id, {
            last_webhook_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });

          try {
            await this.syncCatalogProducts({
              organizationId: owner.organizationId,
              actorUserId: owner.organizationId,
              catalogId: owner.id,
              reason: 'webhook',
              bypassEntitlementCheck: true,
            });
            processed++;
            details.push({ catalogId: externalCatalogId, status: 'reconciled' });
          } catch (err: any) {
            details.push({ catalogId: externalCatalogId, status: `error:${err?.message || 'sync_failed'}` });
          }
        }
      }
    }

    return { ok: true, processed, ignored, details };
  }

  private static async findCatalogOwners(externalCatalogId: string): Promise<MetaCatalogSummary[]> {
    if (!isSupabaseAdminConfigured) {
      return Array.from(this.memCatalogs.values()).filter(
        (c) => c.externalCatalogId === externalCatalogId && c.isSelected && c.syncEnabled
      );
    }

    const { data } = await supabaseAdmin
      .from('meta_catalogs')
      .select('*')
      .eq('external_catalog_id', externalCatalogId)
      .eq('is_selected', true)
      .eq('sync_enabled', true);

    return (data || []).map((r) => this.mapCatalogRow(r));
  }

  /**
   * Periodic synchronization invoked by Vercel Cron (`/api/cron/process-jobs`).
   */
  static async syncDueCatalogs(limit = 5, deadlineMs?: number): Promise<{ checked: number; synced: number; failed: number }> {
    const nowIso = new Date().toISOString();

    if (!isSupabaseAdminConfigured) {
      const due = Array.from(this.memCatalogs.values())
        .filter((c) => c.isSelected && c.syncEnabled && (!c.nextSyncAt || c.nextSyncAt <= nowIso))
        .slice(0, limit);
      let synced = 0;
      let failed = 0;
      for (const cat of due) {
        if (deadlineMs !== undefined && Date.now() >= deadlineMs) break;
        try {
          await this.syncCatalogProducts({
            organizationId: cat.organizationId,
            actorUserId: cat.organizationId,
            catalogId: cat.id,
            reason: 'scheduled',
            bypassEntitlementCheck: true,
          });
          synced++;
        } catch {
          failed++;
        }
      }
      return { checked: synced + failed, synced, failed };
    }

    const { data: dueRows, error: dueError } = await supabaseAdmin
      .from('meta_catalogs')
      .select('*')
      .eq('is_selected', true)
      .eq('sync_enabled', true)
      .or(`next_sync_at.is.null,next_sync_at.lte.${nowIso}`)
      .order('last_synced_at', { ascending: true, nullsFirst: true })
      .limit(limit);
    if (dueError) throw new Error('Could not load scheduled catalog synchronizations');

    let synced = 0;
    let failed = 0;
    for (const row of dueRows || []) {
      if (deadlineMs !== undefined && Date.now() >= deadlineMs) break;
      try {
        await this.syncCatalogProducts({
          organizationId: String(row.organization_id),
          actorUserId: String(row.organization_id),
          catalogId: String(row.id),
          reason: 'scheduled',
          bypassEntitlementCheck: true,
        });
        synced++;
      } catch {
        failed++;
      }
    }

    return { checked: synced + failed, synced, failed };
  }

  /**
   * Tenant-scoped AI Workforce product search across active products in selected Meta catalogs.
   */
  static async searchProducts(params: {
    organizationId: string;
    query?: string;
    category?: string;
    inStockOnly?: boolean;
    maxPrice?: number;
    limit?: number;
  }): Promise<{
    hasSelectedCatalog: boolean;
    staleWarning: boolean;
    lastSyncedAt: string | null;
    products: MetaCatalogProductRecord[];
  }> {
    const organizationId = String(params.organizationId || '').trim();
    const limit = Math.max(1, Math.min(20, Number(params.limit || 8)));
    if (!organizationId) {
      return { hasSelectedCatalog: false, staleWarning: false, lastSyncedAt: null, products: [] };
    }

    const catalogs = (await this.listWorkspaceCatalogs(organizationId)).filter((c) => c.isSelected);
    if (catalogs.length === 0) {
      return { hasSelectedCatalog: false, staleWarning: false, lastSyncedAt: null, products: [] };
    }

    const latestSyncMs = catalogs
      .map((c) => (c.lastSyncedAt ? Date.parse(c.lastSyncedAt) : 0))
      .reduce((max, cur) => Math.max(max, cur), 0);
    const lastSyncedAt = latestSyncMs > 0 ? new Date(latestSyncMs).toISOString() : null;
    const staleWarning =
      latestSyncMs === 0 || Date.now() - latestSyncMs > STALE_CATALOG_THRESHOLD_HOURS * 3600 * 1000;

    const selectedCatalogIds = new Set(catalogs.map((c) => c.id));
    let allProducts: MetaCatalogProductRecord[];

    if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
      allProducts = Array.from(this.memProducts.values()).filter(
        (p) => p.organizationId === organizationId && selectedCatalogIds.has(p.catalogId) && p.isActive
      );
    } else {
      const { data: rows } = await supabaseAdmin
        .from('meta_catalog_products')
        .select('*')
        .eq('organization_id', organizationId)
        .in('catalog_id', Array.from(selectedCatalogIds))
        .eq('is_active', true)
        .order('updated_at', { ascending: false })
        .limit(250);

      allProducts = (rows || []).map((r) => this.mapProductRow(r));
    }

    const terms = String(params.query || '')
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/[^\p{L}\p{N}_-]/gu, ''))
      .filter((t) => t.length >= 2);
    const categoryFilter = (params.category || '').trim().toLowerCase();

    const scored = allProducts
      .filter((p) => {
        if (params.inStockOnly) {
          const av = p.availability.toLowerCase();
          if (av === 'out of stock' || av === 'discontinued') return false;
        }
        if (typeof params.maxPrice === 'number' && Number.isFinite(params.maxPrice)) {
          const effective = p.salePriceAmount ?? p.priceAmount;
          if (effective === null || effective > params.maxPrice) return false;
        }
        if (categoryFilter && !(p.category || '').toLowerCase().includes(categoryFilter)) {
          return false;
        }
        return true;
      })
      .map((p) => {
        if (terms.length === 0) return { product: p, score: 1 };
        const variantStr = p.variants.map((v) => `${v.attribute} ${v.value}`).join(' ');
        const haystackTitle = p.title.toLowerCase();
        const haystackFull = `${p.title} ${p.brand || ''} ${p.category || ''} ${p.description || ''} ${variantStr} ${p.retailerId || ''}`.toLowerCase();
        let score = 0;
        for (const term of terms) {
          if (haystackTitle.includes(term)) score += 3;
          else if (haystackFull.includes(term)) score += 1;
        }
        return { product: p, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => entry.product);

    return {
      hasSelectedCatalog: true,
      staleWarning,
      lastSyncedAt,
      products: scored,
    };
  }

  /**
   * Side-by-side verified product comparison for 2-4 products within the tenant catalog.
   */
  static async compareProducts(params: {
    organizationId: string;
    identifiers: string[];
  }): Promise<{
    hasSelectedCatalog: boolean;
    staleWarning: boolean;
    lastSyncedAt: string | null;
    matchedProducts: MetaCatalogProductRecord[];
    unmatchedQueries: string[];
  }> {
    const cleanIds = params.identifiers.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 4);
    const base = await this.searchProducts({ organizationId: params.organizationId, limit: 250 });
    if (!base.hasSelectedCatalog) {
      return {
        hasSelectedCatalog: false,
        staleWarning: false,
        lastSyncedAt: null,
        matchedProducts: [],
        unmatchedQueries: cleanIds,
      };
    }

    const matched: MetaCatalogProductRecord[] = [];
    const seenExternal = new Set<string>();
    const unmatched: string[] = [];

    for (const q of cleanIds) {
      const qLower = q.toLowerCase();
      let hit = base.products.find(
        (p) =>
          p.externalProductId.toLowerCase() === qLower ||
          (p.retailerId || '').toLowerCase() === qLower ||
          p.id.toLowerCase() === qLower ||
          p.title.toLowerCase() === qLower
      );
      if (!hit) {
        const sub = await this.searchProducts({ organizationId: params.organizationId, query: q, limit: 1 });
        hit = sub.products[0];
      }
      if (hit && !seenExternal.has(hit.externalProductId)) {
        seenExternal.add(hit.externalProductId);
        matched.push(hit);
      } else if (!hit) {
        unmatched.push(q);
      }
    }

    return {
      hasSelectedCatalog: true,
      staleWarning: base.staleWarning,
      lastSyncedAt: base.lastSyncedAt,
      matchedProducts: matched,
      unmatchedQueries: unmatched,
    };
  }
}
