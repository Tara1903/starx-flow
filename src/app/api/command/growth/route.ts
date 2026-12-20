import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'growth.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [leadsRes, contentRes, salesRes] = await Promise.all([
    supabaseAdmin
      .from('demo_requests')
      .select('id, business_name, email, status, created_at')
      .order('created_at', { ascending: false })
      .limit(30),
    supabaseAdmin
      .from('marketing_content_items')
      .select('id, title, channel, status, target_date, external_provider, external_status, created_at')
      .order('created_at', { ascending: false })
      .limit(50),
    supabaseAdmin
      .from('sales_agent_profiles')
      .select('id, display_name, status, daily_outreach_limit')
      .limit(20),
  ]);

  return commandOk(
    {
      demoLeads: leadsRes.error ? [] : leadsRes.data || [],
      contentItems: contentRes.error ? [] : contentRes.data || [],
      contentUnavailable: Boolean(contentRes.error),
      salesAgents: salesRes.error ? [] : salesRes.data || [],
      outreachPolicy: {
        starAutonomousOutreachPaused: true,
        note: 'Unsolicited outbound outreach remains paused by founder policy.',
      },
      // Honest Metricool adapter posture per ADR-016
      externalPublishingAdapters: [
        {
          provider: 'metricool',
          label: 'Metricool Social Scheduler',
          status: 'not_integrated',
          connected: false,
          note: 'Integration-ready planning contract only; not authorized or connected to Metricool API.',
        },
      ],
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'growth.marketing');
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 160) : '';
  const channel = typeof body?.channel === 'string' ? body.channel.trim().toLowerCase() : 'blog';
  const targetDate = typeof body?.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.targetDate) ? body.targetDate : null;
  const bodySummary = typeof body?.bodySummary === 'string' ? body.bodySummary.trim().slice(0, 1000) : null;

  if (!title || title.length < 3) {
    return commandError(400, 'INVALID_TITLE', 'Provide a content title (min 3 chars).', actor.correlationId);
  }
  const validChannels = new Set(['blog', 'linkedin', 'x', 'instagram', 'youtube', 'newsletter', 'other']);
  const safeChannel = validChannels.has(channel) ? channel : 'other';

  const { data, error } = await supabaseAdmin
    .from('marketing_content_items')
    .insert({
      title,
      channel: safeChannel,
      status: 'draft',
      body_summary: bodySummary,
      target_date: targetDate,
      external_provider: 'internal',
      external_status: 'not_synced',
      owner_user_id: actor.userId,
    })
    .select('id, title, channel, status, target_date, created_at')
    .single();

  if (error || !data) {
    return commandError(500, 'CONTENT_CREATE_FAILED', 'Could not create marketing content item.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'growth.content_item.created',
    targetType: 'marketing_content_item',
    targetId: data.id,
    outcome: 'succeeded',
    after: data,
    correlationId: actor.correlationId,
  });

  return commandOk({ item: data }, { correlationId: actor.correlationId });
}
