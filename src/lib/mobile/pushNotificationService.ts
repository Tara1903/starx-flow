/**
 * StarX-Flow Mobile Push Notification Service
 * Handles workspace-scoped device token registration, sign-out revocation,
 * user/workspace notification preferences, privacy-safe payload formatting,
 * and the workspace-scoped in-app notification feed.
 * Sensitive health intake details, access tokens, and private staff notes
 * are never included in push notification payloads.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { isValidUuid } from '../crm/organizationHelper';

export type PushPlatform = 'android' | 'ios' | 'web';
export type PushPreviewMode = 'privacy_safe' | 'standard';

export type PushEventType =
  | 'inbox_message'
  | 'human_handoff'
  | 'unread_inbox_activity'
  | 'appointment_update'
  | 'appointment_reminder'
  | 'lead_created'
  | 'task_assigned'
  | 'order_update'
  | 'workflow_event'
  | 'automation_failure'
  | 'agent_fleet_alert'
  | 'security_alert'
  | 'intake_submitted';

export type PushNotificationCategory =
  | 'inbox'
  | 'calendar'
  | 'crm'
  | 'operations'
  | 'security';

export interface MobileNotificationPreferences {
  enabled: boolean;
  previewMode: PushPreviewMode;
  notifyInbox: boolean;
  notifyHandoffs: boolean;
  notifyBookings: boolean;
  notifyLeads: boolean;
  notifyTasks: boolean;
  notifyOrders: boolean;
  notifyWorkflows: boolean;
  notifyAgents: boolean;
  notifySecurity: boolean;
  activeDevicesCount: number;
}

export const DEFAULT_MOBILE_NOTIFICATION_PREFERENCES: MobileNotificationPreferences = {
  enabled: true,
  previewMode: 'privacy_safe',
  notifyInbox: true,
  notifyHandoffs: true,
  notifyBookings: true,
  notifyLeads: true,
  notifyTasks: true,
  notifyOrders: true,
  notifyWorkflows: true,
  notifyAgents: true,
  notifySecurity: true,
  activeDevicesCount: 0,
};

export interface SafePushPayload {
  title: string;
  body: string;
  deepLinkRoute: string;
  eventType: PushEventType;
  category: PushNotificationCategory;
  channel?: string | null;
  organizationId: string;
  redacted: boolean;
}

export interface MobileNotificationFeedItem {
  id: string;
  organizationId: string;
  eventType: string;
  category: string;
  channel: string | null;
  title: string;
  body: string;
  deepLinkRoute: string;
  entityId: string | null;
  redacted: boolean;
  readAt: string | null;
  createdAt: string;
}

const VALID_ROUTE_PATTERN = /^[a-z0-9_-]{1,64}$/i;
const ALLOWED_CHANNELS = new Set(['WhatsApp', 'Instagram', 'Messenger', 'Email', 'Web', 'System']);

function sanitizeChannelLabel(channel?: string | null): string | null {
  if (!channel) return null;
  const normalized = channel.trim().toLowerCase();
  switch (normalized) {
    case 'whatsapp':
      return 'WhatsApp';
    case 'instagram':
      return 'Instagram';
    case 'messenger':
      return 'Messenger';
    case 'email':
      return 'Email';
    case 'web':
    case 'web_chat':
      return 'Web';
    default:
      return ALLOWED_CHANNELS.has(channel.trim()) ? channel.trim() : null;
  }
}

export function resolveEventCategory(eventType: PushEventType): PushNotificationCategory {
  switch (eventType) {
    case 'inbox_message':
    case 'human_handoff':
    case 'unread_inbox_activity':
      return 'inbox';
    case 'appointment_update':
    case 'appointment_reminder':
    case 'intake_submitted':
      return 'calendar';
    case 'lead_created':
    case 'task_assigned':
    case 'order_update':
      return 'crm';
    case 'workflow_event':
    case 'automation_failure':
    case 'agent_fleet_alert':
      return 'operations';
    case 'security_alert':
      return 'security';
  }
}

function resolveDeepLinkTab(eventType: PushEventType): string {
  switch (eventType) {
    case 'inbox_message':
    case 'human_handoff':
    case 'unread_inbox_activity':
      return 'inbox';
    case 'appointment_update':
    case 'appointment_reminder':
    case 'intake_submitted':
      return 'calendar';
    case 'lead_created':
    case 'task_assigned':
    case 'order_update':
      return 'crm';
    case 'workflow_event':
    case 'automation_failure':
      return 'automation';
    case 'agent_fleet_alert':
      return 'agents';
    case 'security_alert':
    default:
      return 'dashboard';
  }
}

/**
 * Formats push notifications safely for mobile lock screens.
 * Special-category health intake events, security alerts, and privacy_safe mode
 * strip customer names, PII, private notes, and raw message text.
 */
