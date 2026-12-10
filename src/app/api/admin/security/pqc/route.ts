import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { getKeyRegistryAdapter } from '@/lib/crypto/keyRegistry';
import { getHybridServiceAuthMode } from '@/lib/crypto/hybridAuth';

export async function GET(request: NextRequest) {
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ error: 'Security storage unavailable' }, { status: 503 });
  }

  const authorization = request.headers.get('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) {
    return NextResponse.json({ error: 'Administrator sign-in required' }, { status: 401 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabaseAdmin.auth.getUser(token);
  if (authError || !user) {
    return NextResponse.json({ error: 'Administrator sign-in required' }, { status: 401 });
  }

  const { data: profile, error: roleError } = await supabaseAdmin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (roleError) {
    return NextResponse.json({ error: 'Could not verify administrator role' }, { status: 503 });
  }
  if (!profile || !['admin', 'super_admin'].includes(profile.role)) {
    return NextResponse.json({ error: 'Platform administrator role required' }, { status: 403 });
  }

  const adapter = getKeyRegistryAdapter();
  const status = await adapter.getStatusSummary?.();

  return NextResponse.json({
    scope: 'platform_admin',
    hybridServiceAuthMode: getHybridServiceAuthMode(),
    status,
    providerConstraints: {
      supabaseJwt: 'Asymmetric ES256 JWKS active; PQ JWT signing awaiting upstream Supabase support.',
      supabasePostgresPooler: 'TLS 1.3 X25519 classical key exchange; no PQ KEM at wire pooler yet.',
      supabasePgCron: 'PostgreSQL pg_net uses Vault CRON_SECRET (no native ML-DSA in PL/pgSQL).',
      nvidiaNimTls: 'TLS 1.3 X25519 classical key exchange only.',
      customerWebAuthn: 'ES256/RS256 only; browsers/OS/Supabase lack standardized ML-DSA passkeys.',
    },
  });
}
