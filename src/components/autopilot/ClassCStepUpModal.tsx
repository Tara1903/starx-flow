"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ShieldCheck, RefreshCw, X, Copy, Check, Smartphone } from "lucide-react";

export interface StepUpApprovalTarget {
  id: string;
  capability_id: string;
  risk_class: string;
  input_digest?: string;
  reason?: string;
}

interface ClassCStepUpModalProps {
  approval: StepUpApprovalTarget | null;
  onClose: () => void;
  onApproved: (message: string) => void;
}

const SANITIZE_OTP = (raw: string) =>
  raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8);

/**
 * Class C Step-Up Verification Modal (`POST /api/autopilot/step-up` -> `POST /api/autopilot/approvals`).
 * Enforces exact 8-character unambiguous alphanumeric OTP verification before submitting
 * privileged approvals. Preserves StarX graphite/emerald design tokens & zero bypasses.
 */
export function ClassCStepUpModal({ approval, onClose, onApproved }: ClassCStepUpModalProps) {
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [challengeSent, setChallengeSent] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const sendChallenge = useCallback(async (approvalId: string) => {
    setSending(true);
    setError(null);
    setStatusNote(null);
    try {
      const res = await fetch("/api/autopilot/step-up", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_challenge", approvalId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.ok === false) {
        if (typeof json?.retryAfterSeconds === "number" && json.retryAfterSeconds > 0) {
          setCooldownSec(Math.ceil(json.retryAfterSeconds));
        }
        setError(json?.error || `Could not send verification code (${res.status}).`);
        return;
      }
      setChallengeSent(true);
      setCooldownSec(30);
      setStatusNote("8-character verification code sent to your account email. Expires in 10 minutes.");
    } catch {
      setError("Network error while requesting verification code.");
    } finally {
      setSending(false);
    }
  }, []);

  useEffect(() => {
    if (!approval) return;
    setCode("");
    setChallengeSent(false);
    setError(null);
    setStatusNote(null);
    setCooldownSec(0);
    setCopiedId(false);
    void sendChallenge(approval.id);
  }, [approval, sendChallenge]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  if (!approval) return null;

  const isProhibited = String(approval.risk_class || "").toLowerCase() === "class_d_prohibited";
  const canSubmit = !isProhibited && !verifying && code.length === 8;

  const handleVerifyAndApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setVerifying(true);
    setError(null);
    setStatusNote(null);
    try {
      const stepRes = await fetch("/api/autopilot/step-up", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_and_issue", approvalId: approval.id, code }),
      });
      const stepJson = await stepRes.json().catch(() => null);
      if (!stepRes.ok || !stepJson?.ok || !stepJson?.stepUpReceipt) {
        setError(stepJson?.error || `Verification failed (${stepRes.status}).`);
        return;
      }

      const appRes = await fetch("/api/autopilot/approvals", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approvalId: approval.id,
          decision: "approve",
          stepUpReceipt: stepJson.stepUpReceipt,
        }),
      });
      const appJson = await appRes.json().catch(() => null);
      if (!appRes.ok || appJson?.ok === false) {
        setError(appJson?.error || `Approval could not be completed (${appRes.status}).`);
        return;
      }

      onApproved("Step-up verified — privileged approval granted (single-use).");
      onClose();
    } catch {
      setError("Network error completing step-up verification.");
    } finally {
      setVerifying(false);
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(approval.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-c-step-up-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-surface border border-divider shadow-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-selected-surface border border-selected/25 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-selected" />
            </div>
            <div className="min-w-0">
              <h2 id="class-c-step-up-title" className="text-sm font-semibold text-ink">
                Step-Up Verification Required
              </h2>
              <p className="text-[11px] text-ink-secondary truncate">{approval.capability_id}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel step-up verification"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-raised cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-canvas-alt border border-divider p-3 space-y-1 text-[11px]">
          <p className="text-ink-secondary">
            Risk class: <span className="font-mono font-medium text-ink">{approval.risk_class}</span>
          </p>
          {approval.input_digest && (
            <p className="font-mono text-[10px] text-ink-muted truncate">
              Digest: {approval.input_digest.slice(0, 16)}…
            </p>
          )}
          <div className="flex items-center justify-between pt-1 text-[10px] text-ink-muted">
            <span className="flex items-center gap-1">
              <Smartphone className="w-3 h-3" />
              Prefer phone / authenticator handoff?
            </span>
            <button
              type="button"
              onClick={() => void handleCopyId()}
              className="inline-flex items-center gap-1 text-selected hover:underline cursor-pointer"
            >
              {copiedId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedId ? "Copied ID" : "Copy ID"}
            </button>
          </div>
        </div>

        {isProhibited ? (
          <div className="rounded-xl bg-state-error/10 border border-state-error/30 p-3 text-xs text-state-error-ink">
            Class D prohibited actions can never be verified or approved.
          </div>
        ) : (
          <form onSubmit={handleVerifyAndApprove} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="step-up-otp-input" className="text-xs font-medium text-ink">
                Enter 8-character verification code
              </label>
              <input
                id="step-up-otp-input"
                type="text"
                inputMode="text"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(SANITIZE_OTP(e.target.value))}
                placeholder="ABCD2345"
                maxLength={8}
                className="w-full rounded-xl bg-canvas border border-divider px-3.5 py-2.5 font-mono text-sm tracking-[0.22em] uppercase text-center text-ink focus:outline-none focus:ring-2 focus:ring-selected/40"
              />
              <p className="text-[10px] text-ink-muted">
                Unambiguous alphanumeric code (excludes 0, O, 1, I, L). Bound strictly to this approval and session.
              </p>
            </div>

            {statusNote && (
              <p className="text-[11px] text-selected bg-selected-surface border border-selected/20 rounded-lg px-3 py-2">
                {statusNote}
              </p>
            )}
            {error && (
              <p role="alert" className="text-[11px] text-state-error-ink bg-state-error/10 border border-state-error/25 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={sending || cooldownSec > 0}
                onClick={() => void sendChallenge(approval.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-raised border border-divider text-[11px] text-ink-secondary hover:text-ink disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sending ? "animate-spin" : ""}`} />
                {cooldownSec > 0 ? `Resend in ${cooldownSec}s` : challengeSent ? "Resend code" : "Send code"}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 rounded-lg bg-raised border border-divider text-[11px] text-ink-secondary hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="px-3.5 py-2 rounded-lg bg-action text-on-action text-[11px] font-medium disabled:opacity-50 cursor-pointer"
                >
                  {verifying ? "Verifying…" : "Verify & Approve"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
