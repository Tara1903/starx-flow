import { createSign } from 'node:crypto';
import { isValidUuid } from '../crm/organizationHelper';
import { ReceptionistJobScheduler, type ReceptionistJob } from '../jobs/receptionistJobScheduler';
import { isSupabaseAdminConfigured, supabaseAdmin } from '../supabaseAdmin';
import { formatSafeNotificationPayload } from './pushNotificationService';

type AndroidAlertType = 'inbox_message' | 'human_handoff' | 'appointment_update';

function isAndroidAlertType(value: unknown): value is AndroidAlertType {
  return value === 'inbox_message' || value === 'human_handoff' || value === 'appointment_update';
}

const preferences = {
  inbox_message: 'notify_inbox',
  human_handoff: 'notify_handoffs',
  appointment_update: 'notify_bookings',
} as const;

const oauthUrl = 'https://oauth2.googleapis.com/token';
let cachedAccess: { source: string; token: string; expiresAt: number } | undefined;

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
    iss: account.client_email, aud: oauthUrl, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    iat: issued, exp: issued + 3600,
  });
  const unsigned = `${encode({ typ: 'JWT', alg: 'RS256' })}.${claims}`;
  const signed = createSign('RSA-SHA256').update(unsigned).sign(account.private_key).toString('base64url');
  const response = await fetch(oauthUrl, {
    method: 'POST', signal: AbortSignal.timeout(4000),
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signed}` }),
  });
  const body = await response.json() as { access_token?: string; expires_in?: number };
  if (!response.ok || !body.access_token) throw new Error('Firebase push authorization failed.');
  cachedAccess = { source, token: body.access_token, expiresAt: Date.now() + (body.expires_in || 3600) * 1000 };
  return { project, token: body.access_token };
}

export async function queueAndroidAlert(params: {
  organizationId: string;
  entityId: string;
  eventId: string;
  eventType: AndroidAlertType;
}) {
  if (!process.env.FCM_SERVICE_ACCOUNT_JSON || !isSupabaseAdminConfigured ||
      !isValidUuid(params.organizationId) || !isValidUuid(params.entityId)) return;
  await ReceptionistJobScheduler.scheduleJob({
    organizationId: params.organizationId,
    targetId: params.entityId,
    jobType: 'delayed_notification',
    channel: 'web',
    recipient: 'workspace-android',
    payload: { androidAlertType: params.eventType },
    idempotencyKey: `android-push:${params.eventType}:${params.eventId}`,
  });
}

export async function sendAndroidAlert(job: ReceptionistJob) {
  const source = process.env.FCM_SERVICE_ACCOUNT_JSON;
  const eventType: unknown = job.payload?.androidAlertType;
  if (!source || !isSupabaseAdminConfigured) return { success: false, error: 'Android push provider is unavailable.' };
  if (!isAndroidAlertType(eventType) || !isValidUuid(job.organizationId) || !isValidUuid(job.targetId)) {
    return { success: false, error: 'Android push alert is invalid.' };
  }
  const { organizationId } = job;
  const { data: devices, error } = await supabaseAdmin.from('mobile_push_devices')
    .select('token,user_id,updated_at').eq('organization_id', organizationId).eq('platform', 'android')
    .eq('enabled', true).eq(preferences[eventType], true).is('revoked_at', null);
  if (error) return { success: false, error: 'Could not load registered Android devices.' };
  if (!devices?.length) return { success: true, suppressed: true };
  const { data: members, error: membershipError } = await supabaseAdmin.from('organization_members')
    .select('user_id').eq('organization_id', organizationId);
  if (membershipError) return { success: false, error: 'Could not verify Android push recipients.' };
  const authorized = new Set((members ?? []).map(row => row.user_id));
  const recipients = devices.filter(device => authorized.has(device.user_id));
  if (!recipients.length) return { success: true, suppressed: true };
  const { project, token } = await authorizeFirebase(source);
  const payload = formatSafeNotificationPayload({ organizationId, entityId: job.targetId, eventType });

  for (let offset = 0; offset < recipients.length; offset += 10) {
    if (Date.parse(job.claimExpiresAt ?? '') <= Date.now()) {
      return { success: false, error: 'Android push job lease expired.' };
    }
    const batch = await Promise.all(recipients.slice(offset, offset + 10).map(async device => {
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
        method: 'POST', signal: AbortSignal.timeout(4000),
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: {
          token: device.token,
          data: {
            title: payload.title, body: payload.body, organizationId,
            route: payload.deepLinkRoute, alertId: job.id, eventType,
          },
          android: { priority: 'high', ttl: '900s' },
        } }),
      });
      const body = await response.json() as { name?: string; error?: { details?: Array<{ errorCode?: string }> } };
      if (response.ok) return Boolean(body.name);
      if (!body.error?.details?.some(detail => detail.errorCode === 'UNREGISTERED')) return false;
      const { error: revokeError } = await supabaseAdmin.from('mobile_push_devices')
        .update({ enabled: false, revoked_at: new Date().toISOString() })
        .eq('platform', 'android').eq('token', device.token).eq('user_id', device.user_id)
        .eq('organization_id', organizationId).eq('updated_at', device.updated_at).is('revoked_at', null);
      return !revokeError;
    }));
    if (batch.some(result => !result)) return { success: false, error: 'Firebase did not accept an Android alert.' };
  }
  return { success: true };
}
