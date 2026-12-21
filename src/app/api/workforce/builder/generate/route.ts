import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { buildAgentPreviewFromNaturalLanguage, buildAgentPreviewWithModel } from '@/lib/workforce/builder';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

const GenerateSchema = z
  .object({
    prompt: z.string().trim().min(10).max(2000),
    preferredName: z.string().trim().min(2).max(80).optional(),
    mode: z.enum(['deterministic', 'ai']).optional().default('deterministic'),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = GenerateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid builder prompt.' }, { status: 400 });
  }

  let connectedKeys: string[] = [];
  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('connected_accounts')
      .select('provider')
      .eq('organization_id', auth.session.organizationId)
      .eq('status', 'connected');
    connectedKeys = (data || []).map((r) => String(r.provider));
  }

  if (parsed.data.mode === 'ai') {
    const aiRes = await buildAgentPreviewWithModel({
      prompt: parsed.data.prompt,
      domainScope: 'workspace',
      organizationId: auth.session.organizationId,
      correlationId: req.headers.get('x-correlation-id') || crypto.randomUUID(),
      connectedAppKeysAvailable: connectedKeys,
      preferredName: parsed.data.preferredName,
    });
    if (!aiRes.ok) {
      return NextResponse.json(
        { ok: false, code: aiRes.code, error: aiRes.error, fallbackUsed: aiRes.fallbackUsed },
        { status: aiRes.status, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return NextResponse.json({ ok: true, data: aiRes.preview }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const res = buildAgentPreviewFromNaturalLanguage({
    prompt: parsed.data.prompt,
    domainScope: 'workspace',
    connectedAppKeysAvailable: connectedKeys,
    preferredName: parsed.data.preferredName,
  });
  if (!res.ok) {
    return NextResponse.json({ ok: false, code: res.code, error: res.error }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: res.preview }, { headers: { 'Cache-Control': 'no-store' } });
}
