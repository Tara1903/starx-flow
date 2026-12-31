import { createSign } from 'node:crypto';
import { isValidUuid } from '../crm/organizationHelper';
import { ReceptionistJobScheduler, type ReceptionistJob } from '../jobs/receptionistJobScheduler';
import { isSupabaseAdminConfigured, supabaseAdmin } from '../supabaseAdmin';
import {
  formatSafeNotificationPayload,
  PushNotificationService,
  type PushEventType,
} from './pushNotificationService';

export type AndroidAlertType = Exclude<PushEventType, 'intake_submitted'> | 'intake_submitted';

const preferences: Record<AndroidAlertType, string> = {
  inbox_message: 'notify_inbox',
  human_handoff: 'notify_handoffs',
  unread_inbox_activity: 'notify_inbox',
  appointment_update: 'notify_bookings',
  appointment_reminder: 'notify_bookings',
  lead_created: 'notify_leads',
  task_assigned: 'notify_tasks',
  order_update: 'notify_orders',
  workflow_event: 'notify_workflows',
  automation_failure: 'notify_workflows',
  agent_fleet_alert: 'notify_agents',
  security_alert: 'notify_security',
  intake_submitted: 'notify_bookings',
};

function isAndroidAlertType(value: unknown): value is AndroidAlertType {
  return typeof value === 'string' && value in preferences;
}

const oauthUrl = 'https://oauth2.googleapis.com/token';
let cachedAccess: { source: string; token: string; expiresAt: number } | undefined;

// Bounded per-workspace+event rate limit window (max 30 alerts per minute, 6 per minute for unread_inbox_activity)
const rateWindows = new Map<string, number[]>();

export function allowAndroidAlertRate(organizationId: string, eventType: AndroidAlertType): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxPerWindow = eventType === 'unread_inbox_activity' ? 4 : eventType === 'security_alert' ? 10 : 30;
  const key = `${organizationId}:${eventType}`;
  const recent = (rateWindows.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxPerWindow) {
    rateWindows.set(key, recent);
    return false;
  }
  recent.push(now);
  rateWindows.set(key, recent);
  if (rateWindows.size > 500) {
    const oldestKey = rateWindows.keys().next().value;
    if (oldestKey) rateWindows.delete(oldestKey);
  }
  return true;
}

