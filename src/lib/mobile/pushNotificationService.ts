/**
 * StarX-Flow Mobile Push Notification Service
 * Handles workspace-scoped device token registration, sign-out revocation,
 * user/workspace notification preferences, and privacy-safe payload formatting.
 * Sensitive health intake details are never included in push notification payloads.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { isValidUuid } from '../crm/organizationHelper';

export type PushPlatform = 'android' | 'ios';
export type PushPreviewMode = 'privacy_safe' | 'standard';

export interface MobileNotificationPreferences {
  enabled: boolean;
  previewMode: PushPreviewMode;
  notifyInbox: boolean;
  notifyHandoffs: boolean;
  notifyBookings: boolean;
  activeDevicesCount: number;
}

export const DEFAULT_MOBILE_NOTIFICATION_PREFERENCES: MobileNotificationPreferences = {
  enabled: true,
  previewMode: 'privacy_safe',
  notifyInbox: true,
  notifyHandoffs: true,
  notifyBookings: true,
  activeDevicesCount: 0,
};

export interface SafePushPayload {
  title: string;
  body: string;
  deepLinkRoute: string;
  eventType: 'inbox_message' | 'human_handoff' | 'appointment_update' | 'intake_submitted';
  organizationId: string;
  redacted: boolean;
}

const VALID_ROUTE_PATTERN = /^[a-z0-9_-]{1,64}$/i;

/**
 * Formats push notifications safely for mobile lock screens.
 * Special-category health intake events and privacy_safe mode strip customer names and message text.
 */
export function formatSafeNotificationPayload(params: {
  eventType: 'inbox_message' | 'human_handoff' | 'appointment_update' | 'intake_submitted';
  previewMode?: PushPreviewMode;
  organizationId: string;
  entityId?: string | null;
  customerName?: string | null;
  previewText?: string | null;
}): SafePushPayload {
  const mode: PushPreviewMode = params.previewMode || 'privacy_safe';
  const safeEntity = params.entityId && VALID_ROUTE_PATTERN.test(params.entityId) ? params.entityId : null;

  let tab = 'dashboard';
  if (params.eventType === 'inbox_message' || params.eventType === 'human_handoff') {
    tab = 'inbox';
  } else if (params.eventType === 'appointment_update' || params.eventType === 'intake_submitted') {
    tab = 'calendar';
  }

  const deepLinkRoute = safeEntity ? `starxflow://${tab}/${safeEntity}` : `starxflow://${tab}`;

  // Health intake notifications must NEVER expose clinical/health content or PII in push notifications.
  if (params.eventType === 'intake_submitted') {
    return {
      title: 'Pre-visit intake received',
      body: 'Open StarX Flow on an authorized admin session to review intake status.',
      deepLinkRoute,
      eventType: params.eventType,
      organizationId: params.organizationId,
      redacted: true,
    };
  }

  if (mode === 'privacy_safe') {
    const map = {
      inbox_message: {
        title: 'New customer message',
        body: 'Open StarX Flow to view the conversation in your workspace inbox.',
      },
      human_handoff: {
        title: 'Human handoff requested',
        body: 'An AI agent escalated a conversation for staff review.',
      },
      appointment_update: {
        title: 'Calendar update',
        body: 'An appointment in your workspace schedule was updated.',
      },
    };
    return {
      ...map[params.eventType],
      deepLinkRoute,
      eventType: params.eventType,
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
      organizationId: params.organizationId,
      redacted: false,
    };
  }
  if (params.eventType === 'appointment_update') {
    return {
      title: `Booking update: ${label}`,
      body: snippet || 'Check workspace calendar for updated time and status.',
      deepLinkRoute,
      eventType: params.eventType,
      organizationId: params.organizationId,
      redacted: false,
    };
  }
  return {
    title: `Message from ${label}`,
    body: snippet || 'New inbound message received.',
    deepLinkRoute,
    eventType: params.eventType,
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
      .select('enabled, preview_mode, notify_inbox, notify_handoffs, notify_bookings, revoked_at')
      .eq('user_id', params.userId)
      .is('revoked_at', null);

    query = isValidUuid(params.organizationId) && params.organizationId !== params.userId
      ? query.eq('organization_id', params.organizationId)
      : query.is('organization_id', null);

    const { data, error } = await query;
    if (error || !data || data.length === 0) {
      return { ...DEFAULT_MOBILE_NOTIFICATION_PREFERENCES };
    }

    const primary = data[0];
    return {
      enabled: primary.enabled !== false,
      previewMode: primary.preview_mode === 'standard' ? 'standard' : 'privacy_safe',
      notifyInbox: primary.notify_inbox !== false,
      notifyHandoffs: primary.notify_handoffs !== false,
      notifyBookings: primary.notify_bookings !== false,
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
  }): Promise<MobileNotificationPreferences> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.userId)) {
      return {
        ...DEFAULT_MOBILE_NOTIFICATION_PREFERENCES,
        ...(params.enabled !== undefined ? { enabled: params.enabled } : {}),
        ...(params.previewMode !== undefined ? { previewMode: params.previewMode } : {}),
        ...(params.notifyInbox !== undefined ? { notifyInbox: params.notifyInbox } : {}),
        ...(params.notifyHandoffs !== undefined ? { notifyHandoffs: params.notifyHandoffs } : {}),
        ...(params.notifyBookings !== undefined ? { notifyBookings: params.notifyBookings } : {}),
      };
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (params.enabled !== undefined) patch.enabled = params.enabled;
    if (params.previewMode !== undefined) patch.preview_mode = params.previewMode;
    if (params.notifyInbox !== undefined) patch.notify_inbox = params.notifyInbox;
    if (params.notifyHandoffs !== undefined) patch.notify_handoffs = params.notifyHandoffs;
    if (params.notifyBookings !== undefined) patch.notify_bookings = params.notifyBookings;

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
}
