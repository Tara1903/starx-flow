import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(request: NextRequest) {
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ error: 'Audit storage is unavailable' }, { status: 503 });
  }
  const authorization = request.headers.get('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return NextResponse.json({ error: 'Administrator sign-in required' }, { status: 401 });

  const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !user) return NextResponse.json({ error: 'Administrator sign-in required' }, { status: 401 });
  const { data: profile, error: roleError } = await supabaseAdmin.from('profiles')
    .select('role').eq('id', user.id).maybeSingle();
  if (roleError) return NextResponse.json({ error: 'Could not verify administrator role' }, { status: 503 });
  if (!profile || !['admin', 'super_admin'].includes(profile.role)) {
    return NextResponse.json({ error: 'Platform administrator role required' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin.from('audit_logs')
    .select('id,organization_id,actor_id,actor_type,action,target_type,target_id,created_at')
    .order('created_at', { ascending: false }).limit(50);
  if (error) return NextResponse.json({ error: 'Could not load audit events' }, { status: 503 });
  return NextResponse.json({ events: data || [], administrator: user.email || null, scope: 'platform', limit: 50 });
}
