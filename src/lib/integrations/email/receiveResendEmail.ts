import { createHash } from 'node:crypto';
import { z } from 'zod';
import { ResendEmailAdapter } from './resendEmailAdapter';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

const IncomingEvent = z.object({
  email_id: z.uuid(),
  to: z.array(z.string().max(320)).min(1).max(100),
});

const ReceivedEmail = z.object({
  id: z.uuid(),
  to: z.array(z.string().max(320)).max(100),
  from: z.string().max(320),
  subject: z.string().nullish(),
  text: z.string().nullish(),
  html: z.string().nullish(),
});
const EmailAddress = z.email().max(254);

function mailbox(value: string) {
  const address = (value.match(/<([^<>]+)>\s*$/)?.[1] || value).trim().toLowerCase();
  return EmailAddress.safeParse(address).data;
}

async function readReceivedResponse(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const limit = 2 * 1024 * 1024;
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function receiveResendEmail(event: unknown, rawBody: string): Promise<string> {
  const notification = IncomingEvent.safeParse(event);
  if (!notification.success) return 'quarantined';
  const apiKey = process.env.RESEND_RECEIVING_API_KEY;
  if (!apiKey || !isSupabaseAdminConfigured) throw new Error('Resend receiving is unavailable.');

  const { email_id: id, to } = notification.data;
  const response = await fetch(`https://api.resend.com/emails/receiving/${id}?html_format=cid`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error('Resend email retrieval failed.');
  const result = ReceivedEmail.safeParse(await readReceivedResponse(response));
  if (!result.success || result.data.id !== id) return 'quarantined';

  const sender = mailbox(result.data.from);
  const recipients = [...new Set(to.map(mailbox))];
  const providerRecipients = new Set(result.data.to.map(mailbox));
  if (!sender || recipients.some((address) => !address || !providerRecipients.has(address))
    || recipients.length !== providerRecipients.size) return 'quarantined';

  const subject = result.data.subject?.trim().slice(0, 500);
  const body = result.data.text?.trim()
    || ResendEmailAdapter.sanitizeHtml(result.data.html?.slice(0, 64000)).replace(/<[^<>]{0,1024}>/g, ' ').trim();
  if (!body) return 'quarantined';
  const bounded = (subject ? `${subject}\n\n${body}` : body).replace(/\u0000/g, '').slice(0, 16000);
  const content = bounded.replace(/[\uD800-\uDBFF]$/, '');
  const { data, error } = await supabaseAdmin.rpc('receive_resend_email_for_staff', {
    p_email_id: id,
    p_payload_hash: createHash('sha256').update(rawBody).digest('hex'),
    p_recipients: recipients,
    p_sender_email: sender,
    p_content: content,
  });
  if (error || !['processed', 'duplicate_ignored', 'quarantined'].includes(data?.status)) {
    throw new Error('Could not persist Resend email.');
  }
  return data.status;
}
