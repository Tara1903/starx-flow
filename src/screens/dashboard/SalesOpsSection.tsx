"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  FileJson,
  Sparkles,
  CheckCircle2,
  XCircle,
  Lock,
  RefreshCw,
  FileText,
  Sliders,
  Activity,
} from "lucide-react";

type SalesTab = "leads" | "review" | "founding100" | "governance" | "audit";

interface CapabilitySummary {
  organization_id: string;
  user_id: string;
  user_email: string | null;
  staff_role: string;
  actor_profile: string;
  environment: string;
  policy: {
    allow_external_actions: boolean;
    founding100_live: boolean;
    checkout_live: boolean;
    emergency_kill_switch: boolean;
    autonomous_routine_crm: boolean;
    max_discount_bps: number;
    default_daily_action_limit: number;
  };
  scopes: string[];
  capabilities: Record<string, boolean>;
}

interface LeadRow {
  lead_id: string;
  business_id: string | null;
  display_name: string;
  company_name: string | null;
  company_domain: string | null;
  stage: "new" | "contacted" | "qualified" | "converted" | "lost";
  version: number;
  contactability: "contactable" | "replied_stop" | "suppressed" | "bounced" | "unsubscribed";
  suppression_reason: string | null;
  qualification_score: number;
  qualification_note: string | null;
  updated_at: string;
}

interface ReviewItem {
  proposal_id: string;
  client_ref: string;
  action: string;
  target_lead_id: string | null;
  base_version: number | null;
  input_payload: Record<string, unknown>;
  diff_summary: Record<string, unknown>;
  status: string;
  conflict_reasons: string[];
}

interface ReviewBatch {
  batch_id: string;
  snapshot_id: string;
  source_mode: string;
  status: string;
  version: number;
  created_at: string;
  items: ReviewItem[];
}

