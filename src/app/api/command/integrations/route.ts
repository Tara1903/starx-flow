import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { IntegrationHealthService } from '@/lib/integrations/healthService';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'integrations.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [infraHealth, webhooksRes] = await Promise.all([
    IntegrationHealthService.getPlatformInfrastructureHealth({ probe: false }).catch(() => null),
    supabaseAdmin
      .from('creem_webhook_events')
      .select('event_id, event_type, status, attempts, last_error, created_at, processed_at')
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  return commandOk(
    {
      matrix: infraHealth ? infraHealth.infrastructure : [],
      summary: infraHealth ? infraHealth.summary : null,
      webhookEvents: webhooksRes.error ? [] : webhooksRes.data || [],
      webhooksUnavailable: Boolean(webhooksRes.error),
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}
