"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Calendar, Clock, MapPin, CheckCircle2, Loader2, ArrowRight, Euro } from "lucide-react";
import { PublicThemeSelector, usePublicSurfaceTheme } from "@/components/shared/PublicThemeSelector";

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
  const [date, setDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [selectedHour, setSelectedHour] = useState("10:00");

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { choice, resolvedTheme, setChoice } = usePublicSurfaceTheme();
  const [confirmed, setConfirmed] = useState<{
    confirmationCode: string;
    serviceName: string;
    startTime: string;
    paymentLink?: { payUrl: string; amountEur: number } | null;
  } | null>(null);

  const loadAvailability = async (targetDate: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/booking/${encodeURIComponent(orgId)}?date=${encodeURIComponent(targetDate)}`);
      const data = await res.json();
      if (data?.success) {
        setBusinessName(data.businessName || "StarX Flow Booking");
        setLocation(data.location || "");
        setTimezone(data.timezone || "Europe/Berlin");
        setServices(data.services || []);
        if (!selectedService && data.services?.length) {
          setSelectedService(data.services[0].name);
        }
        const slots: string[] = Array.isArray(data.availableSlots) ? data.availableSlots : [];
        setAvailableSlots(slots);
        if (slots.length > 0) {
          setSelectedHour(slots[0].slice(0, 5));
        }
      }
    } catch {
      setError("Unable to load booking calendar right now.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAvailability(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, date]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/booking/${encodeURIComponent(orgId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          serviceName: selectedService || "Consultation",
          date,
          startHour: selectedHour,
          notes,
          createDepositLink: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message || json?.error || "Could not complete booking.");
      } else {
        setConfirmed({
          confirmationCode: json.confirmationCode,
          serviceName: json.serviceName,
          startTime: json.startTime,
          paymentLink: json.paymentLink || null,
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
        </div>

        {confirmed ? (
          <div className="rounded-2xl bg-[var(--pub-surface)] border border-[var(--pub-accent-solid)] p-7 space-y-5 shadow-md">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-[var(--pub-accent-text)]" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-semibold text-[var(--pub-text)]">Appointment Confirmed</h2>
                <p className="text-xs text-[var(--pub-secondary)] font-mono">Code: {confirmed.confirmationCode}</p>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] p-4 text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--pub-muted)]">Service</span>
                <span className="text-[var(--pub-text)] font-medium">{confirmed.serviceName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--pub-muted)]">Scheduled Time</span>
                <span className="text-[var(--pub-text)] font-mono">{new Date(confirmed.startTime).toLocaleString()}</span>
              </div>
            </div>

            {confirmed.paymentLink && (
              <a
                href={confirmed.paymentLink.payUrl}
                className="w-full py-3 px-4 rounded-xl bg-[var(--pub-accent-solid)] hover:bg-[var(--pub-accent-hover)] text-[var(--pub-accent-on-solid)] font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Euro className="w-4 h-4" aria-hidden="true" />
                <span>Settle EUR {confirmed.paymentLink.amountEur} Online Now</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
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
                  value={selectedService}
                  onChange={(e) => setSelectedService(e.target.value)}
                  className="w-full rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-[var(--pub-text)] outline-none focus:border-[var(--pub-accent-solid)]"
                >
                  {services.length > 0 ? (
                    services.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name} — EUR {s.priceEur} ({s.durationMinutes}m)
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
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-[var(--pub-text)] outline-none focus:border-[var(--pub-accent-solid)]"
                />
              </div>
            </div>

            <div>
              <span className="block text-[var(--pub-secondary)] mb-1.5 font-medium">Open Time Slots {loading && "(checking...)"}</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Open Time Slots">
                {(availableSlots.length > 0 ? availableSlots : ["09:00 - 10:00", "11:00 - 12:00", "14:00 - 15:00", "16:00 - 17:00"]).map((slot) => {
                  const hhmm = slot.slice(0, 5);
                  const active = selectedHour === hhmm;
                  return (
                    <button
                      key={slot}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedHour(hhmm)}
                      className={`px-3 py-2 min-h-[36px] rounded-lg border font-mono transition-colors cursor-pointer ${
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
                  className="w-full rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-[var(--pub-text)] placeholder:text-[var(--pub-muted)] outline-none focus:border-[var(--pub-accent-solid)]"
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
                  className="w-full rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-[var(--pub-text)] placeholder:text-[var(--pub-muted)] outline-none focus:border-[var(--pub-accent-solid)]"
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
                  className="w-full rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-[var(--pub-text)] placeholder:text-[var(--pub-muted)] outline-none focus:border-[var(--pub-accent-solid)]"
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
                className="w-full rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] px-3 py-2.5 text-[var(--pub-text)] placeholder:text-[var(--pub-muted)] outline-none focus:border-[var(--pub-accent-solid)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 min-h-[42px] px-4 rounded-xl bg-[var(--pub-accent-solid)] hover:bg-[var(--pub-accent-hover)] text-[var(--pub-accent-on-solid)] font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
              <span>{submitting ? "Confirming reservation..." : "Confirm Appointment"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
