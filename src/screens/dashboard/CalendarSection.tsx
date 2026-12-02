"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  Plus,
  Clock,
  User,
  Phone,
  XCircle,
  AlertTriangle,
  X,
  Loader2,
  Link2,
  Check,
  Star,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { useCalendarStore } from "../../store/calendarStore";
import { crmFetch } from "../../lib/crm/crmApi";
import { Appointment } from "../../types/database";
import {
  CONSOLE_PANEL_FLUSH,
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_HEADING,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_DANGER,
  CONSOLE_BADGE_MUTED,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

const STATUS_BADGES: Record<Appointment["status"], string> = {
  scheduled: CONSOLE_BADGE_INFO,
  confirmed: CONSOLE_BADGE_LIVE,
  completed: CONSOLE_BADGE_MUTED,
  cancelled: CONSOLE_BADGE_DANGER,
  no_show: CONSOLE_BADGE_MUTED,
};

interface ExternalCalendarInfo {
  provider: "google_calendar" | "microsoft_calendar";
  accountIdentifier: string;
  accountName?: string;
  externalCalendarId: string;
  calendarName: string;
  syncEnabled: boolean;
}

interface ExternalCalendarEventItem {
  id: string;
  externalEventId: string;
  calendarId: string;
  calendarName: string;
  provider: "google_calendar" | "microsoft_calendar";
  accountIdentifier: string;
  title: string;
  startTime: string;
  endTime: string;
  htmlLink?: string;
}

function formatEventDateTime(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  const isAllDay = /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (isAllDay) {
    return `${date.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short", year: "numeric" })} · All day`;
  }
  return `${date.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short", year: "numeric" })} · ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export function CalendarSection() {
  const {
    appointments,
    isLoading,
    loadError,
    organizationId,
    fetchAppointments,
    createAppointment,
    updateAppointmentStatus,
  } = useCalendarStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [serviceName, setServiceName] = useState("Consultation");
  const [dateStr, setDateStr] = useState(new Date().toISOString().slice(0, 10));
  const [startTimeStr, setStartTimeStr] = useState("10:00");
  const [endTimeStr, setEndTimeStr] = useState("11:00");
  const [notes, setNotes] = useState("");
  const [conflictError, setConflictError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [viewFilter, setViewFilter] = useState<"all" | "scheduled" | "confirmed" | "completed">("all");
  const [copiedBooking, setCopiedBooking] = useState(false);
  const [calendarNotice, setCalendarNotice] = useState<string | null>(null);
  const [cancellationPending, setCancellationPending] = useState<string | null>(null);
  const [localTimeZone, setLocalTimeZone] = useState("UTC");
  const [connectedCalendars, setConnectedCalendars] = useState<ExternalCalendarInfo[]>([]);
  const [externalEvents, setExternalEvents] = useState<ExternalCalendarEventItem[]>([]);
  const [isLoadingExternal, setIsLoadingExternal] = useState(true);
  const [isSyncingExternal, setIsSyncingExternal] = useState(false);
  const [externalEventsError, setExternalEventsError] = useState<string | null>(null);

  const loadExternalCalendarEvents = useCallback(async (forceSync = false) => {
    if (forceSync) {
      setIsSyncingExternal(true);
    } else {
      setIsLoadingExternal(true);
    }
    setExternalEventsError(null);

    if (forceSync) {
      const res = await crmFetch<{
        success?: boolean;
        connected?: boolean;
        events?: ExternalCalendarEventItem[];
        error?: string;
      }>("/api/integrations/calendar", {
        method: "POST",
        body: JSON.stringify({ action: "sync_external" }),
      });

      setIsSyncingExternal(false);
      setIsLoadingExternal(false);
      if (!res.ok) {
        setExternalEventsError(res.error || "Could not sync connected calendar events.");
        return;
      }
      setExternalEvents(res.data?.events || []);
      if (res.data?.error) {
        setExternalEventsError(res.data.error);
      } else {
        setCalendarNotice(
          `Synced ${(res.data?.events || []).length} external calendar event(s) from your connected calendar.`,
        );
      }
      return;
    }

    const res = await crmFetch<{
      connected?: boolean;
      calendars?: ExternalCalendarInfo[];
      externalEvents?: ExternalCalendarEventItem[];
      externalEventsError?: string;
    }>("/api/integrations/calendar?includeEvents=true");

    setIsLoadingExternal(false);
    if (!res.ok) {
      setExternalEventsError(res.error || "Could not load connected calendar status.");
      return;
    }
    setConnectedCalendars(res.data?.calendars || []);
    setExternalEvents(res.data?.externalEvents || []);
    if (res.data?.externalEventsError) {
      setExternalEventsError(res.data.externalEventsError);
    }
  }, []);

  useEffect(() => {
    setLocalTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  }, []);

  useEffect(() => {
    fetchAppointments();
    void loadExternalCalendarEvents(false);
  }, [fetchAppointments, loadExternalCalendarEvents, organizationId]);

  useEffect(() => {
    if (!isModalOpen || isSubmitting) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsModalOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [isModalOpen, isSubmitting]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter((apt) => {
      if (viewFilter === "all") return true;
      return apt.status === viewFilter;
    });
  }, [appointments, viewFilter]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!customerName.trim() || !serviceName.trim()) {
      setConflictError("Enter a customer name and service.");
      return;
    }
    if (endTimeStr <= startTimeStr) {
      setConflictError("End time must be after start time.");
      return;
    }
    setConflictError("");
    setIsSubmitting(true);

    const start = new Date(`${dateStr}T${startTimeStr}:00`);
    const end = new Date(`${dateStr}T${endTimeStr}:00`);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
      setConflictError("Enter a valid appointment date and time.");
      setIsSubmitting(false);
      return;
    }

    const result = await createAppointment({
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim() || null,
      customer_email: customerEmail.trim() || null,
      service_name: serviceName.trim(),
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      status: "scheduled",
      notes: notes.trim() || null,
      reminder_sent: false,
    });

    setIsSubmitting(false);

    if (result.error || result.conflictError) {
      setConflictError(
        result.conflictError || result.error || "Could not save this appointment. Check details and try again."
      );
      return;
    }

    if (result.appointment) {
      setIsModalOpen(false);
      setCustomerName("");
      setCustomerPhone("");
      setCustomerEmail("");
      setNotes("");
      void loadExternalCalendarEvents(false);
    }
  };

  const handleCopyBookingLink = async () => {
    if (!organizationId) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "https://starx-flow.runs-on.dev";
    const url = `${origin}/book/${encodeURIComponent(organizationId)}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      setCalendarNotice(`Booking page: ${url}`);
      return;
    }
    setCopiedBooking(true);
    setCalendarNotice(`Public booking link copied: ${url}`);
    setTimeout(() => setCopiedBooking(false), 2000);
  };

  const handleStatusChange = async (apt: Appointment, nextStatus: Appointment["status"]) => {
    if (nextStatus === apt.status && nextStatus !== "cancelled") return;
    if (nextStatus === "cancelled") {
      if (cancellationPending) return;
      if (apt.status !== "cancelled" && !confirm(`Cancel the appointment for ${apt.customer_name}?`)) return;
      setCancellationPending(apt.id);
    }
    const updated = await updateAppointmentStatus(apt.id, nextStatus);
    if (nextStatus === "cancelled") setCancellationPending(null);
    if (updated.error) {
      setCalendarNotice(updated.error);
      return;
    }
    if (nextStatus === "cancelled") {
      setCalendarNotice(updated.externalCancellationComplete === false
        ? `Cancelled the appointment for ${apt.customer_name} in the workspace calendar. External calendar sync needs attention.`
        : apt.status === "cancelled"
          ? "External calendar cancellation is up to date."
          : `Cancelled the appointment for ${apt.customer_name} in the workspace calendar.`);
    } else if (nextStatus === "completed") {
      const res = await crmFetch<{ success: boolean; result?: { action: string } }>("/api/automation/recovery", {
        method: "POST",
        body: JSON.stringify({
          mode: "review_request",
          appointmentId: apt.id,
          customerName: apt.customer_name,
          customerPhone: apt.customer_phone,
          customerEmail: apt.customer_email,
          serviceName: apt.service_name,
        }),
      });
      if (res.ok && res.data?.result) {
        setCalendarNotice(
          res.data.result.action === "review_scheduled"
            ? `Scheduled 2h post-visit Google review request for ${apt.customer_name}.`
            : res.data.result.action === "recovery_task_created"
              ? `Created private recovery task for ${apt.customer_name} (escalation detected).`
            : `Visit completed; no review outreach was scheduled for ${apt.customer_name}.`
        );
      } else {
        setCalendarNotice(res.error || 'Visit completed, but review outreach was not scheduled. Retry from this appointment.');
      }
    } else if (nextStatus === "no_show") {
      const res = await crmFetch<{ result?: { scheduled: boolean } }>("/api/automation/recovery", {
        method: "POST",
        body: JSON.stringify({
          mode: "noshow_recovery",
          appointmentId: apt.id,
          customerName: apt.customer_name,
          customerPhone: apt.customer_phone,
          customerEmail: apt.customer_email,
          serviceName: apt.service_name,
        }),
      });
      setCalendarNotice(res.ok
        ? res.data?.result?.scheduled
          ? `Queued no-show rebooking outreach for ${apt.customer_name}.`
          : `No-show saved; ${apt.customer_name} has no verified contact for rebooking outreach.`
        : res.error || 'No-show saved, but rebooking outreach was not queued. Retry from this appointment.');
    }
  };

  return (
    <div className="h-full flex flex-col max-w-7xl mx-auto space-y-6 select-none tabular-nums">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className={CONSOLE_HEADING}>Bookings & schedule</h1>
            <span className={CONSOLE_BADGE_MUTED}>Google & Outlook sync</span>
          </div>
          <p className="text-xs sm:text-sm text-[#8c9890] mt-0.5">
            Appointment queue with double-booking checks and review triggers
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connectedCalendars.length > 0 && (
            <button
              type="button"
              onClick={() => void loadExternalCalendarEvents(true)}
              disabled={isSyncingExternal}
              className={CONSOLE_BTN_SECONDARY}
            >
              <RefreshCw className={cn("w-3.5 h-3.5", isSyncingExternal && "animate-spin")} />
              <span>{isSyncingExternal ? "Syncing..." : "Sync calendar"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyBookingLink}
            disabled={!organizationId}
            className={CONSOLE_BTN_SECONDARY}
          >
            {copiedBooking ? <Check className="w-3.5 h-3.5 text-[#34d399]" /> : <Link2 className="w-3.5 h-3.5" />}
            <span>{copiedBooking ? "Copied link" : "Copy booking page"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setConflictError("");
              setIsModalOpen(true);
            }}
            className={CONSOLE_BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Appointment</span>
          </button>
        </div>
      </div>

      {loadError && <p role="alert" className="text-sm text-red-300">{loadError}</p>}

      {calendarNotice && (
        <div className={cn(CONSOLE_BADGE_LIVE, "w-full justify-between px-4 py-2.5 rounded-xl")}>
          <span className="truncate">{calendarNotice}</span>
          <button type="button" onClick={() => setCalendarNotice(null)} className="underline text-[11px] shrink-0 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 border-b border-[#edf0ee]/[0.08] pb-3 overflow-x-auto">
        {(["all", "scheduled", "confirmed", "completed"] as const).map((tab) => (
          <button
            type="button"
            key={tab}
            onClick={() => setViewFilter(tab)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer",
              viewFilter === tab
                ? "bg-[#19201d] text-[#edf0ee] border border-[#edf0ee]/10"
                : "text-[#8c9890] hover:text-[#edf0ee]"
            )}
          >
            {tab}
          </button>
        ))}
        <span className="ml-auto text-xs text-[#8c9890]">Timezone: {localTimeZone}</span>
      </div>

      {/* Synced Google & Outlook Events */}
      <div className={cn(CONSOLE_PANEL_FLUSH, "p-5 space-y-4")}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#edf0ee]/[0.08] pb-3.5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-medium text-[#edf0ee]">Synced Google & Outlook events</h2>
              <span className={connectedCalendars.length > 0 ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
                {connectedCalendars.length > 0
                  ? `${externalEvents.length} busy event${externalEvents.length === 1 ? "" : "s"}`
                  : "Not connected"}
              </span>
            </div>
            <p className="text-xs text-[#8c9890]">
              {connectedCalendars.length > 0
                ? connectedCalendars
                    .map((cal) => `${cal.provider === "google_calendar" ? "Google" : "Outlook"}: ${cal.accountIdentifier} (${cal.calendarName})`)
                    .join(" · ")
                : "Connect Google Calendar or Outlook in Settings to import busy events and prevent double-bookings."}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {connectedCalendars.length > 0 ? (
              <button
                type="button"
                onClick={() => void loadExternalCalendarEvents(true)}
                disabled={isSyncingExternal}
                className={CONSOLE_BTN_SECONDARY}
              >
                <RefreshCw className={cn("w-3.5 h-3.5", isSyncingExternal && "animate-spin")} />
                <span>{isSyncingExternal ? "Syncing..." : "Sync now"}</span>
              </button>
            ) : (
              <Link href="/dashboard?section=settings" className={CONSOLE_BTN_SECONDARY}>
                <span>Connect Google Calendar</span>
              </Link>
            )}
          </div>
        </div>

        {externalEventsError && (
          <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
            {externalEventsError}
          </p>
        )}

        {isLoadingExternal ? (
          <div className="flex items-center gap-2 text-xs text-[#8c9890] py-3">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Loading synced calendar events...</span>
          </div>
        ) : connectedCalendars.length > 0 && externalEvents.length === 0 ? (
          <div className="text-xs text-[#8c9890] py-3">
            No upcoming or recent events found in the connected calendar window (-14 to +30 days). Create an event in Google Calendar and click Sync now.
          </div>
        ) : externalEvents.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {externalEvents.map((evt) => (
              <div
                key={`${evt.provider}-${evt.externalEventId}`}
                className="rounded-xl bg-[#0d1210] border border-[#edf0ee]/[0.08] px-3.5 py-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-medium text-[#edf0ee] truncate">{evt.title}</div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8c9890] font-mono">
                    <Clock className="w-3 h-3 shrink-0" strokeWidth={1.65} />
                    <span className="truncate">{formatEventDateTime(evt.startTime)}</span>
                  </div>
                  <div className="text-[11px] text-[#8c9890] truncate">
                    {evt.provider === "google_calendar" ? "Google Calendar" : "Outlook Calendar"} · {evt.calendarName}
                  </div>
                </div>
                {evt.htmlLink && (
                  <a
                    href={evt.htmlLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${evt.title} in external calendar`}
                    className="p-1.5 rounded-md text-[#8c9890] hover:text-[#edf0ee] hover:bg-[#19201d] shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Appointments Table */}
      <div className={cn(CONSOLE_PANEL_FLUSH, "flex flex-col")}>
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#edf0ee]/[0.08] bg-[#0d1210]">
                <th className="px-5 py-3 font-medium text-[#8c9890]">Date & time</th>
                <th className="px-5 py-3 font-medium text-[#8c9890]">Customer</th>
                <th className="px-5 py-3 font-medium text-[#8c9890]">Service</th>
                <th className="px-5 py-3 font-medium text-[#8c9890]">Status</th>
                <th className="px-5 py-3 font-medium text-[#8c9890] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0ee]/[0.06]">
              {filteredAppointments.map((apt) => {
                const startDate = new Date(apt.start_time);
                const endDate = new Date(apt.end_time);
                const badge = STATUS_BADGES[apt.status] || CONSOLE_BADGE_INFO;

                return (
                  <tr key={apt.id} className="hover:bg-[#19201d]/60 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#edf0ee]">
                        {startDate.toLocaleDateString("de-DE", {
                          weekday: "short",
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </div>
                      <div className="flex items-center gap-1.5 text-[#8c9890] text-[11px] mt-0.5 font-mono">
                        <Clock className="w-3 h-3" strokeWidth={1.65} />
                        <span>
                          {startDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                          {endDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#edf0ee] flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#8c9890]" strokeWidth={1.65} />
                        {apt.customer_name}
                      </div>
                      {apt.customer_phone && (
                        <div className="flex items-center gap-1 text-[#8c9890] text-[11px] mt-0.5 font-mono">
                          <Phone className="w-3 h-3" strokeWidth={1.65} />
                          <span>{apt.customer_phone}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-[#a1aaa4]">{apt.service_name}</span>
                      {apt.notes && (
                        <p className="text-[11px] text-[#8c9890] truncate max-w-xs mt-0.5">
                          {apt.notes}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <select
                        value={apt.status}
                        aria-label={`Appointment status for ${apt.customer_name}`}
                        disabled={apt.status !== "scheduled" && apt.status !== "confirmed"}
                        onChange={(e) => void handleStatusChange(apt, e.target.value as Appointment["status"])}
                        className={cn(CONSOLE_INPUT, badge, "px-2.5 py-1 cursor-pointer")}
                      >
                        <option value="scheduled" disabled={apt.status !== "scheduled"} className="bg-[#0c100e] text-[#edf0ee]">Scheduled</option>
                        <option value="confirmed" className="bg-[#0c100e] text-[#edf0ee]">Confirmed</option>
                        <option value="completed" className="bg-[#0c100e] text-[#edf0ee]">Completed</option>
                        <option value="cancelled" className="bg-[#0c100e] text-[#edf0ee]">Cancelled</option>
                        <option value="no_show" className="bg-[#0c100e] text-[#edf0ee]">No show</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {apt.status === "scheduled" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(apt, "confirmed")}
                            className="px-2.5 py-1 rounded-md bg-[#4cc38a]/12 hover:bg-[#4cc38a]/20 text-[#4cc38a] font-medium border border-[#4cc38a]/25 text-[11px] cursor-pointer"
                          >
                            Confirm
                          </button>
                        )}
                        {apt.status === "confirmed" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(apt, "completed")}
                            className="px-2 py-1 rounded-md bg-[#34d399]/10 hover:bg-[#34d399]/20 text-[#34d399] border border-[#34d399]/25 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            title="Complete visit & queue Google review request"
                          >
                            <Star className="w-3 h-3" />
                            <span>Complete</span>
                          </button>
                        )}
                        {(apt.status === "scheduled" || apt.status === "confirmed") && (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(apt, "cancelled")}
                            disabled={Boolean(cancellationPending)}
                            aria-label={`Cancel appointment for ${apt.customer_name}`}
                            className="p-1.5 rounded-md text-[#8c9890] hover:text-[#f28b8e] hover:bg-[#e5484d]/10 cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                        {apt.status === "cancelled" && (
                          <button
                            type="button"
                            disabled={Boolean(cancellationPending)}
                            onClick={() => void handleStatusChange(apt, "cancelled")}
                            className="text-[11px] text-[#a1aaa4] hover:underline disabled:opacity-50"
                          >
                            Retry calendar sync
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredAppointments.length === 0 && !isLoading && !loadError && (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center">
                    <CalendarIcon className="w-7 h-7 text-[#8c9890] mx-auto mb-2.5" strokeWidth={1.5} />
                    <h3 className="text-[#edf0ee] font-medium text-sm mb-1">No appointments</h3>
                    <p className="text-[#8c9890] text-xs">
                      Schedule a booking manually or enable WhatsApp scheduling
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-label="Schedule new appointment"
            className="rounded-2xl bg-[#0c100e] border border-[#edf0ee]/12 max-w-md max-h-[90dvh] overflow-y-auto w-full p-6 shadow-[0_24px_64px_rgba(0,0,0,0.75)] space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#edf0ee]/[0.08]">
              <h3 className="text-[#edf0ee] font-semibold text-sm flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[#a1aaa4]" strokeWidth={1.65} />
                Schedule appointment
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="text-[#8c9890] hover:text-[#edf0ee] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {conflictError && (
              <div
                role="alert"
                className={cn(CONSOLE_BADGE_DANGER, "p-3 rounded-lg w-full justify-start")}
              >
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{conflictError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[#a1aaa4] mb-1">Customer name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Maria Rossi"
                  className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs")}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#a1aaa4] mb-1">Phone</label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+39 340 1234567"
                    className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs")}
                  />
                </div>
                <div>
                  <label className="block text-[#a1aaa4] mb-1">Email</label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="maria@rossi.it"
                    className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs")}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#a1aaa4] mb-1">Service *</label>
                <input
                  type="text"
                  required
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  placeholder="Hair styling"
                  className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs")}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[#a1aaa4] mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs")}
                  />
                </div>
                <div>
                  <label className="block text-[#a1aaa4] mb-1">Start</label>
                  <input
                    type="time"
                    required
                    value={startTimeStr}
                    onChange={(e) => setStartTimeStr(e.target.value)}
                    className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs")}
                  />
                </div>
                <div>
                  <label className="block text-[#a1aaa4] mb-1">End</label>
                  <input
                    type="time"
                    required
                    value={endTimeStr}
                    onChange={(e) => setEndTimeStr(e.target.value)}
                    className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs")}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#a1aaa4] mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional booking context"
                  className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs")}
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className={CONSOLE_BTN_SECONDARY}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className={CONSOLE_BTN_PRIMARY}>
                  {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Confirm Slot"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
