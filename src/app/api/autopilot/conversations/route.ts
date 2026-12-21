import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: true, data: { conversations: [], messages: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const url = new URL(req.url);
  const convId = url.searchParams.get('id');

  if (convId) {
    const { data: conv } = await supabaseAdmin
      .from('autopilot_conversations')
      .select('id, title, context_route, status, last_message_at, created_at')
      .eq('id', convId)
      .eq('domain_scope', 'workspace')
      .eq('organization_id', auth.session.organizationId)
      .eq('owner_user_id', auth.session.user.id)
      .maybeSingle();
    if (!conv) {
      return NextResponse.json({ ok: false, error: 'Conversation not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    const { data: messages } = await supabaseAdmin
      .from('autopilot_messages')
      .select('id, role, content, citations_json, cards_json, provider, model, streaming_mode, created_at')
      .eq('conversation_id', conv.id)
      .order('created_at', { ascending: true })
      .limit(100);
    return NextResponse.json({ ok: true, data: { conversation: conv, messages: messages || [] } }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const { data: conversations, error } = await supabaseAdmin
    .from('autopilot_conversations')
    .select('id, title, context_route, status, last_message_at, created_at')
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .eq('owner_user_id', auth.session.user.id)
    .eq('status', 'active')
    .order('last_message_at', { ascending: false })
    .limit(30);

  if (error) {
    return NextResponse.json({ ok: true, data: { conversations: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: { conversations: conversations || [] } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const url = new URL(req.url);
  const convId = url.searchParams.get('id');
  if (!convId) {
    return NextResponse.json({ ok: false, error: 'Conversation id required.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  await supabaseAdmin
    .from('autopilot_conversations')
    .update({ status: 'archived', updated_at: new Date().toISOString() })
    .eq('id', convId)
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .eq('owner_user_id', auth.session.user.id);
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
