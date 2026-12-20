import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

const LEGACY_PLATFORM_ROLES = new Set(['admin', 'super_admin']);

export async function verifyPlatformAdmin(
  req: NextRequest
): Promise<{ ok: true; userId: string; role: string } | { ok: false; res: NextResponse }> {
  let token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
  if (!token) {
    const cookieHeader = req.headers.get('cookie') || '';
    const match = cookieHeader.match(/(?:^|;\s*)sb-access-token=([^;]+)/);
    if (match) {
      try {
        token = decodeURIComponent(match[1].trim());
      } catch {
        return { ok: false, res: NextResponse.json({ error: 'Administrator sign-in required' }, { status: 401 }) };
      }
    }
  }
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

  // Prefer normalized platform_user_roles when migrated; fall back cleanly to legacy profiles.role
  const { data: platformRoles, error: prError } = await supabaseAdmin
    .from('platform_user_roles')
    .select('role_key, expires_at, revoked_at')
    .eq('user_id', user.id)
    .is('revoked_at', null);

  if (!prError && Array.isArray(platformRoles) && platformRoles.length > 0) {
    const now = Date.now();
    const active = platformRoles.filter((r) => !r.expires_at || Date.parse(r.expires_at) > now);
    const adminRole = active.find((r) => r.role_key === 'founder_owner' || r.role_key === 'platform_admin');
    if (adminRole) {
      return { ok: true, userId: user.id, role: adminRole.role_key };
    }
  }

  const { data: profile, error: profileErr } = await supabaseAdmin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profileErr) {
    return { ok: false, res: NextResponse.json({ error: 'Could not verify administrator role' }, { status: 503 }) };
  }

  if (!profile || !LEGACY_PLATFORM_ROLES.has(String(profile.role || ''))) {
    return { ok: false, res: NextResponse.json({ error: 'Platform administrator role required' }, { status: 403 }) };
  }

  return { ok: true, userId: user.id, role: String(profile.role) };
}
