import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'customers.read');
  if (!auth.ok) return auth.res;

  const q = (req.nextUrl.searchParams.get('q') || '').trim().replace(/[%_,()]/g, '').slice(0, 80);
  const rawLimit = Number.parseInt(req.nextUrl.searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;

  let query = supabaseAdmin
    .from('profiles')
    .select('id, email, owner_name, business_name, business_type, role, onboarding_complete, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (q) {
    query = query.or(`email.ilike.%${q}%,business_name.ilike.%${q}%,owner_name.ilike.%${q}%`);
  }

  const { data: profiles, error } = await query;
  if (error) return commandError(503, 'CUSTOMERS_UNAVAILABLE', 'Could not load customer directory.', auth.actor.correlationId);

  const ids = (profiles || []).map((p) => p.id);
  const { data: memberships } = ids.length
    ? await supabaseAdmin
        .from('organization_members')
        .select('user_id, organization_id, role, organizations(id, name, plan, status)')
        .in('user_id', ids)
    : { data: [] };

  const orgsByUser = new Map<string, Array<{ id: string; name: string; plan: string; status: string; role: string }>>();
  for (const m of memberships || []) {
    const org = (Array.isArray(m.organizations) ? m.organizations[0] : m.organizations) as
      | { id: string; name: string; plan: string; status?: string }
      | null;
    if (!org) continue;
    const list = orgsByUser.get(m.user_id) || [];
    list.push({ id: org.id, name: org.name, plan: org.plan, status: org.status || 'active', role: m.role });
    orgsByUser.set(m.user_id, list);
  }

  const customers = (profiles || []).map((p) => ({
    ...p,
    workspaces: orgsByUser.get(p.id) || [],
    onboardingHealth: p.onboarding_complete ? 'completed' : 'in_progress',
  }));

  return commandOk({ customers }, { correlationId: auth.actor.correlationId, pagination: { limit, hasMore: customers.length === limit } });
}
