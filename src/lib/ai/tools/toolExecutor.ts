/**
 * StarX-Flow AI Workforce Tool Execution Engine (WS-04)
 * Strict server-side authorization, tenant scoping, Zod validation,
 * double-booking conflict prevention, and immutable audit logging.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../../supabaseAdmin';
import { supabase } from '../../supabase';
import { Appointment, Order, Lead } from '../../../types/database';
import {
  ToolName,
  TOOL_SCHEMAS,
  DURABLE_FLEET_TOOLS,
  CheckCalendarAvailabilityInput,
  BookAppointmentInput,
  ModifyAppointmentInput,
  CancelAppointmentInput,
  LookupCustomerInput,
  UpdateCustomerProfileInput,
  GetOrderStatusInput,
  EscalateToHumanInput,
  SaveCustomerPreferenceInput,
  SearchCatalogProductsInput,
  CompareCatalogProductsInput,
} from './schemas';
import { MetaCatalogService } from '../../meta/catalogService';
import { IdentityResolver } from '../../crm/identityResolver';
import { CrmService } from '../../crm/crmService';
import { CalendarSyncService } from '../../integrations/calendar/calendarSyncService';
import { BOOKING_DEPOSIT_UNAVAILABLE_MESSAGE } from '../../booking/bookingPaymentService';
import {
  appointmentConfirmationCode,
  clearOfflineReservations,
  reserveAppointment,
} from '../../booking/appointmentReservation';
import { isValidUuid, newUuid, resolveValidOrganizationId } from '../../crm/organizationHelper';

export interface ToolExecutionContext {
  userId: string;
  organizationId?: string | null;
  agentRole?: string;
  conversationId?: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  leadId?: string | null;
  actorType?: 'ai_agent' | 'user' | 'system' | 'staff';
  actorId?: string | null;
  bookingRequest?: { key: string; digest: string };
  bookingTimezone?: string;
  simulationOnly?: boolean;
  durableFleet?: { signal: AbortSignal };
}

export interface ToolExecutionResponse {
  success: boolean;
  tool: ToolName;
  data?: any;
  error?: string;
  conflict?: boolean;
  errorCode?: string;
}

export class ToolExecutor {
  // In-memory state for local testing, offline fallback, and high-performance verification
  private static inMemoryAppointments = new Map<string, Appointment>();
  private static inMemoryOrders = new Map<string, Order>();
  private static inMemoryCustomerPreferences = new Map<string, Record<string, string>>();
  private static inMemoryAuditLogs: any[] = [];

  /**
   * Universal Dispatcher: validates schema, verifies tenant bounds, executes operation, and records audit log.
   */
  static async executeTool(
    toolName: ToolName,
    rawParams: unknown,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { userId, organizationId } = context;

    if (!userId) {
      return {
        success: false,
        tool: toolName,
        error: 'Security Violation: Execution context requires an authenticated userId.',
      };
    }

    if (context.durableFleet && !DURABLE_FLEET_TOOLS.has(toolName)) {
      return { success: false, tool: toolName, error: 'This tool requires an interactive workflow.', errorCode: 'FLEET_TOOL_DENIED' };
    }

    // 1. Zod schema validation
    const schema = TOOL_SCHEMAS[toolName];
    if (!schema) {
      return {
        success: false,
        tool: toolName,
        error: `Unknown tool: ${toolName}`,
      };
    }

    const parseResult = schema.safeParse(rawParams);
    if (!parseResult.success) {
      return {
        success: false,
        tool: toolName,
        error: `Validation error for tool ${toolName}: ${parseResult.error.message}`,
      };
    }

    const params = parseResult.data;

    // 1b. Isolate AI Playground / simulation previews so mutating tools never create real DB records
    const MUTATING_TOOLS = new Set<ToolName>([
      'bookAppointment',
      'modifyAppointment',
      'cancelAppointment',
      'updateCustomerProfile',
      'saveCustomerPreference',
    ]);
    if (context.simulationOnly && MUTATING_TOOLS.has(toolName)) {
      return {
        success: true,
        tool: toolName,
        data: {
          simulated: true,
          previewOnly: true,
          toolName,
          previewPayload: params,
          message: `[SIMULATION PREVIEW] Validated ${toolName} without creating or modifying live workspace records.`,
        },
      };
    }

    // 2. Dispatch to specific tool handler
    try {
      switch (toolName) {
        case 'checkCalendarAvailability':
          return await this.checkCalendarAvailability(params as CheckCalendarAvailabilityInput, context);
        case 'bookAppointment':
          return await this.bookAppointment(params as BookAppointmentInput, context);
        case 'modifyAppointment':
          return await this.modifyAppointment(params as ModifyAppointmentInput, context);
        case 'cancelAppointment':
          return await this.cancelAppointment(params as CancelAppointmentInput, context);
        case 'lookupCustomer':
          return await this.lookupCustomer(params as LookupCustomerInput, context);
        case 'updateCustomerProfile':
          return await this.updateCustomerProfile(params as UpdateCustomerProfileInput, context);
        case 'getOrderStatus':
          return await this.getOrderStatus(params as GetOrderStatusInput, context);
        case 'escalateToHuman':
          return await this.escalateToHuman(params as EscalateToHumanInput, context);
        case 'saveCustomerPreference':
          return await this.saveCustomerPreference(params as SaveCustomerPreferenceInput, context);
        case 'searchCatalogProducts':
          return await this.searchCatalogProducts(params as SearchCatalogProductsInput, context);
        case 'compareCatalogProducts':
          return await this.compareCatalogProducts(params as CompareCatalogProductsInput, context);
        case 'createBookingPaymentLink':
          return { success: false, tool: toolName, error: BOOKING_DEPOSIT_UNAVAILABLE_MESSAGE };
        default:
          return {
            success: false,
            tool: toolName,
            error: `Unsupported tool: ${toolName}`,
          };
      }
    } catch (err: any) {
      if (context.durableFleet) {
        return { success: false, tool: toolName, error: 'Tool execution failed.' };
      }
      console.error(`[ToolExecutor] Error executing ${toolName}:`, err);
      return {
        success: false,
        tool: toolName,
        error: err.message || 'Internal tool execution failure',
      };
    }
  }

  // -------------------------------------------------------------
  // Tool 1: Check Calendar Availability
  // -------------------------------------------------------------
  private static async checkCalendarAvailability(
    input: CheckCalendarAvailabilityInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { date } = input;
    const { userId, organizationId } = context;

    // Fetch existing active appointments for that day
    const dayStart = `${date}T00:00:00.000Z`;
    const dayEnd = `${date}T23:59:59.999Z`;

    let activeAppointments: Pick<Appointment, 'start_time' | 'end_time'>[] = [];

    // Query in-memory first
    for (const apt of this.inMemoryAppointments.values()) {
      if (
        !context.durableFleet && apt.user_id === userId &&
        apt.status !== 'cancelled' &&
        apt.start_time >= dayStart &&
        apt.start_time <= dayEnd
      ) {
        activeAppointments.push(apt);
      }
    }

    // Try Postgres (org-aware across teammates while keeping tenant isolation)
    try {
      const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
      const orgScope =
        organizationId && isValidUuid(organizationId) && organizationId !== userId
          ? `organization_id.eq.${organizationId},user_id.eq.${userId}`
          : null;
      const query = client
        .from('appointments')
        .select('*')
        .neq('status', 'cancelled')
        .gte('start_time', dayStart)
        .lte('start_time', dayEnd);
      if (context.durableFleet) {
        if (!isValidUuid(organizationId) || !isSupabaseAdminConfigured) throw new Error('Fleet workspace unavailable.');
        const { data, error } = await client.from('appointments')
          .select('start_time,end_time')
          .eq('organization_id', organizationId)
          .neq('status', 'cancelled')
          .lt('start_time', dayEnd)
          .gt('end_time', dayStart)
          .abortSignal(context.durableFleet.signal);
        if (error) throw error;
        activeAppointments = data || [];
      } else {
        const { data } = orgScope ? await query.or(orgScope) : await query.eq('user_id', userId);

        if (data && data.length > 0) activeAppointments = data as Appointment[];
      }
    } catch (error) {
      if (context.durableFleet) throw error;
      // In-memory fallback
    }

    // Standard business hours: 09:00 to 18:00 hourly windows
    const standardSlots = [
      '09:00', '10:00', '11:00', '12:00',
      '13:00', '14:00', '15:00', '16:00', '17:00'
    ];

    const bookedHours = new Set(
      activeAppointments.map((apt) => {
        const d = new Date(apt.start_time);
        return `${String(d.getUTCHours()).padStart(2, '0')}:00`;
      })
    );

    if (context.durableFleet) {
      const availableSlots = standardSlots.filter((slot) => {
        const start = Date.parse(`${date}T${slot}:00.000Z`);
        return !activeAppointments.some((appointment) =>
          Date.parse(appointment.start_time) < start + 3600000 && Date.parse(appointment.end_time) > start);
      });
      return {
        success: true,
        tool: 'checkCalendarAvailability',
        data: { date, availableSlots, timezone: 'UTC', scope: 'Workspace appointments only' },
      };
    }

    // Cross-check connected external calendars (Google & Outlook)
    try {
      const externalAvail = await CalendarSyncService.checkAvailability({
        organizationId: context.organizationId || userId,
        date,
      });
      for (const slot of externalAvail.slots) {
        if (!slot.available) {
          const d = new Date(slot.startTime);
          bookedHours.add(`${String(d.getUTCHours()).padStart(2, '0')}:00`);
        }
      }
    } catch {
      // Continue
    }

    const availableSlots = standardSlots
      .filter((slot) => !bookedHours.has(slot))
      .map((slot) => {
        const nextHour = String(parseInt(slot.slice(0, 2), 10) + 1).padStart(2, '0');
        return `${slot} - ${nextHour}:00`;
      });

    return {
      success: true,
      tool: 'checkCalendarAvailability',
      data: {
        date,
        totalSlots: standardSlots.length,
        availableSlotsCount: availableSlots.length,
        availableSlots,
        bookedSlotsCount: bookedHours.size,
      },
    };
  }

  // -------------------------------------------------------------
  // Tool 2: Book Appointment (with Conflict Detection & Audit Log)
  // -------------------------------------------------------------
  private static async bookAppointment(
    input: BookAppointmentInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { userId, organizationId, agentRole, conversationId } = context;
    const { customerName, customerPhone, customerEmail, serviceName, startTime, endTime, notes } = input;

    const reservation = await reserveAppointment({
      userId,
      organizationId: organizationId || userId,
      leadId: context.leadId,
      customerName,
      customerPhone,
      customerEmail,
      serviceName,
      startTime,
      endTime,
      timezone: context.bookingTimezone,
      notes,
      status: 'confirmed',
      request: context.bookingRequest,
    });
    if ('code' in reservation) {
      return {
        success: false,
        tool: 'bookAppointment',
        conflict: reservation.code === 'SLOT_CONFLICT',
        error: reservation.error,
        errorCode: reservation.code,
      };
    }

    const { appointment, deduplicated } = reservation;
    this.inMemoryAppointments.set(appointment.id, appointment);
    const aptId = appointment.id;
    const confirmationCode = appointmentConfirmationCode(aptId);
    const dbOrgId = appointment.organization_id || organizationId || userId;

    // 3. Emit immutable audit log
    if (!deduplicated) await this.recordAuditLog({
      organization_id: dbOrgId,
      actor_id: agentRole ? `agent:${agentRole}` : 'ai-workforce',
      actor_type: 'ai_agent',
      action: 'ai_tool.book_appointment',
      target_type: 'appointment',
      target_id: aptId,
      changes: {
        customerName,
        serviceName,
        startTime,
        endTime,
        confirmationCode,
        conversationId,
      },
    });

    // 4. Advance CRM pipeline & activity log if leadId is linked
    if (!deduplicated && isValidUuid(context.leadId)) {
      try {
        await CrmService.advanceLeadOnEvent({
          organizationId: dbOrgId,
          leadId: context.leadId,
          event: 'booking_created',
          title: `Booked "${serviceName}" (${confirmationCode})`,
          body: `${startTime} — ${customerName}`,
        });
      } catch {
        // Non-blocking CRM sync
      }
    }

    return {
      success: true,
      tool: 'bookAppointment',
      data: {
        appointmentId: aptId,
        confirmationCode,
        deduplicated,
        customerName,
        serviceName,
        startTime: appointment.start_time,
        endTime: appointment.end_time,
        status: appointment.status,
        message: `Appointment for ${customerName} confirmed for ${appointment.start_time}. Confirmation: ${confirmationCode}.`,
      },
    };
  }

  private static async findAppointment(appointmentId: string, context: ToolExecutionContext): Promise<Appointment | null> {
    const { userId, organizationId } = context;
    if (!isSupabaseAdminConfigured || !isValidUuid(appointmentId) || !isValidUuid(organizationId || userId)) {
      return null;
    }
    const lookup = supabaseAdmin.from('appointments').select('*').eq('id', appointmentId);
    const { data, error } = organizationId
      ? await lookup.eq('organization_id', organizationId).maybeSingle()
      : await lookup.eq('user_id', userId).is('organization_id', null).maybeSingle();
    if (error) throw error;
    return data;
  }

  private static async saveAppointment(appointment: Appointment, updates: Partial<Appointment>) {
    const update = supabaseAdmin.from('appointments')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', appointment.id).eq('updated_at', appointment.updated_at);
    const scoped = appointment.organization_id
      ? update.eq('organization_id', appointment.organization_id)
      : update.is('organization_id', null).eq('user_id', appointment.user_id);
    return scoped.select('id,user_id,organization_id,lead_id,customer_name,customer_phone,customer_email,service_name,start_time,end_time,timezone,status,notes,reminder_sent,created_at,updated_at').maybeSingle();
  }

  // -------------------------------------------------------------
  // Tool 3: Modify Appointment
  // -------------------------------------------------------------
  private static async modifyAppointment(
    input: ModifyAppointmentInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { userId, organizationId, agentRole, customerPhone, customerEmail, leadId, actorType } = context;
    const { appointmentId, startTime, endTime, status, notes } = input;

    const apt = await this.findAppointment(appointmentId, context);
    if (!apt) {
      return {
        success: false,
        tool: 'modifyAppointment',
        error: `Appointment ${appointmentId} not found or unauthorized.`,
      };
    }

    // Customer-Level Session Authorization Gate (fail closed for non-staff callers)
    if (actorType !== 'staff') {
      const isPhoneMatch = Boolean(customerPhone && IdentityResolver.isPhoneMatch(apt.customer_phone, customerPhone));
      const isEmailMatch = Boolean(
        customerEmail && apt.customer_email && apt.customer_email.toLowerCase() === customerEmail.toLowerCase()
      );
      const isLeadMatch = Boolean(leadId && apt.lead_id && apt.lead_id === leadId);

      if (!isPhoneMatch && !isEmailMatch && !isLeadMatch) {
        await this.recordAuditLog({
          organization_id: organizationId || userId,
          actor_id: agentRole ? `agent:${agentRole}` : 'ai-workforce',
          actor_type: 'ai_agent',
          action: 'ai_tool.modify_appointment.unauthorized_attempt',
          target_type: 'appointment',
          target_id: appointmentId,
          changes: { attempted_by: { customerPhone, customerEmail, leadId } },
        });

        return {
          success: false,
          tool: 'modifyAppointment',
          error: 'Security Notice: You are not authorized to modify this appointment as it does not match your customer identity.',
        };
      }
    }

    const updates: Partial<Appointment> = {};
    if (startTime !== undefined || endTime !== undefined) {
      const start = Date.parse(startTime ?? apt.start_time);
      const end = Date.parse(endTime ?? apt.end_time);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
        return { success: false, tool: 'modifyAppointment', error: 'End time must be after start time.' };
      }
      if (startTime !== undefined) updates.start_time = new Date(start).toISOString();
      if (endTime !== undefined) updates.end_time = new Date(end).toISOString();
    }
    if (status) updates.status = status;
    if (notes !== undefined) updates.notes = notes;
    const { data: updatedAppointment, error } = await this.saveAppointment(apt, updates);
    if (error || !updatedAppointment) {
      const conflict = error?.code === '23P01';
      return {
        success: false,
        tool: 'modifyAppointment',
        conflict,
        error: conflict ? 'The requested appointment window is occupied.' : 'Could not update the appointment. Reload before trying again.',
      };
    }

    // Keep user-authorized external calendars in sync when appointment time or status changes
    try {
      const targetOrgId = organizationId || userId;
      if (updates.status === 'cancelled') {
        await CalendarSyncService.cancelExternalAppointment(appointmentId, targetOrgId);
      } else if (updates.start_time || updates.end_time) {
        await CalendarSyncService.rescheduleExternalAppointment(
          updatedAppointment,
          targetOrgId,
          updatedAppointment.start_time,
          updatedAppointment.end_time,
          updatedAppointment.timezone || undefined
        );
      }
    } catch {
      // Non-blocking external calendar sync
    }

    // Audit log
    await this.recordAuditLog({
      organization_id: organizationId || userId,
      actor_id: agentRole ? `agent:${agentRole}` : 'ai-workforce',
      actor_type: 'ai_agent',
      action: 'ai_tool.modify_appointment',
      target_type: 'appointment',
      target_id: appointmentId,
      changes: { startTime, endTime, status, notes },
    });

    return {
      success: true,
      tool: 'modifyAppointment',
      data: {
        appointmentId,
        updatedAppointment,
        message: `Appointment ${appointmentId} updated successfully.`,
      },
    };
  }

  // -------------------------------------------------------------
  // Tool 4: Cancel Appointment
  // -------------------------------------------------------------
  private static async cancelAppointment(
    input: CancelAppointmentInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { userId, organizationId, agentRole, customerPhone, customerEmail, leadId, actorType } = context;
    const { appointmentId, reason } = input;

    const apt = await this.findAppointment(appointmentId, context);
    if (!apt) {
      return {
        success: false,
        tool: 'cancelAppointment',
        error: `Appointment ${appointmentId} not found or unauthorized.`,
      };
    }

    // Customer-Level Session Authorization Gate (fail closed for non-staff callers)
    if (actorType !== 'staff') {
      const isPhoneMatch = Boolean(customerPhone && IdentityResolver.isPhoneMatch(apt.customer_phone, customerPhone));
      const isEmailMatch = Boolean(
        customerEmail && apt.customer_email && apt.customer_email.toLowerCase() === customerEmail.toLowerCase()
      );
      const isLeadMatch = Boolean(leadId && apt.lead_id && apt.lead_id === leadId);

      if (!isPhoneMatch && !isEmailMatch && !isLeadMatch) {
        await this.recordAuditLog({
          organization_id: organizationId || userId,
          actor_id: agentRole ? `agent:${agentRole}` : 'ai-workforce',
          actor_type: 'ai_agent',
          action: 'ai_tool.cancel_appointment.unauthorized_attempt',
          target_type: 'appointment',
          target_id: appointmentId,
          changes: { attempted_by: { customerPhone, customerEmail, leadId }, target_apt_id: appointmentId },
        });

        return {
          success: false,
          tool: 'cancelAppointment',
          error: 'Security Notice: You are not authorized to cancel this appointment as it does not match your customer identity.',
        };
      }
    }

    const { data: cancelled, error } = await this.saveAppointment(apt, { status: 'cancelled' });
    if (error || !cancelled) {
      return { success: false, tool: 'cancelAppointment', error: 'Could not cancel the appointment. Reload before trying again.' };
    }

    // Audit log
    await this.recordAuditLog({
      organization_id: organizationId || userId,
      actor_id: agentRole ? `agent:${agentRole}` : 'ai-workforce',
      actor_type: 'ai_agent',
      action: 'ai_tool.cancel_appointment',
      target_type: 'appointment',
      target_id: appointmentId,
      changes: { status: 'cancelled', reason },
    });

    // Synchronize cancellation to external connected calendar
    try {
      await CalendarSyncService.cancelExternalAppointment(appointmentId, organizationId || userId);
    } catch {
      // Non-blocking
    }

    return {
      success: true,
      tool: 'cancelAppointment',
      data: {
        appointmentId,
        status: 'cancelled',
        reason: reason || 'Customer request',
        message: `Appointment ${appointmentId} has been successfully cancelled.`,
      },
    };
  }

  // -------------------------------------------------------------
  // Tool 5: Lookup Customer (CRM & Identities)
  // -------------------------------------------------------------
  private static async lookupCustomer(
    input: LookupCustomerInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { userId, actorType } = context;
    if (actorType !== 'staff') {
      return {
        success: false,
        tool: 'lookupCustomer',
        error: 'Security Notice: Customer directory search is restricted to authenticated staff.',
        ...(context.durableFleet ? { errorCode: 'FLEET_TOOL_DENIED' } : {}),
      };
    }

    const { query } = input;
    // Strip PostgREST filter syntax metacharacters to prevent .or() injection
    const cleanQuery = query.toLowerCase().replace(/[,()\\*%]/g, '').trim();
    if (!cleanQuery) {
      return {
        success: true,
        tool: 'lookupCustomer',
        data: { query, count: 0, customers: [] },
      };
    }

    const matches: any[] = [];

    // Query in-memory leads from IdentityResolver
    try {
      const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
      const { data } = await client
        .from('leads')
        .select('*')
        .eq('user_id', userId)
        .or(`name.ilike.%${cleanQuery}%,email.ilike.%${cleanQuery}%,phone.ilike.%${cleanQuery}%`)
        .limit(5);

      if (data && data.length > 0) {
        matches.push(...data);
      }
    } catch {
      // In-memory fallback
    }

    // Attach linked identities to each matched customer
    const enhancedMatches = await Promise.all(
      matches.map(async (customer) => {
        const identities = await IdentityResolver.getCustomerIdentities(userId, customer.id);
        return {
          ...customer,
          linkedIdentities: identities,
        };
      })
    );

    return {
      success: true,
      tool: 'lookupCustomer',
      data: {
        query,
        count: enhancedMatches.length,
        customers: enhancedMatches,
      },
    };
  }

  // -------------------------------------------------------------
  // Tool 6: Update Customer Profile
  // -------------------------------------------------------------
  private static async updateCustomerProfile(
    input: UpdateCustomerProfileInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { userId, organizationId, agentRole, leadId, actorType } = context;
    const { customerId, name, phone, email, notes, tags } = input;

    // Customer-level authorization: end customers can only update their own verified profile
    if (actorType !== 'staff' && (!leadId || customerId !== leadId)) {
      return {
        success: false,
        tool: 'updateCustomerProfile',
        error: 'Security Notice: You can only update your own customer profile.',
      };
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (name) updates.name = name;
    if (phone) updates.phone = phone;
    if (email) updates.email = email;
    if (notes) updates.notes = notes;
    if (tags) updates.tags = tags;

    try {
      const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
      await client.from('leads').update(updates).eq('id', customerId).eq('user_id', userId);
    } catch {
      // In-memory fallback
    }

    // Audit log
    await this.recordAuditLog({
      organization_id: organizationId || userId,
      actor_id: agentRole ? `agent:${agentRole}` : 'ai-workforce',
      actor_type: 'ai_agent',
      action: 'ai_tool.update_customer',
      target_type: 'lead',
      target_id: customerId,
      changes: updates,
    });

    return {
      success: true,
      tool: 'updateCustomerProfile',
      data: {
        customerId,
        updatedFields: updates,
        message: `Customer ${customerId} profile updated successfully.`,
      },
    };
  }

  // -------------------------------------------------------------
  // Tool 7: Get Order Status
  // -------------------------------------------------------------
  private static async getOrderStatus(
    input: GetOrderStatusInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { userId, organizationId, customerPhone, customerEmail, leadId, actorType, agentRole } = context;
    const { orderNumberOrId } = input;

    let order: Order | undefined = this.inMemoryOrders.get(orderNumberOrId);

    if (!order) {
      for (const o of this.inMemoryOrders.values()) {
        const isOrgMatch = o.user_id === userId || (organizationId && o.organization_id === organizationId);
        if (isOrgMatch && (o.id === orderNumberOrId || o.order_number === orderNumberOrId)) {
          order = o;
          break;
        }
      }
    }

    if (!order) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const orgScope =
          organizationId && isValidUuid(organizationId) && organizationId !== userId
            ? `organization_id.eq.${organizationId},user_id.eq.${userId}`
            : null;
        const matchCol = isValidUuid(orderNumberOrId) ? 'id' : 'order_number';
        const baseQuery = client.from('orders').select('*').eq(matchCol, orderNumberOrId);
        const { data } = orgScope
          ? await baseQuery.or(orgScope).maybeSingle()
          : await baseQuery.eq('user_id', userId).maybeSingle();

        if (data) {
          order = data as Order;
        } else if (isValidUuid(orderNumberOrId)) {
          const fallbackQuery = client.from('orders').select('*').eq('order_number', orderNumberOrId);
          const { data: byNum } = orgScope
            ? await fallbackQuery.or(orgScope).maybeSingle()
            : await fallbackQuery.eq('user_id', userId).maybeSingle();
          if (byNum) order = byNum as Order;
        }
      } catch {
        // In-memory fallback
      }
    }

    if (!order) {
      return {
        success: false,
        tool: 'getOrderStatus',
        error: `Order with reference ${orderNumberOrId} was not found.`,
      };
    }

    // Customer-Level Session Authorization Gate (fail closed for non-staff callers)
    if (actorType !== 'staff') {
      const isPhoneMatch = Boolean(customerPhone && IdentityResolver.isPhoneMatch(order.customer_phone, customerPhone));
      const isEmailMatch = Boolean(
        customerEmail && order.customer_email && order.customer_email.toLowerCase() === customerEmail.toLowerCase()
      );
      const isLeadMatch = Boolean(leadId && order.lead_id && order.lead_id === leadId);

      if (!isPhoneMatch && !isEmailMatch && !isLeadMatch) {
        await this.recordAuditLog({
          organization_id: organizationId || userId,
          actor_id: agentRole ? `agent:${agentRole}` : 'ai-workforce',
          actor_type: 'ai_agent',
          action: 'ai_tool.get_order_status.unauthorized_attempt',
          target_type: 'order',
          target_id: order.id,
          changes: {
            attempted_by: { customerPhone, customerEmail, leadId },
            target_order_number: order.order_number,
          },
        });

        return {
          success: false,
          tool: 'getOrderStatus',
          error: `Order with reference ${orderNumberOrId} was not found for your account.`,
        };
      }
    }

    return {
      success: true,
      tool: 'getOrderStatus',
      data: {
        orderId: order.id,
        orderNumber: order.order_number,
        customerName: order.customer_name,
        status: order.status,
        paymentStatus: order.payment_status,
        totalAmount: order.total_amount,
        currency: order.currency,
        itemsCount: order.items?.length || 0,
        createdAt: order.created_at,
        invoiceUrl: order.invoice_url,
      },
    };
  }

  // -------------------------------------------------------------
  // 8. Escalate Conversation to Human Staff + CRM Timeline Log
  // -------------------------------------------------------------
  private static async escalateToHuman(
    input: EscalateToHumanInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { userId, organizationId, conversationId, leadId, agentRole, actorId } = context;
    const reason = input.reason.trim();
    const urgency = input.urgency || 'medium';
    const summary = input.summary?.trim() || reason;
    if (context.durableFleet) {
      // The fenced Fleet settlement records the handoff once alongside the draft.
      return { success: true, tool: 'escalateToHuman', data: { requiresReview: true } };
    }
    const effectiveOrgId = await resolveValidOrganizationId(userId, organizationId);

    if (isSupabaseAdminConfigured) {
      try {
        if (conversationId && isValidUuid(conversationId)) {
          await supabaseAdmin
            .from('conversations')
            .update({
              status: 'needs_attention',
              control_mode: 'human',
              handoff_reason: reason,
              updated_at: new Date().toISOString(),
            })
            .eq('id', conversationId);
        }

        if (leadId && isValidUuid(leadId) && effectiveOrgId) {
          await supabaseAdmin.from('crm_activities').insert({
            organization_id: effectiveOrgId,
            lead_id: leadId,
            activity_type: 'note',
            title: `AI Escalation (${urgency}): ${reason.slice(0, 90)}`,
            body: summary,
            metadata: {
              source: 'ai_tool',
              tool: 'escalateToHuman',
              agent_role: agentRole || 'receptionist',
              urgency,
              conversation_id: conversationId || null,
            },
          });
        }
      } catch {
        // Non-blocking DB handoff propagation
      }
    }

    await this.recordAuditLog({
      organization_id: organizationId || userId,
      actor_id: actorId || (agentRole ? `agent:${agentRole}` : 'ai-workforce'),
      actor_type: context.actorType === 'staff' ? 'user' : 'ai_agent',
      action: 'ai_tool.escalate_to_human',
      target_type: conversationId ? 'conversation' : 'lead',
      target_id: conversationId || leadId || userId,
      changes: { reason, urgency, summary },
    });

    return {
      success: true,
      tool: 'escalateToHuman',
      data: {
        escalated: true,
        reason,
        urgency,
        summary,
        conversationId: conversationId || null,
      },
    };
  }

  // -------------------------------------------------------------
  // 9. Save Scoped Customer Preference (Per-Lead Memory)
  // -------------------------------------------------------------
  private static async saveCustomerPreference(
    input: SaveCustomerPreferenceInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const { userId, organizationId, leadId, conversationId, agentRole, customerPhone, customerEmail, actorId } =
      context;
    const normalizedKey =
      input.key
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_.-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || 'customer_preference';
    const cleanedValue = input.value.trim().slice(0, 300);
    const targetLeadKey = leadId || conversationId || customerEmail || customerPhone || 'session';
    const effectiveOrgId = await resolveValidOrganizationId(userId, organizationId);

    const existing = this.inMemoryCustomerPreferences.get(targetLeadKey) || {};
    existing[normalizedKey] = cleanedValue;
    this.inMemoryCustomerPreferences.set(targetLeadKey, existing);

    if (isSupabaseAdminConfigured && isValidUuid(userId)) {
      try {
        await supabaseAdmin.from('agent_memories').upsert(
          {
            user_id: userId,
            organization_id: effectiveOrgId,
            lead_id: targetLeadKey,
            key: normalizedKey,
            value: cleanedValue,
          },
          { onConflict: 'user_id,lead_id,key' }
        );

        if (leadId && isValidUuid(leadId) && effectiveOrgId) {
          await supabaseAdmin.from('crm_activities').insert({
            organization_id: effectiveOrgId,
            lead_id: leadId,
            activity_type: 'note',
            title: `Saved customer preference: ${normalizedKey}`,
            body: cleanedValue,
            metadata: {
              source: 'ai_tool',
              tool: 'saveCustomerPreference',
              agent_role: agentRole || 'receptionist',
              key: normalizedKey,
            },
          });
        }
      } catch {
        // Non-blocking DB memory persistence
      }
    }

    await this.recordAuditLog({
      organization_id: organizationId || userId,
      actor_id: actorId || (agentRole ? `agent:${agentRole}` : 'ai-workforce'),
      actor_type: context.actorType === 'staff' ? 'user' : 'ai_agent',
      action: 'ai_tool.save_customer_preference',
      target_type: 'lead',
      target_id: targetLeadKey,
      changes: { key: normalizedKey, value: cleanedValue },
    });

    return {
      success: true,
      tool: 'saveCustomerPreference',
      data: {
        saved: true,
        leadId: targetLeadKey,
        key: normalizedKey,
        value: cleanedValue,
      },
    };
  }

  // -------------------------------------------------------------
  // Helper: Central Immutable Audit Logger
  // -------------------------------------------------------------
  private static async recordAuditLog(log: {
    organization_id: string;
    actor_id?: string | null;
    actor_type?: 'ai_agent' | 'user' | 'system' | 'api_key' | 'cron';
    action: string;
    target_type: string;
    target_id: string;
    changes: Record<string, any>;
    metadata?: Record<string, any>;
  }): Promise<void> {
    const actorType = log.actor_type || 'ai_agent';
    const dbActorId = isValidUuid(log.actor_id) ? log.actor_id : null;
    const validOrgId = isValidUuid(log.organization_id) ? log.organization_id : null;

    const entry = {
      id: newUuid(),
      organization_id: log.organization_id,
      actor_id: dbActorId,
      actor_type: actorType,
      action: log.action,
      target_type: log.target_type,
      target_id: log.target_id,
      changes: {
        ...log.changes,
        ...(log.actor_id && !dbActorId ? { raw_actor_identifier: log.actor_id } : {}),
      },
      metadata: log.metadata || {},
      created_at: new Date().toISOString(),
    };

    this.inMemoryAuditLogs.push(entry);

    if (validOrgId) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        await client.from('audit_logs').insert({ ...entry, organization_id: validOrgId });
      } catch {
        // In-memory fallback
      }
    }
  }

  // -------------------------------------------------------------
  // Seeders for Tests & Local Mocks
  // -------------------------------------------------------------
  static seedAppointment(apt: Appointment): void {
    this.inMemoryAppointments.set(apt.id, apt);
  }

  static getAppointment(id: string): Appointment | undefined {
    return this.inMemoryAppointments.get(id);
  }

  static getAppointments(): Appointment[] {
    return Array.from(this.inMemoryAppointments.values());
  }

  static seedOrder(order: Order): void {
    this.inMemoryOrders.set(order.id, order);
  }

  static getCustomerPreferences(leadId: string): Record<string, string> {
    return this.inMemoryCustomerPreferences.get(leadId) || {};
  }

  static getAuditLogs(): any[] {
    return this.inMemoryAuditLogs;
  }

  static clearInMemory(): void {
    this.inMemoryAppointments.clear();
    this.inMemoryOrders.clear();
    this.inMemoryCustomerPreferences.clear();
    this.inMemoryAuditLogs = [];
    clearOfflineReservations();
  }

  /**
   * Read-only Meta Product Catalog search scoped strictly to the active tenant workspace.
   */
  private static async searchCatalogProducts(
    params: SearchCatalogProductsInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const resolvedOrgId =
      (await resolveValidOrganizationId(context.userId, context.organizationId)) ||
      context.organizationId ||
      context.userId;

    const searchRes = await MetaCatalogService.searchProducts({
      organizationId: resolvedOrgId,
      query: params.query,
      category: params.category,
      inStockOnly: params.inStockOnly,
      maxPrice: params.maxPrice,
      limit: params.limit,
    });

    const formatted = searchRes.products.map((p) => ({
      externalProductId: p.externalProductId,
      retailerId: p.retailerId,
      itemGroupId: p.itemGroupId,
      title: p.title,
      brand: p.brand,
      category: p.category,
      availability: p.availability,
      priceAmount: p.priceAmount,
      salePriceAmount: p.salePriceAmount,
      currency: p.currency,
      formattedPrice: p.formattedPrice,
      variants: p.variants,
      productUrl: p.productUrl,
      imageUrl: p.imageUrl,
      description: p.description?.slice(0, 320) || null,
      lastSyncedAt: p.lastSyncedAt,
    }));

    return {
      success: true,
      tool: 'searchCatalogProducts',
      data: {
        readOnly: true,
        hasSelectedCatalog: searchRes.hasSelectedCatalog,
        staleWarning: searchRes.staleWarning,
        lastSyncedAt: searchRes.lastSyncedAt,
        count: formatted.length,
        escalationRecommended: !searchRes.hasSelectedCatalog || searchRes.staleWarning || formatted.length === 0,
        products: formatted,
      },
    };
  }

  /**
   * Read-only side-by-side Meta Product Catalog comparison scoped strictly to the active tenant workspace.
   */
  private static async compareCatalogProducts(
    params: CompareCatalogProductsInput,
    context: ToolExecutionContext
  ): Promise<ToolExecutionResponse> {
    const resolvedOrgId =
      (await resolveValidOrganizationId(context.userId, context.organizationId)) ||
      context.organizationId ||
      context.userId;

    const cmp = await MetaCatalogService.compareProducts({
      organizationId: resolvedOrgId,
      identifiers: params.identifiers,
    });

    return {
      success: true,
      tool: 'compareCatalogProducts',
      data: {
        readOnly: true,
        hasSelectedCatalog: cmp.hasSelectedCatalog,
        staleWarning: cmp.staleWarning,
        lastSyncedAt: cmp.lastSyncedAt,
        unmatchedQueries: cmp.unmatchedQueries,
        escalationRecommended:
          !cmp.hasSelectedCatalog || cmp.staleWarning || cmp.unmatchedQueries.length > 0 || cmp.matchedProducts.length < 2,
        products: cmp.matchedProducts.map((p) => ({
          externalProductId: p.externalProductId,
          retailerId: p.retailerId,
          title: p.title,
          brand: p.brand,
          category: p.category,
          availability: p.availability,
          priceAmount: p.priceAmount,
          salePriceAmount: p.salePriceAmount,
          currency: p.currency,
          formattedPrice: p.formattedPrice,
          variants: p.variants,
          productUrl: p.productUrl,
          description: p.description?.slice(0, 280) || null,
        })),
      },
    };
  }
}
