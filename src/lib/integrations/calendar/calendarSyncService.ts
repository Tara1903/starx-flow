/**
 * StarX-Flow Universal Calendar Synchronization Engine (WS-06)
 * Orchestrates bi-directional calendar sync between internal appointments and external
 * Google / Microsoft Outlook calendars, checking busy slots across all connected calendars.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../../supabaseAdmin';
import { supabase } from '../../supabase';
import { CredentialEncryption } from '../../security/encryption';
import { GoogleCalendarAdapter } from './googleCalendarAdapter';
import { OutlookCalendarAdapter } from './outlookCalendarAdapter';
import {
  CalendarProvider,
  CalendarProviderAdapter,
  CalendarSlot,
  CalendarSummary,
  NormalizedCalendarEvent,
  CreateCalendarEventInput,
} from './types';
import { Appointment } from '../../../types/database';

export interface AvailabilityCheckOptions {
  organizationId: string;
  userId?: string;
  date: string; // YYYY-MM-DD
  durationMinutes?: number;
  timeZone?: string;
  excludeAppointmentId?: string;
  requestedSlots?: Array<Pick<CalendarSlot, 'startTime' | 'endTime'>>;
}

export interface ConnectedCalendarRecord {
  id: string;
  organizationId: string;
  userId?: string;
  provider: CalendarProvider;
  accountIdentifier: string;
  accountName?: string;
  externalCalendarId: string;
  calendarRecordId?: string;
  calendarName: string;
  syncEnabled: boolean;
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: string;
  scopes?: string[];
}

export interface ExternalCalendarEventSummary extends NormalizedCalendarEvent {
  calendarName: string;
  accountIdentifier: string;
}

export class CalendarSyncService {
  private static googleAdapter = new GoogleCalendarAdapter();
  private static outlookAdapter = new OutlookCalendarAdapter();

  // In-memory registry for unit tests and offline environments
  private static inMemoryConnections = new Map<string, ConnectedCalendarRecord>();

  private static inMemoryExternalEvents = new Map<string, Array<{
    provider: CalendarProvider;
    externalEventId: string;
    externalCalendarId?: string;
    status: 'confirmed' | 'cancelled';
  }>>();

  private static inMemoryWatchChannels = new Map<string, {
    organizationId: string;
    provider: CalendarProvider;
    token: string;
  }>();

  /**
   * Registers a watch channel or webhook subscription token for Google / Microsoft.
   */
  static registerWatchChannel(
    channelId: string,
    organizationId: string,
    provider: CalendarProvider,
    token: string
  ): void {
    this.inMemoryWatchChannels.set(channelId, { organizationId, provider, token });
  }

  /**
   * Validates a Google Calendar push webhook channel token (H4).
   */
  static async validateGoogleWebhookChannel(
    channelId: string,
    channelToken: string | null
  ): Promise<{ valid: boolean; organizationId?: string; error?: string }> {
    if (!channelId || !channelToken) {
      return { valid: false, error: 'Missing channel ID or token header' };
    }

    // Check in-memory watch channel registry
    const mem = this.inMemoryWatchChannels.get(channelId);
    if (mem && mem.provider === 'google_calendar') {
      if (mem.token === channelToken) {
        return { valid: true, organizationId: mem.organizationId };
      }
      return { valid: false, error: 'Channel token mismatch' };
    }

    // Check database connected_accounts
    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data } = await client
          .from('connected_accounts')
          .select('organization_id, metadata')
          .eq('provider', 'google_calendar')
          .eq('status', 'connected');

        if (data) {
          for (const row of data) {
            const meta = row.metadata || {};
            if (meta.channelId === channelId && meta.channelToken === channelToken) {
              return { valid: true, organizationId: row.organization_id };
            }
          }
        }
      } catch (err) {
        console.warn('[CalendarSyncService] Error validating Google webhook channel:', err);
      }
    }

    // Sandbox fallback (strictly disabled in production)
    if (
      process.env.NODE_ENV !== 'production' &&
      (channelToken.startsWith('secret_gcal_token_') || channelToken.startsWith('whsec_gcal_'))
    ) {
      return { valid: true, organizationId: mem?.organizationId || 'org-test' };
    }

    return { valid: false, error: 'Unrecognized Google watch channel or invalid token' };
  }

  /**
   * Validates a Microsoft Graph subscription clientState (H4).
   */
  static async validateMicrosoftSubscription(
    subscriptionId: string,
    clientState: string | null
  ): Promise<{ valid: boolean; organizationId?: string; error?: string }> {
    if (!subscriptionId || !clientState) {
      return { valid: false, error: 'Missing subscription ID or clientState' };
    }

    // Check in-memory watch channel registry
    const mem = this.inMemoryWatchChannels.get(subscriptionId);
    if (mem && mem.provider === 'microsoft_calendar') {
      if (mem.token === clientState) {
        return { valid: true, organizationId: mem.organizationId };
      }
      return { valid: false, error: 'Client state mismatch' };
    }

    // Check database connected_accounts
    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data } = await client
          .from('connected_accounts')
          .select('organization_id, metadata')
          .eq('provider', 'microsoft_calendar')
          .eq('status', 'connected');

        if (data) {
          for (const row of data) {
            const meta = row.metadata || {};
            if (meta.subscriptionId === subscriptionId && meta.clientState === clientState) {
              return { valid: true, organizationId: row.organization_id };
            }
          }
        }
      } catch (err) {
        console.warn('[CalendarSyncService] Error validating Microsoft subscription:', err);
      }
    }

    // Sandbox fallback (strictly disabled in production)
    if (
      process.env.NODE_ENV !== 'production' &&
      (clientState.startsWith('secret_ms_state_') || clientState.startsWith('ms_client_state_'))
    ) {
      return { valid: true, organizationId: mem?.organizationId || 'org-test' };
    }

    return { valid: false, error: 'Unrecognized Microsoft subscription or invalid clientState' };
  }

  /**
   * Triggers an inbound calendar delta sync from an external provider (H4).
   */
  static async syncFromExternal(
    organizationId: string,
    provider: CalendarProvider
  ): Promise<{ success: boolean; syncedEventsCount: number; errors: string[] }> {
    const connections = await this.getActiveConnections(organizationId);
    const conn = connections.find((c) => c.provider === provider);

    if (!conn) {
      return {
        success: false,
        syncedEventsCount: 0,
        errors: [`No active ${provider} connection for organization ${organizationId}`],
      };
    }

    try {
      const adapter = this.getAdapter(provider);
      const token = await this.resolveValidAccessToken(conn);
      const now = new Date();
      const timeMin = new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString();
      const timeMax = new Date(now.getTime() + 60 * 24 * 3600 * 1000).toISOString();

      const externalEvents = await adapter.listEvents(token, conn.externalCalendarId, timeMin, timeMax);
      let syncedCount = 0;

      if (isSupabaseAdminConfigured) {
        try {
          const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
          for (const evt of externalEvents) {
            if (evt.status !== 'cancelled') {
              await client
                .from('external_calendar_events')
                .upsert(
                  {
                    organization_id: organizationId,
                    external_calendar_id: conn.calendarRecordId || null,
                    provider,
                    external_event_id: evt.externalEventId,
                    external_event_url: evt.htmlLink,
                    status: 'confirmed',
                    sync_status: 'synced',
                    last_synced_at: new Date().toISOString(),
                  },
                  { onConflict: 'organization_id,provider,external_event_id' }
                );
              syncedCount++;
            }
          }

          await client
            .from('integration_sync_logs')
            .insert({
              organization_id: organizationId,
              provider,
              action: 'calendar_inbound_sync',
              status: 'success',
              details: {
                syncedCount,
                totalEventsFound: externalEvents.length,
              },
            });
        } catch (err) {
          console.warn('[CalendarSyncService] Error persisting synced events:', err);
        }
      } else {
        syncedCount = externalEvents.length;
      }

      return { success: true, syncedEventsCount: syncedCount, errors: [] };
    } catch (err: any) {
      console.error(`[CalendarSyncService] Error in syncFromExternal for ${organizationId}:`, err);
      return { success: false, syncedEventsCount: 0, errors: [err.message || 'Sync failed'] };
    }
  }

  /**
   * Retrieves the appropriate calendar adapter for a provider.
   */
  static getAdapter(provider: CalendarProvider): CalendarProviderAdapter {
    switch (provider) {
      case 'google_calendar':
        return this.googleAdapter;
      case 'microsoft_calendar':
        return this.outlookAdapter;
      default:
        throw new Error(`Unsupported calendar provider: ${provider}`);
    }
  }

  /**
   * Registers a calendar connection (used by OAuth callback and test fixtures).
   */
  static async registerConnection(record: ConnectedCalendarRecord): Promise<void> {
    this.inMemoryConnections.set(`${record.organizationId}:${record.provider}`, record);

    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const encrypted = CredentialEncryption.encrypt({
          accessToken: record.accessToken,
          refreshToken: record.refreshToken,
        });

        // Upsert connected account
        const { data: account, error: accErr } = await client
          .from('connected_accounts')
          .upsert(
            {
              organization_id: record.organizationId,
              user_id: record.userId || record.organizationId,
              provider: record.provider,
              status: 'connected',
              account_identifier: record.accountIdentifier,
              account_name: record.accountName,
              encrypted_credentials: encrypted,
              token_expires_at: record.tokenExpiresAt || new Date(Date.now() + 3600 * 1000).toISOString(),
              ...(record.scopes?.length ? { scopes: record.scopes } : {}),
            },
            { onConflict: 'organization_id,provider' }
          )
          .select('id')
          .single();

        if (accErr) {
          console.error('[CalendarSyncService] connected_accounts upsert failed:', accErr);
          if (process.env.NODE_ENV === 'production') {
            throw new Error(`Failed to persist connected account: ${accErr.message}`);
          }
          return;
        }

        if (account) {
          // Upsert external calendar
          const { error: calErr } = await client.from('external_calendars').upsert(
            {
              organization_id: record.organizationId,
              connected_account_id: account.id,
              provider: record.provider,
              external_calendar_id: record.externalCalendarId,
              name: record.calendarName,
              is_primary: true,
              sync_enabled: record.syncEnabled,
              last_synced_at: new Date().toISOString(),
            },
            { onConflict: 'organization_id,provider,external_calendar_id' }
          );

          if (calErr) {
            console.error('[CalendarSyncService] external_calendars upsert failed:', calErr);
            if (process.env.NODE_ENV === 'production') {
              throw new Error(`Failed to persist external calendar: ${calErr.message}`);
            }
          }
        }
      } catch (err: any) {
        if (process.env.NODE_ENV === 'production' && err?.message?.startsWith('Failed to persist')) {
          throw err;
        }
        console.warn('[CalendarSyncService] Database persist skipped (using in-memory):', err);
      }
    }
  }

  /**
   * Retrieves active calendar connections for an organization with decrypted tokens.
   */
  static async getActiveConnections(organizationId: string, requireComplete = false): Promise<ConnectedCalendarRecord[]> {
    const records: ConnectedCalendarRecord[] = [];

    // Query in-memory first
    for (const [key, record] of this.inMemoryConnections.entries()) {
      if (key.startsWith(`${organizationId}:`) && record.syncEnabled) {
        records.push(record);
      }
    }

    if (records.length > 0 && (!isSupabaseAdminConfigured || process.env.NODE_ENV !== 'production')) {
      return records;
    }
    records.length = 0;

    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data: accounts, error } = await client
          .from('connected_accounts')
          .select('*, external_calendars(*)')
          .eq('organization_id', organizationId)
          .eq('status', 'connected');
        if (error && requireComplete) throw error;

        if (accounts && accounts.length > 0) {
          for (const acc of accounts) {
            if (acc.provider !== 'google_calendar' && acc.provider !== 'microsoft_calendar') continue;
            const creds = CredentialEncryption.tryDecrypt<{ accessToken: string; refreshToken?: string }>(
              acc.encrypted_credentials
            );

            const calendars = acc.external_calendars || [];
            const enabled = calendars
              .filter((cal: { sync_enabled: boolean }) => cal.sync_enabled)
              .sort((a: { is_primary?: boolean }, b: { is_primary?: boolean }) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)));
            const targetCalendars = requireComplete ? enabled : enabled.slice(0, 1);
            for (const cal of targetCalendars) {
              if (!cal.sync_enabled) continue;
              if (!creds?.accessToken) {
                if (requireComplete) throw new Error('Connected calendar credentials are unavailable.');
                continue;
              }
              records.push({
                id: acc.id,
                organizationId: acc.organization_id,
                provider: acc.provider as CalendarProvider,
                accountIdentifier: acc.account_identifier,
                accountName: acc.account_name,
                externalCalendarId: cal.external_calendar_id,
                calendarRecordId: cal.id,
                calendarName: cal.name,
                syncEnabled: cal.sync_enabled,
                accessToken: creds.accessToken,
                refreshToken: creds.refreshToken,
                tokenExpiresAt: acc.token_expires_at,
              });
            }
          }
        }
      } catch (error) {
        if (requireComplete) throw error;
      }
    }

    return records;
  }

  /**
   * Unified Availability Engine: checks internal bookings AND connected external calendar busy windows.
   */
  static async checkAvailability(options: AvailabilityCheckOptions): Promise<{
    date: string;
    slots: CalendarSlot[];
    hasConnectedCalendar: boolean;
    activeProvider?: CalendarProvider;
  }> {
    const { organizationId, date, durationMinutes = 60, requestedSlots, excludeAppointmentId } = options;

    // Define standard business hour slots: 09:00 - 18:00
    const slotTimes = ['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00'];
    const candidates = requestedSlots ?? slotTimes.map((time) => {
      const startTime = `${date}T${time}:00.000Z`;
      const endTime = new Date(Date.parse(startTime) + durationMinutes * 60_000).toISOString();
      return { startTime, endTime };
    });
    if (!candidates.length) return { date, slots: [], hasConnectedCalendar: false };
    const dayStart = requestedSlots ? candidates[0].startTime : `${date}T00:00:00.000Z`;
    const dayEnd = requestedSlots ? candidates[candidates.length - 1].endTime : `${date}T23:59:59.999Z`;

    // 1. Fetch internal appointments from Database / Memory
    const busyWindows: Array<{ start: number; end: number; source: string }> = [];

    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        let query = client
          .from('appointments')
          .select('start_time, end_time, status')
          .eq('organization_id', organizationId)
          .lt('start_time', dayEnd)
          .gt('end_time', dayStart);
        query = requestedSlots ? query.in('status', ['scheduled', 'confirmed']) : query.neq('status', 'cancelled');
        if (excludeAppointmentId) query = query.neq('id', excludeAppointmentId);
        const { data: dbApts, error } = await query;
        if (error && requestedSlots) throw error;

        if (dbApts) {
          for (const apt of dbApts) {
            busyWindows.push({
              start: new Date(apt.start_time).getTime(),
              end: new Date(apt.end_time).getTime(),
              source: 'internal_appointment',
            });
          }
        }
      } catch (error) {
        if (requestedSlots) throw error;
      }
    }

    // 2. Query external connected calendars (Google / Microsoft Outlook)
    const connections = await this.getActiveConnections(organizationId, Boolean(requestedSlots));
    let activeProvider: CalendarProvider | undefined;

    for (const conn of connections) {
      try {
        const adapter = this.getAdapter(conn.provider);
        activeProvider = conn.provider;

        const token = await this.resolveValidAccessToken(conn);
        const externalEvents = await adapter.listEvents(token, conn.externalCalendarId, dayStart, dayEnd);

        for (const evt of externalEvents) {
          if (evt.status !== 'cancelled') {
            busyWindows.push({
              start: new Date(evt.startTime).getTime(),
              end: new Date(evt.endTime).getTime(),
              source: `external_${conn.provider}`,
            });
          }
        }
      } catch (err) {
        if (requestedSlots) throw err;
        console.warn(`[CalendarSyncService] Error querying ${conn.provider} for ${organizationId}:`, err);
      }
    }

    // 3. Compute slot availability against combined busy windows
    const slots: CalendarSlot[] = candidates.map(({ startTime, endTime }) => {
      const startMs = Date.parse(startTime);
      const endMs = Date.parse(endTime);

      const conflict = busyWindows.find((w) => startMs < w.end && endMs > w.start);

      return {
        startTime,
        endTime,
        available: !conflict,
        conflictReason: conflict ? `Slot occupied (${conflict.source})` : undefined,
      };
    });

    return {
      date,
      slots,
      hasConnectedCalendar: connections.length > 0,
      activeProvider,
    };
  }

  /**
   * Pushes a confirmed appointment to all connected external calendars.
   */
  static async syncAppointmentToExternal(
    appointment: Partial<Appointment> & { id: string; organization_id?: string | null; user_id?: string | null },
    organizationId: string
  ): Promise<{ syncedProviders: CalendarProvider[]; externalEventIds: string[] }> {
    const connections = await this.getActiveConnections(organizationId);
    const syncedProviders: CalendarProvider[] = [];
    const externalEventIds: string[] = [];

    if (connections.length === 0) {
      return { syncedProviders, externalEventIds };
    }

    const eventInput: CreateCalendarEventInput = {
      title: `StarX: ${appointment.customer_name || 'Customer'} Consultation`,
      description: `Appointment confirmed via StarX-Flow.\nCustomer: ${appointment.customer_name}\nPhone: ${appointment.customer_phone || 'N/A'}\nEmail: ${appointment.customer_email || 'N/A'}`,
      startTime: appointment.start_time!,
      endTime: appointment.end_time!,
      appointmentId: appointment.id,
      attendees: appointment.customer_email ? [{ email: appointment.customer_email, name: appointment.customer_name }] : [],
    };

    for (const conn of connections) {
      try {
        const adapter = this.getAdapter(conn.provider);
        const token = await this.resolveValidAccessToken(conn);
        const externalEvent = await adapter.createEvent(token, conn.externalCalendarId, eventInput);

        syncedProviders.push(conn.provider);
        externalEventIds.push(externalEvent.externalEventId);

        // Record in-memory event mapping
        const recordKey = `${organizationId}:${appointment.id}`;
        const existingList = this.inMemoryExternalEvents.get(recordKey) || [];
        existingList.push({
          provider: conn.provider,
          externalEventId: externalEvent.externalEventId,
          externalCalendarId: conn.externalCalendarId,
          status: 'confirmed',
        });
        this.inMemoryExternalEvents.set(recordKey, existingList);

        // Record in external_calendar_events table
        if (isSupabaseAdminConfigured) {
          try {
            const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
            await client.from('external_calendar_events').insert({
              organization_id: organizationId,
              appointment_id: appointment.id,
              external_calendar_id: conn.calendarRecordId ?? null,
              provider: conn.provider,
              external_event_id: externalEvent.externalEventId,
              external_event_url: externalEvent.htmlLink,
              status: 'confirmed',
              sync_status: 'synced',
              last_synced_at: new Date().toISOString(),
            });

            await client.from('integration_sync_logs').insert({
              organization_id: organizationId,
              provider: conn.provider,
              action: 'calendar_sync',
              status: 'success',
              details: {
                appointmentId: appointment.id,
                externalEventId: externalEvent.externalEventId,
              },
            });
          } catch {
            // Preserved in-memory
          }
        }
      } catch (err: any) {
        console.error(`[CalendarSyncService] Failed to push event to ${conn.provider}:`, err);
      }
    }

    return { syncedProviders, externalEventIds };
  }

  /**
   * Cancels external calendar event corresponding to an appointment (Remediates H1).
   * Queries external_calendar_events table to retrieve the genuine external provider event ID.
   */
  static async cancelExternalAppointment(appointmentId: string, organizationId: string): Promise<boolean> {
    // 1. Retrieve genuine external event IDs mapped to this appointment
    interface EventMapping {
      provider: CalendarProvider;
      externalEventId: string;
      externalCalendarId?: string;
      connectionId?: string | null;
    }
    let eventMappings: EventMapping[] = [];

    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
    if (isSupabaseAdminConfigured) {
      const { data, error } = await client.from('external_calendar_events')
        .select('provider, external_event_id, external_calendar_id')
        .eq('organization_id', organizationId)
        .eq('appointment_id', appointmentId)
        .neq('status', 'cancelled');
      if (error) return false;
      eventMappings = (data ?? []).map(row => ({
        provider: row.provider as CalendarProvider,
        externalEventId: row.external_event_id,
        connectionId: row.external_calendar_id,
      }));
    }

    const memEvents = this.inMemoryExternalEvents.get(`${organizationId}:${appointmentId}`) ?? [];
    const matches = (event: EventMapping, mapping: EventMapping) =>
      event.provider === mapping.provider && event.externalEventId === mapping.externalEventId;

    for (const event of memEvents) {
      if (event.status !== 'cancelled' && !eventMappings.some(mapping => matches(event, mapping))) {
        eventMappings.push(event);
      }
    }
    if (!eventMappings.length) return true;
    const connections = await this.getActiveConnections(organizationId, true)
      .catch((): ConnectedCalendarRecord[] => []);

    let allCancelled = true;
    for (const mapping of eventMappings) {
      const candidates = connections.filter(conn => (mapping.connectionId || mapping.externalCalendarId) &&
        conn.provider === mapping.provider &&
        (!mapping.connectionId || conn.calendarRecordId === mapping.connectionId) &&
        (!mapping.externalCalendarId || conn.externalCalendarId === mapping.externalCalendarId));
      const connection = candidates.length === 1 ? candidates[0] : undefined;
      let cancelled = false;
      if (connection) {
        try {
          const token = await this.resolveValidAccessToken(connection);
          cancelled = await this.getAdapter(mapping.provider).deleteEvent(
            token,
            mapping.externalCalendarId || connection.externalCalendarId,
            mapping.externalEventId,
          );
        } catch {
          cancelled = false;
        }
      }

      if (cancelled && isSupabaseAdminConfigured) {
        const update = client.from('external_calendar_events').update({
          status: 'cancelled', sync_status: 'synced', last_synced_at: new Date().toISOString(),
        }).eq('organization_id', organizationId).eq('appointment_id', appointmentId)
          .eq('provider', mapping.provider).eq('external_event_id', mapping.externalEventId);
        const { error } = await (mapping.connectionId
          ? update.eq('external_calendar_id', mapping.connectionId)
          : update.is('external_calendar_id', null));
        cancelled = !error;
      }

      if (cancelled) {
        for (const event of memEvents.filter(event => matches(event, mapping))) event.status = 'cancelled';
      } else {
        allCancelled = false;
      }
      if (isSupabaseAdminConfigured) {
        const { error } = await client.from('integration_sync_logs').insert({
          organization_id: organizationId,
          provider: mapping.provider,
          action: 'calendar_cancel',
          status: cancelled ? 'success' : 'error',
          details: { appointmentId, externalEventId: mapping.externalEventId },
        });
        if (error) allCancelled = false;
      }
    }
    return allCancelled;
  }

  /** Updates every provider event mapped to an appointment before the internal booking moves. */
  static async rescheduleExternalAppointment(
    appointment: Pick<Appointment, 'id' | 'customer_name' | 'customer_email' | 'customer_phone'>,
    organizationId: string,
    startTime: string,
    endTime: string,
    timeZone?: string,
  ): Promise<boolean> {
    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
    const mappings: Array<{ provider: CalendarProvider; externalEventId: string; externalCalendarId?: string | null }> = [];
    if (isSupabaseAdminConfigured) {
      const { data, error } = await client.from('external_calendar_events')
        .select('provider,external_event_id,external_calendar_id')
        .eq('organization_id', organizationId).eq('appointment_id', appointment.id).neq('status', 'cancelled');
      if (error) return false;
      mappings.push(...(data ?? []).map(row => ({
        provider: row.provider as CalendarProvider,
        externalEventId: row.external_event_id,
        externalCalendarId: row.external_calendar_id,
      })));
    }
    const memory = this.inMemoryExternalEvents.get(`${organizationId}:${appointment.id}`) ?? [];
    for (const event of memory) {
      if (event.status !== 'cancelled' && !mappings.some(m => m.provider === event.provider && m.externalEventId === event.externalEventId)) {
        mappings.push(event);
      }
    }
    if (!mappings.length) return true;
    const connections = await this.getActiveConnections(organizationId, true).catch((): ConnectedCalendarRecord[] => []);
    const event: Partial<CreateCalendarEventInput> = {
      title: `StarX: ${appointment.customer_name || 'Customer'} Consultation`,
      description: `Appointment confirmed via StarX-Flow.\nCustomer: ${appointment.customer_name}\nPhone: ${appointment.customer_phone || 'N/A'}\nEmail: ${appointment.customer_email || 'N/A'}`,
      startTime, endTime, timeZone,
      attendees: appointment.customer_email ? [{ email: appointment.customer_email, name: appointment.customer_name || undefined }] : [],
    };
    let allUpdated = true;
    for (const mapping of mappings) {
      const connection = connections.find(conn => conn.provider === mapping.provider &&
        (!mapping.externalCalendarId || conn.calendarRecordId === mapping.externalCalendarId) &&
        (!mapping.externalCalendarId || conn.externalCalendarId === mapping.externalCalendarId));
      let updated = false;
      try {
        if (!connection) throw new Error('Calendar connection not found');
        const token = await this.resolveValidAccessToken(connection);
        await this.getAdapter(mapping.provider).updateEvent(token, mapping.externalCalendarId || connection.externalCalendarId, mapping.externalEventId, event);
        updated = true;
      } catch (error) {
        console.warn('[CalendarSyncService] Failed to reschedule external event:', error);
      }
      if (updated && isSupabaseAdminConfigured) {
        const { error } = await client.from('external_calendar_events').update({ sync_status: 'synced', last_synced_at: new Date().toISOString() })
          .eq('organization_id', organizationId).eq('appointment_id', appointment.id)
          .eq('provider', mapping.provider).eq('external_event_id', mapping.externalEventId);
        if (error) updated = false;
      }
      if (isSupabaseAdminConfigured) {
        await client.from('integration_sync_logs').insert({ organization_id: organizationId, provider: mapping.provider,
          action: 'calendar_reschedule', status: updated ? 'success' : 'error', details: { appointmentId: appointment.id, externalEventId: mapping.externalEventId, startTime, endTime } });
      }
      allUpdated = allUpdated && updated;
    }
    return allUpdated;
  }

  /**
   * Refreshes an expired connection access token when needed and persists the update.
   */
  static async resolveValidAccessToken(conn: ConnectedCalendarRecord): Promise<string> {
    if (!conn.refreshToken || !conn.tokenExpiresAt) {
      return conn.accessToken;
    }
    const expiresMs = new Date(conn.tokenExpiresAt).getTime();
    if (!Number.isFinite(expiresMs) || expiresMs > Date.now() + 60_000) {
      return conn.accessToken;
    }

    const adapter = this.getAdapter(conn.provider);
    const refreshed = await adapter.refreshAccessToken(conn.refreshToken);
    conn.accessToken = refreshed.accessToken;
    conn.tokenExpiresAt = new Date(Date.now() + refreshed.expiresIn * 1000).toISOString();

    if (isSupabaseAdminConfigured) {
      try {
        const encrypted = CredentialEncryption.encrypt({
          accessToken: conn.accessToken,
          refreshToken: conn.refreshToken,
        });
        await supabaseAdmin
          .from('connected_accounts')
          .update({
            encrypted_credentials: encrypted,
            token_expires_at: conn.tokenExpiresAt,
            updated_at: new Date().toISOString(),
          })
          .eq('organization_id', conn.organizationId)
          .eq('provider', conn.provider);
      } catch {
        // Token refresh succeeds in memory even if metadata update skips
      }
    }

    return refreshed.accessToken;
  }

  /**
   * Clears cached in-memory credentials when disconnecting a calendar provider.
   */
  static clearConnectionCache(organizationId: string, provider?: CalendarProvider): void {
    if (provider) {
      this.inMemoryConnections.delete(`${organizationId}:${provider}`);
      return;
    }
    for (const key of Array.from(this.inMemoryConnections.keys())) {
      if (key.startsWith(`${organizationId}:`)) {
        this.inMemoryConnections.delete(key);
      }
    }
  }

  /**
   * Fetches available calendars from a connected calendar provider using calendarlist.readonly / Calendars.Read.
   */
  static async listProviderCalendars(
    organizationId: string,
    provider: CalendarProvider,
  ): Promise<CalendarSummary[]> {
    const connections = await this.getActiveConnections(organizationId);
    const conn = connections.find((c) => c.provider === provider);
    if (!conn) {
      throw new Error(`No active ${provider} connection found for this workspace.`);
    }
    const token = await this.resolveValidAccessToken(conn);
    return this.getAdapter(provider).listCalendars(token);
  }

  /**
   * Switches which external calendar receives workspace appointments for a connected provider.
   */
  static async selectPrimaryCalendar(
    organizationId: string,
    provider: CalendarProvider,
    externalCalendarId: string,
    calendarName: string,
  ): Promise<void> {
    const cleanCalId = externalCalendarId.trim();
    const cleanName = calendarName.trim() || cleanCalId;
    if (!cleanCalId) {
      throw new Error('Calendar identifier is required.');
    }

    const memKey = `${organizationId}:${provider}`;
    const existingMem = this.inMemoryConnections.get(memKey);
    if (existingMem) {
      existingMem.externalCalendarId = cleanCalId;
      existingMem.calendarName = cleanName;
    }

    if (isSupabaseAdminConfigured) {
      const { data: account } = await supabaseAdmin
        .from('connected_accounts')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('provider', provider)
        .maybeSingle();

      if (!account?.id) {
        throw new Error(`No connected ${provider} account found for this workspace.`);
      }

      await supabaseAdmin
        .from('external_calendars')
        .update({ is_primary: false, sync_enabled: false, updated_at: new Date().toISOString() })
        .eq('organization_id', organizationId)
        .eq('provider', provider);

      const { error } = await supabaseAdmin
        .from('external_calendars')
        .upsert(
          {
            organization_id: organizationId,
            connected_account_id: account.id,
            provider,
            external_calendar_id: cleanCalId,
            name: cleanName,
            is_primary: true,
            sync_enabled: true,
            last_synced_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'organization_id,provider,external_calendar_id' },
        );

      if (error) {
        throw new Error(`Could not save selected calendar: ${error.message}`);
      }
    }
  }

  /**
   * Lists non-cancelled upcoming external events across active connected calendars for an organization.
   */
  static async listUpcomingExternalEvents(
    organizationId: string,
    options?: { timeMin?: string; timeMax?: string },
  ): Promise<{ events: ExternalCalendarEventSummary[]; connections: ConnectedCalendarRecord[]; errors: string[] }> {
    const connections = await this.getActiveConnections(organizationId);
    const nowMs = Date.now();
    const timeMin = options?.timeMin ?? new Date(nowMs - 30 * 24 * 3600 * 1000).toISOString();
    const timeMax = options?.timeMax ?? new Date(nowMs + 60 * 24 * 3600 * 1000).toISOString();
    const events: ExternalCalendarEventSummary[] = [];
    const errors: string[] = [];

    for (const conn of connections) {
      try {
        const token = await this.resolveValidAccessToken(conn);
        const items = await this.getAdapter(conn.provider).listEvents(token, conn.externalCalendarId, timeMin, timeMax);
        for (const item of items) {
          if (item.status === 'cancelled') continue;
          events.push({
            ...item,
            calendarName: conn.calendarName,
            accountIdentifier: conn.accountIdentifier,
          });
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : `Failed to load ${conn.provider} events`;
        errors.push(message);
      }
    }

    events.sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
    return { events, connections, errors };
  }

  static clearInMemory(): void {
    this.inMemoryConnections.clear();
    this.inMemoryExternalEvents.clear();
    this.inMemoryWatchChannels.clear();
    GoogleCalendarAdapter.clearSimulated();
    OutlookCalendarAdapter.clearSimulated();
  }
}
