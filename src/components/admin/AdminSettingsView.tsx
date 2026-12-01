"use client";

import React, { useEffect, useState } from "react";
import {
  Settings,
  RefreshCw,
  Clock,
} from "lucide-react";
import {
  CONSOLE_PANEL_LG,
  CONSOLE_SUBCARD,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_HEADING,
  CONSOLE_SECTION_TITLE,
  CONSOLE_BADGE_MUTED,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";
import { crmFetch } from "../../lib/crm/crmApi";

interface AuditEvent {
  id: string;
  organization_id: string;
  actor_id: string | null;
  actor_type: string;
  action: string;
  target_type: string;
  target_id: string | null;
  created_at: string;
}

export function AdminSettingsView() {
  const [isSyncing, setIsSyncing] = useState(false);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [operatorEmail, setOperatorEmail] = useState<string | null>(null);

  const refreshAudit = async () => {
    setIsSyncing(true);
    try {
      const result = await crmFetch<{ events: AuditEvent[]; administrator: string | null }>('/api/admin/audit', { cache: 'no-store' });
      if (!result.ok || !Array.isArray(result.data?.events)) {
        setAuditError(result.error || 'Could not load audit records.');
        setAuditEvents([]);
        return;
      }
      setAuditEvents(result.data.events);
      setOperatorEmail(result.data.administrator);
      setAuditError(null);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => { void refreshAudit(); }, []);

  return (
    <div className="space-y-6 select-none tabular-nums">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className={CONSOLE_HEADING}>System & audit</h1>
            <span className={CONSOLE_BADGE_MUTED}>Stored audit records</span>
          </div>
          <p className="text-xs sm:text-sm text-[#8c9890] mt-0.5">
            Database connectivity, access guardrails, and administrative trail
          </p>
        </div>

        <button
          type="button"
          onClick={refreshAudit}
          disabled={isSyncing}
          className={CONSOLE_BTN_SECONDARY}
        >
          <RefreshCw className={cn("w-3.5 h-3.5 text-[#a1aaa4]", isSyncing && "animate-spin")} />
          <span>{isSyncing ? "Loading..." : "Refresh audit"}</span>
        </button>
      </div>

      {/* Settings & Audit Trail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className={cn(CONSOLE_PANEL_LG, "space-y-5")}>
          <div className="flex items-center justify-between border-b border-[#edf0ee]/[0.08] pb-3.5">
            <div>
              <h2 className={cn(CONSOLE_SECTION_TITLE, "flex items-center gap-2")}>
                <Settings className="w-4 h-4 text-[#8c9890]" strokeWidth={1.65} />
                Platform configuration
              </h2>
              <p className="text-xs text-[#8c9890] mt-0.5">
                Audit storage and operator identity
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className={cn(CONSOLE_SUBCARD, "flex items-center justify-between p-3.5 gap-3")}>
              <div>
                <p className="text-xs font-medium text-[#edf0ee]">Audit logging</p>
                <p className="text-xs text-[#8c9890] mt-0.5">
                  Stored records are append-only and cannot be switched off here.
                </p>
              </div>
              <span className={CONSOLE_BADGE_MUTED}>Append-only</span>
            </div>

            <div className={cn(CONSOLE_SUBCARD, "p-3.5 space-y-1.5")}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#edf0ee]">Operator account</span>
                <span className="text-xs text-[#a1aaa4] font-mono">{operatorEmail || 'Unverified'}</span>
              </div>
              <p className="text-xs text-[#8c9890]">
                Authenticated through Supabase cookie and role verification
              </p>
            </div>
          </div>
        </div>

        <div className={cn(CONSOLE_PANEL_LG, "flex flex-col justify-between")}>
          <div>
            <div className="flex items-center justify-between border-b border-[#edf0ee]/[0.08] pb-3.5 mb-4">
              <div>
                <h2 className={cn(CONSOLE_SECTION_TITLE, "flex items-center gap-2")}>
                  <Clock className="w-4 h-4 text-[#8c9890]" strokeWidth={1.65} />
                  Recent security events
                </h2>
                <p className="text-xs text-[#8c9890] mt-0.5">
                  Chronological administrative session events
                </p>
              </div>
              <span className={CONSOLE_BADGE_MUTED}>Latest 50</span>
            </div>

            <div className="space-y-2.5">
              {auditError && <p role="alert" className="text-xs text-amber-300">{auditError}</p>}
              {!auditError && !isSyncing && auditEvents.length === 0 && (
                <p className="text-xs text-[#8c9890]">No stored audit events were returned.</p>
              )}
              {auditEvents.map((evt) => (
                <div
                  key={evt.id}
                  className={cn(CONSOLE_SUBCARD, "p-3 flex items-start justify-between gap-3")}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#edf0ee] truncate">{evt.action}</p>
                    <p className="text-xs text-[#8c9890] truncate mt-0.5">
                      {evt.actor_type} · {evt.target_type}{evt.target_id ? ` ${evt.target_id}` : ''} · workspace {evt.organization_id}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[#8c9890] whitespace-nowrap">
                    {new Date(evt.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
