import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { MetaCatalogService } from '@/lib/meta/catalogService';

function getCatalogVerifyToken(): string | null {
  const token = (process.env.META_VERIFY_TOKEN || '').trim();
  if (token) return token;
  return process.env.NODE_ENV !== 'production' ? 'starx_meta_verify_token_default' : null;
}

function getCatalogAppSecret(): string | null {
  const secret = (process.env.META_APP_SECRET || process.env.WHATSAPP_APP_SECRET || '').trim();
  if (!secret || secret.includes('placeholder')) return null;
  return secret;
}

function verifyMetaWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = getCatalogAppSecret();
  if (!appSecret) {
    console.error('[CatalogWebhook] Fail-closed: META_APP_SECRET is not configured.');
    return false;
  }

  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const providedHex = signatureHeader.slice('sha256='.length).trim();
  const expectedHex = crypto.createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');

  if (providedHex.length !== expectedHex.length) {
    return false;
  }

  try {
    return crypto.timingSafeEqual(Buffer.from(providedHex, 'hex'), Buffer.from(expectedHex, 'hex'));
  } catch {
    return false;
  }
}

/**
 * GET /api/integrations/catalog/webhook
 * Meta Webhook Challenge Verification using META_VERIFY_TOKEN.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  const expectedToken = getCatalogVerifyToken();
  if (!expectedToken) {
    return NextResponse.json({ error: 'Webhook verification token not configured' }, { status: 403 });
  }

  if (mode === 'subscribe' && token === expectedToken && challenge) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    });
  }

  return NextResponse.json({ error: 'Forbidden: Verification token mismatch' }, { status: 403 });
}

/**
 * POST /api/integrations/catalog/webhook
 * Processes signed Meta Commerce Catalog webhook updates (`items_batch`, `product_feed`).
 * Resolves workspace catalog ownership strictly before triggering bounded reconciliation.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-hub-signature-256');

  if (!verifyMetaWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Forbidden: Invalid webhook HMAC signature' }, { status: 403 });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Malformed JSON payload' }, { status: 400 });
  }

  // Safely acknowledge unrelated or unsupported Meta webhook objects without failing delivery
  if (!payload || !Array.isArray(payload.entry)) {
    return NextResponse.json({ ok: true, processed: 0, ignored: 1 }, { status: 200 });
  }

  try {
    const result = await MetaCatalogService.processWebhookPayload(payload);
    return NextResponse.json(result, { status: 200 });
  } catch (err: any) {
    console.error('[CatalogWebhook] Processing error:', err?.message);
    return NextResponse.json({ error: 'Catalog webhook reconciliation failed' }, { status: 500 });
  }
}
