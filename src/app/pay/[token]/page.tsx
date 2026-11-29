"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ShieldCheck, CheckCircle2, Loader2, Euro } from "lucide-react";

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
    <div className="min-h-screen bg-[#080a09] text-[#edf0ee] flex items-center justify-center px-4 pt-28 pb-16 font-sans">
      <div className="w-full max-w-md rounded-2xl bg-[#0c100e] border border-[#edf0ee]/[0.08] p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#edf0ee]/[0.08] pb-4">
          <div className="flex items-center gap-2 text-xs text-[#34d399] font-medium">
            <ShieldCheck className="w-4 h-4" />
            <span>StarX Flow Booking Checkout</span>
          </div>
          <span className="text-[11px] font-mono text-[#727c75]">{token.slice(0, 8)}</span>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center text-xs text-[#a1aaa4] gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading booking summary...</span>
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-300">
            {error}
          </div>
        ) : payment ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs text-[#727c75]">Prepared for {payment.customerFirstName}</p>
              <h1 className="text-lg font-semibold text-[#edf0ee] mt-1">{payment.serviceName}</h1>
            </div>

            <div className="rounded-xl bg-[#121715] border border-[#edf0ee]/[0.08] p-4 flex items-center justify-between">
              <span className="text-xs text-[#a1aaa4]">Amount Due</span>
              <span className="text-xl font-semibold text-[#34d399] font-mono flex items-center gap-1">
                <Euro className="w-4 h-4" />
                {payment.amountEur.toFixed(2)}
              </span>
            </div>

            {payment.status === "paid" ? (
              <div className="p-4 rounded-xl bg-[#34d399]/10 border border-[#34d399]/30 flex items-center gap-3 text-xs text-[#4cc38a]">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div>
                  <p className="font-semibold">Booking Deposit Settled</p>
                  <p className="text-[#a1aaa4] text-[11px] mt-0.5">
                    Confirmed and synchronized with your appointment record.
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConfirm}
                disabled={settling}
                className="w-full py-3 px-4 rounded-xl bg-[#34d399] hover:bg-[#4cc38a] text-[#041f13] font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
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
