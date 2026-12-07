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
  BarChart3,
  Plus,
  Infinity as InfinityIcon,
} from "lucide-react";

type SalesTab = "leads" | "reports" | "review" | "founding100" | "governance" | "audit";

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
  quota?: {
    daily_action_mode: "limited" | "unlimited";
    daily_action_limit: number | null;
    unlimited_daily_actions: boolean;
    used_today: number;
    technical_burst_limit_per_minute: number;
  };
  max_discount_bps?: number;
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
  source_ref: string | null;
  next_follow_up_at: string | null;
  updated_at: string;
}

interface FollowUpRow {
  task_id: string;
  lead_id: string | null;
  summary: string;
  due_at: string | null;
  status: string;
  priority: string;
  created_at: string;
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
  const [followUps, setFollowUps] = useState<FollowUpRow[]>([]);
  const [batches, setBatches] = useState<ReviewBatch[]>([]);
  const [campaign, setCampaign] = useState<Record<string, unknown> | null>(null);
  const [offers, setOffers] = useState<Array<Record<string, unknown>>>([]);
  const [governance, setGovernance] = useState<Record<string, unknown> | null>(null);
  const [reportSummary, setReportSummary] = useState<Record<string, unknown> | null>(null);

  // Filters & Selection
  const [searchQ, setSearchQ] = useState("");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [selectedLead, setSelectedLead] = useState<LeadRow | null>(null);
  const [timeline, setTimeline] = useState<Array<Record<string, unknown>>>([]);

  // Direct Create Lead Modal/Drawer
  const [showCreateLead, setShowCreateLead] = useState(false);
  const [newLeadName, setNewLeadName] = useState("");
  const [newLeadCompany, setNewLeadCompany] = useState("");
  const [newLeadDomain, setNewLeadDomain] = useState("");
  const [newLeadEmail, setNewLeadEmail] = useState("");
  const [newLeadPhone, setNewLeadPhone] = useState("");
  const [newLeadSource, setNewLeadSource] = useState("outbound_research");
  const [newLeadStage, setNewLeadStage] = useState<"new" | "contacted" | "qualified" | "lost">("new");
  const [newLeadScore, setNewLeadScore] = useState("65");
  const [newLeadNote, setNewLeadNote] = useState("");

  // Selected Lead Direct Edit Fields
  const [editStage, setEditStage] = useState<LeadRow["stage"]>("new");
  const [editScore, setEditScore] = useState("50");
  const [editCompany, setEditCompany] = useState("");
  const [editSourceRef, setEditSourceRef] = useState("");
  const [editQualNote, setEditQualNote] = useState("");

