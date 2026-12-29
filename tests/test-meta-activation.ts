import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NextRequest } from 'next/server';
import {
  AVAILABLE_SINGLE_PLATFORM_CHANNELS,
  SINGLE_PLATFORM_CHANNEL_AVAILABILITY,
  isSinglePlatformChannelAvailable,
} from '../src/lib/plans';
import { previewOnboardingConfiguration } from '../src/lib/connect/onboarding';
import { recommendStartingPlan } from '../src/lib/flagship/planRecommender';
import { GET as embeddedSignupGet, POST as embeddedSignupPost } from '../src/app/api/integrations/whatsapp/embedded-signup/route';
import { integrationItems } from '../src/lib/flagship/integrationsCatalog';
import { GET as channelsVerifyGet } from '../src/app/api/integrations/channels/verify/route';
import { setTestStaffSession } from '../src/lib/auth/serverAuth';

// 1. All 5 channels (Web Chat, Email, WhatsApp, Instagram, Messenger) are approved & available
for (const ch of ['web_chat', 'email', 'whatsapp', 'instagram', 'messenger'] as const) {
  assert.equal(isSinglePlatformChannelAvailable(ch), true, `${ch} should be available`);
  assert.equal(SINGLE_PLATFORM_CHANNEL_AVAILABILITY[ch].available, true);
  assert.equal(SINGLE_PLATFORM_CHANNEL_AVAILABILITY[ch].statusLabel, 'Available now');
}
assert.deepEqual(
  [...AVAILABLE_SINGLE_PLATFORM_CHANNELS].sort(),
  ['email', 'instagram', 'messenger', 'web_chat', 'whatsapp'],
);

// 2. Integrations catalog marks WhatsApp and Instagram/Messenger as live / approved
const waItem = integrationItems.find((i) => i.id === 'whatsapp');
const igFbItem = integrationItems.find((i) => i.id === 'instagram-messenger');
assert.ok(waItem && waItem.live === true && /Meta approved/i.test(waItem.status));
assert.ok(igFbItem && igFbItem.live === true && /Meta approved/i.test(igFbItem.status));
assert.ok(/HUMAN_AGENT/.test(igFbItem.details) && /separate approval/i.test(igFbItem.details));

// 3. Plan recommender allows Single Platform for approved Meta channels
for (const ch of ['whatsapp', 'instagram', 'messenger'] as const) {
  const rec = recommendStartingPlan({
    channelsNeeded: 'single',
    preferredSingleChannel: ch,
    teamSize: 1,
    workspacesNeeded: 1,
    requiresDigitalWaiversOrIntake: false,
    requiresAdvancedAnalytics: false,
    requiresCustomReporting: false,
    cycle: 'monthly',
  });
  assert.equal(rec.singleChannelBlockedByMeta, false);
  assert.equal(rec.recommendedTier, 'single_platform');
}

// 4. Onboarding preview lists Meta channels as available (requiring workspace connection, not pending approval)
const preview = previewOnboardingConfiguration({
  businessName: 'Synthetic Salon',
  businessType: 'Hair Salon',
  timezone: 'UTC',
  services: [{ name: 'Haircut', durationMinutes: 30, price: 40, currency: 'USD' }],
  businessHours: [{ day: 'mon', open: '09:00', close: '17:00' }],
  faqs: [{ question: 'Walk-ins?', answer: 'Yes.' }],
  requestedChannels: ['web_chat', 'email', 'whatsapp', 'instagram', 'messenger'],
});
assert.deepEqual(preview.blockedChannels, []);
assert.deepEqual(preview.availableChannels, ['web_chat', 'email', 'whatsapp', 'instagram', 'messenger']);
assert.ok(preview.unresolvedItems.some((u) => /Meta App Review approved/i.test(u)));
assert.ok(!preview.unresolvedItems.some((u) => /Meta App Review pending/i.test(u)));

// 5. Embedded Signup remains fail-closed + Messenger verify route points to /api/integrations/facebook/webhook + ambiguity guards present
async function main() {
  const prevServer = process.env.META_EMBEDDED_SIGNUP_ENABLED;
  const prevPublic = process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED;
  process.env.META_EMBEDDED_SIGNUP_ENABLED = 'false';
  process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED = 'false';
  try {
    const getRes = await embeddedSignupGet(
      new NextRequest('http://localhost:3000/api/integrations/whatsapp/embedded-signup'),
    );
    const postRes = await embeddedSignupPost(
      new NextRequest('http://localhost:3000/api/integrations/whatsapp/embedded-signup', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    );
    // Unauthenticated callers must receive 401 before reaching feature flag logic
    assert.equal(getRes.status, 401);
    assert.equal(postRes.status, 401);

    // Authenticated admin caller with flag disabled must receive 503 with updated message (not "App Review approvals")
    setTestStaffSession({
      user: { id: '11111111-1111-4111-8111-111111111111', email: 'admin@test.invalid', emailConfirmed: true },
      organizationId: '22222222-2222-4222-8222-222222222222',
      role: 'owner',
    });
    const gatedRes = await embeddedSignupGet(
      new NextRequest('http://localhost:3000/api/integrations/whatsapp/embedded-signup'),
    );
    assert.equal(gatedRes.status, 503);
    const gatedJson = await gatedRes.json();
    assert.equal(gatedJson.error?.code || gatedJson.code, 'META_EMBEDDED_SIGNUP_DISABLED');
    assert.ok(!/App Review/i.test(JSON.stringify(gatedJson)));

    // Verify Messenger webhook URL resolves to the live /api/integrations/facebook/webhook endpoint
    const verifyRes = await channelsVerifyGet(
      new NextRequest('http://localhost:3000/api/integrations/channels/verify?channel=Messenger'),
    );
    assert.equal(verifyRes.status, 200);
    const verifyJson = await verifyRes.json();
    assert.ok(String(verifyJson.webhookUrl).endsWith('/api/integrations/facebook/webhook'));
  } finally {
    setTestStaffSession(null);
    if (prevServer === undefined) delete process.env.META_EMBEDDED_SIGNUP_ENABLED;
    else process.env.META_EMBEDDED_SIGNUP_ENABLED = prevServer;
    if (prevPublic === undefined) delete process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED;
    else process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED = prevPublic;
  }

  // Verify ambiguity rejection guards and Bearer header usage remain intact
  const waSrc = fs.readFileSync('src/lib/integrations/whatsapp/whatsappCloudProvider.ts', 'utf8');
  assert.ok(waSrc.includes('distinctOrgs.length > 1'));
  // Phase 7 already removed the legacy connected_channels fallback in WhatsAppCloudProvider;
  // accept either complete removal or explicit multi-user ambiguity rejection.
  assert.ok(!waSrc.includes("from('connected_channels')") || waSrc.includes('distinctUsers.length > 1'));
  const igSrc = fs.readFileSync('src/lib/integrations/instagram/instagramAdapter.ts', 'utf8');
  assert.ok(igSrc.includes('ambiguous = true'));
  assert.ok(igSrc.includes('memOrgs.size > 1'));
  const healthSrc = fs.readFileSync('src/lib/integrations/healthService.ts', 'utf8');
  assert.ok(!healthSrc.includes('access_token=${encodeURIComponent(token)}'));
  const verifySrc = fs.readFileSync('src/app/api/integrations/channels/verify/route.ts', 'utf8');
  assert.ok(!verifySrc.includes('access_token=${encodeURIComponent(metaToken)}'));
  assert.ok(!verifySrc.includes('/api/integrations/messenger/webhook'));

  console.log('PASS: meta activation invariants verified (6/6 groups)');
}

main();
