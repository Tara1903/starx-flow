"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, RefreshCw, RotateCcw, ShieldAlert, Lock, CheckCircle2 } from "lucide-react";
import {
  CONSOLE_BADGE_DANGER,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_DANGER,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
} from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";
import { commandFetch, useCommandSession } from "@/components/command/CommandContext";
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";

interface Tier1Item {
  id: string;
  provider_key: string;
  slot_label: string;
  version: number;
  key_version: string;
  secret_fingerprint: string;
  last4: string;
  status: string;
  probe_status: string | null;
  probe_latency_ms: number | null;
  grace_expires_at: string | null;
  created_at: string;
}

interface EnvFallback {
  providerKey: string;
  configured: boolean;
  envVar: string;
  last4: string | null;
}

interface Tier2Root {
  key: string;
  store: string;
  configured: boolean;
  note: string;
}

export default function SecureCredentialVaultPage() {
  const session = useCommandSession();
  const [tier1, setTier1] = useState<Tier1Item[]>([]);
  const [tier1Unavailable, setTier1Unavailable] = useState(false);
  const [envFallbacks, setEnvFallbacks] = useState<EnvFallback[]>([]);
  const [tier2, setTier2] = useState<Tier2Root[]>([]);
  const [keySep, setKeySep] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [providerKey, setProviderKey] = useState("nvidia_ai");
  const [secretValue, setSecretValue] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await commandFetch<{
      tier1Credentials: Tier1Item[];
      tier1Unavailable: boolean;
      envFallbacks: EnvFallback[];
      tier2RootSecrets: Tier2Root[];
      keySeparationActive: boolean;
    }>("/api/command/vault");
    if (!r.ok) {
      setErr(r.error?.message || "Failed to load vault metadata.");
    } else if (r.data) {
      setTier1(r.data.tier1Credentials || []);
      setTier1Unavailable(Boolean(r.data.tier1Unavailable));
      setEnvFallbacks(r.data.envFallbacks || []);
      setTier2(r.data.tier2RootSecrets || []);
      setKeySep(Boolean(r.data.keySeparationActive));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRotate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSubmitting(true);
    setErr(null);
    setFeedback(null);
    const r = await commandFetch<{ probe: { ok: boolean; status: string; latencyMs: number }; activationStatus: string }>(
      "/api/command/vault",
      {
        method: "POST",
        body: JSON.stringify({ action: "rotate", providerKey, secretValue, note }),
      }
    );
    setSubmitting(false);
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "vault.rotate", () => void handleRotate());
      return;
    }
    if (!r.ok) {
      setErr(r.error?.message || "Rotation failed.");
      return;
    }
    setSecretValue("");
    setNote("");
    setFeedback(
      `Probe: ${r.data?.probe.status} (${r.data?.probe.latencyMs}ms) · Activation: ${r.data?.activationStatus}. Zero plaintext retained in UI or audit logs.`
    );
    void load();
  };

  const handleRollback = async (id: string) => {
    const r = await commandFetch("/api/command/vault", {
      method: "POST",
      body: JSON.stringify({ action: "rollback", credentialId: id }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "vault.rotate", () => void handleRollback(id));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Rollback failed.");
    else {
      setFeedback("Rolled back to selected credential version.");
      void load();
    }
  };

  const handleRevoke = async (id: string) => {
    const r = await commandFetch("/api/command/vault", {
      method: "POST",
      body: JSON.stringify({ action: "revoke", credentialId: id, reason: "Revoked via StarX Command Vault" }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "vault.revoke", () => void handleRevoke(id));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Revocation failed.");
    else {
      setFeedback("Credential revoked and recorded in immutable audit trail.");
      void load();
    }
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 03 · Secure Credential Vault"
        title="Dual-Tier Encrypted Secret Control"
        description="Tier 1 runtime provider credentials encrypted via AES-256-GCM with bounded probe, atomic swap, and 7-day grace rollback. Tier 2 root infrastructure secrets remain strictly in host secret stores."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      <div className={cn(CONSOLE_PANEL, "flex flex-wrap items-center justify-between gap-3 text-xs")}>
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-selected" />
          <span className="font-medium text-ink">Encryption Posture:</span>
          <span className={keySep ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_WARN}>
            {keySep ? "Dedicated VAULT_ENCRYPTION_KEY (v2)" : "Fallback ENCRYPTION_KEY (v1)"}
          </span>
        </div>
        <span className="text-ink-muted">Plaintext values are write-only and never returned after encryption.</span>
      </div>

      {err && <CommandError message={err} />}
      {feedback && (
        <div className="rounded-xl border border-action-hover/35 bg-surface px-4 py-2.5 text-xs text-selected flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {feedback}
        </div>
      )}

      <div className={CONSOLE_PANEL}>
        <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-selected" /> Rotate Tier 1 Provider Credential
        </h2>
        <form onSubmit={handleRotate} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-[11px] text-ink-muted">Provider</label>
            <select value={providerKey} onChange={(e) => setProviderKey(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}>
              <option value="nvidia_ai">NVIDIA AI (Nemotron)</option>
              <option value="google_gemini">Google Gemini</option>
              <option value="resend_email">Resend Email</option>
              <option value="creem_test">Creem Test Sandbox</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-ink-muted">New Secret (write-only)</label>
            <input
              type="password"
              autoComplete="new-password"
              value={secretValue}
              onChange={(e) => setSecretValue(e.target.value)}
              placeholder="Paste API key..."
              className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs font-mono")}
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-ink-muted">Rotation Note</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Quarterly rotation"
              className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
            />
          </div>
          <button type="submit" disabled={submitting} className={CONSOLE_BTN_PRIMARY}>
            {submitting ? "Probing & swapping..." : "Probe & rotate"}
          </button>
        </form>
      </div>

      <div className={CONSOLE_PANEL}>
        <h2 className="text-sm font-medium text-ink mb-3">Tier 1 Environment Fallbacks</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
          {envFallbacks.map((fb) => (
            <div key={fb.providerKey} className="rounded-lg border border-divider bg-surface p-3">
              <p className="font-medium text-ink font-mono text-[11px]">{fb.envVar}</p>
              <div className="mt-1.5 flex items-center justify-between">
                <span className={fb.configured ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
                  {fb.configured ? "Configured" : "Unset"}
                </span>
                {fb.last4 && <span className="font-mono text-ink-muted">····{fb.last4}</span>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {tier1Unavailable ? (
        <CommandUnavailable title="Vault table pending migration" reason="Apply migration 20261220040000_starx_command_v2_vault.sql to enable database-backed Tier 1 rotation history." />
      ) : (
        <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
          <h2 className="text-sm font-medium text-ink mb-3">Tier 1 Credential Versions (Metadata Only)</h2>
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-divider text-ink-muted">
              <tr>
                <th className="py-2 pr-3">Provider</th>
                <th className="py-2 pr-3">Version</th>
                <th className="py-2 pr-3">Key Ver</th>
                <th className="py-2 pr-3">Fingerprint</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Probe</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {tier1.map((item) => (
                <tr key={item.id}>
                  <td className="py-2.5 pr-3 font-medium text-ink">{item.provider_key}</td>
                  <td className="py-2.5 pr-3 font-mono">v{item.version} (····{item.last4})</td>
                  <td className="py-2.5 pr-3 font-mono">{item.key_version}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-ink-muted">{item.secret_fingerprint}</td>
                  <td className="py-2.5 pr-3">
                    <span className={item.status === "active" ? CONSOLE_BADGE_LIVE : item.status === "grace" ? CONSOLE_BADGE_WARN : item.status === "revoked" || item.status === "failed_probe" ? CONSOLE_BADGE_DANGER : CONSOLE_BADGE_MUTED}>
                      {item.status}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-ink-muted">{item.probe_status || "—"} {item.probe_latency_ms ? `(${item.probe_latency_ms}ms)` : ""}</td>
                  <td className="py-2.5 flex gap-2">
                    {item.status === "grace" && (
                      <button type="button" onClick={() => void handleRollback(item.id)} className={CONSOLE_BTN_SECONDARY}>
                        <RotateCcw className="w-3 h-3" /> Rollback
                      </button>
                    )}
                    {item.status !== "revoked" && (
                      <button type="button" onClick={() => void handleRevoke(item.id)} className={CONSOLE_BTN_DANGER}>
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && tier1.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-muted">No database-stored vault versions yet (environment fallbacks active).</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className={CONSOLE_PANEL}>
        <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-ink-muted" /> Tier 2 Root Infrastructure Secrets (Read-Only Presence)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {tier2.map((sec) => (
            <div key={sec.key} className="rounded-lg border border-divider bg-surface p-3 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-medium text-ink text-[11px]">{sec.key}</span>
                <span className={CONSOLE_BADGE_MUTED}>{sec.store}</span>
              </div>
              <p className="text-[11px] text-ink-muted">{sec.note}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
