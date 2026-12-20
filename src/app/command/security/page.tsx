"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Shield, RefreshCw, Key, FileCheck2, Users } from "lucide-react";
import {
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_PANEL,
} from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";
import { commandFetch } from "@/components/command/CommandContext";
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";
import { COMMAND_ACTION_CONTRACTS } from "@/lib/command/actionContracts";

interface SecurityPayload {
  pqcPosture: {
    nodeVersion: string;
    opensslVersion: string;
    mlDsa65: boolean;
    mlKem768: boolean;
    hybridSignaturesReady: boolean;
    hybridKemReady: boolean;
  };
  roleAssignments: Array<{ user_id: string; role_key: string; created_at: string }>;
  rolesUnavailable: boolean;
  auditLogs: Array<{ id: string; action: string; actor_type: string; target_type: string; outcome: string; created_at: string }>;
  auditUnavailable: boolean;
  pqcServiceKeys: Array<{ id: string; service_id: string; key_id: string; algorithm: string; status: string }>;
  gdprRequests: Array<{ id: string; request_type: string; status: string; created_at: string }>;
  gdprUnavailable: boolean;
}

export default function SecurityGovernanceDivisionPage() {
  const [data, setData] = useState<SecurityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await commandFetch<SecurityPayload>("/api/command/security");
    if (!r.ok) setErr(r.error?.message || "Failed to load security posture.");
    else setData(r.data || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 11 · Security, Governance & Compliance"
        title="PQC Posture, Platform Roles & Immutable Audit Trail"
        description="Post-quantum cryptographic capability telemetry (ML-DSA-65 / ML-KEM-768), separated 9-role platform RBAC assignments, immutable audit log stream, and GDPR/DSR queue."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      {err && <CommandError message={err} />}

      {data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs tabular-nums">
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted flex items-center gap-1.5"><Shield className="w-3.5 h-3.5" /> Node / OpenSSL</p>
              <p className="text-base font-semibold text-ink mt-1 font-mono">{data.pqcPosture.nodeVersion}</p>
              <p className="text-[11px] text-ink-muted">OpenSSL {data.pqcPosture.opensslVersion}</p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted flex items-center gap-1.5"><Key className="w-3.5 h-3.5" /> ML-DSA-65 / ML-KEM-768</p>
              <p className="text-base font-semibold text-selected mt-1">
                {data.pqcPosture.hybridSignaturesReady ? "Ready" : "Unavailable"}
              </p>
              <p className="text-[11px] text-ink-muted">
                DSA: {data.pqcPosture.mlDsa65 ? "yes" : "no"} · KEM: {data.pqcPosture.mlKem768 ? "yes" : "no"}
              </p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Role Assignments</p>
              <p className="text-base font-semibold text-ink mt-1">{data.roleAssignments.length}</p>
              <p className="text-[11px] text-ink-muted">Separated platform RBAC</p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted flex items-center gap-1.5"><FileCheck2 className="w-3.5 h-3.5" /> GDPR / DSR Requests</p>
              <p className="text-base font-semibold text-ink mt-1">{data.gdprUnavailable ? "Unavailable" : data.gdprRequests.length}</p>
              <p className="text-[11px] text-ink-muted">Recent privacy requests</p>
            </div>
          </div>

          {data.auditUnavailable ? (
            <CommandUnavailable title="Platform audit table pending migration" reason="Apply migration 20261220010000_starx_command_v2_foundation.sql to activate immutable audit stream." />
          ) : (
            <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
              <h2 className="text-sm font-medium text-ink mb-3">Recent Immutable Audit Events</h2>
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-divider text-ink-muted">
                  <tr>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Actor</th>
                    <th className="py-2 pr-3">Target</th>
                    <th className="py-2 pr-3">Outcome</th>
                    <th className="py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {data.auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2 pr-3 font-mono text-ink">{a.action}</td>
                      <td className="py-2 pr-3">{a.actor_type}</td>
                      <td className="py-2 pr-3 text-ink-secondary">{a.target_type}</td>
                      <td className="py-2 pr-3"><span className={a.outcome === "succeeded" || a.outcome === "allowed" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>{a.outcome}</span></td>
                      <td className="py-2 text-ink-muted">{a.created_at.slice(0, 19).replace("T", " ")}</td>
                    </tr>
                  ))}
                  {!loading && data.auditLogs.length === 0 && (
                    <tr><td colSpan={5} className="py-6 text-center text-ink-muted">No audit events recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
            <h2 className="text-sm font-medium text-ink mb-1">Shared Action Contracts (Phases 3–5 Ready)</h2>
            <p className="text-[11px] text-ink-muted mb-3">Reusable governance matrix for Autopilot, Agentic Workforce, and StarX Connect. Zero compliance certifications claimed beyond demonstrated evidence; Supabase HIBP remains declined under ₹0 policy.</p>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Action ID</th>
                  <th className="py-2 pr-3">Div</th>
                  <th className="py-2 pr-3">Risk Class</th>
                  <th className="py-2 pr-3">Approval</th>
                  <th className="py-2">Permission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {COMMAND_ACTION_CONTRACTS.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3 font-mono text-ink">{c.id}</td>
                    <td className="py-2 pr-3 font-mono">{c.division}</td>
                    <td className="py-2 pr-3"><span className={CONSOLE_BADGE_MUTED}>{c.riskClass}</span></td>
                    <td className="py-2 pr-3">{c.approvalPolicy.replace(/_/g, " ")}</td>
                    <td className="py-2 font-mono text-ink-secondary">{c.requiredPermission}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
