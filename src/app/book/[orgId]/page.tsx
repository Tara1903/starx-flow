"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Calendar, Clock, MapPin, CheckCircle2, Loader2, ShieldCheck, ArrowUpRight } from "lucide-react";
import { PublicThemeSelector, usePublicSurfaceTheme } from "@/components/shared/PublicThemeSelector";
import { createIdempotencyKey } from "@/lib/idempotency";

interface PublicService {
  id: string;
  name: string;
  priceEur: number;
  currency: string;
  durationMinutes: number;
  description?: string;
}

export default function PublicBookingPage() {
  const params = useParams<{ orgId: string }>();
  const orgId = params?.orgId || "default-org";

  const [loading, setLoading] = useState(true);
  const [businessName, setBusinessName] = useState("StarX Flow Booking");
  const [location, setLocation] = useState("");
  const [timezone, setTimezone] = useState("Europe/Berlin");
  const [services, setServices] = useState<PublicService[]>([]);
  const [selectedService, setSelectedService] = useState("");
  const [date, setDate] = useState("");
  const [calendarDate, setCalendarDate] = useState("");
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [selectedHour, setSelectedHour] = useState("");
  const pendingRequest = useRef<{ payload: string; key: string } | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [managementToken, setManagementToken] = useState<string | null>(null);
  const [managementNotice, setManagementNotice] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleSlots, setRescheduleSlots] = useState<{ startHour: string; label: string; timezone: string }[]>([]);
  const { choice, resolvedTheme, setChoice } = usePublicSurfaceTheme();
  const [confirmed, setConfirmed] = useState<{
    confirmationCode: string;
    serviceName: string;
    startTime: string;
    status?: string;
    timezone?: string;
  } | null>(null);

  useEffect(() => {
    let activeRequest: AbortController | undefined;
    const readLink = () => {
      activeRequest?.abort();
      const token = new URLSearchParams(window.location.hash.slice(1)).get("manage");
      setManagementToken(token);
      setConfirmed(null);
      setManagementNotice(null);
      setRescheduleDate("");
      setRescheduleSlots([]);
      if (!token) return;
      const controller = new AbortController();
      activeRequest = controller;
      void fetch(`/api/booking/${encodeURIComponent(orgId)}`, {
        headers: { "x-booking-management-token": token },
        cache: "no-store",
        signal: controller.signal,
      }).then(async response => {
        if (!response.ok) throw new Error("Booking management link is unavailable.");
        const booking = await response.json();
        if (!controller.signal.aborted) setConfirmed(booking);
      }).catch(() => {
        if (!controller.signal.aborted) setManagementNotice("Booking management link is unavailable. Contact the business for help.");
      });
    };
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => {
      activeRequest?.abort();
      window.removeEventListener("hashchange", readLink);
    };
  }, [orgId]);

  const loadRescheduleSlots = async () => {
    if (!managementToken || !rescheduleDate || submitting) return;
    setSubmitting(true);
    setManagementNotice(null);
    setRescheduleSlots([]);
    try {
      const response = await fetch(`/api/booking/${encodeURIComponent(orgId)}?rescheduleDate=${encodeURIComponent(rescheduleDate)}`, {
        headers: { "x-booking-management-token": managementToken },
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Could not load available times.");
      setRescheduleSlots(result.slots);
      if (!result.slots.length) setManagementNotice("No other times are available on this date.");
    } catch (err) {
      setManagementNotice(err instanceof Error ? err.message : "Could not load available times.");
    } finally {
      setSubmitting(false);
    }
  };

  const updateBooking = async (change: { action: "cancel" } |
    { action: "reschedule"; date: string; startHour: string; expectedStartTime: string }) => {
    if (!managementToken || submitting) return;
    if (!window.confirm(change.action === "cancel" ? "Cancel this appointment?" : "Move this appointment to the selected time?")) return;
    setSubmitting(true);
    setManagementNotice(null);
    try {
      const response = await fetch(`/api/booking/${encodeURIComponent(orgId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-booking-management-token": managementToken },
        body: JSON.stringify(change),
      });
      const booking = await response.json();
      if (!response.ok) throw new Error(booking.error?.message || "Could not update this appointment.");
      if (typeof booking.managementToken === "string") {
        setManagementToken(booking.managementToken);
        window.history.replaceState(window.history.state, "", `#manage=${booking.managementToken}`);
      }
      setConfirmed(booking);
      setRescheduleDate("");
      setRescheduleSlots([]);
      if (booking.externalCancellationComplete === false) {
        setManagementNotice("Your booking is cancelled. Contact the business if the external calendar still shows it.");
      } else if (change.action === "reschedule") {
        setManagementNotice("Your appointment was rescheduled.");
      }
    } catch (err) {
      setManagementNotice(err instanceof Error ? err.message : "Could not confirm the update. Reload and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const loadAvailability = async () => {
      setLoading(true);
      setError(null);
      setAvailableSlots([]);
      setSelectedHour("");
      try {
        const query = new URLSearchParams();
        if (date) query.set("date", date);
        if (selectedService) query.set("service", selectedService);
        const res = await fetch(`/api/booking/${encodeURIComponent(orgId)}?${query}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok || !data?.success) {
          setError(data?.error?.message || "Unable to load booking calendar right now.");
          return;
        }
        setBusinessName(data.businessName || "StarX Flow Booking");
        setLocation(data.location || "");
        setTimezone(data.timezone || "Europe/Berlin");
        const catalog: PublicService[] = Array.isArray(data.services) ? data.services : [];
        setServices(catalog);
        setCalendarDate(data.date);
        const slots: string[] = Array.isArray(data.availableSlots) ? data.availableSlots : [];
        setAvailableSlots(slots);
        if (slots.length > 0) setSelectedHour(slots[0].slice(0, 5));
      } catch {
        if (!controller.signal.aborted) setError("Unable to load booking calendar right now.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void loadAvailability();
    return () => controller.abort();
  }, [orgId, date, selectedService]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || loading || !selectedHour) return;
    setError(null);
    setSubmitting(true);

    try {
      const payload = JSON.stringify({
        customerName,
        customerEmail,
        customerPhone,
        serviceName: selectedService || services[0]?.name || "Consultation",
        date: calendarDate,
        startHour: selectedHour,
        notes,
      });
      if (pendingRequest.current?.payload !== payload) {
        pendingRequest.current = { payload, key: createIdempotencyKey("booking") };
      }
      const res = await fetch(`/api/booking/${encodeURIComponent(orgId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": pendingRequest.current.key },
        body: payload,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message || json?.error || "Could not complete booking.");
      } else {
        if (typeof json.managementToken === "string") {
          setManagementToken(json.managementToken);
          window.history.replaceState(window.history.state, "", `#manage=${json.managementToken}`);
        }
        setConfirmed({
          confirmationCode: json.confirmationCode,
          serviceName: json.serviceName,
          startTime: json.startTime,
        });
      }
    } catch {
      setError("Network error while scheduling appointment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-public-surface=""
      data-public-theme={resolvedTheme}
      className="min-h-screen bg-[var(--pub-canvas)] text-[var(--pub-text)] px-4 pt-28 pb-16 font-sans transition-colors duration-200"
    >
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="rounded-2xl bg-[var(--pub-surface)] border border-[var(--pub-border)] p-6 space-y-3 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--pub-accent-text)] font-medium">
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              Instant Online Scheduling
            </span>
            <PublicThemeSelector choice={choice} onChange={setChoice} />
          </div>
          <h1 className="text-2xl font-semibold text-[var(--pub-text)]">{businessName}</h1>
          <div className="flex flex-wrap gap-4 text-xs text-[var(--pub-secondary)]">
            {location && (
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[var(--pub-accent-text)]" aria-hidden="true" />
                {location}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[var(--pub-accent-text)]" aria-hidden="true" />
              {timezone}
            </span>
          </div>
          {orgId === "demo" && (
            <div className="rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] p-3.5 text-xs text-[var(--pub-secondary)] space-y-1">
              <p className="font-semibold text-[var(--pub-accent-text)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Isolated Interactive Demonstration · Simulated Booking Sandbox
              </p>
              <p>
                Schedule, reschedule, or cancel a sample appointment below without affecting any real customer workspace or internal records.
              </p>
            </div>
          )}
        </div>

        {managementNotice && <p role="status" className="text-sm">{managementNotice}</p>}
        {confirmed ? (
          <div className="rounded-2xl bg-[var(--pub-surface)] border border-[var(--pub-accent-solid)] p-7 space-y-5 shadow-md">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-[var(--pub-accent-text)]" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-semibold text-[var(--pub-text)]">
                  {confirmed.status === "cancelled" ? "Appointment Cancelled"
                    : confirmed.status === "completed" ? "Appointment Completed"
                    : confirmed.status === "no_show" ? "Appointment Recorded as No-Show"
                    : "Appointment Confirmed"}
                </h2>
                <p className="text-xs text-[var(--pub-secondary)] font-mono">Code: {confirmed.confirmationCode}</p>
              </div>
            </div>

            {managementToken && Date.parse(confirmed.startTime) > Date.now() &&
              (!confirmed.status || ["scheduled", "confirmed"].includes(confirmed.status)) && (
              <div className="space-y-2 text-xs">
                <p>Save this page address to manage your booking. Keep it private.</p>
                <label className="block">
                  New appointment date
                  <input type="date" value={rescheduleDate} disabled={submitting}
                    onChange={event => { setRescheduleDate(event.target.value); setRescheduleSlots([]); }}
                    className="ml-2 rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] px-2 py-1" />
                </label>
                <button type="button" disabled={submitting || !rescheduleDate} onClick={() => void loadRescheduleSlots()}
                  className="rounded-lg border border-[var(--pub-border)] px-3 py-2 font-medium disabled:opacity-50">
                  Find available times
                </button>
                {rescheduleSlots.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{rescheduleSlots[0].timezone}</span>
                    {rescheduleSlots.map(slot => (
                      <button key={slot.startHour} type="button" disabled={submitting}
                        onClick={() => void updateBooking({ action: "reschedule", date: rescheduleDate,
                          startHour: slot.startHour, expectedStartTime: confirmed.startTime })}
                        className="rounded-lg border border-[var(--pub-border)] px-3 py-2 font-medium disabled:opacity-50">
                        {slot.label}
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" disabled={submitting} onClick={() => void updateBooking({ action: "cancel" })}
                  className="rounded-lg border border-[var(--pub-border)] px-3 py-2 font-medium disabled:opacity-50">
                  Cancel appointment
                </button>
              </div>
            )}
            <div className="rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] p-4 text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--pub-muted)]">Service</span>
                <span className="text-[var(--pub-text)] font-medium">{confirmed.serviceName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--pub-muted)]">Scheduled Time</span>
                <span className="text-[var(--pub-text)] font-mono">{new Date(confirmed.startTime).toLocaleString(undefined, { timeZone: confirmed.timezone || timezone })}</span>
              </div>
            </div>

          </div>
        ) : (
          <form onSubmit={handleSubmit} className="rounded-2xl bg-[var(--pub-surface)] border border-[var(--pub-border)] p-6 space-y-5 text-xs shadow-md">
            {error && (
              <div
                role="alert"
                className={
                  resolvedTheme === "light"
                    ? "p-3 rounded-lg bg-red-50 border border-red-300 text-red-800"
                    : "p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-300"
                }
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="book-service" className="block text-[var(--pub-secondary)] mb-1.5 font-medium">Service *</label>
                <select
                  id="book-service"
                  value={selectedService || services[0]?.name || "Consultation"}
                  onChange={(e) => {
                    setSelectedHour("");
                    setSelectedService(e.target.value);
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-base sm:text-sm text-[var(--pub-text)] outline-none focus:border-[var(--pub-accent-solid)]"
                >
                  {services.length > 0 ? (
                    services.map((s) => (
                      <option key={s.id || s.name} value={s.name}>
                        {s.name} — {s.priceEur === 0 ? "Free" : `${s.currency || "USD"} ${s.priceEur}`} ({s.durationMinutes}m)
                      </option>
                    ))
                  ) : (
                    <option value="Consultation">Consultation</option>
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="book-date" className="block text-[var(--pub-secondary)] mb-1.5 font-medium">Preferred Date *</label>
                <input
                  id="book-date"
                  type="date"
                  value={date || calendarDate}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setSelectedHour("");
                    setDate(e.target.value);
                  }}
                  required
                  className="w-full min-h-[44px] rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-base sm:text-sm text-[var(--pub-text)] outline-none focus:border-[var(--pub-accent-solid)]"
                />
              </div>
            </div>

            <div>
              <span className="block text-[var(--pub-secondary)] mb-1.5 font-medium">Open Time Slots {loading && "(checking...)"}</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Open Time Slots">
                {!loading && !error && availableSlots.length === 0 && <p>No available slots for this date.</p>}
                {availableSlots.map((slot) => {
                  const hhmm = slot.slice(0, 5);
                  const active = selectedHour === hhmm;
                  return (
                    <button
                      key={slot}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedHour(hhmm)}
                      className={`px-3.5 py-2.5 min-h-[44px] rounded-lg border font-mono text-sm sm:text-xs transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--pub-accent-soft)] border-[var(--pub-accent-solid)] text-[var(--pub-accent-text)] font-semibold"
                          : "bg-[var(--pub-elevated)] border-[var(--pub-border)] text-[var(--pub-secondary)] hover:text-[var(--pub-text)]"
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="book-name" className="block text-[var(--pub-secondary)] mb-1.5 font-medium">Full Name *</label>
                <input
                  id="book-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Alex Morgan"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-base sm:text-sm text-[var(--pub-text)] placeholder:text-[var(--pub-muted)] outline-none focus:border-[var(--pub-accent-solid)]"
                />
              </div>
              <div>
                <label htmlFor="book-phone" className="block text-[var(--pub-secondary)] mb-1.5 font-medium">Phone *</label>
                <input
                  id="book-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+1 (555) 234-5678"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-base sm:text-sm text-[var(--pub-text)] placeholder:text-[var(--pub-muted)] outline-none focus:border-[var(--pub-accent-solid)]"
                />
              </div>
              <div>
                <label htmlFor="book-email" className="block text-[var(--pub-secondary)] mb-1.5 font-medium">Email</label>
                <input
                  id="book-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="alex@example.com"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-base sm:text-sm text-[var(--pub-text)] placeholder:text-[var(--pub-muted)] outline-none focus:border-[var(--pub-accent-solid)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="book-notes" className="block text-[var(--pub-secondary)] mb-1.5 font-medium">Notes (optional)</label>
              <textarea
                id="book-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any preferences or questions before your visit..."
                className="w-full rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-base sm:text-sm text-[var(--pub-text)] placeholder:text-[var(--pub-muted)] outline-none focus:border-[var(--pub-accent-solid)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || loading || !selectedHour}
              className="w-full py-3 min-h-[46px] px-4 rounded-xl bg-[var(--pub-accent-solid)] hover:bg-[var(--pub-accent-hover)] text-[var(--pub-accent-on-solid)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
              <span>{submitting ? "Confirming reservation..." : "Confirm Appointment"}</span>
            </button>
          </form>
        )}

        {orgId === "demo" && (
          <section
            aria-label="StarX Flow Business Operating System Demonstration Overview"
            className="rounded-2xl bg-[var(--pub-surface)] border border-[var(--pub-border)] p-6 space-y-4 text-xs shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--pub-text)]">
                StarX Flow Business OS — Complete Capability Guide
              </h2>
              <Link
                href="/signup"
                className="inline-flex items-center gap-1 text-[var(--pub-accent-text)] font-medium hover:underline"
              >
                <span>Start 7-day free trial</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
            <p className="text-[var(--pub-secondary)]">
              Transparent status of live platform modules vs. sandbox simulation vs. external provider approvals:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { title: "Website Chat & Unified Inbox", status: "Live today", desc: "Embeddable guest chat widget, instant human handoff/takeover, private internal notes, and threaded email." },
                { title: "AI Receptionist, KB & Playground", status: "Live today (NVIDIA / Gemini)", desc: "Knowledge-base grounded replies with an isolated Simulation-Only Playground before going live." },
                { title: "CRM, Tasks & Orders", status: "Live today", desc: "Workspace-scoped leads, pipelines, customer segments, internal task tracking, and order workflows." },
                { title: "Scheduling & Internal Calendar", status: "Live today (Demo simulated here)", desc: "Conflict-locked appointment slots with PostgreSQL exclusion rules and self-service reschedule/cancel links." },
                { title: "Digital Waivers & Health Intake", status: "Live today", desc: "Tokenized /intake links enforcing explicit customer consent checkboxes and capture before appointments." },
                { title: "Analytics & Business Management", status: "Live today", desc: "Workspace telemetry, live credit wallet, monthly quota tracking, RBAC team seats, and GDPR export/erasure." },
                { title: "Android Companion App", status: "Verified Companion Build", desc: "Mobile Unified Inbox, Tasks, Orders, Bookings, Subscription & Usage Center, and offline sync." },
                { title: "WhatsApp, Instagram, Messenger & Calendar Sync", status: "Available (Account Connection Required)", desc: "Meta App Review approved for WhatsApp, Instagram, and Messenger messaging. Connect authorized business accounts in Settings; standard 24-hour Meta window rules apply." },
              ].map((card) => (
                <div key={card.title} className="rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--pub-text)]">{card.title}</span>
                    <span className="text-[10px] font-mono text-[var(--pub-accent-text)]">{card.status}</span>
                  </div>
                  <p className="text-[var(--pub-secondary)] leading-relaxed">{card.desc}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 pt-1 text-[var(--pub-secondary)]">
              <Link href="/pricing" className="text-[var(--pub-accent-text)] hover:underline">
                View Pricing ($19 / $29 / $59 / $99) →
              </Link>
              <Link href="/demo" className="text-[var(--pub-accent-text)] hover:underline">
                Request Live Guided Walkthrough →
              </Link>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
