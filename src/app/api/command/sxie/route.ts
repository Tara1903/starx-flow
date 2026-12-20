import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandOk, verifyCommandPermission } from '@/lib/command/auth';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'sxie.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [actionsRes, docsRes] = await Promise.all([
    supabaseAdmin
      .from('sxie_action_executions')
      .select('id, organization_id, action_name, status, risk_level, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(30),
    supabaseAdmin
      .from('sxie_knowledge_facts')
      .select('id', { count: 'exact', head: true }),
  ]);

  return commandOk(
    {
      runtime: {
        defaultEngine: 'typescript_sxie',
        rustFallbackAvailable: Boolean(process.env.SXIE_RUST_SIDECAR_URL?.trim()),
        version: 'SXIE 3.2',
      },
      knowledgeFactsCount: docsRes.error ? null : docsRes.count ?? 0,
      recentExecutions: actionsRes.error ? [] : actionsRes.data || [],
      executionsUnavailable: Boolean(actionsRes.error),
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}