async function authorizeFirebase(source: string) {
  const account = JSON.parse(source) as { project_id?: string; client_email?: string; private_key?: string };
  const project = account.project_id;
  if (!project || !/^[a-z][a-z0-9-]{4,62}$/.test(project) || !account.client_email || !account.private_key) {
    throw new Error('Android push credentials are incomplete.');
  }
  if (cachedAccess?.source === source && cachedAccess.expiresAt > Date.now() + 60_000) {
    return { project, token: cachedAccess.token };
  }
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const issued = Math.floor(Date.now() / 1000);
  const claims = encode({
    iss: account.client_email,
    aud: oauthUrl,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    iat: issued,
    exp: issued + 3600,
  });
  const unsigned = `${encode({ typ: 'JWT', alg: 'RS256' })}.${claims}`;
  const signed = createSign('RSA-SHA256').update(unsigned).sign(account.private_key).toString('base64url');
  const response = await fetch(oauthUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(4000),
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signed}`,
    }),
  });
  const body = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!response.ok || !body.access_token) throw new Error('Firebase push authorization failed.');
  cachedAccess = { source, token: body.access_token, expiresAt: Date.now() + (body.expires_in || 3600) * 1000 };
  return { project, token: body.access_token };
}

export async function queueAndroidAlert(params: {
  organizationId: string;
  entityId: string;
  eventId: string;
  eventType: AndroidAlertType;
  channel?: string | null;
  subAction?: string | null;
  targetUserId?: string | null;
}) {
  if (!isSupabaseAdminConfigured || !isValidUuid(params.organizationId) || !isValidUuid(params.entityId)) {
    return;
  }

  const dedupeKey = `android-push:${params.eventType}:${params.eventId}`;

  // Always record privacy-safe item in workspace notification feed for authorized staff in-app center
  const safePayload = formatSafeNotificationPayload({
    organizationId: params.organizationId,
    entityId: params.entityId,
    eventType: params.eventType,
    channel: params.channel ?? null,
    subAction: params.subAction ?? null,
    previewMode: 'privacy_safe',
  });

  await PushNotificationService.recordFeedItem({
    organizationId: params.organizationId,
    targetUserId: params.targetUserId ?? null,
    entityId: params.entityId,
    dedupeKey,
    payload: safePayload,
  });

  if (!process.env.FCM_SERVICE_ACCOUNT_JSON) {
    return;
  }

  if (!allowAndroidAlertRate(params.organizationId, params.eventType)) {
    await PushNotificationService.recordDeliveryLog({
      organizationId: params.organizationId,
      eventType: params.eventType,
      dedupeKey,
      attemptedCount: 0,
      deliveredCount: 0,
      revokedCount: 0,
      failedCount: 0,
      status: 'rate_limited',
      errorCode: 'RATE_LIMITED',
    });
    return;
  }

  await ReceptionistJobScheduler.scheduleJob({
    organizationId: params.organizationId,
    targetId: params.entityId,
    jobType: 'delayed_notification',
    channel: 'web',
    recipient: 'workspace-android',
    maxAttempts: 3,
    payload: {
      androidAlertType: params.eventType,
      ...(params.channel ? { channel: params.channel } : {}),
      ...(params.subAction ? { subAction: params.subAction } : {}),
      ...(isValidUuid(params.targetUserId) ? { targetUserId: params.targetUserId } : {}),
    },
    idempotencyKey: dedupeKey,
  });
}

function isTokenInvalidError(body: { error?: { details?: Array<{ errorCode?: string }>; status?: string; message?: string } }): boolean {
  const details = body.error?.details ?? [];
  if (details.some((d) => d.errorCode === 'UNREGISTERED' || d.errorCode === 'SENDER_ID_MISMATCH')) {
    return true;
  }
  if (body.error?.status === 'INVALID_ARGUMENT' && /registration token|token/i.test(body.error.message || '')) {
    return true;
  }
  return false;
}

export function resolveWebDashboardPath(deepLinkRoute: string): string {
  const match = /^starxflow:\/\/([a-z0-9_-]+)(?:\/([a-z0-9_-]+))?$/i.exec(deepLinkRoute || '');
  const tab = (match?.[1] || 'dashboard').toLowerCase();
  switch (tab) {
    case 'inbox':
      return '/dashboard?section=inbox';
    case 'calendar':
      return '/dashboard?section=calendar';
    case 'crm':
      return '/dashboard?section=crm';
    case 'automation':
      return '/dashboard?section=workflows';
    case 'agents':
      return '/dashboard/workforce';
    case 'autopilot':
      return '/dashboard/autopilot';
    default:
      return '/dashboard';
  }
}

export function buildFcmMessageForDevice(params: {
  token: string;
  platform: 'android' | 'web';
  payload: ReturnType<typeof formatSafeNotificationPayload>;
  organizationId: string;
  alertId: string;
  eventType: AndroidAlertType;
  siteUrl?: string;
}) {
  const data = {
    title: params.payload.title,
    body: params.payload.body,
    organizationId: params.organizationId,
    route: params.payload.deepLinkRoute,
    alertId: params.alertId,
    eventType: params.eventType,
    category: params.payload.category,
    ...(params.payload.channel ? { channel: params.payload.channel } : {}),
  };

  if (params.platform === 'web') {
    const baseOrigin = (params.siteUrl || process.env.NEXT_PUBLIC_SITE_URL || 'https://starx-flow.runs-on.dev')
      .trim()
      .replace(/\/+$/, '');
    const safeOrigin = /^https:\/\/[a-z0-9.-]+$/i.test(baseOrigin)
      ? baseOrigin
      : 'https://starx-flow.runs-on.dev';
    const webLink = `${safeOrigin}${resolveWebDashboardPath(params.payload.deepLinkRoute)}`;
    return {
      token: params.token,
      data: { ...data, webLink },
      webpush: {
        headers: {
          Urgency: params.payload.category === 'crm' ? 'normal' : 'high',
          TTL: '86400',
        },
        notification: {
          title: params.payload.title,
          body: params.payload.body,
          icon: '/logo.svg',
          badge: '/logo.svg',
          tag: params.alertId,
        },
        fcm_options: {
          link: webLink,
        },
      },
    };
  }

  return {
    token: params.token,
    data,
    android: {
      priority: params.payload.category === 'crm' ? 'normal' : 'high',
      ttl: '900s',
    },
  };
}

export async function sendAndroidAlert(job: ReceptionistJob) {
  const source = process.env.FCM_SERVICE_ACCOUNT_JSON;
  const eventType: unknown = job.payload?.androidAlertType;
  if (!source || !isSupabaseAdminConfigured) return { success: false, error: 'Push provider is unavailable.' };
  if (!isAndroidAlertType(eventType) || !isValidUuid(job.organizationId) || !isValidUuid(job.targetId)) {
    return { success: false, error: 'Push alert is invalid.' };
  }

  const { organizationId } = job;
  const prefColumn = preferences[eventType];
  const { data: devices, error } = await supabaseAdmin
    .from('mobile_push_devices')
    .select('platform,token,user_id,updated_at')
    .eq('organization_id', organizationId)
    .in('platform', ['android', 'web'])
    .eq('enabled', true)
    .eq(prefColumn, true)
    .is('revoked_at', null);

  if (error) return { success: false, error: 'Could not load registered push devices.' };
  if (!devices?.length) {
    await PushNotificationService.recordDeliveryLog({
      organizationId,
      jobId: job.id,
      eventType,
      dedupeKey: job.idempotencyKey ?? undefined,
      attemptedCount: 0,
      deliveredCount: 0,
      revokedCount: 0,
      failedCount: 0,
      status: 'suppressed',
    });
    return { success: true, suppressed: true };
  }

  const { data: members, error: membershipError } = await supabaseAdmin
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId);
  if (membershipError) return { success: false, error: 'Could not verify Android push recipients.' };

  const authorized = new Set((members ?? []).map((row) => row.user_id));
  const targetUserId = isValidUuid(job.payload?.targetUserId) ? String(job.payload.targetUserId) : null;
  const recipients = devices.filter(
    (device) => authorized.has(device.user_id) && (!targetUserId || device.user_id === targetUserId)
  );
  if (!recipients.length) {
    await PushNotificationService.recordDeliveryLog({
      organizationId,
      jobId: job.id,
      eventType,
      dedupeKey: job.idempotencyKey ?? undefined,
      attemptedCount: 0,
      deliveredCount: 0,
      revokedCount: 0,
      failedCount: 0,
      status: 'suppressed',
    });
    return { success: true, suppressed: true };
  }

  const { project, token } = await authorizeFirebase(source);
  const payload = formatSafeNotificationPayload({
    organizationId,
    entityId: job.targetId,
    eventType,
    channel: typeof job.payload?.channel === 'string' ? job.payload.channel : null,
    subAction: typeof job.payload?.subAction === 'string' ? job.payload.subAction : null,
    previewMode: 'privacy_safe',
  });

  let deliveredCount = 0;
  let revokedCount = 0;
  let failedCount = 0;
  let lastErrorCode: string | null = null;

  for (let offset = 0; offset < recipients.length; offset += 10) {
    if (Date.parse(job.claimExpiresAt ?? '') <= Date.now()) {
      return { success: false, error: 'Android push job lease expired.' };
    }
    const batch = await Promise.all(
      recipients.slice(offset, offset + 10).map(async (device) => {
        const devicePlatform: 'android' | 'web' = device.platform === 'web' ? 'web' : 'android';
        const message = buildFcmMessageForDevice({
          token: device.token,
          platform: devicePlatform,
          payload,
          organizationId,
          alertId: job.id,
          eventType,
        });
        const response = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
          method: 'POST',
          signal: AbortSignal.timeout(4000),
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message }),
        });
        const body = (await response.json()) as {
          name?: string;
          error?: { status?: string; message?: string; details?: Array<{ errorCode?: string }> };
        };
        if (response.ok) {
          if (body.name) deliveredCount++;
          return Boolean(body.name);
        }
        if (!isTokenInvalidError(body)) {
          failedCount++;
          lastErrorCode = body.error?.status || 'FCM_DELIVERY_FAILED';
          return false;
        }
        const { error: revokeError } = await supabaseAdmin
          .from('mobile_push_devices')
          .update({ enabled: false, revoked_at: new Date().toISOString() })
          .eq('platform', devicePlatform)
          .eq('token', device.token)
          .eq('user_id', device.user_id)
          .eq('organization_id', organizationId)
          .eq('updated_at', device.updated_at)
          .is('revoked_at', null);
        if (!revokeError) revokedCount++;
        return !revokeError;
      })
    );
    if (batch.some((result) => !result)) {
      await PushNotificationService.recordDeliveryLog({
        organizationId,
        jobId: job.id,
        eventType,
        dedupeKey: job.idempotencyKey ?? undefined,
        attemptedCount: recipients.length,
        deliveredCount,
        revokedCount,
        failedCount,
        status: deliveredCount > 0 ? 'partial' : 'failed',
        errorCode: lastErrorCode,
      });
      return { success: false, error: 'Firebase did not accept an Android alert.' };
    }
  }

  await PushNotificationService.recordDeliveryLog({
    organizationId,
    jobId: job.id,
    eventType,
    dedupeKey: job.idempotencyKey ?? undefined,
    attemptedCount: recipients.length,
    deliveredCount,
    revokedCount,
    failedCount: 0,
    status: 'dispatched',
  });

  return { success: true };
}

export async function sendAndroidAppUpdateAnnouncement(params: {
  versionCode: number;
  versionName: string;
  updatePolicy: 'optional' | 'mandatory';
  title?: string;
  body?: string;
}): Promise<{
  success: boolean;
  attempted: number;
  delivered: number;
  revoked: number;
  failed: number;
  error?: string;
}> {
  const source = process.env.FCM_SERVICE_ACCOUNT_JSON;
  if (!source || !isSupabaseAdminConfigured) {
    return {
      success: false,
      attempted: 0,
      delivered: 0,
      revoked: 0,
      failed: 0,
      error: 'Firebase push provider or database is unavailable.',
    };
  }

  const PAGE_SIZE = 500;
  const devices: Array<{ token: string; user_id: string; organization_id: string; updated_at: string }> = [];
  for (let page = 0; page < 20; page++) {
    const { data: batch, error } = await supabaseAdmin
      .from('mobile_push_devices')
      .select('token,user_id,organization_id,updated_at')
      .eq('platform', 'android')
      .eq('enabled', true)
      .is('revoked_at', null)
      .order('updated_at', { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

    if (error) {
      return {
        success: false,
        attempted: devices.length,
        delivered: 0,
        revoked: 0,
        failed: 0,
        error: 'Could not query registered Android devices.',
      };
    }
    if (!batch?.length) break;
    devices.push(...(batch as typeof devices));
    if (batch.length < PAGE_SIZE) break;
  }

  if (!devices.length) {
    return { success: true, attempted: 0, delivered: 0, revoked: 0, failed: 0 };
  }

  const { project, token } = await authorizeFirebase(source);
  const safeTitle = (
    params.title?.trim() ||
    (params.updatePolicy === 'mandatory'
      ? `Required StarX Flow update (${params.versionName})`
      : `StarX Flow ${params.versionName} available`)
  ).slice(0, 80);
  const safeBody = (
    params.body?.trim() ||
    `Build ${params.versionCode} is ready in Settings -> Application Updates.`
  ).slice(0, 160);
  const alertId = `app_update_b${params.versionCode}_${Date.now().toString(36)}`.slice(0, 80);

  let delivered = 0;
  let revoked = 0;
  let failed = 0;

  for (let offset = 0; offset < devices.length; offset += 10) {
    await Promise.all(
      devices.slice(offset, offset + 10).map(async (device) => {
        if (!isValidUuid(device.organization_id)) return;
        const response = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
          method: 'POST',
          signal: AbortSignal.timeout(4000),
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token: device.token,
              data: {
                title: safeTitle,
                body: safeBody,
                organizationId: device.organization_id,
                route: 'starxflow://settings',
                alertId,
                eventType: 'app_update',
                category: 'security',
              },
              android: {
                priority: params.updatePolicy === 'mandatory' ? 'high' : 'normal',
                ttl: '86400s',
              },
            },
          }),
        });
        const body = (await response.json()) as {
          name?: string;
          error?: { status?: string; message?: string; details?: Array<{ errorCode?: string }> };
        };
        if (response.ok && body.name) {
          delivered++;
          return;
        }
        if (isTokenInvalidError(body)) {
          const { error: revokeError } = await supabaseAdmin
            .from('mobile_push_devices')
            .update({ enabled: false, revoked_at: new Date().toISOString() })
            .eq('platform', 'android')
            .eq('token', device.token)
            .eq('user_id', device.user_id)
            .eq('organization_id', device.organization_id)
            .eq('updated_at', device.updated_at)
            .is('revoked_at', null);
          if (!revokeError) revoked++;
          return;
        }
        failed++;
      }),
    );
  }

  return {
    success: failed === 0 || delivered > 0,
    attempted: devices.length,
    delivered,
    revoked,
    failed,
  };
}
