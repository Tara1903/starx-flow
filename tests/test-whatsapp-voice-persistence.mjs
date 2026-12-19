import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { failures, personalWorkspace, startFixture, tables } from './user-behavior/fixture.mjs';

const hostname = '127.0.0.1';
const port = 3251;
const origin = `http://${hostname}:${port}`;
const signingKey = 'local-voice-fixture';
process.env.SUPABASE_URL = origin;
process.env.NEXT_PUBLIC_SUPABASE_URL = origin;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-test-anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-test-server';
process.env.WHATSAPP_APP_SECRET = signingKey;
process.env.WHATSAPP_AUTONOMOUS_REPLY = 'false';

const remoteFetch = globalThis.fetch;
globalThis.fetch = (input, options) => {
  assert.equal(new URL(input).origin, origin);
  return remoteFetch(input, options);
};

const fixture = await startFixture(port);
try {
  const { WhatsAppCloudProvider } = await import('../src/lib/integrations/whatsapp/whatsappCloudProvider.ts');
  const { AIProvider } = await import('../src/lib/ai/provider.ts');
  const { POST } = await import('../src/app/api/whatsapp/webhook/route.ts');
  const ownerId = tables.get('organization_members')[0].user_id;
  tables.set('connected_accounts', [{
    organization_id: personalWorkspace.id, user_id: ownerId, provider: 'whatsapp',
    status: 'connected', account_identifier: '19055550123', metadata: {},
  }]);

  let downloads = 0;
  WhatsAppCloudProvider.downloadMedia = async input => {
    assert.equal(input.organizationId, personalWorkspace.id);
    assert.equal(input.phoneNumberId, '19055550123');
    downloads++;
    return { buffer: Buffer.from('fixture-audio'), metadata: { mimeType: 'audio/ogg; codecs=opus' } };
  };
  AIProvider.transcribeAudio = async (data, mime) => {
    assert.equal(Buffer.from(data, 'base64').toString(), 'fixture-audio');
    assert.equal(mime, 'audio/ogg');
    return 'Please move my appointment.';
  };

  const eventId = 'wamid.voice.persistence';
  const send = (phoneId, id) => {
    const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: {
      metadata: { phone_number_id: phoneId, display_phone_number: '15550100' },
      contacts: [{ wa_id: '15550101', profile: { name: 'Fixture Caller' } }],
      messages: [{ id, type: 'audio', from: '15550101', timestamp: '1764500000', audio: { id: 'fixture-media', voice: true } }],
    } }] }] });
    const signature = createHmac('sha256', signingKey).update(body).digest('hex');
    return POST(new Request(origin + '/api/whatsapp/webhook', {
      method: 'POST', headers: { 'x-hub-signature-256': 'sha256=' + signature }, body,
    }));
  };
  assert.equal((await send('unknown-workspace', 'wamid.bad')).status, 500);
  assert.equal(downloads, 0);
  failures.add('POST messages');
  assert.equal((await send('19055550123', eventId)).status, 500);
  assert.equal(tables.get('provider_webhook_events').find(row => row.event_id === eventId).status, 'failed');
  failures.delete('POST messages');
  assert.equal((await send('19055550123', eventId)).status, 200);
  assert.equal((await send('19055550123', eventId)).status, 200);
  const notes = tables.get('messages').filter(row => row.external_message_id === eventId);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].content, '[Voice Note Transcript]: Please move my appointment.');
  assert.equal(notes[0].attachments[0].transcriptionStatus, 'transcribed');
  assert.equal(tables.get('conversations').find(row => row.id === notes[0].conversation_id).organization_id, personalWorkspace.id);
  const receipt = tables.get('provider_webhook_events').find(row => row.event_id === eventId);
  assert.equal(receipt.status, 'processed');
  assert.equal(receipt.raw_payload, undefined);
  assert.equal(downloads, 2);
  const subscription = tables.get('subscriptions').find(row => row.organization_id === personalWorkspace.id);
  personalWorkspace.plan = 'trial';
  Object.assign(subscription, { plan_id: 'trial', status: 'trialing', trial_ends_at: new Date(Date.now()-86400000).toISOString() });
  assert.equal((await send('19055550123', 'wamid.voice.expired')).status, 200);
  assert.equal(downloads, 2, 'Expired subscriptions must never download or invoke voice transcription');
  const expiredMessage = tables.get('messages').find(row => row.external_message_id === 'wamid.voice.expired');
  assert.match(expiredMessage.content, /staff review required/i);
  console.log('WhatsApp voice fixture verified scope, persistent transcript, retry, deduplication and expired subscription denial.');
} finally {
  fixture.closeAllConnections();
  await new Promise(resolve => fixture.close(resolve));
}