export function SalesOpsSection() {
  const [tab, setTab] = useState<SalesTab>("leads");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [caps, setCaps] = useState<CapabilitySummary | null>(null);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [batches, setBatches] = useState<ReviewBatch[]>([]);
  const [campaign, setCampaign] = useState<Record<string, unknown> | null>(null);
  const [offers, setOffers] = useState<Array<Record<string, unknown>>>([]);
  const [governance, setGovernance] = useState<Record<string, unknown> | null>(null);

  // Selected lead & timeline
  const [searchQ, setSearchQ] = useState("");
  const [selectedLead, setSelectedLead] = useState<LeadRow | null>(null);
  const [timeline, setTimeline] = useState<Array<Record<string, unknown>>>([]);

  // Snapshot / Proposal Composer
  const [activeSnapshotId, setActiveSnapshotId] = useState<string>("");
  const [snapshotJson, setSnapshotJson] = useState<string>("");
  const [proposalDraftJson, setProposalDraftJson] = useState<string>("");
  const [noteSummary, setNoteSummary] = useState("");
  const [followUpDue, setFollowUpDue] = useState("2026-12-15T15:00:00Z");

  // Founding 100 preview / approval inputs
  const [offerTier, setOfferTier] = useState<"single_platform" | "starter" | "growth" | "pro">("growth");
  const [offerInterval, setOfferInterval] = useState<"monthly" | "annual">("annual");
  const [offerPlatform, setOfferPlatform] = useState<string>("whatsapp");
  const [previewResult, setPreviewResult] = useState<Record<string, unknown> | null>(null);
  const [lastApproval, setLastApproval] = useState<{ approval_id: string; terms_hash: string } | null>(null);

  // Governance / Agent provisioning inputs
  const [provisionUserId, setProvisionUserId] = useState("");
  const [provisionRole, setProvisionRole] = useState("sales_proposer");
  const [submitting, setSubmitting] = useState(false);

  const apiCall = useCallback(async (url: string, init?: RequestInit) => {
    const res = await fetch(url, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || json?.error || `Request failed (${res.status})`);
    }
    return json.data;
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [capData, leadData, batchData, campData, offerData, govData] = await Promise.all([
        apiCall("/api/sales/v1/capabilities"),
        apiCall(`/api/sales/v1/leads${searchQ ? `?q=${encodeURIComponent(searchQ)}` : ""}`),
        apiCall("/api/sales/v1/review-batches"),
        apiCall("/api/sales/v1/campaigns/founding-100"),
        apiCall("/api/sales/v1/offers"),
        apiCall("/api/sales/v1/governance"),
      ]);
      setCaps(capData);
      const leadItems = (leadData.items || []) as LeadRow[];
      setLeads(leadItems);
      if (leadItems.length > 0 && !selectedLead) {
        setSelectedLead(leadItems[0]);
      }
      setBatches(batchData.items || []);
      setCampaign(campData);
      setOffers(offerData.items || []);
      setGovernance(govData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Sales Operations workspace.");
    } finally {
      setLoading(false);
    }
  }, [apiCall, searchQ, selectedLead]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedLead) return;
    let active = true;
    void apiCall(`/api/sales/v1/leads/${selectedLead.lead_id}/timeline`)
      .then((d) => {
        if (active) setTimeline(d.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiCall, selectedLead]);

  async function handleExportSnapshot() {
    setSubmitting(true);
    setError(null);
    try {
      const snap = await apiCall("/api/sales/v1/snapshots/export", { method: "POST", body: "{}" });
      setActiveSnapshotId(snap.snapshot_id);
      setSnapshotJson(JSON.stringify(snap, null, 2));
      setNotice(`Snapshot ${snap.snapshot_id} exported (${snap.leads?.length || 0} leads). Valid for 24h.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export snapshot");
    } finally {
      setSubmitting(false);
    }
  }

  async function ensureSnapshotId(): Promise<string> {
    if (activeSnapshotId) return activeSnapshotId;
    const snap = await apiCall("/api/sales/v1/snapshots/export", { method: "POST", body: "{}" });
    setActiveSnapshotId(snap.snapshot_id);
    setSnapshotJson(JSON.stringify(snap, null, 2));
    return snap.snapshot_id;
  }

  async function handleProposeNote() {
    if (!selectedLead || !noteSummary.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const snapshotId = await ensureSnapshotId();
      const body = {
        schema: "sales-proposals.v1",
        snapshot_id: snapshotId,
        source_mode: "browser",
        proposals: [
          {
            client_ref: crypto.randomUUID(),
            action: "propose_note",
            input: {
              lead_id: selectedLead.lead_id,
              kind: "note",
              summary: noteSummary.trim(),
              evidence_ref: "sales_ops_ui",
            },
          },
        ],
      };
      await apiCall("/api/sales/v1/review-batches", {
        method: "POST",
        headers: { "Idempotency-Key": `ui-note-${Date.now()}` },
        body: JSON.stringify(body),
      });
      setNoteSummary("");
      setNotice("Proposal queued in Review Queue (live CRM unchanged until founder/editor approval).");
      setTab("review");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to queue note proposal");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleProposeFollowUp() {
    if (!selectedLead) return;
    setSubmitting(true);
    setError(null);
    try {
      const snapshotId = await ensureSnapshotId();
      const body = {
        schema: "sales-proposals.v1",
        snapshot_id: snapshotId,
        source_mode: "browser",
        proposals: [
          {
            client_ref: crypto.randomUUID(),
            action: "propose_follow_up",
            input: {
              lead_id: selectedLead.lead_id,
              due_at: followUpDue,
              summary: `Follow up with ${selectedLead.display_name}`,
            },
          },
        ],
      };
      await apiCall("/api/sales/v1/review-batches", {
        method: "POST",
        headers: { "Idempotency-Key": `ui-fu-${Date.now()}` },
        body: JSON.stringify(body),
      });
      setNotice("Follow-up proposal queued in Review Queue.");
      setTab("review");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to propose follow-up");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleImportProposalJson() {
    if (!proposalDraftJson.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const parsed = JSON.parse(proposalDraftJson);
      await apiCall("/api/sales/v1/review-batches", {
        method: "POST",
        headers: { "Idempotency-Key": `json-import-${Date.now()}` },
        body: JSON.stringify({ ...parsed, source_mode: "manual_import" }),
      });
      setProposalDraftJson("");
      setNotice("Manual JSON proposal batch queued into Review Queue.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid proposal JSON");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApplyBatch(batch: ReviewBatch, approveItemIds: string[], rejectItemIds: string[] = []) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiCall(`/api/sales/v1/review-batches/${batch.batch_id}/apply`, {
        method: "POST",
        headers: { "Idempotency-Key": `apply-${batch.batch_id}-${batch.version}` },
        body: JSON.stringify({
          expected_batch_version: batch.version,
          proposal_ids: approveItemIds,
          reject_ids: rejectItemIds,
        }),
      });
      setNotice(`Batch updated: applied=${res.applied_ids?.length || 0}, conflicts=${res.conflict_ids?.length || 0}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply review batch");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePreviewOffer() {
    if (!selectedLead) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiCall("/api/sales/v1/offers/preview", {
        method: "POST",
        body: JSON.stringify({
          business_id: selectedLead.business_id || selectedLead.lead_id,
          lead_id: selectedLead.lead_id,
          tier: offerTier,
          interval: offerInterval,
          ...(offerTier === "single_platform" ? { selected_platform: offerPlatform } : {}),
        }),
      });
      setPreviewResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Offer preview failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateApproval() {
    if (!selectedLead) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiCall("/api/sales/v1/offers/approvals", {
        method: "POST",
        headers: { "Idempotency-Key": `apr-${selectedLead.lead_id}-${Date.now()}` },
        body: JSON.stringify({
          business_id: selectedLead.business_id || selectedLead.lead_id,
          lead_id: selectedLead.lead_id,
          tier: offerTier,
          interval: offerInterval,
          ...(offerTier === "single_platform" ? { selected_platform: offerPlatform } : {}),
        }),
      });
      setLastApproval({ approval_id: data.approval_id, terms_hash: data.terms_hash });
      setNotice(`Founder approval signed (${data.approval_id}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval denied");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleIssueOfferHold() {
    if (!lastApproval) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiCall("/api/sales/v1/offers", {
        method: "POST",
        headers: { "Idempotency-Key": `issue-${lastApproval.approval_id}` },
        body: JSON.stringify(lastApproval),
      });
      setLastApproval(null);
      setNotice("Founding 100 hold reserved (1/100 capacity counted).");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Offer issuance failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGovernanceAction(payload: Record<string, unknown>) {
    setSubmitting(true);
    setError(null);
    try {
      await apiCall("/api/sales/v1/governance", { method: "POST", body: JSON.stringify(payload) });
      setNotice("Governance configuration updated.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Governance update denied");
    } finally {
      setSubmitting(false);
    }
  }

  const auditLogs = ((governance?.auditLogs as Array<Record<string, unknown>>) || []).slice(0, 40);
  const profiles = (governance?.profiles as Array<Record<string, unknown>>) || [];

  return (
    <div className="space-y-6 text-ink">
      {/* Staging / Capability Isolation Header */}
      <div className="rounded-2xl border border-emerald-500/25 bg-surface/90 p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              <span>Sales Operations &amp; Founding 100 Console</span>
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300 border border-amber-500/30">
                {caps?.environment === "production" ? "PRODUCTION · INTERNAL" : "STAGING ISOLATED"}
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">
              StarX Flow Sales Workspace
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Profile: <code className="text-emerald-300">{caps?.actor_profile || "loading..."}</code>
              {" · "}
              External Actions:{" "}
              <span className="font-semibold text-amber-300">
                {caps?.policy?.allow_external_actions ? "ENABLED" : "DISABLED (Propose & Preview Only)"}
              </span>
              {caps?.policy?.emergency_kill_switch && (
                <span className="ml-2 rounded bg-rose-500/20 px-2 py-0.5 text-xs font-semibold text-rose-300">
                  KILL SWITCH ENGAGED
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-divider/30 bg-canvas px-3.5 py-2 text-xs font-medium hover:bg-white/5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh State
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-divider/20 pt-3">
          {(
            [
              { id: "leads", label: "Leads & Proposals", icon: FileText },
              { id: "review", label: `Review Queue (${batches.length})`, icon: FileJson },
              { id: "founding100", label: "Founding 100", icon: Sparkles },
              { id: "governance", label: "Governance & Kill Switch", icon: Sliders },
              { id: "audit", label: "Audit Ledger", icon: Activity },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  tab === item.id
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "text-ink-secondary hover:bg-white/5 border border-transparent"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* TAB 1: LEADS & SAFE PROPOSALS */}
      {tab === "leads" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3 rounded-2xl border border-divider/20 bg-surface/80 p-4">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Filter leads or domains..."
                className="w-full rounded-lg border border-divider/30 bg-canvas px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => void handleExportSnapshot()}
                disabled={submitting}
                className="shrink-0 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                Export Snapshot
              </button>
            </div>
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {leads.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-secondary">No leads found in current workspace.</p>
              ) : (
                leads.map((lead) => (
                  <button
                    key={lead.lead_id}
                    type="button"
                    onClick={() => setSelectedLead(lead)}
                    className={`w-full text-left rounded-xl border p-3 transition ${
                      selectedLead?.lead_id === lead.lead_id
                        ? "border-emerald-500/60 bg-emerald-500/10"
                        : "border-divider/20 bg-canvas/60 hover:border-divider/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{lead.display_name}</span>
                      <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-mono">
                        v{lead.version} · {lead.stage}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      {lead.company_name || "No company"} {lead.company_domain ? `(${lead.company_domain})` : ""}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-[10px]">
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          lead.contactability === "contactable"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {lead.contactability}
                      </span>
                      <span className="text-ink-secondary">Score: {lead.qualification_score}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4 rounded-2xl border border-divider/20 bg-surface/80 p-5">
            {selectedLead ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-divider/20 pb-3">
                  <div>
                    <h2 className="text-lg font-semibold">{selectedLead.display_name}</h2>
                    <p className="text-xs text-ink-secondary">
                      Lead ID: <code>{selectedLead.lead_id}</code> · Optimistic Version: v{selectedLead.version}
                    </p>
                    {selectedLead.contactability !== "contactable" && (
                      <p className="mt-1 text-xs text-rose-300">
                        Suppressed: {selectedLead.suppression_reason || selectedLead.contactability} — Follow-ups &amp; outbound remain blocked.
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
                    <Lock className="h-3 w-3" /> Outbound Send Locked
                  </div>
                </div>

                {/* Queue Proposal Controls */}
                <div className="space-y-3">
                  <label className="block text-xs font-medium text-ink-secondary">
                    Queue Note Proposal (Routed to Human Review Queue)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={noteSummary}
                      onChange={(e) => setNoteSummary(e.target.value)}
                      placeholder="Summarize call prep, qualification finding, or objection..."
                      className="flex-1 rounded-lg border border-divider/30 bg-canvas px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={submitting || !noteSummary.trim()}
                      onClick={() => void handleProposeNote()}
                      className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Propose Note
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={followUpDue}
                      onChange={(e) => setFollowUpDue(e.target.value)}
                      aria-label="Follow-up Due ISO UTC"
                      className="rounded-lg border border-divider/30 bg-canvas px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleProposeFollowUp()}
                      className="rounded-lg border border-divider/40 bg-canvas px-3 py-1.5 text-xs font-medium hover:bg-white/5"
                    >
                      Propose Follow-Up Task
                    </button>
                  </div>
                </div>

                {/* Timeline */}
                <div className="border-t border-divider/20 pt-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary mb-2">
                    Bounded Lead Timeline ({timeline.length})
                  </h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {timeline.length === 0 ? (
                      <p className="text-xs text-ink-secondary">No recorded CRM activities yet.</p>
                    ) : (
                      timeline.map((ev, idx) => (
                        <div key={String(ev.activity_id || idx)} className="rounded-lg bg-canvas/70 px-3 py-2 text-xs border border-divider/15">
                          <div className="flex justify-between text-[11px] text-ink-secondary">
                            <span className="font-semibold text-emerald-300">{String(ev.kind || "note")}</span>
                            <span>{String(ev.occurred_at || "")}</span>
                          </div>
                          <p className="mt-1">{String(ev.summary || ev.title || "")}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-ink-secondary">Select a lead to inspect timeline and propose updates.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: REVIEW QUEUE & MANUAL JSON FALLBACK */}
      {tab === "review" && (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2 rounded-2xl border border-divider/20 bg-surface/80 p-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Fallback: sales-snapshot.v1.json
                </h3>
                <button
                  type="button"
                  onClick={() => void handleExportSnapshot()}
                  disabled={submitting}
                  className="rounded-lg border border-emerald-500/40 px-2.5 py-1 text-xs text-emerald-300"
                >
                  Generate Snapshot
                </button>
              </div>
              <textarea
                readOnly
                rows={6}
                value={snapshotJson}
                placeholder="Export snapshot to inspect or hand off sales-snapshot.v1.json..."
                className="w-full rounded-lg border border-divider/30 bg-canvas p-2.5 font-mono text-[11px]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Fallback Import: sales-proposals.v1.json
                </h3>
                <button
                  type="button"
                  disabled={submitting || !proposalDraftJson.trim()}
                  onClick={() => void handleImportProposalJson()}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Validate &amp; Queue JSON
                </button>
              </div>
              <textarea
                rows={6}
                value={proposalDraftJson}
                onChange={(e) => setProposalDraftJson(e.target.value)}
                placeholder='{"schema":"sales-proposals.v1","snapshot_id":"...","proposals":[...]}'
                className="w-full rounded-lg border border-divider/30 bg-canvas p-2.5 font-mono text-[11px]"
              />
            </div>
          </div>

          <div className="space-y-3">
            {batches.length === 0 ? (
              <div className="rounded-2xl border border-divider/20 bg-surface/80 p-8 text-center text-xs text-ink-secondary">
                No proposal review batches queued yet.
              </div>
            ) : (
              batches.map((batch) => {
                const pendingIds = batch.items.filter((i) => i.status === "pending_review").map((i) => i.proposal_id);
                return (
                  <div key={batch.batch_id} className="rounded-2xl border border-divider/25 bg-surface/80 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider/20 pb-2">
                      <div className="text-xs">
                        <span className="font-semibold">Batch {batch.batch_id.slice(0, 8)}</span>
                        <span className="ml-2 text-ink-secondary">
                          mode={batch.source_mode} · v{batch.version} · status={batch.status}
                        </span>
                      </div>
                      {caps?.capabilities?.apply_changes && pendingIds.length > 0 ? (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleApplyBatch(batch, pendingIds)}
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          Apply Approved ({pendingIds.length})
                        </button>
                      ) : (
                        <span className="text-[11px] text-amber-300">
                          {pendingIds.length > 0 ? "Awaiting founder/editor review" : "Completed"}
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      {batch.items.map((item) => (
                        <div key={item.proposal_id} className="rounded-xl border border-divider/20 bg-canvas/70 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-emerald-300">{item.action}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                item.status === "applied"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : item.status === "conflict"
                                    ? "bg-rose-500/20 text-rose-300"
                                    : "bg-amber-500/20 text-amber-300"
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          {item.conflict_reasons.length > 0 && (
                            <p className="mt-1 text-[11px] text-rose-300">
                              Conflict blockers: {item.conflict_reasons.join(", ")}
                            </p>
                          )}
                          <pre className="mt-1.5 overflow-x-auto text-[11px] text-ink-secondary">
                            {JSON.stringify(item.diff_summary)}
                          </pre>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: FOUNDING 100 CONSOLE */}
      {tab === "founding100" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4 rounded-2xl border border-divider/20 bg-surface/80 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Founding 100 Campaign Capacity</h2>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                {String(campaign?.remaining_slots ?? 100)} / 100 Remaining
              </span>
            </div>
            <p className="text-xs text-ink-secondary">
              State: <strong>{String(campaign?.state || "draft")}</strong> · Policy: <code>{String(campaign?.policy_version || "f100-policy-v1")}</code>
              {" · "}Add-ons excluded · No promo stacking · Growth annual exact 7.5% (750 bps).
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block mb-1 text-ink-secondary">Plan Tier</label>
                <select
                  value={offerTier}
                  onChange={(e) => setOfferTier(e.target.value as typeof offerTier)}
                  className="w-full rounded-lg border border-divider/30 bg-canvas px-2.5 py-2"
                >
                  <option value="single_platform">Single Platform ($19/mo)</option>
                  <option value="starter">Starter ($29/mo)</option>
                  <option value="growth">Growth ($59/mo)</option>
                  <option value="pro">Pro ($99/mo)</option>
                </select>
              </div>
              <div>
                <label className="block mb-1 text-ink-secondary">Interval</label>
                <select
                  value={offerInterval}
                  onChange={(e) => setOfferInterval(e.target.value as typeof offerInterval)}
                  className="w-full rounded-lg border border-divider/30 bg-canvas px-2.5 py-2"
                >
                  <option value="monthly">Monthly (6 months repeating)</option>
                  <option value="annual">Annual (First annual invoice)</option>
                </select>
              </div>
            </div>

            {offerTier === "single_platform" && (
              <div className="text-xs">
                <label className="block mb-1 text-ink-secondary">Single Platform Channel</label>
                <select
                  value={offerPlatform}
                  onChange={(e) => setOfferPlatform(e.target.value)}
                  className="w-full rounded-lg border border-divider/30 bg-canvas px-2.5 py-2"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="instagram">Instagram</option>
                  <option value="messenger">Messenger</option>
                  <option value="email">Email</option>
                  <option value="web_chat">Web Chat</option>
                </select>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={submitting || !selectedLead}
                onClick={() => void handlePreviewOffer()}
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                Preview Non-Binding Quote
              </button>

              {caps?.capabilities?.offer_approval && (
                <button
                  type="button"
                  disabled={submitting || !selectedLead}
                  onClick={() => void handleCreateApproval()}
                  className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                >
                  Founder Sign Approval
                </button>
              )}

              {caps?.capabilities?.offer_issuance && lastApproval && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleIssueOfferHold()}
                  className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  Issue Hold (Reserve Slot)
                </button>
              )}
            </div>

            {previewResult && (
              <pre className="rounded-xl border border-divider/30 bg-canvas p-3 text-[11px] overflow-x-auto">
                {JSON.stringify(previewResult, null, 2)}
              </pre>
            )}
          </div>

          <div className="lg:col-span-6 space-y-3 rounded-2xl border border-divider/20 bg-surface/80 p-5">
            <h2 className="text-base font-semibold">Workspace Offer Holds &amp; Redemptions ({offers.length})</h2>
            {offers.length === 0 ? (
              <p className="text-xs text-ink-secondary">No Founding 100 holds or redemptions issued yet.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {offers.map((offer) => (
                  <div key={String(offer.offer_id)} className="rounded-xl border border-divider/20 bg-canvas/70 p-3 text-xs space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{String(offer.tier)} · {String(offer.interval)} ({String(offer.discount_bps)} bps)</span>
                      <span className="text-emerald-300">{String(offer.state)}</span>
                    </div>
                    <p className="text-ink-secondary">
                      Net: ${(Number(offer.expected_net_cents || 0) / 100).toFixed(2)} {String(offer.currency || "USD")} · Hold active: {String(offer.hold_active)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: GOVERNANCE & EMERGENCY KILL SWITCH */}
      {tab === "governance" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-divider/20 bg-surface/80 p-5">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Operational Authority &amp; Kill Switch
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  void handleGovernanceAction({
                    action: "toggle_kill_switch",
                    engaged: !caps?.policy?.emergency_kill_switch,
                  })
                }
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                  caps?.policy?.emergency_kill_switch
                    ? "bg-emerald-600 text-white"
                    : "bg-rose-600 text-white"
                }`}
              >
                {caps?.policy?.emergency_kill_switch ? "Release Emergency Kill Switch" : "Engage Emergency Kill Switch"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGovernanceAction({ action: "reconcile_offers" })}
                className="rounded-lg border border-divider/40 bg-canvas px-3.5 py-2 text-xs font-medium"
              >
                Reconcile Pending Offers
              </button>
            </div>
            <pre className="rounded-xl border border-divider/30 bg-canvas p-3 text-[11px] overflow-x-auto">
              {JSON.stringify(governance?.policy || {}, null, 2)}
            </pre>
          </div>

          <div className="space-y-4 rounded-2xl border border-divider/20 bg-surface/80 p-5">
            <h2 className="text-base font-semibold">Restricted Sales-Agent Profiles ({profiles.length})</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              <input
                type="text"
                value={provisionUserId}
                onChange={(e) => setProvisionUserId(e.target.value)}
                placeholder="Auth User UUID for Star..."
                className="flex-1 rounded-lg border border-divider/30 bg-canvas px-3 py-2 font-mono"
              />
              <select
                value={provisionRole}
                onChange={(e) => setProvisionRole(e.target.value)}
                className="rounded-lg border border-divider/30 bg-canvas px-2.5 py-2"
              >
                <option value="sales_reader">sales_reader</option>
                <option value="sales_proposer">sales_proposer (Star Staging Default)</option>
                <option value="sales_editor">sales_editor</option>
                <option value="founder_approver">founder_approver</option>
              </select>
              <button
                type="button"
                disabled={submitting || !provisionUserId.trim()}
                onClick={() =>
                  void handleGovernanceAction({
                    action: "upsert_agent_profile",
                    user_id: provisionUserId.trim(),
                    profile_role: provisionRole,
                  })
                }
                className="rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white disabled:opacity-50"
              >
                Bind Profile
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {profiles.map((prof, idx) => (
                <div key={String(prof.userId || idx)} className="rounded-lg border border-divider/20 bg-canvas/70 p-2.5 text-xs">
                  <div className="flex justify-between font-mono">
                    <span>{String(prof.userId)}</span>
                    <span className="text-emerald-300">{String(prof.profileRole)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-secondary">
                    propose={String(prof.allowProposals)} · apply={String(prof.allowApplyChanges)} · outbound={String(prof.allowOutboundMessaging)} · approve={String(prof.allowOfferApproval)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: AUDIT LEDGER */}
      {tab === "audit" && (
        <div className="rounded-2xl border border-divider/20 bg-surface/80 p-5 space-y-3">
          <h2 className="text-base font-semibold">Immutable Sales &amp; Capability Audit Log ({auditLogs.length})</h2>
          <div className="space-y-2 max-h-[460px] overflow-y-auto">
            {auditLogs.length === 0 ? (
              <p className="text-xs text-ink-secondary">No audit entries recorded yet.</p>
            ) : (
              auditLogs.map((entry, idx) => (
                <div key={`${String(entry.requestId || idx)}-${idx}`} className="rounded-xl border border-divider/20 bg-canvas/70 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-emerald-300">{String(entry.action)}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        entry.outcome === "allowed"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : entry.outcome === "denied"
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {String(entry.outcome)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-secondary">
                    actor_profile={String(entry.actorProfile)} · permission={String(entry.permissionChecked)} · req={String(entry.requestId)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
