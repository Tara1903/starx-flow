import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { parseAndVerifyMetaSignedRequest } from '@/lib/meta/signedRequest';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

const inMemoryDeletionRecords = new Map<
  string,
  { confirmationCode: string; status: 'completed'; requestedAt: string; recordsRemoved: number }
>();

function getAppBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    'https://starx-flow.runs-on.dev'
  ).replace(/\/+$/, '');
}

/**
 * POST /api/meta/data-deletion
 * Official Meta Platform Data Deletion Callback endpoint.
 * Validates `signed_request` using META_APP_SECRET (HMAC-SHA256), removes matching
 * Meta user identities / channel linkages without leaking secret material, and returns
 * the Meta-mandated `{ url, confirmation_code }` JSON response.
 */
export async function POST(req: NextRequest) {
  try {
    const appSecret = process.env.META_APP_SECRET || process.env.WHATSAPP_APP_SECRET || '';
    if (!appSecret || appSecret.includes('your-') || appSecret.includes('placeholder')) {
      return apiErrorResponse(503, 'META_SECRET_MISSING', 'Meta App Secret is not configured.');
    }

    const contentType = (req.headers.get('content-type') || '').toLowerCase();
    let signedRequest = '';

    if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
      const formData = await req.formData().catch(() => null);
      signedRequest = String(formData?.get('signed_request') || '');
    } else if (contentType.includes('application/json')) {
      const body = await req.json().catch(() => null);
      signedRequest = typeof body?.signed_request === 'string' ? body.signed_request : '';
    } else {
      const rawText = await req.text().catch(() => '');
      const params = new URLSearchParams(rawText);
      signedRequest = params.get('signed_request') || '';
    }

    const verified = parseAndVerifyMetaSignedRequest(signedRequest, appSecret);
    if (!verified.valid) {
      return apiErrorResponse(403, 'INVALID_SIGNED_REQUEST', verified.reason);
    }

    const metaUserId = String(verified.payload.user_id || '').trim();
    const confirmationCode = `sf_del_${crypto.randomBytes(12).toString('hex')}`;
    const nowIso = new Date().toISOString();
    let recordsRemoved = 0;

    if (isSupabaseAdminConfigured && metaUserId) {
      // Remove any matching external Meta channel identities (Instagram/Messenger/WhatsApp ASIDs)
      const { data: deletedIdentities } = await supabaseAdmin
        .from('channel_identities')
        .delete()
        .eq('external_user_id', metaUserId)
        .in('channel', ['instagram', 'messenger', 'whatsapp'])
        .select('id');
      recordsRemoved += deletedIdentities?.length || 0;

      // Clear any connected_accounts linked specifically to that external Meta business/user ID if present
      const { data: matchingAccounts } = await supabaseAdmin
        .from('connected_accounts')
        .select('id, organization_id')
        .in('provider', ['whatsapp', 'instagram'])
        .eq('account_identifier', metaUserId);

      if (matchingAccounts && matchingAccounts.length > 0) {
        const ids = matchingAccounts.map((r: any) => r.id);
        await supabaseAdmin
          .from('connected_accounts')
          .update({
            status: 'disconnected',
            encrypted_credentials: '',
            updated_at: nowIso,
          })
          .in('id', ids);
        recordsRemoved += ids.length;
      }

      // Record durable auditable deletion receipt using Meta's idempotent webhook log table
      const metaUserHash = crypto.createHash('sha256').update(metaUserId).digest('hex').slice(0, 16);
      await supabaseAdmin.from('provider_webhook_events').insert({
        provider: 'meta_data_deletion',
        event_id: confirmationCode,
        event_type: 'user_data_deletion',
        payload_hash: metaUserHash,
        payload: {
          confirmation_code: confirmationCode,
          status: 'completed',
          records_removed: recordsRemoved,
          requested_at: nowIso,
        },
        created_at: nowIso,
      }).then(() => {}, () => {});
    }

    inMemoryDeletionRecords.set(confirmationCode, {
      confirmationCode,
      status: 'completed',
      requestedAt: nowIso,
      recordsRemoved,
    });

    const statusUrl = `${getAppBaseUrl()}/api/meta/data-deletion?code=${encodeURIComponent(confirmationCode)}`;
    return NextResponse.json(
      {
        url: statusUrl,
        confirmation_code: confirmationCode,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to process Meta data deletion request');
  }
}

/**
 * GET /api/meta/data-deletion?code=<confirmation_code>
 * Non-PII deletion confirmation status URL required by Meta App Review.
 */
export async function GET(req: NextRequest) {
  try {
    const code = (new URL(req.url).searchParams.get('code') || '').trim();
    if (!code || !/^sf_del_[a-f0-9]{16,48}$/i.test(code)) {
      return apiErrorResponse(400, 'INVALID_CONFIRMATION_CODE', 'A valid deletion confirmation code is required.');
    }

    const mem = inMemoryDeletionRecords.get(code);
    if (mem) {
      return NextResponse.json({
        success: true,
        confirmation_code: mem.confirmationCode,
        status: mem.status,
        requested_at: mem.requestedAt,
        records_removed: mem.recordsRemoved,
      });
    }

    if (isSupabaseAdminConfigured) {
      const { data: row } = await supabaseAdmin
        .from('provider_webhook_events')
        .select('event_id, payload, created_at')
        .eq('provider', 'meta_data_deletion')
        .eq('event_id', code)
        .maybeSingle();

      if (row) {
        return NextResponse.json({
          success: true,
          confirmation_code: row.event_id,
          status: (row.payload as any)?.status || 'completed',
          requested_at: row.created_at,
          records_removed: Number((row.payload as any)?.records_removed || 0),
        });
      }
    }

    return NextResponse.json(
      {
        success: false,
        confirmation_code: code,
        status: 'not_found',
      },
      { status: 404 }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to query Meta data deletion status');
  }
}
