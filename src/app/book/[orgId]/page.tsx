"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Calendar, Clock, MapPin, CheckCircle2, Loader2, ArrowRight, Euro } from "lucide-react";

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
    <div className="min-h-screen bg-[#080a09] text-[#edf0ee] px-4 pt-28 pb-16 font-sans">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="rounded-2xl bg-[#0c100e] border border-[#edf0ee]/[0.08] p-6 space-y-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#34d399] font-medium">
            <Calendar className="w-3.5 h-3.5" />
            Instant Online Scheduling
          </span>
          <h1 className="text-2xl font-semibold text-[#edf0ee]">{businessName}</h1>
          <div className="flex flex-wrap gap-4 text-xs text-[#a1aaa4]">
            {location && (
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#34d399]" />
                {location}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#34d399]" />
              {timezone}
            </span>
          </div>
        </div>

        {confirmed ? (
          <div className="rounded-2xl bg-[#0c100e] border border-[#34d399]/35 p-7 space-y-5">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-[#34d399]" />
              <div>
                <h2 className="text-lg font-semibold text-[#edf0ee]">Appointment Confirmed</h2>
                <p className="text-xs text-[#a1aaa4] font-mono">Code: {confirmed.confirmationCode}</p>
              </div>
            </div>

            <div className="rounded-xl bg-[#121715] border border-[#edf0ee]/[0.08] p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#727c75]">Service</span>
                <span className="text-[#edf0ee] font-medium">{confirmed.serviceName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#727c75]">Scheduled Time</span>
                <span className="text-[#edf0ee] font-mono">{new Date(confirmed.startTime).toLocaleString()}</span>
              </div>
            </div>

            {confirmed.paymentLink && (
              <a
                href={confirmed.paymentLink.payUrl}
                className="w-full py-3 px-4 rounded-xl bg-[#34d399] hover:bg-[#4cc38a] text-[#041f13] font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Euro className="w-4 h-4" />
                <span>Settle EUR {confirmed.paymentLink.amountEur} Online Now</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="rounded-2xl bg-[#0c100e] border border-[#edf0ee]/[0.08] p-6 space-y-5 text-xs">
            {error && (
              <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[#a1aaa4] mb-1.5">Service *</label>
                <select
                  value={selectedService}
                  onChange={(e) => setSelectedService(e.target.value)}
                  className="w-full rounded-xl bg-[#121715] border border-[#edf0ee]/10 px-3 py-2.5 text-[#edf0ee] outline-none focus:border-[#34d399]/50"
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
                <label className="block text-[#a1aaa4] mb-1.5">Preferred Date *</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full rounded-xl bg-[#121715] border border-[#edf0ee]/10 px-3 py-2.5 text-[#edf0ee] outline-none focus:border-[#34d399]/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-[#a1aaa4] mb-1.5">Open Time Slots {loading && "(checking...)"}</label>
              <div className="flex flex-wrap gap-2">
                {(availableSlots.length > 0 ? availableSlots : ["09:00 - 10:00", "11:00 - 12:00", "14:00 - 15:00", "16:00 - 17:00"]).map((slot) => {
                  const hhmm = slot.slice(0, 5);
                  const active = selectedHour === hhmm;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setSelectedHour(hhmm)}
                      className={`px-3 py-2 rounded-lg border font-mono transition-colors cursor-pointer ${
                        active
                          ? "bg-[#34d399]/15 border-[#34d399] text-[#34d399]"
                          : "bg-[#121715] border-[#edf0ee]/10 text-[#a1aaa4] hover:text-[#edf0ee]"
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
                <label className="block text-[#a1aaa4] mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full rounded-xl bg-[#121715] border border-[#edf0ee]/10 px-3 py-2.5 text-[#edf0ee] outline-none focus:border-[#34d399]/50"
                />
              </div>
              <div>
                <label className="block text-[#a1aaa4] mb-1.5">Phone *</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+49 170 000000"
                  className="w-full rounded-xl bg-[#121715] border border-[#edf0ee]/10 px-3 py-2.5 text-[#edf0ee] outline-none focus:border-[#34d399]/50"
                />
              </div>
              <div>
                <label className="block text-[#a1aaa4] mb-1.5">Email</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="alex@example.com"
                  className="w-full rounded-xl bg-[#121715] border border-[#edf0ee]/10 px-3 py-2.5 text-[#edf0ee] outline-none focus:border-[#34d399]/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-[#a1aaa4] mb-1.5">Notes (optional)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any preferences or questions before your visit..."
                className="w-full rounded-xl bg-[#121715] border border-[#edf0ee]/10 px-3 py-2.5 text-[#edf0ee] outline-none focus:border-[#34d399]/50"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-[#34d399] hover:bg-[#4cc38a] text-[#041f13] font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{submitting ? "Confirming reservation..." : "Confirm Appointment"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
