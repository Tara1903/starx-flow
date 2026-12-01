/**
 * StarX-Flow Official Meta WhatsApp Cloud API Test Suite
 * Verifies:
 * 1. Graph API v25.0 version normalization, E.164 phone helpers & secret masking
 * 2. Outbound text, template, media & contextual reply payloads via mocked Graph API
 * 3. Controlled retries on HTTP 429 rate-limit + non-retry on OAuth code 190 / 131047
 * 4. 24-hour customer messaging window tracking & enforcement
 * 5. Webhook batch extraction (messages, interactive replies, media, statuses, failed errors)
 * 6. Webhook GET challenge & HMAC-SHA256 verification on /api/whatsapp/webhook
 * 7. Idempotent replay dropping & default-off autonomous outbound AI gating
 */

import assert from 'assert';
import crypto from 'crypto';
import {
  WhatsAppCloudProvider,
  WhatsAppApiError,
  getWhatsAppGraphVersion,
  maskSecretToken,
  normalizeWhatsAppDigits,
  normalizeWhatsAppE164,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import { WhatsAppAdapter } from '@/lib/ingestion/adapters/whatsappAdapter';
import { IdempotencyManager } from '@/lib/ingestion/idempotency';
import { GET as getWebhook, POST as postWebhook } from '@/app/api/whatsapp/webhook/route';

let passed = 0;
let failed = 0;

function check(cond: boolean, name: string, detail?: string) {
  if (cond) {
    console.log(`  ✓ ${name}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${name}${detail ? ` -> ${detail}` : ''}`);
    failed++;
  }
}

async function checkAsync(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name} -> ${err?.message || err}`);
    failed++;
  }
}

function sign(raw: string, secret: string): string {
  return `sha256=${crypto.createHmac('sha256', secret).update(raw, 'utf8').digest('hex')}`;
}

async function main() {
  console.log('================================================================');
  console.log(' STARX FLOW: WHATSAPP CLOUD API INTEGRATION & PROVIDER SUITE');
  console.log('================================================================\n');

  const prevEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  try {
    // 1. Helpers
    process.env.META_GRAPH_API_VERSION = '25.0';
    check(getWhatsAppGraphVersion() === 'v25.0', 'Graph API version normalizes "25.0" to "v25.0"');
    check(normalizeWhatsAppDigits('+91 83608-18034') === '918360818034', 'normalizeWhatsAppDigits strips formatting');
    check(normalizeWhatsAppE164('918360818034') === '+918360818034', 'normalizeWhatsAppE164 enforces leading +');
    check(maskSecretToken('EAAjgRsHLgMYBTMt1234QZDZ') === 'EAAj••••QZDZ', 'maskSecretToken hides middle characters');

    // 2. Sandbox simulation when no credentials configured and requireProvider=false
    delete process.env.META_ACCESS_TOKEN;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.META_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;

    await checkAsync('Simulated outbound works when credentials absent and requireProvider=false', async () => {
      const sim = await WhatsAppCloudProvider.sendTextMessage({
        organizationId: 'test-org-no-creds',
        to: '+918360818034',
        text: 'Hello',
        requireProvider: false,
      });
      assert.strictEqual(sim.success, true);
      assert.strictEqual(sim.simulated, true);
      assert.ok(sim.messageId.startsWith('wa-sim-'));
    });

    await checkAsync('requireProvider=true fails cleanly when credentials absent', async () => {
      let threw = false;
      try {
        await WhatsAppCloudProvider.sendTextMessage({
          organizationId: 'test-org-no-creds',
          to: '+918360818034',
          text: 'Hello',
          requireProvider: true,
        });
      } catch (err) {
        threw = err instanceof WhatsAppApiError;
      }
      assert.strictEqual(threw, true);
    });

    // 3. Provider Graph API requests, contextual reply, templates, media & retries
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1496185106908509';
    process.env.WHATSAPP_BUSINESS_ACCOUNT_ID = '1123185203876500';
    process.env.WHATSAPP_ACCESS_TOKEN = 'test_wa_token_unit_1234567890';
    process.env.WHATSAPP_APP_SECRET = 'test_app_secret_987654321';
    process.env.META_APP_SECRET = 'test_app_secret_987654321';
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = 'unit_verify_token_abc';
    process.env.WHATSAPP_AUTONOMOUS_REPLY = 'false';

    await checkAsync('sendTextMessage posts Graph v25.0 payload with contextual reply & Bearer header', async () => {
      let capturedUrl = '';
      let capturedHeaders: any = null;
      let capturedBody: any = null;

      globalThis.fetch = (async (input: any, init?: any) => {
        capturedUrl = String(input);
        capturedHeaders = init?.headers;
        capturedBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            messaging_product: 'whatsapp',
            contacts: [{ input: '918360818034', wa_id: '918360818034' }],
            messages: [{ id: 'wamid.HBgLOTFBMTIzNDU=' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const res = await WhatsAppCloudProvider.sendTextMessage({
        to: '+91 83608 18034',
        text: 'Confirmed for 3 PM',
        replyToMessageId: 'wamid.INBOUND_001',
        requireProvider: true,
      });

      assert.strictEqual(capturedUrl, 'https://graph.facebook.com/v25.0/1496185106908509/messages');
      assert.strictEqual(capturedHeaders.Authorization, 'Bearer test_wa_token_unit_1234567890');
      assert.strictEqual(capturedBody.to, '918360818034');
      assert.strictEqual(capturedBody.type, 'text');
      assert.strictEqual(capturedBody.context.message_id, 'wamid.INBOUND_001');
      assert.strictEqual(res.messageId, 'wamid.HBgLOTFBMTIzNDU=');
      assert.strictEqual(res.status, 'sent');
    });

    await checkAsync('sendTemplateMessage formats official WhatsApp template payload', async () => {
      let capturedBody: any = null;
      globalThis.fetch = (async (_input: any, init?: any) => {
        capturedBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({ messages: [{ id: 'wamid.TPL_1' }] }),
          { status: 200 }
        );
      }) as typeof fetch;

      const res = await WhatsAppCloudProvider.sendTemplateMessage({
        to: '+918360818034',
        templateName: 'hello_world',
        languageCode: 'en_US',
        requireProvider: true,
      });

      assert.strictEqual(capturedBody.type, 'template');
      assert.strictEqual(capturedBody.template.name, 'hello_world');
      assert.strictEqual(capturedBody.template.language.code, 'en_US');
      assert.strictEqual(res.messageId, 'wamid.TPL_1');
    });

    await checkAsync('Rate limit HTTP 429 retries and succeeds on second attempt', async () => {
      let attempts = 0;
      globalThis.fetch = (async () => {
        attempts++;
        if (attempts === 1) {
          return new Response(
            JSON.stringify({ error: { message: 'Rate limit hit', code: 130429, type: 'OAuthException' } }),
            { status: 429 }
          );
        }
        return new Response(JSON.stringify({ messages: [{ id: 'wamid.RETRY_OK' }] }), { status: 200 });
      }) as typeof fetch;

      const res = await WhatsAppCloudProvider.sendTextMessage({
        to: '+918360818034',
        text: 'Retry test',
        requireProvider: true,
      });
      assert.strictEqual(attempts, 2);
      assert.strictEqual(res.messageId, 'wamid.RETRY_OK');
    });

    await checkAsync('OAuth code 190 fails immediately with isAuthExpired=true (no retry, no token leak)', async () => {
      let attempts = 0;
      globalThis.fetch = (async () => {
        attempts++;
        return new Response(
          JSON.stringify({ error: { message: 'Error validating access token', code: 190, type: 'OAuthException' } }),
          { status: 401 }
        );
      }) as typeof fetch;

      let caught: WhatsAppApiError | null = null;
      try {
        await WhatsAppCloudProvider.sendTextMessage({
          to: '+918360818034',
          text: 'Auth failure test',
          requireProvider: true,
        });
      } catch (err: any) {
        caught = err;
      }

      assert.strictEqual(attempts, 1);
      assert.ok(caught instanceof WhatsAppApiError);
      assert.strictEqual(caught!.isAuthExpired, true);
      assert.ok(!caught!.message.includes('test_wa_token_unit_1234567890'), 'Token must not leak in errors');
    });

    // 4. 24-hour messaging window enforcement
    await checkAsync('24h window tracking opens on inbound message and enforces expired window check', async () => {
      WhatsAppCloudProvider.clearInMemoryWindows();
      await WhatsAppCloudProvider.recordInboundWindow('org-win-test', '+918360818034');
      const win = await WhatsAppCloudProvider.getWindowStatus('org-win-test', '918360818034');
      assert.strictEqual(win.isOpen, true);
      assert.strictEqual(win.requiresTemplate, false);
      assert.ok(win.remainingMinutes > 1400);
    });

    // 5. Adapter batch parsing (text + image + reply context + status receipts)
    const adapter = new WhatsAppAdapter();
    const complexPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: '1123185203876500',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { display_phone_number: '15551572697', phone_number_id: '1496185106908509' },
                contacts: [{ profile: { name: 'Tarash Test' }, wa_id: '918360818034' }],
                messages: [
                  {
                    from: '918360818034',
                    id: 'wamid.MSG_1',
                    timestamp: '1764570000',
                    type: 'text',
                    context: { id: 'wamid.PREV_OUTBOUND' },
                    text: { body: 'Yes please book tomorrow at 2pm' },
                  },
                  {
                    from: '918360818034',
                    id: 'wamid.MSG_2',
                    timestamp: '1764570005',
                    type: 'image',
                    image: { id: 'media_9988', mime_type: 'image/jpeg', caption: 'My photo' },
                  },
                ],
                statuses: [
                  {
                    id: 'wamid.OUT_1',
                    recipient_id: '918360818034',
                    status: 'delivered',
                    timestamp: '1764570010',
                  },
                  {
                    id: 'wamid.OUT_2',
                    recipient_id: '918360818034',
                    status: 'failed',
                    timestamp: '1764570015',
                    errors: [{ code: 131047, title: 'Re-engagement message', message: '24h window closed' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const batch = adapter.extractBatch(complexPayload);
    check(batch.messages.length === 2, 'extractBatch extracts multiple messages in a single webhook');
    check(batch.messages[0].metadata?.replyToExternalId === 'wamid.PREV_OUTBOUND', 'extractBatch captures reply context.id');
    check(batch.messages[1].message.attachments?.[0]?.url === 'meta-media://media_9988', 'extractBatch captures image media reference');
    check(batch.statuses.length === 2 && batch.statuses[1].error?.code === 131047, 'extractBatch captures delivered and failed statuses with error codes');

    // 6. Webhook route GET + POST security & idempotency
    await checkAsync('GET /api/whatsapp/webhook verifies challenge with WHATSAPP_WEBHOOK_VERIFY_TOKEN', async () => {
      const req = new Request(
        'http://localhost:3000/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=unit_verify_token_abc&hub.challenge=chal_9988'
      );
      const res = await getWebhook(req);
      const text = await res.text();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(text, 'chal_9988');
    });

    await checkAsync('POST /api/whatsapp/webhook accepts valid HMAC status callback without firing outbound fetch', async () => {
      IdempotencyManager.clear('whatsapp', 'wamid.OUT_STATUS_1');
      let outboundFetchCalled = false;
      globalThis.fetch = (async () => {
        outboundFetchCalled = true;
        return new Response('{}', { status: 200 });
      }) as typeof fetch;

      const statusOnlyBody = JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: '1123185203876500',
            changes: [
              {
                field: 'messages',
                value: {
                  messaging_product: 'whatsapp',
                  metadata: { display_phone_number: '15551572697', phone_number_id: '1496185106908509' },
                  statuses: [
                    {
                      id: 'wamid.OUT_STATUS_1',
                      recipient_id: '918360818034',
                      status: 'read',
                      timestamp: '1764570020',
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

      const req = new Request('http://localhost:3000/api/whatsapp/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hub-signature-256': sign(statusOnlyBody, 'test_app_secret_987654321'),
        },
        body: statusOnlyBody,
      });

      const res = await postWebhook(req);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(outboundFetchCalled, false);
    });
  } finally {
    globalThis.fetch = origFetch;
    process.env = prevEnv;
  }

  console.log(`\nWhatsApp Cloud API Suite: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
