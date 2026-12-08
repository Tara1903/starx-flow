"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ShieldCheck, CheckCircle2, AlertCircle, FileSignature, Loader2 } from "lucide-react";

interface IntakeField {
  key: string;
  label: string;
  type: "text" | "textarea" | "boolean" | "select" | "date";
  required?: boolean;
  sensitiveHealth?: boolean;
  options?: string[];
}

interface PublicIntakeState {
  requestId: string;
  customerName: string;
  status: string;
  expiresAt: string;
  submittedAt: string | null;
  template: {
    id: string;
    version: number;
    title: string;
    description: string | null;
    category: string;
    requiresSignature: boolean;
    containsHealthData: boolean;
    fields: IntakeField[];
    consentText: string;
  };
}

export default function PublicIntakePage() {
  const params = useParams<{ token: string }>();
  const token = String(params?.token || "");

  const [loading, setLoading] = useState(true);
  const [intake, setIntake] = useState<PublicIntakeState | null>(null);
  const [privacyNotice, setPrivacyNotice] = useState("");
  const [responses, setResponses] = useState<Record<string, string | boolean>>({});
  const [consentChecked, setConsentChecked] = useState(false);
  const [signature, setSignature] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`/api/intake/public/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data.intake) {
          setError(data?.error?.message || "This intake link is invalid or unavailable.");
        } else {
          setIntake(data.intake);
          setPrivacyNotice(data.privacyNotice || "");
          if (data.intake.status === "submitted") {
            setSubmittedAt(data.intake.submittedAt || new Date().toISOString());
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError("Could not reach the intake service.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intake) return;
    setError(null);
    if (!consentChecked) {
      setError("Please acknowledge the consent statement before signing.");
      return;
    }
    if (intake.template.requiresSignature && signature.trim().length < 2) {
      setError("Please type your full name as your electronic signature.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/intake/public/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          responses,
          consentAcknowledged: true,
          signatureValue: signature.trim() || intake.customerName,
          signatureType: "typed_attestation",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data?.error?.message || "Could not submit intake form.");
      } else {
        setSubmittedAt(data.signedAt || new Date().toISOString());
      }
    } catch {
      setError("Network error while submitting your intake form.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink py-10 px-4">
      <div className="max-w-xl mx-auto glass-card-obsidian border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6">
        {loading ? (
          <div className="py-12 flex flex-col items-center gap-3 text-xs text-zinc-400">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
            <span>Loading secure intake form...</span>
          </div>
        ) : submittedAt ? (
          <div className="py-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
            <h1 className="text-xl font-bold text-white">Form submitted & signed</h1>
            <p className="text-xs text-zinc-400">
              Thank you, {intake?.customerName}. Your signed form was encrypted and recorded on{" "}
              {new Date(submittedAt).toLocaleString()}.
            </p>
          </div>
        ) : !intake || intake.status !== "pending" ? (
          <div className="py-8 text-center space-y-3">
            <AlertCircle className="w-9 h-9 text-amber-400 mx-auto" />
            <h1 className="text-lg font-bold text-white">Intake link unavailable</h1>
            <p className="text-xs text-zinc-400">
              {error || `Current link status: ${intake?.status || "unavailable"}.`}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                  {intake.template.category.replace("_", " ")} · v{intake.template.version}
                </span>
                <h1 className="text-xl font-bold text-white mt-1">{intake.template.title}</h1>
                <p className="text-xs text-zinc-400 mt-1">Prepared for {intake.customerName}</p>
              </div>
              <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
            </div>

            {privacyNotice && (
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-200/90 leading-relaxed">
                {privacyNotice}
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                {error}
              </div>
            )}

            <div className="space-y-4">
              {intake.template.fields.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-200">
                    {field.label} {field.required && <span className="text-emerald-400">*</span>}
                  </label>
                  {field.type === "textarea" ? (
                    <textarea
                      rows={3}
                      required={field.required}
                      value={String(responses[field.key] || "")}
                      onChange={(e) => setResponses((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-emerald-400/60"
                    />
                  ) : field.type === "boolean" ? (
                    <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={Boolean(responses[field.key])}
                        onChange={(e) => setResponses((prev) => ({ ...prev, [field.key]: e.target.checked }))}
                        className="accent-emerald-400 w-4 h-4"
                      />
                      <span>Yes, confirmed</span>
                    </label>
                  ) : field.type === "select" ? (
                    <select
                      required={field.required}
                      value={String(responses[field.key] || "")}
                      onChange={(e) => setResponses((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-white/10 px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-emerald-400/60"
                    >
                      <option value="">Select an option...</option>
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field.type === "date" ? "date" : "text"}
                      required={field.required}
                      value={String(responses[field.key] || "")}
                      onChange={(e) => setResponses((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      className="w-full min-h-[44px] rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-emerald-400/60"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
              <p className="text-xs text-zinc-300 leading-relaxed">{intake.template.consentText}</p>
              <label className="flex items-start gap-2.5 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 accent-emerald-400"
                />
                <span>I acknowledge and consent to the terms above.</span>
              </label>
            </div>

            {intake.template.requiresSignature && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-200 flex items-center gap-1.5">
                  <FileSignature className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Electronic signature (type your full legal name) *</span>
                </label>
                <input
                  type="text"
                  required
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                  placeholder={intake.customerName}
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-base sm:text-sm text-white font-serif italic outline-none focus:border-emerald-400/60"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] py-3 rounded-full bg-emerald-500 text-black font-semibold text-sm hover:bg-emerald-400 transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Encrypting & submitting..." : "Sign & submit form"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
