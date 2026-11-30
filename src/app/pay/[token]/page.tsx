"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ShieldCheck, CheckCircle2, Loader2, Euro } from "lucide-react";
import { PublicThemeSelector, usePublicSurfaceTheme } from "@/components/shared/PublicThemeSelector";

interface PublicPaymentDetails {
  id: string;
  token: string;
  serviceName: string;
  customerFirstName: string;
  amountEur: number;
  currency: string;
  status: string;
  paidAt: string | null;
}

export default function PublicPaymentLinkPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || "";

  const [payment, setPayment] = useState<PublicPaymentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [settling, setSettling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { choice, resolvedTheme, setChoice } = usePublicSurfaceTheme();

  useEffect(() => {
    if (!token) return;
    fetch(`/api/payments/${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && data.payment) {
          setPayment(data.payment);
        } else {
          setError(data?.error?.message || "Payment link expired or invalid.");
        }
      })
      .catch(() => setError("Unable to load payment details."))
      .finally(() => setLoading(false));
  }, [token]);

  const handleConfirm = async () => {
    if (!payment || settling) return;
    setSettling(true);
    setError(null);
    try {
      const res = await fetch(`/api/payments/${encodeURIComponent(token)}`, { method: "POST" });
      const data = await res.json();
      if (res.ok && data?.success) {
        setPayment((prev) => (prev ? { ...prev, status: "paid", paidAt: data.payment?.paidAt || new Date().toISOString() } : prev));
      } else {
        setError(data?.error?.message || "Payment settlement failed.");
      }
    } catch {
      setError("Network error confirming payment.");
    } finally {
      setSettling(false);
    }
  };

  return (
    <div
      data-public-surface=""
      data-public-theme={resolvedTheme}
      className="min-h-screen bg-[var(--pub-canvas)] text-[var(--pub-text)] flex flex-col items-center justify-center px-4 pt-28 pb-16 font-sans transition-colors duration-200"
    >
      <div className="w-full max-w-md mb-3 flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono text-[var(--pub-muted)]">Ref: {token.slice(0, 8)}</span>
        <PublicThemeSelector choice={choice} onChange={setChoice} />
      </div>
      <div className="w-full max-w-md rounded-2xl bg-[var(--pub-surface)] border border-[var(--pub-border)] p-6 space-y-5 shadow-lg">
        <div className="flex items-center justify-between border-b border-[var(--pub-border)] pb-4">
          <div className="flex items-center gap-2 text-xs text-[var(--pub-accent-text)] font-medium">
            <ShieldCheck className="w-4 h-4" />
            <span>StarX Flow Booking Checkout</span>
          </div>
          <span className="text-[11px] font-mono text-[var(--pub-muted)]">EUR Checkout</span>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center text-xs text-[var(--pub-secondary)] gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading booking summary...</span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className={
              resolvedTheme === "light"
                ? "p-4 rounded-xl bg-red-50 border border-red-300 text-xs text-red-800"
                : "p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-300"
            }
          >
            {error}
          </div>
        ) : payment ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs text-[var(--pub-muted)]">Prepared for {payment.customerFirstName}</p>
              <h1 className="text-lg font-semibold text-[var(--pub-text)] mt-1">{payment.serviceName}</h1>
            </div>

            <div className="rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] p-4 flex items-center justify-between">
              <span className="text-xs text-[var(--pub-secondary)]">Amount Due</span>
              <span className="text-xl font-semibold text-[var(--pub-accent-text)] font-mono flex items-center gap-1 tabular-nums">
                <Euro className="w-4 h-4" />
                {payment.amountEur.toFixed(2)}
              </span>
            </div>

            {payment.status === "paid" ? (
              <div
                className={
                  resolvedTheme === "light"
                    ? "p-4 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center gap-3 text-xs text-emerald-900"
                    : "p-4 rounded-xl bg-[#34d399]/10 border border-[#34d399]/30 flex items-center gap-3 text-xs text-[#4cc38a]"
                }
              >
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div>
                  <p className="font-semibold">Booking Deposit Settled</p>
                  <p className="text-[var(--pub-secondary)] text-[11px] mt-0.5">
                    Confirmed and synchronized with your appointment record.
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConfirm}
                disabled={settling}
                className="w-full py-3 px-4 rounded-xl bg-[var(--pub-accent-solid)] hover:bg-[var(--pub-accent-hover)] text-[var(--pub-accent-on-solid)] font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {settling ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>{settling ? "Confirming..." : `Confirm & Pay EUR ${payment.amountEur.toFixed(2)}`}</span>
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
