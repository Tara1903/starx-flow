import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

export async function verifyPlatformAdmin(
  req: NextRequest
): Promise<{ ok: true; userId: string } | { ok: false; res: NextResponse }> {
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) {
    return { ok: false, res: NextResponse.json({ error: 'Administrator sign-in required' }, { status: 401 }) };
  }

  if (!isSupabaseAdminConfigured) {
    return { ok: false, res: NextResponse.json({ error: 'Database unavailable' }, { status: 503 }) };
  }

  const {
    data: { user },
    error: authError,
  } = await supabaseAdmin.auth.getUser(token);
  if (authError || !user) {
    return { ok: false, res: NextResponse.json({ error: 'Administrator sign-in required' }, { status: 401 }) };
  }

  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile || profile.role !== 'admin') {
    return { ok: false, res: NextResponse.json({ error: 'Platform administrator role required' }, { status: 403 }) };
  }

  return { ok: true, userId: user.id };
}
