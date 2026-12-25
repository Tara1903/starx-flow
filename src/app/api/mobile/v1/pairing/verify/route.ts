import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Verifies an exchanged TV / Watch pairing token (`Authorization: Bearer stx_pair_...`).
 * Enforces revocation, device-session revocation, approver membership, and 30-day rolling TTL (M5).
 * Returns aggregate-only non-PII read-only summary metadata for paired TV displays.
 */
export async function GET(req: NextRequest) {
  try {
    if (!isSupabaseAdminConfigured) {
      return NextResponse.json({ error: 'Pairing verification unavailable.' }, { status: 503 });
    }

    const authHeader = req.headers.get('authorization') || '';
    const match = authHeader.match(/^Bearer\s+(stx_pair_[A-Za-z0-9_-]{32,128})$/);
    if (!match) {
      return NextResponse.json({ error: 'Valid pairing token required.' }, { status: 401 });
    }

    const { data, error } = await supabaseAdmin.rpc('verify_native_pairing_token', {
      p_token_hash: sha256Hex(match[1]),
    });

    if (error || !data || typeof data !== 'object') {
      return NextResponse.json({ error: 'Pairing verification failed.' }, { status: 503 });
    }

    if (!data.ok) {
      return NextResponse.json(
        { success: false, reason: data.reason },
        { status: data.reason === 'revoked' || data.reason === 'device_revoked' || data.reason === 'membership_revoked' ? 403 : 401 }
      );
    }

    const { data: metrics, error: metricsErr } = await supabaseAdmin.rpc('get_workspace_analytics_summary', {
      p_org_id: data.organizationId,
      p_user_id: null,
    });
    if (metricsErr) {
      return NextResponse.json({ error: 'Workspace telemetry temporarily unavailable.' }, { status: 503 });
    }

    // Privacy-safe aggregate-only payload (zero customer PII on 10-ft TVs!)
    return NextResponse.json({
      success: true,
      pairingId: data.pairingId,
      organizationId: data.organizationId,
      deviceId: data.deviceId,
      platform: data.platform,
      pairingScope: data.pairingScope,
      displayMetrics: {
        activeWorkflows: Number(metrics?.operations?.workflowsActive ?? 0),
        openTasks: Number(metrics?.operations?.openTasks ?? 0),
        upcomingBookings: Number(metrics?.revenueAndCrm?.upcomingBookings ?? 0),
        totalLeads: Number(metrics?.revenueAndCrm?.totalLeads ?? 0),
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Pairing verification error.') },
      { status: 500 }
    );
  }
}