  // Activity & Follow-up Inputs
  const [activityKind, setActivityKind] = useState<"note" | "demo_outcome">("note");
  const [noteSummary, setNoteSummary] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [followUpSummary, setFollowUpSummary] = useState("");
  const [followUpDue, setFollowUpDue] = useState("2026-12-15T15:00:00Z");
  const [followUpPriority, setFollowUpPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");

  // Snapshot / Proposal Fallback
  const [activeSnapshotId, setActiveSnapshotId] = useState<string>("");
  const [snapshotJson, setSnapshotJson] = useState<string>("");
  const [proposalDraftJson, setProposalDraftJson] = useState<string>("");

  // Founding 100 preview / approval inputs
  const [offerTier, setOfferTier] = useState<"single_platform" | "starter" | "growth" | "pro">("pro");
  const [offerInterval, setOfferInterval] = useState<"monthly" | "annual">("monthly");
  const [offerPlatform, setOfferPlatform] = useState<string>("whatsapp");
  const [monthlyDiscountBps, setMonthlyDiscountBps] = useState<string>("2000");
  const [previewResult, setPreviewResult] = useState<Record<string, unknown> | null>(null);
  const [lastApproval, setLastApproval] = useState<{ approval_id: string; terms_hash: string } | null>(null);

  // Governance / Agent provisioning inputs
  const [provisionUserId, setProvisionUserId] = useState("");
  const [provisionRole, setProvisionRole] = useState("sales_proposer");
  const [provisionUnlimited, setProvisionUnlimited] = useState(true);
  const [provisionDailyLimit, setProvisionDailyLimit] = useState("100");
  const [provisionRoutineCrm, setProvisionRoutineCrm] = useState(true);
  const [provisionMaxBps, setProvisionMaxBps] = useState("2000");

  // Report Window
  const [reportDays, setReportDays] = useState("30");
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

  const syncEditFormFromLead = useCallback((lead: LeadRow | null) => {
    if (!lead) return;
    setEditStage(lead.stage);
    setEditScore(String(lead.qualification_score ?? 50));
    setEditCompany(lead.company_name || "");
    setEditSourceRef(lead.source_ref || "");
    setEditQualNote(lead.qualification_note || "");
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (searchQ.trim()) qs.set("q", searchQ.trim());
      if (stageFilter !== "all") qs.set("stage", stageFilter);
      const leadUrl = `/api/sales/v1/leads${qs.toString() ? `?${qs.toString()}` : ""}`;

      const now = new Date();
      const daysNum = Math.max(1, Math.min(90, Number(reportDays) || 30));
      const fromIso = new Date(now.getTime() - daysNum * 24 * 60 * 60 * 1000).toISOString();
      const toIso = now.toISOString();

      const [capData, leadData, fuData, batchData, campData, offerData, govData, repData] = await Promise.all([
        apiCall("/api/sales/v1/capabilities"),
        apiCall(leadUrl),
        apiCall("/api/sales/v1/follow-ups"),
        apiCall("/api/sales/v1/review-batches"),
        apiCall("/api/sales/v1/campaigns/founding-100"),
        apiCall("/api/sales/v1/offers"),
        apiCall("/api/sales/v1/governance"),
        apiCall(`/api/sales/v1/reports/summary?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`),
      ]);
      setCaps(capData);
      const leadItems = (leadData.items || []) as LeadRow[];
      setLeads(leadItems);
      setFollowUps((fuData.items || []) as FollowUpRow[]);
      if (leadItems.length > 0) {
        const refreshed = selectedLead
          ? leadItems.find((l) => l.lead_id === selectedLead.lead_id) || leadItems[0]
          : leadItems[0];
        setSelectedLead(refreshed);
        syncEditFormFromLead(refreshed);
      } else {
        setSelectedLead(null);
      }
      setBatches(batchData.items || []);
      setCampaign(campData);
      setOffers(offerData.items || []);
      setGovernance(govData);
      setReportSummary(repData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Sales Operations workspace.");
    } finally {
      setLoading(false);
    }
  }, [apiCall, reportDays, searchQ, selectedLead, stageFilter, syncEditFormFromLead]);

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQ, stageFilter, reportDays]);

  useEffect(() => {
    if (!selectedLead) return;
    syncEditFormFromLead(selectedLead);
    let active = true;
    void apiCall(`/api/sales/v1/leads/${selectedLead.lead_id}/timeline`)
      .then((d) => {
        if (active) setTimeline(d.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiCall, selectedLead, syncEditFormFromLead]);

  const canRoutineCrm = Boolean(caps?.capabilities?.routine_crm);
  const maxBpsAllowed = caps?.max_discount_bps ?? caps?.policy?.max_discount_bps ?? 2000;

  async function handleCreateLeadDirect(e: React.FormEvent) {
    e.preventDefault();
    if (!newLeadName.trim()) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        display_name: newLeadName.trim(),
        stage: newLeadStage,
        source_ref: newLeadSource.trim() || "sales_ops",
        qualification_score: Math.max(0, Math.min(100, Number(newLeadScore) || 55)),
      };
      if (newLeadCompany.trim()) payload.company_name = newLeadCompany.trim();
      if (newLeadDomain.trim()) payload.company_domain = newLeadDomain.trim();
      if (newLeadEmail.trim()) payload.email = newLeadEmail.trim();
      if (newLeadPhone.trim()) payload.phone = newLeadPhone.trim();
      if (newLeadNote.trim()) payload.qualification_note = newLeadNote.trim();

      const res = await apiCall("/api/sales/v1/leads", {
        method: "POST",
        headers: { "Idempotency-Key": `lead-create-${crypto.randomUUID()}` },
        body: JSON.stringify(payload),
      });
      setShowCreateLead(false);
      setNewLeadName("");
      setNewLeadCompany("");
      setNewLeadDomain("");
      setNewLeadEmail("");
      setNewLeadPhone("");
      setNewLeadNote("");
      setNotice(`Lead "${res.lead?.display_name || "New Lead"}" created directly.`);
      if (res.lead) setSelectedLead(res.lead);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create lead");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveLeadDirect() {
    if (!selectedLead) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const body: Record<string, unknown> = {
        version: selectedLead.version,
        stage: editStage,
        qualification_score: Math.max(0, Math.min(100, Number(editScore) || 0)),
        company_name: editCompany.trim() || null,
        source_ref: editSourceRef.trim() || null,
        qualification_note: editQualNote.trim() || null,
      };
      const res = await apiCall(`/api/sales/v1/leads/${selectedLead.lead_id}`, {
        method: "PATCH",
        headers: {
          "If-Match": String(selectedLead.version),
          "Idempotency-Key": `lead-patch-${selectedLead.lead_id}-v${selectedLead.version}-${Date.now()}`,
        },
        body: JSON.stringify(body),
      });
      if (res.lead) setSelectedLead(res.lead);
      setNotice(`Updated ${selectedLead.display_name} to version v${res.lead?.version ?? selectedLead.version + 1}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update lead");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveActivityDirect() {
    if (!selectedLead || !noteSummary.trim()) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiCall(`/api/sales/v1/leads/${selectedLead.lead_id}/activities`, {
        method: "POST",
        headers: { "Idempotency-Key": `act-${selectedLead.lead_id}-${crypto.randomUUID()}` },
        body: JSON.stringify({
          kind: activityKind,
          summary: noteSummary.trim(),
          ...(evidenceRef.trim() ? { evidence_ref: evidenceRef.trim() } : {}),
        }),
      });
      setNoteSummary("");
      setEvidenceRef("");
      setNotice("Activity saved directly to lead timeline.");
      const tl = await apiCall(`/api/sales/v1/leads/${selectedLead.lead_id}/timeline`);
      setTimeline(tl.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save activity");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateFollowUpDirect() {
    if (!selectedLead) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const summary = followUpSummary.trim() || `Follow up with ${selectedLead.display_name}`;
      await apiCall("/api/sales/v1/follow-ups", {
        method: "POST",
        headers: { "Idempotency-Key": `fu-${selectedLead.lead_id}-${crypto.randomUUID()}` },
        body: JSON.stringify({
          lead_id: selectedLead.lead_id,
          due_at: followUpDue,
          summary,
          priority: followUpPriority,
        }),
      });
      setFollowUpSummary("");
      setNotice("Follow-up task created directly.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create follow-up");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateFollowUpStatus(taskId: string, status: "todo" | "in_progress" | "completed") {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiCall(`/api/sales/v1/follow-ups/${taskId}`, {
        method: "PATCH",
        headers: { "Idempotency-Key": `fu-patch-${taskId}-${status}-${Date.now()}` },
        body: JSON.stringify({ status }),
      });
      setNotice(`Follow-up task marked "${status}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update follow-up task");
    } finally {
      setSubmitting(false);
    }
  }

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

  async function handleProposeNoteToQueue() {
    if (!selectedLead || !noteSummary.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const snapshotId = await ensureSnapshotId();
      await apiCall("/api/sales/v1/review-batches", {
        method: "POST",
        headers: { "Idempotency-Key": `ui-note-${Date.now()}` },
        body: JSON.stringify({
          schema: "sales-proposals.v1",
          snapshot_id: snapshotId,
          source_mode: "browser",
          proposals: [
            {
              client_ref: crypto.randomUUID(),
              action: "propose_note",
              input: {
                lead_id: selectedLead.lead_id,
                kind: activityKind,
                summary: noteSummary.trim(),
                evidence_ref: evidenceRef.trim() || "sales_ops_ui",
              },
            },
          ],
        }),
      });
      setNoteSummary("");
      setEvidenceRef("");
      setNotice("Proposal queued in Review Queue for founder inspection.");
      setTab("review");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to queue note proposal");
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
      const payload: Record<string, unknown> = {
        business_id: selectedLead.business_id || selectedLead.lead_id,
        lead_id: selectedLead.lead_id,
        tier: offerTier,
        interval: offerInterval,
      };
      if (offerTier === "single_platform") payload.selected_platform = offerPlatform;
      if (offerInterval === "monthly" && monthlyDiscountBps.trim() !== "") {
        payload.monthly_discount_bps = Number(monthlyDiscountBps);
      }
      const data = await apiCall("/api/sales/v1/offers/preview", {
        method: "POST",
        body: JSON.stringify(payload),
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
      const payload: Record<string, unknown> = {
        business_id: selectedLead.business_id || selectedLead.lead_id,
        lead_id: selectedLead.lead_id,
        tier: offerTier,
        interval: offerInterval,
      };
      if (offerTier === "single_platform") payload.selected_platform = offerPlatform;
      if (offerInterval === "monthly" && monthlyDiscountBps.trim() !== "") {
        payload.monthly_discount_bps = Number(monthlyDiscountBps);
      }
      const data = await apiCall("/api/sales/v1/offers/approvals", {
        method: "POST",
        headers: { "Idempotency-Key": `apr-${selectedLead.lead_id}-${Date.now()}` },
        body: JSON.stringify(payload),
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
  const leadFollowUps = selectedLead
    ? followUps.filter((f) => f.lead_id === selectedLead.lead_id)
    : followUps;

  return (
    <div className="space-y-6 text-ink">
      {/* Operational Capabilities & Safety Header */}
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
            <h1 className="mt-1 text-2xl font-bold tracking-tight">StarX Flow Sales Workspace</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <span>
                Profile: <code className="text-emerald-300">{caps?.actor_profile || "loading..."}</code>
              </span>
              <span>·</span>
              <span>
                Autonomous Routine CRM:{" "}
                <strong className={canRoutineCrm ? "text-emerald-300" : "text-amber-300"}>
                  {canRoutineCrm ? "ENABLED (Direct Writes)" : "REVIEW QUEUE ONLY"}
                </strong>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                Daily Quota:{" "}
                {caps?.quota?.unlimited_daily_actions ? (
                  <strong className="text-emerald-300 inline-flex items-center gap-1">
                    <InfinityIcon className="h-3.5 w-3.5" /> Unlimited
                  </strong>
                ) : (
                  <strong>{caps?.quota?.used_today ?? 0} / {caps?.quota?.daily_action_limit ?? 100}</strong>
                )}
                <span className="text-[11px] opacity-80">
                  (Burst guard: {caps?.quota?.technical_burst_limit_per_minute ?? 120}/min)
                </span>
              </span>
              <span>·</span>
              <span>
                Preview Ceiling: <strong className="text-emerald-300">{maxBpsAllowed} bps ({(maxBpsAllowed / 100).toFixed(1)}%)</strong>
              </span>
              <span>·</span>
              <span>
                External Actions:{" "}
                <span className="font-semibold text-amber-300">
                  {caps?.policy?.allow_external_actions ? "ENABLED" : "DISABLED"}
                </span>
              </span>
              {caps?.policy?.emergency_kill_switch && (
                <span className="rounded bg-rose-500/20 px-2 py-0.5 text-xs font-semibold text-rose-300">
                  KILL SWITCH ENGAGED
                </span>
              )}
            </div>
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
              { id: "leads", label: `Leads & CRM (${leads.length})`, icon: FileText },
              { id: "reports", label: "Sales Reports", icon: BarChart3 },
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

      {/* TAB 1: LEADS & AUTONOMOUS ROUTINE CRM */}
      {tab === "leads" && (
        <div className="space-y-4">
          {showCreateLead && canRoutineCrm && (
            <form
              onSubmit={(e) => void handleCreateLeadDirect(e)}
              className="rounded-2xl border border-emerald-500/35 bg-surface/90 p-4 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Create New Lead (Direct Routine CRM)</h2>
                <button
                  type="button"
                  onClick={() => setShowCreateLead(false)}
                  className="text-ink-secondary hover:text-ink"
                >
                  Cancel
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  value={newLeadName}
                  onChange={(e) => setNewLeadName(e.target.value)}
                  placeholder="Contact / Lead Name *"
                  className="rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                />
                <input
                  value={newLeadCompany}
                  onChange={(e) => setNewLeadCompany(e.target.value)}
                  placeholder="Company / Business Name"
                  className="rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                />
                <input
                  value={newLeadDomain}
                  onChange={(e) => setNewLeadDomain(e.target.value)}
                  placeholder="Company Domain (e.g. clinic.com)"
                  className="rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                />
                <input
                  type="email"
                  value={newLeadEmail}
                  onChange={(e) => setNewLeadEmail(e.target.value)}
                  placeholder="Work Email"
                  className="rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                />
                <input
                  value={newLeadPhone}
                  onChange={(e) => setNewLeadPhone(e.target.value)}
                  placeholder="Phone"
                  className="rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                />
                <input
                  value={newLeadSource}
                  onChange={(e) => setNewLeadSource(e.target.value)}
                  placeholder="Source Reference *"
                  className="rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                />
                <select
                  value={newLeadStage}
                  onChange={(e) => setNewLeadStage(e.target.value as typeof newLeadStage)}
                  className="rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                >
                  <option value="new">Stage: new</option>
                  <option value="contacted">Stage: contacted</option>
                  <option value="qualified">Stage: qualified</option>
                  <option value="lost">Stage: lost</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={newLeadScore}
                  onChange={(e) => setNewLeadScore(e.target.value)}
                  placeholder="Score (0-100)"
                  className="rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                />
                <input
                  value={newLeadNote}
                  onChange={(e) => setNewLeadNote(e.target.value)}
                  placeholder="Qualification Note"
                  className="rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  Create Lead
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-3 rounded-2xl border border-divider/20 bg-surface/80 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search leads, companies, domains..."
                  className="flex-1 min-w-[140px] rounded-lg border border-divider/30 bg-canvas px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                />
                <select
                  aria-label="Filter Stage"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                  className="rounded-lg border border-divider/30 bg-canvas px-2.5 py-2 text-xs"
                >
                  <option value="all">All Stages</option>
                  <option value="new">new</option>
                  <option value="contacted">contacted</option>
                  <option value="qualified">qualified</option>
                  <option value="converted">converted</option>
                  <option value="lost">lost</option>
                </select>
                {canRoutineCrm && (
                  <button
                    type="button"
                    onClick={() => setShowCreateLead((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Lead
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                {leads.length === 0 ? (
                  <p className="py-8 text-center text-xs text-ink-secondary">No leads match current workspace filters.</p>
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

            <div className="lg:col-span-7 space-y-5 rounded-2xl border border-divider/20 bg-surface/80 p-5">
              {selectedLead ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-divider/20 pb-3">
                    <div>
                      <h2 className="text-lg font-semibold">{selectedLead.display_name}</h2>
                      <p className="text-xs text-ink-secondary">
                        Lead ID: <code>{selectedLead.lead_id}</code> · Version: v{selectedLead.version}
                      </p>
                      {selectedLead.contactability !== "contactable" && (
                        <p className="mt-1 text-xs text-rose-300">
                          Suppressed ({selectedLead.suppression_reason || selectedLead.contactability}) — follow-ups &amp; outbound remain blocked.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
                      <Lock className="h-3 w-3" /> Outbound &amp; Delete Locked
                    </div>
                  </div>

                  {/* Direct Profile, Stage & Qualification Editor */}
                  {canRoutineCrm && (
                    <div className="space-y-3 rounded-xl border border-divider/20 bg-canvas/50 p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-emerald-300">Direct Profile, Stage &amp; Qualification</span>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleSaveLeadDirect()}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          Save Lead Changes
                        </button>
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="block mb-1 text-[11px] text-ink-secondary">Pipeline Stage</label>
                          <select
                            aria-label="Pipeline Stage"
                            value={editStage}
                            onChange={(e) => setEditStage(e.target.value as LeadRow["stage"])}
                            className="w-full rounded-lg border border-divider/30 bg-surface px-2.5 py-1.5"
                          >
                            <option value="new">new</option>
                            <option value="contacted">contacted</option>
                            <option value="qualified">qualified</option>
                            <option value="lost">lost</option>
                            {selectedLead.stage === "converted" && <option value="converted">converted</option>}
                          </select>
                        </div>
                        <div>
                          <label className="block mb-1 text-[11px] text-ink-secondary">Qualification Score (0-100)</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={editScore}
                            onChange={(e) => setEditScore(e.target.value)}
                            className="w-full rounded-lg border border-divider/30 bg-surface px-2.5 py-1.5"
                          />
                        </div>
                        <input
                          value={editCompany}
                          onChange={(e) => setEditCompany(e.target.value)}
                          placeholder="Company Name"
                          className="rounded-lg border border-divider/30 bg-surface px-2.5 py-1.5"
                        />
                        <input
                          value={editSourceRef}
                          onChange={(e) => setEditSourceRef(e.target.value)}
                          placeholder="Source Reference"
                          className="rounded-lg border border-divider/30 bg-surface px-2.5 py-1.5"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={editQualNote}
                        onChange={(e) => setEditQualNote(e.target.value)}
                        placeholder="Qualification rationale, operational fit, recommended plan..."
                        className="w-full rounded-lg border border-divider/30 bg-surface p-2"
                      />
                    </div>
                  )}

                  {/* Activity / Note Composer */}
                  <div className="space-y-2.5 text-xs">
                    <label className="block font-semibold text-ink-secondary">
                      {canRoutineCrm ? "Record Internal Activity / Note Directly" : "Queue Note Proposal"}
                    </label>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select
                        value={activityKind}
                        onChange={(e) => setActivityKind(e.target.value as "note" | "demo_outcome")}
                        className="rounded-lg border border-divider/30 bg-canvas px-2.5 py-2"
                      >
                        <option value="note">Internal Note</option>
                        <option value="demo_outcome">Demo Outcome</option>
                      </select>
                      <input
                        value={evidenceRef}
                        onChange={(e) => setEvidenceRef(e.target.value)}
                        placeholder="Evidence / Research URL ref"
                        className="sm:col-span-2 rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={noteSummary}
                        onChange={(e) => setNoteSummary(e.target.value)}
                        placeholder="Summarize research finding, objection, or strategy..."
                        className="flex-1 min-w-[200px] rounded-lg border border-divider/30 bg-canvas px-3 py-2"
                      />
                      {canRoutineCrm && (
                        <button
                          type="button"
                          disabled={submitting || !noteSummary.trim()}
                          onClick={() => void handleSaveActivityDirect()}
                          className="rounded-lg bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          Save Activity
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={submitting || !noteSummary.trim()}
                        onClick={() => void handleProposeNoteToQueue()}
                        className="rounded-lg border border-divider/40 bg-canvas px-3 py-2 font-medium hover:bg-white/5 disabled:opacity-50"
                      >
                        Send to Review Queue
                      </button>
                    </div>
                  </div>

                  {/* Direct Follow-Up Manager */}
                  <div className="border-t border-divider/20 pt-3 space-y-2.5 text-xs">
                    <span className="block font-semibold text-ink-secondary">
                      Internal Follow-Ups ({leadFollowUps.length})
                    </span>
                    {canRoutineCrm && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={followUpSummary}
                          onChange={(e) => setFollowUpSummary(e.target.value)}
                          placeholder="Follow-up action summary..."
                          className="flex-1 min-w-[160px] rounded-lg border border-divider/30 bg-canvas px-2.5 py-1.5"
                        />
                        <input
                          value={followUpDue}
                          onChange={(e) => setFollowUpDue(e.target.value)}
                          aria-label="Follow-up Due ISO UTC"
                          className="w-44 rounded-lg border border-divider/30 bg-canvas px-2.5 py-1.5 font-mono"
                        />
                        <select
                          value={followUpPriority}
                          onChange={(e) => setFollowUpPriority(e.target.value as typeof followUpPriority)}
                          className="rounded-lg border border-divider/30 bg-canvas px-2 py-1.5"
                        >
                          <option value="low">low</option>
                          <option value="medium">medium</option>
                          <option value="high">high</option>
                          <option value="urgent">urgent</option>
                        </select>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleCreateFollowUpDirect()}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                        >
                          Create Follow-Up
                        </button>
                      </div>
                    )}
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {leadFollowUps.map((fu) => (
                        <div key={fu.task_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-divider/15 bg-canvas/70 px-3 py-2">
                          <div>
                            <span className="font-medium">{fu.summary}</span>
                            <span className="ml-2 text-[11px] text-ink-secondary">
                              {fu.status} · {fu.priority} {fu.due_at ? `· due ${fu.due_at.slice(0, 10)}` : ""}
                            </span>
                          </div>
                          {canRoutineCrm && fu.status !== "completed" && (
                            <div className="flex gap-1.5">
                              {fu.status === "todo" && (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => void handleUpdateFollowUpStatus(fu.task_id, "in_progress")}
                                  className="rounded border border-divider/40 px-2 py-0.5 text-[11px] hover:bg-white/5"
                                >
                                  Start
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleUpdateFollowUpStatus(fu.task_id, "completed")}
                                className="rounded bg-emerald-600/80 px-2 py-0.5 text-[11px] text-white hover:bg-emerald-500"
                              >
                                Complete
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Timeline */}
                  <div className="border-t border-divider/20 pt-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary mb-2">
                      Lead Timeline ({timeline.length})
                    </h3>
                    <div className="space-y-2 max-h-44 overflow-y-auto">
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
                <p className="text-xs text-ink-secondary">Select a lead or create a new lead to manage CRM records.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SALES REPORTS */}
      {tab === "reports" && (
        <div className="rounded-2xl border border-divider/20 bg-surface/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Authoritative Sales Pipeline Summary</h2>
            <select
              aria-label="Report Window"
              value={reportDays}
              onChange={(e) => setReportDays(e.target.value)}
              className="rounded-lg border border-divider/30 bg-canvas px-3 py-1.5 text-xs"
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days (Max)</option>
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-divider/20 bg-canvas/70 p-3">
              <span className="text-ink-secondary">Total Workspace Leads</span>
              <p className="mt-1 text-xl font-bold">{String(reportSummary?.leads_total ?? leads.length)}</p>
            </div>
            <div className="rounded-xl border border-divider/20 bg-canvas/70 p-3">
              <span className="text-ink-secondary">Open Follow-Ups</span>
              <p className="mt-1 text-xl font-bold">{String(reportSummary?.follow_ups_open ?? 0)}</p>
            </div>
            <div className="rounded-xl border border-divider/20 bg-canvas/70 p-3">
              <span className="text-ink-secondary">Suppressed Leads</span>
              <p className="mt-1 text-xl font-bold">{String(reportSummary?.suppressed_leads ?? 0)}</p>
            </div>
            <div className="rounded-xl border border-divider/20 bg-canvas/70 p-3">
              <span className="text-ink-secondary">Founding 100 State</span>
              <p className="mt-1 text-xl font-bold text-amber-300">{String((reportSummary?.founding100 as Record<string, unknown> | undefined)?.state || campaign?.state || "draft")}</p>
            </div>
          </div>
          <pre className="rounded-xl border border-divider/20 bg-canvas p-3 text-xs overflow-x-auto">
            {JSON.stringify(reportSummary || {}, null, 2)}
          </pre>
        </div>
      )}

      {/* TAB 3: REVIEW QUEUE & MANUAL JSON FALLBACK */}
      {tab === "review" && (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2 rounded-2xl border border-divider/20 bg-surface/80 p-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Fallback Snapshot: sales-snapshot.v1.json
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
                rows={5}
                value={snapshotJson}
                placeholder="Export snapshot to inspect or hand off sales-snapshot.v1.json..."
                className="w-full rounded-lg border border-divider/30 bg-canvas p-2.5 font-mono text-[11px]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Queue Exception Batch: sales-proposals.v1.json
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
                rows={5}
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
                          {pendingIds.length > 0 ? "Awaiting founder review" : "Completed"}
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

      {/* TAB 4: FOUNDING 100 CONSOLE */}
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
              {" · "}Preview ceiling: <strong>{maxBpsAllowed} bps</strong> · Add-ons &amp; stacking prohibited.
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block mb-1 text-ink-secondary">Plan Tier</label>
                <select
                  value={offerTier}
                  onChange={(e) => setOfferTier(e.target.value as typeof offerTier)}
                  className="w-full rounded-lg border border-divider/30 bg-canvas px-2.5 py-2"
                >
                  <option value="single_platform">Single Platform (Max 10% mo / 5% yr)</option>
                  <option value="starter">Starter (Max 10% mo / 5% yr)</option>
                  <option value="growth">Growth (Max 15% mo / 7.5% yr)</option>
                  <option value="pro">Pro (Max 20% mo / 10% yr)</option>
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

            {offerInterval === "monthly" && (
              <div className="text-xs">
                <label className="block mb-1 text-ink-secondary">
                  Requested Monthly Discount (bps, server-enforced per-tier ceiling up to {maxBpsAllowed} bps)
                </label>
                <input
                  type="number"
                  min={0}
                  max={maxBpsAllowed}
                  value={monthlyDiscountBps}
                  onChange={(e) => setMonthlyDiscountBps(e.target.value)}
                  className="w-full rounded-lg border border-divider/30 bg-canvas px-2.5 py-2 font-mono"
                />
              </div>
            )}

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

      {/* TAB 5: GOVERNANCE & EMERGENCY KILL SWITCH */}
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
                  caps?.policy?.emergency_kill_switch ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"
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
            <h2 className="text-base font-semibold">Sales-Agent Capability Profiles ({profiles.length})</h2>
            <div className="space-y-2 text-xs">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={provisionUserId}
                  onChange={(e) => setProvisionUserId(e.target.value)}
                  placeholder="Auth User UUID..."
                  className="flex-1 rounded-lg border border-divider/30 bg-canvas px-3 py-2 font-mono"
                />
                <select
                  value={provisionRole}
                  onChange={(e) => setProvisionRole(e.target.value)}
                  className="rounded-lg border border-divider/30 bg-canvas px-2.5 py-2"
                >
                  <option value="sales_reader">sales_reader</option>
                  <option value="sales_proposer">sales_proposer</option>
                  <option value="sales_editor">sales_editor</option>
                  <option value="founder_approver">founder_approver</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={provisionRoutineCrm}
                    onChange={(e) => setProvisionRoutineCrm(e.target.checked)}
                  />
                  Autonomous Routine CRM
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={provisionUnlimited}
                    onChange={(e) => setProvisionUnlimited(e.target.checked)}
                  />
                  Unlimited Daily Actions
                </label>
                {!provisionUnlimited && (
                  <input
                    type="number"
                    min={1}
                    value={provisionDailyLimit}
                    onChange={(e) => setProvisionDailyLimit(e.target.value)}
                    className="w-24 rounded-lg border border-divider/30 bg-canvas px-2 py-1"
                  />
                )}
                <input
                  type="number"
                  min={0}
                  max={2000}
                  value={provisionMaxBps}
                  onChange={(e) => setProvisionMaxBps(e.target.value)}
                  className="w-24 rounded-lg border border-divider/30 bg-canvas px-2 py-1"
                  placeholder="Max bps"
                />
                <button
                  type="button"
                  disabled={submitting || !provisionUserId.trim()}
                  onClick={() =>
                    void handleGovernanceAction({
                      action: "upsert_agent_profile",
                      user_id: provisionUserId.trim(),
                      profile_role: provisionRole,
                      allow_routine_crm: provisionRoutineCrm,
                      max_discount_bps: Number(provisionMaxBps) || 2000,
                      daily_action_mode: provisionUnlimited ? "unlimited" : "limited",
                      daily_action_limit: provisionUnlimited ? null : Number(provisionDailyLimit) || 100,
                    })
                  }
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                >
                  Save Profile
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {profiles.map((prof, idx) => {
                const quotaLabel =
                  prof.dailyActionMode === "unlimited" || prof.dailyActionLimit === null
                    ? "unlimited"
                    : `${String(prof.dailyActionLimit)}/day`;
                return (
                  <div key={String(prof.userId || idx)} className="rounded-lg border border-divider/20 bg-canvas/70 p-2.5 text-xs">
                    <div className="flex justify-between font-mono">
                      <span>{String(prof.userId)}</span>
                      <span className="text-emerald-300">{String(prof.profileRole)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-ink-secondary">
                      quota={quotaLabel} · max_bps={String(prof.maxDiscountBps)} · routine_crm={String(prof.allowRoutineCrm)} · propose={String(prof.allowProposals)} · apply={String(prof.allowApplyChanges)} · outbound={String(prof.allowOutboundMessaging)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: AUDIT LEDGER */}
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
