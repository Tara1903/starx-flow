import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { CredentialEncryption } from '@/lib/security/encryption';
import { CalendarSyncService } from '@/lib/integrations/calendar/calendarSyncService';
import type { CalendarProvider } from '@/lib/integrations/calendar/types';

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  const body = await req.json().catch(() => ({}));
  const provider = body.provider as CalendarProvider | undefined;

  if (provider !== 'google_calendar' && provider !== 'microsoft_calendar') {
    return NextResponse.json({ error: 'Valid calendar provider is required' }, { status: 400 });
  }

  CalendarSyncService.clearConnectionCache(organizationId, provider);

  if (isSupabaseAdminConfigured) {
    try {
      const { data: existing } = await supabaseAdmin
        .from('connected_accounts')
        .select('encrypted_credentials')
        .eq('organization_id', organizationId)
        .eq('provider', provider)
        .maybeSingle();

      if (provider === 'google_calendar' && existing?.encrypted_credentials) {
        const creds = CredentialEncryption.tryDecrypt<{ accessToken?: string; refreshToken?: string }>(
          existing.encrypted_credentials,
        );
        const tokenToRevoke = creds?.refreshToken || creds?.accessToken;
        if (tokenToRevoke && !tokenToRevoke.includes('simulated')) {
          await fetch('https://oauth2.googleapis.com/revoke', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ token: tokenToRevoke }),
            signal: AbortSignal.timeout(4000),
          }).catch(() => {});
        }
      }

      await supabaseAdmin
        .from('external_calendars')
        .delete()
        .eq('organization_id', organizationId)
        .eq('provider', provider);

      await supabaseAdmin
        .from('connected_accounts')
        .delete()
        .eq('organization_id', organizationId)
        .eq('provider', provider);
    } catch {
      // Continue
    }
  }

  return NextResponse.json({
    success: true,
    message: `${provider} disconnected and credentials purged.`,
  });
}