export function formatSafeNotificationPayload(params: {
  eventType: PushEventType;
  previewMode?: PushPreviewMode;
  organizationId: string;
  entityId?: string | null;
  channel?: string | null;
  subAction?: string | null;
  customerName?: string | null;
  previewText?: string | null;
}): SafePushPayload {
  const mode: PushPreviewMode = params.previewMode || 'privacy_safe';
  const safeEntity = params.entityId && VALID_ROUTE_PATTERN.test(params.entityId) ? params.entityId : null;
  const tab = resolveDeepLinkTab(params.eventType);
  const category = resolveEventCategory(params.eventType);
  const safeChannel = sanitizeChannelLabel(params.channel);

  const deepLinkRoute = safeEntity ? `starxflow://${tab}/${safeEntity}` : `starxflow://${tab}`;

  // Health intake & security alerts MUST NEVER expose clinical content, tokens, or PII in push payloads.
  if (params.eventType === 'intake_submitted') {
    return {
      title: 'Pre-visit intake received',
      body: 'Open StarX Flow on an authorized admin session to review intake status.',
      deepLinkRoute,
      eventType: params.eventType,
      category,
      channel: safeChannel,
      organizationId: params.organizationId,
      redacted: true,
    };
  }

  if (params.eventType === 'security_alert') {
    return {
      title: 'Workspace security update',
      body: 'Open StarX Flow to review recent account or workspace security activity.',
      deepLinkRoute,
      eventType: params.eventType,
      category,
      channel: 'System',
      organizationId: params.organizationId,
      redacted: true,
    };
  }

  if (mode === 'privacy_safe') {
    const chLabel = safeChannel ? `${safeChannel} ` : '';
    const map: Record<Exclude<PushEventType, 'intake_submitted' | 'security_alert'>, { title: string; body: string }> = {
      inbox_message: {
        title: safeChannel ? `New ${safeChannel} message` : 'New customer message',
        body: 'Open StarX Flow to view the conversation in your workspace inbox.',
      },
      human_handoff: {
        title: 'Human handoff requested',
        body: `An AI agent escalated a ${chLabel.toLowerCase()}conversation for staff review.`,
      },
      unread_inbox_activity: {
        title: 'Unread inbox activity',
        body: 'There is pending conversation activity awaiting staff response.',
      },
      appointment_update: {
        title:
          params.subAction === 'cancelled'
            ? 'Appointment cancelled'
            : params.subAction === 'rescheduled'
              ? 'Appointment rescheduled'
              : 'Calendar update',
        body: 'An appointment in your workspace schedule was updated.',
      },
      appointment_reminder: {
        title: 'Upcoming appointment reminder',
        body: 'You have an upcoming scheduled appointment in your workspace.',
      },
      lead_created: {
        title: 'New lead captured',
        body: 'A new lead was added to your workspace pipeline.',
      },
      task_assigned: {
        title: 'Task assigned to you',
        body: 'A workspace task was assigned for your follow-up.',
      },
      order_update: {
        title: 'Order status updated',
        body: 'An order in your workspace has a new fulfillment update.',
      },
      workflow_event: {
        title: 'Automation workflow event',
        body: 'An active workspace workflow triggered an operational update.',
      },
      automation_failure: {
        title: 'Automation workflow alert',
        body: 'A workspace automation step requires attention.',
      },
      agent_fleet_alert: {
        title: 'AI Workforce alert',
        body: 'An autonomous AI agent reported an event requiring review.',
      },
    };
    return {
      ...map[params.eventType],
      deepLinkRoute,
      eventType: params.eventType,
      category,
      channel: safeChannel,
      organizationId: params.organizationId,
      redacted: true,
    };
  }

  const label = params.customerName?.trim() || 'Customer';
  const snippet = (params.previewText || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  if (params.eventType === 'human_handoff') {
    return {
      title: `Handoff needed: ${label}`,
      body: snippet || 'Staff follow-up requested in inbox.',
      deepLinkRoute,
      eventType: params.eventType,
      category,
      channel: safeChannel,
      organizationId: params.organizationId,
      redacted: false,
    };
  }
  if (params.eventType === 'appointment_update' || params.eventType === 'appointment_reminder') {
    return {
      title:
        params.eventType === 'appointment_reminder'
          ? `Reminder: ${label}`
          : `Booking update: ${label}`,
      body: snippet || 'Check workspace calendar for updated time and status.',
      deepLinkRoute,
      eventType: params.eventType,
      category,
      channel: safeChannel,
      organizationId: params.organizationId,
      redacted: false,
    };
  }
  if (params.eventType === 'lead_created' || params.eventType === 'task_assigned' || params.eventType === 'order_update') {
    const titleMap = {
      lead_created: `New lead: ${label}`,
      task_assigned: 'Task assigned',
      order_update: `Order update: ${label}`,
    };
    return {
      title: titleMap[params.eventType],
      body: snippet || 'Open CRM workspace for details.',
      deepLinkRoute,
      eventType: params.eventType,
      category,
      channel: safeChannel,
      organizationId: params.organizationId,
      redacted: false,
    };
  }
  if (
    params.eventType === 'workflow_event' ||
    params.eventType === 'automation_failure' ||
    params.eventType === 'agent_fleet_alert'
  ) {
    const titleMap = {
      workflow_event: 'Workflow completed',
      automation_failure: 'Automation failure',
      agent_fleet_alert: 'AI Fleet alert',
    };
    return {
      title: titleMap[params.eventType],
      body: snippet || 'Open StarX Flow operations center for status.',
      deepLinkRoute,
      eventType: params.eventType,
      category,
      channel: safeChannel,
      organizationId: params.organizationId,
      redacted: false,
    };
  }
  return {
    title: safeChannel ? `${safeChannel} message from ${label}` : `Message from ${label}`,
    body: snippet || 'New inbound message received.',
    deepLinkRoute,
    eventType: params.eventType,
    category,
    channel: safeChannel,
    organizationId: params.organizationId,
    redacted: false,
  };
}

export class PushNotificationService {
  static async getPreferences(params: {
    userId: string;
    organizationId?: string | null;
  }): Promise<MobileNotificationPreferences> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.userId)) {
      return { ...DEFAULT_MOBILE_NOTIFICATION_PREFERENCES };
    }

    let query = supabaseAdmin
      .from('mobile_push_devices')
      .select(
        'enabled, preview_mode, notify_inbox, notify_handoffs, notify_bookings, notify_leads, notify_tasks, notify_orders, notify_workflows, notify_agents, notify_security, revoked_at'
      )
      .eq('user_id', params.userId)
      .is('revoked_at', null);

    query =
      isValidUuid(params.organizationId) && params.organizationId !== params.userId
        ? query.eq('organization_id', params.organizationId)
        : query.is('organization_id', null);

    const { data, error } = await query;
    if (error || !data || data.length === 0) {
      return { ...DEFAULT_MOBILE_NOTIFICATION_PREFERENCES };
    }

    const primary = data[0] as Record<string, unknown>;
    return {
      enabled: primary.enabled !== false,
      previewMode: primary.preview_mode === 'standard' ? 'standard' : 'privacy_safe',
      notifyInbox: primary.notify_inbox !== false,
      notifyHandoffs: primary.notify_handoffs !== false,
      notifyBookings: primary.notify_bookings !== false,
      notifyLeads: primary.notify_leads !== false,
      notifyTasks: primary.notify_tasks !== false,
      notifyOrders: primary.notify_orders !== false,
      notifyWorkflows: primary.notify_workflows !== false,
      notifyAgents: primary.notify_agents !== false,
      notifySecurity: primary.notify_security !== false,
      activeDevicesCount: data.length,
    };
  }

  static async updatePreferences(params: {
    userId: string;
    organizationId?: string | null;
    enabled?: boolean;
    previewMode?: PushPreviewMode;
    notifyInbox?: boolean;
    notifyHandoffs?: boolean;
    notifyBookings?: boolean;
    notifyLeads?: boolean;
    notifyTasks?: boolean;
    notifyOrders?: boolean;
    notifyWorkflows?: boolean;
    notifyAgents?: boolean;
    notifySecurity?: boolean;
  }): Promise<MobileNotificationPreferences> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.userId)) {
      return {
        ...DEFAULT_MOBILE_NOTIFICATION_PREFERENCES,
        ...(params.enabled !== undefined ? { enabled: params.enabled } : {}),
        ...(params.previewMode !== undefined ? { previewMode: params.previewMode } : {}),
        ...(params.notifyInbox !== undefined ? { notifyInbox: params.notifyInbox } : {}),
        ...(params.notifyHandoffs !== undefined ? { notifyHandoffs: params.notifyHandoffs } : {}),
        ...(params.notifyBookings !== undefined ? { notifyBookings: params.notifyBookings } : {}),
        ...(params.notifyLeads !== undefined ? { notifyLeads: params.notifyLeads } : {}),
        ...(params.notifyTasks !== undefined ? { notifyTasks: params.notifyTasks } : {}),
        ...(params.notifyOrders !== undefined ? { notifyOrders: params.notifyOrders } : {}),
        ...(params.notifyWorkflows !== undefined ? { notifyWorkflows: params.notifyWorkflows } : {}),
        ...(params.notifyAgents !== undefined ? { notifyAgents: params.notifyAgents } : {}),
        ...(params.notifySecurity !== undefined ? { notifySecurity: params.notifySecurity } : {}),
      };
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (params.enabled !== undefined) patch.enabled = params.enabled;
    if (params.previewMode !== undefined) patch.preview_mode = params.previewMode;
    if (params.notifyInbox !== undefined) patch.notify_inbox = params.notifyInbox;
    if (params.notifyHandoffs !== undefined) patch.notify_handoffs = params.notifyHandoffs;
    if (params.notifyBookings !== undefined) patch.notify_bookings = params.notifyBookings;
    if (params.notifyLeads !== undefined) patch.notify_leads = params.notifyLeads;
    if (params.notifyTasks !== undefined) patch.notify_tasks = params.notifyTasks;
    if (params.notifyOrders !== undefined) patch.notify_orders = params.notifyOrders;
    if (params.notifyWorkflows !== undefined) patch.notify_workflows = params.notifyWorkflows;
    if (params.notifyAgents !== undefined) patch.notify_agents = params.notifyAgents;
    if (params.notifySecurity !== undefined) patch.notify_security = params.notifySecurity;

    const update = supabaseAdmin
      .from('mobile_push_devices')
      .update(patch)
      .eq('user_id', params.userId)
      .is('revoked_at', null);
    const { error } = await (isValidUuid(params.organizationId) && params.organizationId !== params.userId
      ? update.eq('organization_id', params.organizationId)
      : update.is('organization_id', null));

    if (error) {
      throw new Error('Could not update notification preferences.');
    }

    return this.getPreferences({
      userId: params.userId,
      organizationId: params.organizationId,
    });
  }

  static async revokeDevices(params: {
    userId: string;
    token?: string;
    platform?: PushPlatform;
    allForUser?: boolean;
  }): Promise<number> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.userId)) {
      return 0;
    }

    let query = supabaseAdmin
      .from('mobile_push_devices')
      .update({
        enabled: false,
        revoked_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', params.userId)
      .is('revoked_at', null);

    if (!params.allForUser) {
      if (!params.token || !params.platform) {
        throw new Error('token and platform are required unless allForUser is true');
      }
      query = query.eq('token', params.token).eq('platform', params.platform);
    }

    const { data, error } = await query.select('token');
    if (error) {
      throw new Error('Could not revoke device notification registration.');
    }
    return data?.length || 0;
  }

  static async recordFeedItem(params: {
    organizationId: string;
    targetUserId?: string | null;
    entityId?: string | null;
    dedupeKey: string;
    payload: SafePushPayload;
  }): Promise<void> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.organizationId)) return;
    if (process.env.SUPABASE_URL?.startsWith('http://127.0.0.1:9')) return;
    try {
      await supabaseAdmin.from('mobile_notification_feed').upsert(
        {
          organization_id: params.organizationId,
          target_user_id: isValidUuid(params.targetUserId) ? params.targetUserId : null,
          event_type: params.payload.eventType,
          category: params.payload.category,
          channel: params.payload.channel ?? null,
          title: params.payload.title,
          body: params.payload.body,
          deep_link_route: params.payload.deepLinkRoute,
          entity_id: params.entityId ?? null,
          dedupe_key: params.dedupeKey,
          redacted: params.payload.redacted,
        },
        { onConflict: 'dedupe_key', ignoreDuplicates: true }
      );
    } catch {
      // Non-blocking audit/feed write
    }
  }

  static async listFeed(params: {
    userId: string;
    organizationId: string;
    limit?: number;
  }): Promise<{ items: MobileNotificationFeedItem[]; unreadCount: number }> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.userId) || !isValidUuid(params.organizationId)) {
      return { items: [], unreadCount: 0 };
    }
    const maxRows = Math.min(Math.max(params.limit ?? 30, 1), 100);
    const { data, error } = await supabaseAdmin
      .from('mobile_notification_feed')
      .select('id, organization_id, target_user_id, event_type, category, channel, title, body, deep_link_route, entity_id, redacted, read_at, created_at')
      .eq('organization_id', params.organizationId)
      .or(`target_user_id.is.null,target_user_id.eq.${params.userId}`)
      .order('created_at', { ascending: false })
      .limit(maxRows);

    if (error || !data) {
      return { items: [], unreadCount: 0 };
    }

    const items: MobileNotificationFeedItem[] = data.map((row: any) => ({
      id: row.id,
      organizationId: row.organization_id,
      eventType: row.event_type,
      category: row.category || 'operations',
      channel: row.channel ?? null,
      title: row.title,
      body: row.body,
      deepLinkRoute: row.deep_link_route,
      entityId: row.entity_id ?? null,
      redacted: row.redacted !== false,
      readAt: row.read_at ?? null,
      createdAt: row.created_at,
    }));

    return {
      items,
      unreadCount: items.filter((item) => !item.readAt).length,
    };
  }

  static async markFeedRead(params: {
    userId: string;
    organizationId: string;
    notificationId?: string | null;
    markAll?: boolean;
  }): Promise<number> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.userId) || !isValidUuid(params.organizationId)) {
      return 0;
    }
    const now = new Date().toISOString();
    let query = supabaseAdmin
      .from('mobile_notification_feed')
      .update({ read_at: now })
      .eq('organization_id', params.organizationId)
      .or(`target_user_id.is.null,target_user_id.eq.${params.userId}`)
      .is('read_at', null);

    if (!params.markAll) {
      if (!params.notificationId || !isValidUuid(params.notificationId)) {
        return 0;
      }
      query = query.eq('id', params.notificationId);
    }

    const { data, error } = await query.select('id');
    if (error || !data) return 0;
    return data.length;
  }

  static async recordDeliveryLog(params: {
    organizationId: string;
    jobId?: string;
    eventType: string;
    dedupeKey?: string;
    attemptedCount: number;
    deliveredCount: number;
    revokedCount: number;
    failedCount: number;
    status: 'queued' | 'dispatched' | 'partial' | 'suppressed' | 'rate_limited' | 'failed';
    errorCode?: string | null;
  }): Promise<void> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.organizationId)) return;
    if (process.env.SUPABASE_URL?.startsWith('http://127.0.0.1:9')) return;
    try {
      await supabaseAdmin.from('mobile_push_delivery_logs').insert({
        organization_id: params.organizationId,
        job_id: params.jobId ?? null,
        event_type: params.eventType,
        dedupe_key: params.dedupeKey ?? null,
        attempted_count: params.attemptedCount,
        delivered_count: params.deliveredCount,
        revoked_count: params.revokedCount,
        failed_count: params.failedCount,
        status: params.status,
        error_code: params.errorCode ?? null,
      });
    } catch {
      // Non-blocking audit log
    }
  }
}
