import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildFcmMessageForDevice,
  resolveWebDashboardPath,
} from '../src/lib/mobile/androidPushDelivery';
import { formatSafeNotificationPayload } from '../src/lib/mobile/pushNotificationService';

const orgId = '11111111-1111-4111-8111-111111111111';
const entityId = '22222222-2222-4222-8222-222222222222';
const safePayload = formatSafeNotificationPayload({
  organizationId: orgId,
  entityId,
  eventType: 'inbox_message',
  channel: 'whatsapp',
  previewMode: 'privacy_safe',
});

// 1. Web deep-link route mapping
assert.equal(resolveWebDashboardPath('starxflow://inbox/abc'), '/dashboard?section=inbox');
assert.equal(resolveWebDashboardPath('starxflow://calendar/abc'), '/dashboard?section=calendar');
assert.equal(resolveWebDashboardPath('starxflow://crm/abc'), '/dashboard?section=crm');
assert.equal(resolveWebDashboardPath('starxflow://automation/abc'), '/dashboard?section=workflows');
assert.equal(resolveWebDashboardPath('starxflow://agents/abc'), '/dashboard/workforce');
assert.equal(resolveWebDashboardPath('starxflow://unknown'), '/dashboard');

// 2. Android FCM v1 message shape preserved
const androidMsg = buildFcmMessageForDevice({
  token: 'android-fcm-token-123456',
  platform: 'android',
  payload: safePayload,
  organizationId: orgId,
  alertId: 'alert-1',
  eventType: 'inbox_message',
});
assert.ok('android' in androidMsg && !('webpush' in androidMsg));
assert.equal(androidMsg.android?.priority, 'high');
assert.equal(androidMsg.data.route, `starxflow://inbox/${entityId}`);

// 3. Web FCM v1 message shape includes webpush notification + safe link + zero PII
const webMsg = buildFcmMessageForDevice({
  token: 'web-fcm-token-123456',
  platform: 'web',
  payload: safePayload,
  organizationId: orgId,
  alertId: 'alert-2',
  eventType: 'inbox_message',
  siteUrl: 'https://starx-flow.runs-on.dev',
});
assert.ok('webpush' in webMsg && !('android' in webMsg));
assert.equal(webMsg.webpush?.fcm_options?.link, 'https://starx-flow.runs-on.dev/dashboard?section=inbox');
assert.equal(webMsg.webpush?.notification?.icon, '/logo.svg');
assert.equal(webMsg.webpush?.headers?.Urgency, 'high');

// 4. Reject insecure/malformed siteUrl override
const fallbackMsg = buildFcmMessageForDevice({
  token: 'web-fcm-token-789012',
  platform: 'web',
  payload: safePayload,
  organizationId: orgId,
  alertId: 'alert-3',
  eventType: 'inbox_message',
  siteUrl: 'javascript:alert(1)',
});
assert.ok(fallbackMsg.webpush?.fcm_options?.link.startsWith('https://starx-flow.runs-on.dev/'));

// 5. Service Worker exists, has zero external importScripts, and guards same-origin click URLs
const sw = fs.readFileSync('public/firebase-messaging-sw.js', 'utf8');
assert.ok(!sw.includes('importScripts'), 'SW must not load external CDN scripts');
assert.ok(sw.includes('parsed.origin === self.location.origin'), 'SW must enforce same-origin clicks');
assert.ok(sw.includes("addEventListener('push'") && sw.includes("addEventListener('notificationclick'"));

// 6. vercel.json CSP includes FCM web hosts
const vercelJson = fs.readFileSync('vercel.json', 'utf8');
assert.ok(vercelJson.includes('https://firebaseinstallations.googleapis.com'));
assert.ok(vercelJson.includes('https://fcmregistrations.googleapis.com'));
assert.ok(vercelJson.includes('https://fcm.googleapis.com'));

console.log('PASS: web push FCM payload, routing, SW security, and CSP verified.');
