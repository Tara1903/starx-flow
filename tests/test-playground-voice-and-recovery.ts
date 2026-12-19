/**
 * StarX-Flow AI Playground Isolation, WhatsApp Voice-Note Transcription & Recovery Suite
 * Verifies:
 * 1. ToolExecutor simulationOnly=true validates inputs and returns previewOnly without mutating records
 * 2. /api/ai/sandbox enforces simulationMode=true and distinguishes rule_fallback vs live_model
 * 3. WhatsApp voice-note webhook denies media and provider dispatch without a durable workspace.
 *    The authenticated storage and transcription boundary is covered by test-whatsapp-voice-persistence.mjs.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';

function sign(raw: string, secret: string): string {
  return `sha256=${crypto.createHmac('sha256', secret).update(raw, 'utf8').digest('hex')}`;
}

async function main() {
  let passed = 0;
  let failed = 0;

  async function check(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
      console.log(`  ✓ ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  ✗ ${name}: ${err?.message || err}`);
    }
  }

  console.log('================================================================');
  console.log(' AI PLAYGROUND ISOLATION & WHATSAPP VOICE-NOTE TRANSCRIPTION');
  console.log('================================================================\n');

  const { ToolExecutor } = await import('../src/lib/ai/tools/toolExecutor');
  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
  const sandboxRoute = await import('../src/app/api/ai/sandbox/route');
  const { POST: postWhatsAppWebhook } = await import('../src/app/api/whatsapp/webhook/route');

  await check('ToolExecutor simulationOnly=true previews bookAppointment without creating a booking', async () => {
    const res = await ToolExecutor.executeTool(
      'bookAppointment',
      {
        customerName: 'Simulated Guest',
        customerPhone: '+49170111222',
        serviceName: 'Consultation',
        startTime: '2026-12-10T10:00:00.000Z',
        endTime: '2026-12-10T10:45:00.000Z',
      },
      {
        userId: '10000000-0000-4000-8000-000000000001',
        organizationId: '20000000-0000-4000-8000-000000000001',
        simulationOnly: true,
      }
    );

    assert.equal(res.success, true);
    assert.equal(res.data?.simulated, true);
    assert.equal(res.data?.previewOnly, true);
    assert.equal(res.data?.appointmentId, undefined);
  });

  await check('/api/ai/sandbox sets simulationMode=true and labels rule_fallback honestly', async () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevNvidia = process.env.NVIDIA_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.NVIDIA_API_KEY;

    setTestStaffSession({
      user: { id: '10000000-0000-4000-8000-000000000001', email: 'owner@starx.io' },
      organizationId: '20000000-0000-4000-8000-000000000001',
      role: 'owner',
    });

    try {
      const res = await sandboxRoute.POST(
        new NextRequest('http://localhost/api/ai/sandbox', {
          method: 'POST',
          body: JSON.stringify({
            message: 'What are your opening hours?',
            role: 'receptionist',
          }),
        })
      );
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(data.simulationMode, true);
      assert.equal(data.providerMode, 'rule_fallback');
      assert.equal(data.provider, 'fallback');
    } finally {
      setTestStaffSession(null);
      if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
      if (prevNvidia !== undefined) process.env.NVIDIA_API_KEY = prevNvidia;
    }
  });

  await check('WhatsApp webhook refuses media and inference without a durable workspace', async () => {
    const prevSecret = process.env.WHATSAPP_APP_SECRET;
    const prevMetaSecret = process.env.META_APP_SECRET;
    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevAuto = process.env.WHATSAPP_AUTONOMOUS_REPLY;
    const origFetch = globalThis.fetch;

    process.env.WHATSAPP_APP_SECRET = 'voice_test_secret_123';
    process.env.META_APP_SECRET = 'voice_test_secret_123';
    process.env.WHATSAPP_ACCESS_TOKEN = 'test_wa_voice_token_123456';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1496185106908509';
    process.env.GEMINI_API_KEY = 'test_gemini_voice_key_123';
    process.env.WHATSAPP_AUTONOMOUS_REPLY = 'false';

    let downloadedMedia = false;
    let calledGeminiTranscribe = false;

    globalThis.fetch = (async (input: any) => {
      const url = String(input);
      if (url.includes('graph.facebook.com') && url.includes('media_voice_001')) {
        return new Response(
          JSON.stringify({
            id: 'media_voice_001',
            url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=media_voice_001',
            mime_type: 'audio/ogg; codecs=opus',
            file_size: 16,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('lookaside.fbsbx.com')) {
        downloadedMedia = true;
        return new Response(Buffer.from('OggS-test-audio-16'), {
          status: 200,
          headers: { 'Content-Type': 'audio/ogg' },
        });
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        calledGeminiTranscribe = true;
        return new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: 'Hi, I would like to book a massage tomorrow at 3 PM.' }] } },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fetch URL in voice-note test: ${url}`);
    }) as any;

    try {
      const payload = JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: '1123185203876500',
            changes: [
              {
                field: 'messages',
                value: {
                  metadata: { phone_number_id: '1496185106908509', display_phone_number: '15551234567' },
                  contacts: [{ wa_id: '491701234567', profile: { name: 'Elena' } }],
                  messages: [
                    {
                      from: '491701234567',
                      id: `wamid.voice.${Date.now()}`,
                      timestamp: '1764500000',
                      type: 'audio',
                      audio: { id: 'media_voice_001', mime_type: 'audio/ogg; codecs=opus', voice: true },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

      const res = await postWhatsAppWebhook(
        new Request('http://localhost:3000/api/whatsapp/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-hub-signature-256': sign(payload, 'voice_test_secret_123'),
          },
          body: payload,
        })
      );

      assert.equal(res.status, 500);
      assert.equal(downloadedMedia, false, 'Media must not download without a verified workspace');
      assert.equal(calledGeminiTranscribe, false, 'Inference must not run without durable admission');
    } finally {
      globalThis.fetch = origFetch;
      if (prevSecret === undefined) delete process.env.WHATSAPP_APP_SECRET; else process.env.WHATSAPP_APP_SECRET = prevSecret;
      if (prevMetaSecret === undefined) delete process.env.META_APP_SECRET; else process.env.META_APP_SECRET = prevMetaSecret;
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN; else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID; else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
      if (prevGemini === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = prevGemini;
      if (prevAuto === undefined) delete process.env.WHATSAPP_AUTONOMOUS_REPLY; else process.env.WHATSAPP_AUTONOMOUS_REPLY = prevAuto;
    }
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
