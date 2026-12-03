import { NextRequest, NextResponse } from 'next/server';
import { verifySequenceUnsubscribeToken } from '@/lib/crm/sequenceUnsubscribe';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

function page(token: string, status: string, message: string) {
  const safeToken = token.replace(/[^A-Za-z0-9._-]/g, '');
  return new NextResponse(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Email preferences</title></head><body style="font:16px system-ui;max-width:560px;margin:12vh auto;padding:24px;color:#17372b"><h1>${status}</h1><p>${message}</p>${status === 'Confirm unsubscribe' ? `<form method="post"><input type="hidden" name="token" value="${safeToken}"><button style="padding:12px 18px;background:#176b4b;color:white;border:0;border-radius:8px">Unsubscribe from marketing emails</button></form>` : ''}</body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') || '';
  return verifySequenceUnsubscribeToken(token)
    ? page(token, 'Confirm unsubscribe', 'Confirm to stop future CRM marketing email sequences.')
    : page('', 'Link unavailable', 'This unsubscribe link is invalid. Contact the sender for help.');
}

export async function POST(req: NextRequest) {
  if (!isSupabaseAdminConfigured) return page('', 'Try again later', 'We could not update your email preferences.');
  const form = await req.formData().catch(() => null);
  const token = String(form?.get('token') || '');
  const identity = verifySequenceUnsubscribeToken(token);
  if (!identity) return page('', 'Link unavailable', 'This unsubscribe link is invalid.');
  const { data: lead, error: leadError } = await supabaseAdmin.from('leads')
    .select('id,user_id,email').eq('id', identity.leadId).eq('organization_id', identity.organizationId).maybeSingle();
  if (leadError || !lead) return page('', 'Link unavailable', 'This unsubscribe link is invalid.');
  const { error } = await supabaseAdmin.from('consent_logs').insert({
    user_id: lead.user_id, lead_id: lead.id, channel: 'email', consent_type: 'marketing', status: 'opt_out',
  });
  if (error) return page('', 'Try again later', 'We could not update your email preferences.');
  const { error: stopError } = await supabaseAdmin.from('crm_sequence_enrollments').update({
    status: 'stopped', next_run_at: null, last_error: 'Recipient unsubscribed from email marketing.', updated_at: new Date().toISOString(),
  }).eq('organization_id', identity.organizationId).eq('lead_id', identity.leadId).in('status', ['active', 'paused']);
  if (stopError) console.warn('[CRM] Unsubscribe recorded but sequence suspension needs retry.');
  return page('', 'Unsubscribed', 'You will not receive future CRM marketing sequence emails from this workspace.');
}
