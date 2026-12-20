"use client";

import React, { useState } from "react";
import { ShieldAlert, AlertTriangle, Clock, Lock, RefreshCw, Database } from "lucide-react";
import {
  CONSOLE_BADGE_DANGER,
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
} from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";
import { commandFetch, useCommandSession } from "./CommandContext";

export function CommandPageHeader({
  division,
  title,
  description,
  freshness,
  actions,
}: {
  division: string;
  title: string;
  description: string;
  freshness?: "realtime" | "cached_30s" | "aggregated_hourly" | "unavailable";
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5 pb-4 border-b border-divider">
      <div className="min-w-0">
        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
          <span className="font-[family-name:var(--font-sx-mono)] text-[10px] uppercase tracking-[0.12em] text-selected font-semibold">
            {division}
          </span>
          {freshness && <CommandFreshnessBadge freshness={freshness} />}
        </div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-ink">
          {title}
        </h1>
        <p className="text-xs sm:text-sm text-ink-secondary mt-1 max-w-3xl leading-relaxed">
          {description}
        </p>
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}

export function CommandFreshnessBadge({
  freshness,
}: {
  freshness: "realtime" | "cached_30s" | "aggregated_hourly" | "unavailable";
}) {
  if (freshness === "realtime") {
    return <span className={CONSOLE_BADGE_LIVE}>Live</span>;
  }
  if (freshness === "cached_30s") {
    return <span className={CONSOLE_BADGE_INFO}>Cached 30s</span>;
  }
  if (freshness === "aggregated_hourly") {
    return <span className={CONSOLE_BADGE_MUTED}>Aggregated</span>;
  }
  return <span className={CONSOLE_BADGE_WARN}>Unavailable</span>;
}

export function CommandUnavailable({
  title,
  reason,
  action,
}: {
  title: string;
  reason: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-divider-strong bg-canvas-alt/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center shrink-0 text-state-warning-ink">
          <Database className="w-4 h-4" strokeWidth={1.6} />
        </div>
        <div>
          <p className="text-sm font-medium text-ink">{title}</p>
          <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">{reason}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CommandError({
  message,
  correlationId,
  onRetry,
}: {
  message: string;
  correlationId?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-xl border border-state-error/30 bg-state-error/8 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 text-state-error-ink shrink-0 mt-0.5" />
        <div>
          <p className="text-xs font-medium text-state-error-ink">{message}</p>
          {correlationId && (
            <p className="text-[11px] font-[family-name:var(--font-sx-mono)] text-ink-muted mt-1 tabular-nums">
              Correlation: {correlationId}
            </p>
          )}
        </div>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className={CONSOLE_BTN_SECONDARY}>
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function CommandForbidden({ requiredPermission }: { requiredPermission?: string }) {
  return (
    <div className={cn(CONSOLE_PANEL, "max-w-lg mx-auto my-12 text-center p-8")}>
      <div className="w-11 h-11 rounded-xl bg-state-error/12 border border-state-error/25 flex items-center justify-center mx-auto mb-4 text-state-error-ink">
        <ShieldAlert className="w-5 h-5" />
      </div>
      <h2 className="text-base font-semibold text-ink">Insufficient platform permission</h2>
      <p className="text-xs text-ink-secondary mt-2 leading-relaxed">
        Your current platform role does not authorize access to this division or operation.
      </p>
      {requiredPermission && (
        <div className="mt-4 inline-flex items-center gap-2">
          <span className={CONSOLE_BADGE_DANGER}>Required: {requiredPermission}</span>
        </div>
      )}
    </div>
  );
}

export function CommandStepUpModal() {
  const { stepUpRequest, closeStepUp, refresh } = useCommandSession();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!stepUpRequest.open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const res = await commandFetch("/api/command/step-up", {
      method: "POST",
      body: JSON.stringify({
        method: "password_reauth",
        password,
        scope: stepUpRequest.scope || "*",
      }),
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error?.message || "Reauthentication failed.");
      return;
    }
    setPassword("");
    await refresh();
    const cb = stepUpRequest.onVerified;
    closeStepUp();
    if (cb) cb();
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4"
      style={{ backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="step-up-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-overlay border border-divider-strong p-6 shadow-2xl">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-9 h-9 rounded-lg bg-state-warning/15 border border-state-warning/30 flex items-center justify-center text-state-warning-ink">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h2 id="step-up-title" className="text-sm font-semibold text-ink">
              Step-up verification required
            </h2>
            <p className="text-[11px] font-[family-name:var(--font-sx-mono)] text-ink-muted">
              Scope: {stepUpRequest.scope}
            </p>
          </div>
        </div>
        <p className="text-xs text-ink-secondary mb-4 leading-relaxed">
          Confirm your account password to unlock elevated operations for 10 minutes on this session.
        </p>
        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Account password"
            autoComplete="current-password"
            required
            className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-sm")}
          />
          {error && <p className="text-xs text-state-error-ink">{error}</p>}
          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
              <Clock className="w-3 h-3" /> 10 min TTL
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={closeStepUp} className={CONSOLE_BTN_SECONDARY}>
                Cancel
              </button>
              <button type="submit" disabled={submitting || !password} className={CONSOLE_BTN_PRIMARY}>
                {submitting ? "Verifying…" : "Verify & continue"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
