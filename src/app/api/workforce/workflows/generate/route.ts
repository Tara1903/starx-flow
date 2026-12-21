import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { buildWorkflowPreviewFromNaturalLanguage } from '@/lib/workforce/builder';

const GenWfSchema = z.object({ prompt: z.string().trim().min(10).max(2000) }).strict();

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = GenWfSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid workflow prompt.' }, { status: 400 });
  }
  const res = buildWorkflowPreviewFromNaturalLanguage({
    prompt: parsed.data.prompt,
    domainScope: 'workspace',
  });
  return NextResponse.json(res.ok ? { ok: true, data: res } : { ok: false, error: res.error }, {
    status: res.ok ? 200 : 400,
    headers: { 'Cache-Control': 'no-store' },
  });
}
