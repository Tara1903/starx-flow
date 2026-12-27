"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plug, Code2, Webhook, RefreshCw, Plus, Key } from "lucide-react";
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

interface MatrixItem {
  key: string;
  name: string;
  category: string;
  status: string;
  badgeLabel: string;
  summary: string;
  detail: string;
  requiresExternalApproval?: boolean;
}

interface WebhookEventRow {
  event_id: string;
  event_type: string;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
}

interface DevKeyRow {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  status: string;
  created_at: string;
}

export default function IntegrationsDeveloperPage() {
  const session = useCommandSession();
  const [tab, setTab] = useState<"matrix" | "webhooks" | "developer">("matrix");
  const [matrix, setMatrix] = useState<MatrixItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEventRow[]>([]);
  const [webhooksUnavailable, setWebhooksUnavailable] = useState(false);
  const [catalog, setCatalog] = useState<Array<{ method: string; path: string; auth: string; description: string }>>([]);
  const [apiKeys, setApiKeys] = useState<DevKeyRow[]>([]);
  const [keysUnavailable, setKeysUnavailable] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [createdKeyOnce, setCreatedKeyOnce] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    if (tab === "matrix" || tab === "webhooks") {
      const r = await commandFetch<{ matrix: MatrixItem[]; webhookEvents: WebhookEventRow[]; webhooksUnavailable: boolean }>("/api/command/integrations");
      if (!r.ok) setErr(r.error?.message || "Failed to load integrations.");
      else if (r.data) {
        setMatrix(r.data.matrix || []);
        setWebhooks(r.data.webhookEvents || []);
        setWebhooksUnavailable(Boolean(r.data.webhooksUnavailable));
      }
    } else {
      const r = await commandFetch<{ catalog: typeof catalog; apiKeys: DevKeyRow[]; keysUnavailable: boolean }>("/api/command/developer");
      if (!r.ok) setErr(r.error?.message || "Failed to load developer platform.");
      else if (r.data) {
        setCatalog(r.data.catalog || []);
        setApiKeys(r.data.apiKeys || []);
        setKeysUnavailable(Boolean(r.data.keysUnavailable));
      }
    }
    setLoading(false);
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateKey = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setCreatedKeyOnce(null);
    const r = await commandFetch<{ plaintextKeyOnce: string }>("/api/command/developer", {
      method: "POST",
      body: JSON.stringify({ action: "create", name: newKeyName, scopes: ["read:health"] }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "developer.api_key", () => void handleCreateKey());
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Failed to create API key.");
    else {
      setNewKeyName("");
      setCreatedKeyOnce(r.data?.plaintextKeyOnce || null);
      void load();
    }
  };

  const handleRevokeKey = async (id: string) => {
    const r = await commandFetch("/api/command/developer", {
      method: "POST",
      body: JSON.stringify({ action: "revoke", id }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "developer.api_key", () => void handleRevokeKey(id));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Failed to revoke API key.");
    else void load();
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 09 · Integration & Developer Platform"
        title="Connector Health Matrix, Webhooks & Hashed API Keys"
        description="Multi-axis provider readiness distinguishing approved Meta platform capabilities from workspace account connections, Creem webhook event logs, API catalog, and SHA-256 hashed developer keys."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      <div className="flex flex-wrap gap-1.5 border-b border-divider pb-3">
        {[
          { id: "matrix" as const, label: "Health Matrix", icon: Plug },
          { id: "webhooks" as const, label: "Webhook Logs", icon: Webhook },
          { id: "developer" as const, label: "API Catalog & Keys", icon: Code2 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border cursor-pointer",
                tab === t.id ? "bg-raised text-ink border-action-hover/40" : "text-ink-muted border-transparent hover:text-ink"
              )}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {err && <CommandError message={err} />}

      {tab === "matrix" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {matrix.map((item) => (
            <div key={item.key} className={cn(CONSOLE_PANEL, "space-y-2")}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">{item.name}</span>
                <span className={item.status === "verified" ? CONSOLE_BADGE_LIVE : item.status === "pending_external_approval" ? CONSOLE_BADGE_WARN : item.status === "unavailable" ? CONSOLE_BADGE_DANGER : CONSOLE_BADGE_MUTED}>
                  {item.badgeLabel}
                </span>
              </div>
              <p className="text-ink-secondary">{item.summary}</p>
              <p className="text-[11px] text-ink-muted">{item.detail}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "webhooks" && (
        webhooksUnavailable ? (
          <CommandUnavailable title="Webhook log table unavailable" reason="creem_webhook_events table could not be read in this environment." />
        ) : (
          <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Event ID</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Attempts</th>
                  <th className="py-2 pr-3">Error</th>
                  <th className="py-2">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {webhooks.map((w) => (
                  <tr key={w.event_id}>
                    <td className="py-2 pr-3 font-mono text-[11px]">{w.event_id}</td>
                    <td className="py-2 pr-3 font-medium text-ink">{w.event_type}</td>
                    <td className="py-2 pr-3"><span className={w.status === "processed" ? CONSOLE_BADGE_LIVE : w.status === "failed" ? CONSOLE_BADGE_DANGER : CONSOLE_BADGE_MUTED}>{w.status}</span></td>
                    <td className="py-2 pr-3">{w.attempts}</td>
                    <td className="py-2 pr-3 text-ink-muted truncate max-w-[200px]">{w.last_error || "—"}</td>
                    <td className="py-2 text-ink-muted">{w.created_at.slice(0, 19).replace("T", " ")}</td>
                  </tr>
                ))}
                {!loading && webhooks.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-ink-muted">No webhook events recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === "developer" && (
        <div className="space-y-4">
          <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
            <h2 className="text-sm font-medium text-ink mb-3">Internal & Public API Catalog</h2>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Path</th>
                  <th className="py-2 pr-3">Auth / Scope</th>
                  <th className="py-2">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {catalog.map((ep) => (
                  <tr key={ep.path}>
                    <td className="py-2 pr-3 font-mono text-selected">{ep.method}</td>
                    <td className="py-2 pr-3 font-mono text-ink">{ep.path}</td>
                    <td className="py-2 pr-3 font-mono text-ink-muted">{ep.auth}</td>
                    <td className="py-2 text-ink-secondary">{ep.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {keysUnavailable ? (
            <CommandUnavailable title="Developer API keys pending migration" reason="Apply migration 20261220050000_starx_command_v2_infra_dev.sql to manage hashed API keys." />
          ) : (
            <div className={CONSOLE_PANEL}>
              <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2">
                <Key className="w-4 h-4 text-selected" /> Hashed Developer API Keys
              </h2>
              <form onSubmit={handleCreateKey} className="flex flex-wrap gap-2 mb-3">
                <input value={newKeyName} onChange={(e) => setNewKeyName(e.target.value)} placeholder="Key label (e.g. CI Smoke Probe)" className={cn(CONSOLE_INPUT, "flex-1 min-w-[200px] px-3 py-1.5 text-xs")} required />
                <button type="submit" className={CONSOLE_BTN_PRIMARY}><Plus className="w-3.5 h-3.5" /> Issue key</button>
              </form>
              {createdKeyOnce && (
                <div className="mb-3 rounded-lg border border-action-hover/40 bg-surface p-3 text-xs">
                  <p className="font-medium text-selected">Copy this key now — it will never be shown again:</p>
                  <p className="font-mono text-ink mt-1 break-all select-all">{createdKeyOnce}</p>
                </div>
              )}
              <div className="space-y-2 text-xs">
                {apiKeys.map((k) => (
                  <div key={k.id} className="rounded-lg border border-divider bg-surface px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-ink">{k.name}</span>
                      <span className="ml-2 font-mono text-ink-muted">{k.key_prefix}…</span>
                      <span className="ml-2 text-[11px] text-ink-muted">[{k.scopes.join(", ")}]</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={k.status === "active" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>{k.status}</span>
                      {k.status === "active" && (
                        <button type="button" onClick={() => void handleRevokeKey(k.id)} className={CONSOLE_BTN_DANGER}>Revoke</button>
                      )}
                    </div>
                  </div>
                ))}
                {apiKeys.length === 0 && <p className="text-ink-muted text-center py-4">No developer API keys issued yet.</p>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
