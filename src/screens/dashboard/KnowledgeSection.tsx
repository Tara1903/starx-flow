"use client";

import React, { useState, useEffect, useRef } from "react";
import { ContextualQuotaBanner } from "../../components/commercial/ContextualQuotaBanner";
import {
  BookOpen,
  Plus,
  Search,
  Trash2,
  FileText,
  RefreshCw,
  X,
  Layers,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Globe,
  HelpCircle,
  Check,
} from "lucide-react";
import { useKnowledgeStore } from "../../store/knowledgeStore";
import { crmFetch } from "../../lib/crm/crmApi";
import type {
  EffectiveIndustryIntelligence,
  KnowledgeCompletenessReport,
} from "../../lib/industries/types";
import type { WebsiteExtractionPreview } from "../../lib/rag/websiteExtractor";
import type { KnowledgeGapRecord } from "../../lib/ai/knowledgeGapService";
import { formatEuropeanDate } from "../../lib/locale";
import {
  CONSOLE_PANEL,
  CONSOLE_SUBCARD,
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_BTN_GHOST,
  CONSOLE_HEADING,
  CONSOLE_SECTION_TITLE,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_WARN,
  CONSOLE_BADGE_MUTED,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

export function KnowledgeSection() {
  const { documents, isLoading, error, canManagePublication, fetchDocuments, ingestDocument, deleteDocument, publishDocument } = useKnowledgeStore();
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState<"text" | "faq" | "url">("faq");
  const [sourceUrl, setSourceUrl] = useState("");
  const [content, setContent] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveAsDraft, setSaveAsDraft] = useState(false);
  const [staffOnly, setStaffOnly] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [previousByDraft, setPreviousByDraft] = useState<Record<string, string>>({});
  const [publicationError, setPublicationError] = useState<string | null>(null);
  const [openConflicts, setOpenConflicts] = useState<
    Array<{
      id: string;
      factKey: string;
      summary: string;
      severity: string;
      status: string;
      docAId?: string | null;
      docBId?: string | null;
    }>
  >([]);
  const [resolvingConflictId, setResolvingConflictId] = useState<string | null>(null);
  const pendingUpload = useRef<{ fields: string; id: string } | null>(null);
  const websiteRequests = useRef<Record<string, { fields: string; id: string }>>({});

  const [testQuery, setTestQuery] = useState("");
  const [testResults, setTestResults] = useState<
    Array<{ content: string; score: number; documentTitle?: string; sourceUrl?: string | null }>
  >([]);
  const [retrievalError, setRetrievalError] = useState<string | null>(null);
  const [hasSearchedRetrieval, setHasSearchedRetrieval] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const [industryIntel, setIndustryIntel] = useState<EffectiveIndustryIntelligence | null>(null);
  const [completeness, setCompleteness] = useState<KnowledgeCompletenessReport | null>(null);

  // Website extraction review state (Upgrade 06)
  const [extractModalOpen, setExtractModalOpen] = useState(false);
  const [extractUrl, setExtractUrl] = useState("");
  const [extractBusy, setExtractBusy] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractPreview, setExtractPreview] = useState<WebsiteExtractionPreview | null>(null);
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([]);
  const [editedDrafts, setEditedDrafts] = useState<Record<string, { title: string; content: string }>>({});
  const [applyProfileHints, setApplyProfileHints] = useState(true);
  const [commitBusy, setCommitBusy] = useState(false);
  const [extractSuccessMsg, setExtractSuccessMsg] = useState<string | null>(null);

  // Detected knowledge gaps state (Upgrade 07)
  const [gaps, setGaps] = useState<KnowledgeGapRecord[]>([]);
  const [gapsFilter, setGapsFilter] = useState<"open" | "resolved" | "all">("open");
  const [gapsLoading, setGapsLoading] = useState(false);
  const [resolvingGap, setResolvingGap] = useState<KnowledgeGapRecord | null>(null);
  const [gapKbTitle, setGapKbTitle] = useState("");
  const [gapKbContent, setGapKbContent] = useState("");
  const [gapActionBusy, setGapActionBusy] = useState(false);
  const [gapError, setGapError] = useState<string | null>(null);

  const loadGaps = (status: "open" | "resolved" | "all" = gapsFilter) => {
    setGapsLoading(true);
    crmFetch<{ success: boolean; gaps?: KnowledgeGapRecord[] }>(
      `/api/knowledge/gaps?status=${encodeURIComponent(status)}`,
      { cache: "no-store" }
    )
      .then((res) => {
        if (res.ok && res.data?.success && Array.isArray(res.data.gaps)) {
          setGaps(res.data.gaps);
        }
      })
      .catch(() => {})
      .finally(() => setGapsLoading(false));
  };

  const loadIndustryGuidance = () => {
    crmFetch<{
      success: boolean;
      intelligence?: EffectiveIndustryIntelligence;
      completeness?: KnowledgeCompletenessReport;
    }>("/api/industries/intelligence", { cache: "no-store" })
      .then((res) => {
        if (res.ok && res.data?.success) {
          setIndustryIntel(res.data.intelligence || null);
          setCompleteness(res.data.completeness || null);
        }
      })
      .catch(() => {});
  };

  const loadConflicts = () => {
    crmFetch<{
      success: boolean;
      conflicts?: Array<{
        id: string;
        factKey: string;
        summary: string;
        severity: string;
        status: string;
        docAId?: string | null;
        docBId?: string | null;
      }>;
    }>("/api/sxie/conflicts?status=open", { cache: "no-store" })
      .then((res) => {
        if (res.ok && res.data?.success && Array.isArray(res.data.conflicts)) {
          setOpenConflicts(res.data.conflicts);
        }
      })
      .catch(() => {});
  };

  const handleResolveConflict = async (
    conflictId: string,
    action: "resolved" | "dismissed",
    authoritativeDocId?: string | null
  ) => {
    if (resolvingConflictId) return;
    setResolvingConflictId(conflictId);
    const res = await crmFetch<{ success: boolean }>(`/api/sxie/conflicts/${conflictId}`, {
      method: "POST",
      body: JSON.stringify({
        action,
        ...(authoritativeDocId ? { authoritativeDocId } : {}),
      }),
    });
    setResolvingConflictId(null);
    if (res.ok) {
      loadConflicts();
    }
  };

  useEffect(() => {
    fetchDocuments();
    loadIndustryGuidance();
    loadGaps("open");
    loadConflicts();
    const onWorkspaceChanged = () => {
      setSearch("");
      void fetchDocuments();
      loadIndustryGuidance();
      loadGaps("open");
      loadConflicts();
    };
    window.addEventListener("starx:workspace-changed", onWorkspaceChanged);
    return () => window.removeEventListener("starx:workspace-changed", onWorkspaceChanged);
  }, [fetchDocuments]);

  useEffect(() => {
    const docId = new URLSearchParams(window.location.search).get("docId");
    if (docId) {
      const match = documents.find((d) => d.id === docId);
      if (match?.title) setSearch(match.title);
    }
  }, [documents]);

  const handlePreviewWebsiteExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extractUrl.trim() || extractBusy) return;
    setExtractBusy(true);
    setExtractError(null);
    setExtractSuccessMsg(null);
    const res = await crmFetch<{ success: boolean; preview?: WebsiteExtractionPreview }>(
      "/api/knowledge/extract-website",
      {
        method: "POST",
        body: JSON.stringify({ action: "preview", url: extractUrl.trim(), maxPages: 5 }),
      }
    );
    setExtractBusy(false);
    if (!res.ok || !res.data?.preview) {
      setExtractError(res.error || "Could not extract website content. Please verify the public URL.");
      return;
    }
    const p = res.data.preview;
    setExtractPreview(p);
    setSelectedDraftIds(p.drafts.filter((d) => d.selectedByDefault).map((d) => d.id));
    const initialEdits: Record<string, { title: string; content: string }> = {};
    for (const d of p.drafts) {
      initialEdits[d.id] = { title: d.title, content: d.content };
    }
    setEditedDrafts(initialEdits);
  };

  const handleCommitWebsiteDrafts = async () => {
    if (!extractPreview || commitBusy) return;
    const chosen = extractPreview.drafts.filter((d) => selectedDraftIds.includes(d.id));
    if (chosen.length === 0) {
      setExtractError("Select at least one extracted section to import.");
      return;
    }
    setCommitBusy(true);
    setExtractError(null);
    const res = await crmFetch<{ success: boolean; ingestedCount?: number }>(
      "/api/knowledge/extract-website",
      {
        method: "POST",
        body: JSON.stringify({
          action: "commit",
          rootUrl: extractPreview.rootUrl,
          drafts: chosen.map((d) => {
            const draft = {
              title: (editedDrafts[d.id]?.title || d.title).trim(),
              documentType: d.documentType,
              sourceUrl: d.sourceUrl,
              content: (editedDrafts[d.id]?.content || d.content).trim(),
              category: d.category,
            };
            const fields = JSON.stringify([extractPreview.rootUrl, draft]);
            if (websiteRequests.current[d.id]?.fields !== fields) {
              websiteRequests.current[d.id] = { fields, id: crypto.randomUUID() };
            }
            return { ...draft, requestId: websiteRequests.current[d.id].id };
          }),
          applyProfileUpdates: applyProfileHints,
          profileUpdates: applyProfileHints
            ? {
                description: extractPreview.profileHints.description,
                contactEmail: extractPreview.profileHints.contactEmail,
                contactPhone: extractPreview.profileHints.contactPhone,
                faqs: extractPreview.profileHints.faqs,
              }
            : undefined,
        }),
      }
    );
    setCommitBusy(false);
    if (!res.ok) {
      setExtractError(res.error || "Failed to import extracted website drafts.");
      return;
    }
    setExtractSuccessMsg(
      `Imported ${res.data?.ingestedCount || chosen.length} reviewed knowledge source(s) from ${extractPreview.rootUrl}.`
    );
    setExtractPreview(null);
    setExtractModalOpen(false);
    setExtractUrl("");
    await fetchDocuments();
    loadIndustryGuidance();
  };

  const handleResolveGap = async (
    gap: KnowledgeGapRecord,
    action: "resolve_with_kb" | "resolve_manual" | "dismiss" | "reopen"
  ) => {
    if (gapActionBusy) return;
    setGapActionBusy(true);
    setGapError(null);
    const res = await crmFetch<{ success: boolean }>("/api/knowledge/gaps", {
      method: "PATCH",
      body: JSON.stringify({
        gapId: gap.id,
        action,
        ...(action === "resolve_with_kb"
          ? {
              kbTitle: gapKbTitle.trim() || gap.topicLabel,
              kbDocumentType: "faq",
              kbContent: gapKbContent.trim(),
            }
          : {}),
      }),
    });
    setGapActionBusy(false);
    if (!res.ok) {
      setGapError(res.error || "Could not update knowledge gap.");
      return;
    }
    setResolvingGap(null);
    setGapKbTitle("");
    setGapKbContent("");
    loadGaps(gapsFilter);
    await fetchDocuments();
    loadIndustryGuidance();
  };

  const filteredDocs = documents.filter(
    (d) =>
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.content?.toLowerCase().includes(search.toLowerCase())
  );

  const totalChunks = documents.reduce((acc, d) => acc + (d.chunks_count || 1), 0);
  const replaceableDocuments = documents.filter((source) =>
    source.source_status === "active" && !source.superseded_by && source.status === "indexed"
  );

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    const input = {
      title,
      documentType: docType,
      content: content.trim(),
      sourceUrl: docType === "url" ? sourceUrl.trim() : undefined,
      publication: canManagePublication && saveAsDraft ? "draft" : "publish",
      audience: canManagePublication && staffOnly ? "staff" : "customer",
    } as const;
    const fields = JSON.stringify(input);
    if (pendingUpload.current?.fields !== fields) {
      pendingUpload.current = { fields, id: crypto.randomUUID() };
    }
    const res = await ingestDocument({ ...input, requestId: pendingUpload.current.id });

    setIsSubmitting(false);
    if (res.success) {
      setIsModalOpen(false);
      setTitle("");
      setContent("");
      setSourceUrl("");
      setSaveAsDraft(false);
      setStaffOnly(false);
      pendingUpload.current = null;
      loadIndustryGuidance();
    }
  };

  const handlePublish = async (id: string) => {
    if (publishingId) return;
    setPublishingId(id);
    setPublicationError(null);
    const result = await publishDocument(id, previousByDraft[id] || undefined);
    setPublishingId(null);
    if (result.success) loadIndustryGuidance();
    else setPublicationError(result.error ?? "Could not publish the draft.");
  };

  const handleRunTestSearch = async () => {
    const trimmed = testQuery.trim();
    if (trimmed.length < 2) {
      setRetrievalError("Enter at least 2 characters to test retrieval.");
      setHasSearchedRetrieval(true);
      setTestResults([]);
      return;
    }

    setIsSearching(true);
    setRetrievalError(null);
    setHasSearchedRetrieval(true);

    const res = await useKnowledgeStore.getState().retrieveContext(trimmed, 5);
    if (res.error) {
      setRetrievalError(res.error);
      setTestResults([]);
    } else {
      setTestResults(
        (res.matches || []).map((m) => ({
          content: m.content,
          score: Number(m.score.toFixed(2)),
          documentTitle: m.documentTitle,
          sourceUrl: m.sourceUrl,
        }))
      );
    }
    setIsSearching(false);
  };

  return (
    <div className="space-y-6 select-none tabular-nums">
      <ContextualQuotaBanner resource="kb_storage_mb" label="Knowledge Base Storage" unit="MB" />
      {openConflicts.length > 0 && (
        <div className={cn(CONSOLE_PANEL, "p-4 space-y-3 border-state-warning-ink/25")}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-state-warning-ink" />
              <h2 className={CONSOLE_SECTION_TITLE}>
                Knowledge Conflicts Detected ({openConflicts.length})
              </h2>
            </div>
            <span className={CONSOLE_BADGE_WARN}>Customer answers held until resolved</span>
          </div>
          <div className="space-y-2">
            {openConflicts.slice(0, 5).map((conflict) => (
              <div
                key={conflict.id}
                className={cn(CONSOLE_SUBCARD, "p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3")}
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-ink-primary">{conflict.factKey}</p>
                  <p className="text-xs text-ink-muted">{conflict.summary}</p>
                </div>
                {canManagePublication && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {conflict.docAId && (
                      <button
                        type="button"
                        disabled={resolvingConflictId === conflict.id}
                        onClick={() => handleResolveConflict(conflict.id, "resolved", conflict.docAId)}
                        className={CONSOLE_BTN_SECONDARY}
                      >
                        Keep First Source
                      </button>
                    )}
                    {conflict.docBId && (
                      <button
                        type="button"
                        disabled={resolvingConflictId === conflict.id}
                        onClick={() => handleResolveConflict(conflict.id, "resolved", conflict.docBId)}
                        className={CONSOLE_BTN_SECONDARY}
                      >
                        Keep Newer Source
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={resolvingConflictId === conflict.id}
                      onClick={() => handleResolveConflict(conflict.id, "dismissed")}
                      className={CONSOLE_BTN_GHOST}
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className={CONSOLE_HEADING}>Knowledge base</h1>
            <span className={CONSOLE_BADGE_MUTED}>Tenant-isolated vectors</span>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Business policies, service menus, pricing, and FAQs used by AI replies
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setExtractError(null);
              setExtractModalOpen(true);
            }}
            className={CONSOLE_BTN_SECONDARY}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Extract Website</span>
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className={CONSOLE_BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Document / FAQ</span>
          </button>
        </div>
      </div>

      {extractSuccessMsg && (
        <div
          role="status"
          className="rounded-xl border border-selected/30 bg-selected/10 px-4 py-3 text-xs text-selected flex items-center justify-between gap-3"
        >
          <span>{extractSuccessMsg}</span>
          <button
            type="button"
            onClick={() => setExtractSuccessMsg(null)}
            className="text-current opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={CONSOLE_PANEL}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Documents</span>
            <FileText className="w-4 h-4 text-ink-muted" strokeWidth={1.65} />
          </div>
          <div className="text-[28px] font-semibold text-ink tracking-[-0.02em] mt-2 leading-none">
            {documents.length}
          </div>
          <p className="text-xs text-ink-muted mt-2">Active reference sources</p>
        </div>

        <div className={CONSOLE_PANEL}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Indexed chunks</span>
            <Layers className="w-4 h-4 text-ink-muted" strokeWidth={1.65} />
          </div>
          <div className="text-[28px] font-semibold text-ink tracking-[-0.02em] mt-2 leading-none">
            {totalChunks}
          </div>
          <p className="text-xs text-ink-muted mt-2">Sliding-window chunks</p>
        </div>

        <div className={CONSOLE_PANEL}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Vector storage</span>
            <BookOpen className="w-4 h-4 text-ink-muted" strokeWidth={1.65} />
          </div>
          <div className="text-[28px] font-semibold text-selected tracking-[-0.02em] mt-2 leading-none">
            pgvector
          </div>
          <p className="text-xs text-ink-muted mt-2">Cosine retrieval enabled</p>
        </div>
      </div>

      {/* Industry-Aware Knowledge Completeness & Suggested Fields */}
      {completeness && industryIntel && (
        <div className={cn(CONSOLE_PANEL, "space-y-4")}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-action-hover" />
                <h2 className={CONSOLE_SECTION_TITLE}>
                  Recommended knowledge for {completeness.industryLabel}
                </h2>
                <span className={CONSOLE_BADGE_MUTED}>{completeness.categoryLabel}</span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5">
                Suggested fields adapt to your industry. Add real facts below — the Sandbox remains available anytime.
              </p>
            </div>
            <span className={CONSOLE_BADGE_LIVE}>
              {completeness.completedChecks}/{completeness.totalChecks} foundation checks
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px]">
            {[
              { ok: completeness.status.generalIndustryKnowledgeAvailable, label: "Industry template" },
              { ok: completeness.status.businessInfoProvided, label: "Business details" },
              { ok: completeness.status.servicesConfigured, label: "Services / menu" },
              { ok: completeness.status.pricingAvailable, label: "Pricing info" },
              { ok: completeness.status.businessHoursConfigured, label: "Opening hours" },
              { ok: completeness.status.policiesAvailable, label: "Policies" },
            ].map((item) => (
              <div
                key={item.label}
                className={cn(
                  CONSOLE_SUBCARD,
                  "px-2.5 py-2 flex items-center gap-1.5",
                  item.ok ? "border-selected/30 text-ink" : "text-ink-muted"
                )}
              >
                {item.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-selected shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                )}
                <span className="truncate">{item.label}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {completeness.recommendedCategories.map((rec) => (
              <button
                key={rec.key}
                type="button"
                onClick={() => {
                  setTitle(rec.label);
                  setDocType(rec.documentType);
                  setContent(rec.examplePrompt || "");
                  setIsModalOpen(true);
                }}
                className={cn(
                  CONSOLE_SUBCARD,
                  "p-3 text-left hover:border-action-hover/40 transition-colors cursor-pointer space-y-1.5"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink truncate">{rec.label}</span>
                  {rec.covered ? (
                    <span className={CONSOLE_BADGE_LIVE}>Covered</span>
                  ) : (
                    <Plus className="w-3.5 h-3.5 text-action-hover shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-ink-muted leading-snug">{rec.description}</p>
              </button>
            ))}
          </div>

          <p className="text-[11px] text-ink-muted leading-relaxed">
            {completeness.accuracyNotice}
          </p>
        </div>
      )}

      {/* Detected AI Knowledge Gaps (Upgrade 07) */}
      <div className={cn(CONSOLE_PANEL, "space-y-3")}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
          <div>
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-amber-300" />
              <h2 className={CONSOLE_SECTION_TITLE}>Detected knowledge gaps</h2>
              {gaps.filter((g) => g.status === "open").length > 0 && (
                <span className={CONSOLE_BADGE_WARN}>
                  {gaps.filter((g) => g.status === "open").length} open
                </span>
              )}
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Recurring customer questions where the AI lacked sufficient verified business facts
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(["open", "resolved", "all"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setGapsFilter(tab);
                  loadGaps(tab);
                }}
                className={cn(
                  "px-2.5 py-1 rounded-md text-[11px] font-medium capitalize border cursor-pointer transition-colors",
                  gapsFilter === tab
                    ? "bg-selected/15 border-selected/35 text-ink"
                    : "bg-surface border-divider text-ink-muted hover:text-ink"
                )}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {gapsLoading ? (
          <p className="text-xs text-ink-muted py-2">Checking detected conversation gaps...</p>
        ) : gaps.length === 0 ? (
          <p className="text-xs text-ink-muted py-2">
            No {gapsFilter === "all" ? "" : `${gapsFilter} `}knowledge gaps flagged yet. As customers ask questions the knowledge base does not cover, grouped topics will appear here.
          </p>
        ) : (
          <div className="space-y-2.5">
            {gaps.map((gap) => (
              <div key={gap.id} className={cn(CONSOLE_SUBCARD, "p-3.5 space-y-2")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink">{gap.topicLabel}</span>
                      <span className={CONSOLE_BADGE_INFO}>{gap.occurrenceCount}x asked</span>
                      <span className={CONSOLE_BADGE_MUTED}>{gap.category}</span>
                      <span className={CONSOLE_BADGE_MUTED}>{gap.channel}</span>
                      {gap.status === "resolved" && <span className={CONSOLE_BADGE_LIVE}>Resolved</span>}
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Latest question: &ldquo;{gap.latestQuestion}&rdquo;
                    </p>
                    {gap.sampleQuestions.length > 1 && (
                      <p className="text-[11px] text-ink-muted">
                        Also asked: {gap.sampleQuestions.slice(1, 3).map((q) => `"${q}"`).join(" · ")}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {gap.status === "open" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setResolvingGap(gap);
                            setGapKbTitle(gap.topicLabel);
                            setGapKbContent(
                              `Q: ${gap.latestQuestion}\nA: `
                            );
                            setGapError(null);
                          }}
                          className={cn(CONSOLE_BTN_PRIMARY, "px-2.5 py-1 text-[11px]")}
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add answer to KB</span>
                        </button>
                        <button
                          type="button"
                          disabled={gapActionBusy}
                          onClick={() => void handleResolveGap(gap, "dismiss")}
                          className={cn(CONSOLE_BTN_GHOST, "px-2 py-1 text-[11px]")}
                        >
                          Dismiss
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={gapActionBusy}
                        onClick={() => void handleResolveGap(gap, "reopen")}
                        className={cn(CONSOLE_BTN_SECONDARY, "px-2.5 py-1 text-[11px]")}
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search documents"
                className={cn(CONSOLE_INPUT, "w-full pl-9 pr-4 py-2 text-xs sm:text-sm")}
              />
            </div>
            <button
              type="button"
              onClick={() => fetchDocuments()}
              aria-label="Refresh documents"
              className={CONSOLE_BTN_SECONDARY}
            >
              <RefreshCw className={cn("w-3.5 h-3.5", isLoading && "animate-spin")} />
            </button>
          </div>

          <div className="space-y-3">
            {(publicationError || (!isModalOpen && error)) && (
              <p role="alert" className="text-xs text-state-error-ink">{publicationError || error}</p>
            )}
            {filteredDocs.length === 0 ? (
              <div className={cn(CONSOLE_PANEL, "p-10 text-center text-xs text-ink-muted")}>
                No documents indexed yet. Add FAQs or policies to train assistant replies.
              </div>
            ) : (
              filteredDocs.map((doc) => (
                <div
                  key={doc.id}
                  className={cn(
                    CONSOLE_PANEL,
                    "p-4 flex items-start justify-between gap-4"
                  )}
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn(CONSOLE_BADGE_LIVE, "capitalize")}>
                        {doc.document_type}
                      </span>
                      <h2 className="text-xs font-medium text-ink truncate">{doc.title}</h2>
                      {doc.source_status && (
                        <span className={CONSOLE_BADGE_MUTED}>
                          {doc.source_status === "active" ? "Published" : doc.source_status === "draft" ? "Draft" : doc.source_status === "stale" ? "Stale" : "Archived"}
                        </span>
                      )}
                      {doc.publication_audience === "staff" && <span className={CONSOLE_BADGE_MUTED}>Staff only</span>}
                      {doc.source_url && (
                        <a
                          href={doc.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-ink-muted hover:text-ink"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-ink-secondary line-clamp-2 leading-relaxed">
                      {doc.content}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-ink-muted pt-1">
                      <span>{doc.chunks_count} chunks</span>
                      <span>·</span>
                      <span>{doc.source_status === "draft" ? "Saved" : "Updated"} {formatEuropeanDate(doc.updated_at || doc.created_at)}</span>
                      {doc.version && doc.source_status !== "draft" && <span>Version {doc.version}</span>}
                    </div>
                    {canManagePublication && doc.source_status === "draft" && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <label className="sr-only" htmlFor={"source-to-replace-" + doc.id}>Source to replace</label>
                        <select
                          id={"source-to-replace-" + doc.id}
                          value={previousByDraft[doc.id] || ""}
                          onChange={(event) => setPreviousByDraft({ ...previousByDraft, [doc.id]: event.target.value })}
                          className={cn(CONSOLE_INPUT, "min-w-0 max-w-full px-2 py-1 text-xs")}
                        >
                          <option value="">Publish as a new source</option>
                          {replaceableDocuments.map((source) => (
                            <option key={source.id} value={source.id}>Replace {source.title} (v{source.version ?? 1})</option>
                          ))}
                        </select>
                        <button type="button" disabled={!!publishingId} onClick={() => void handlePublish(doc.id)} className={CONSOLE_BTN_SECONDARY}>
                          {publishingId === doc.id ? "Publishing..." : "Publish draft"}
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => deleteDocument(doc.id)}
                    className="text-ink-muted hover:text-state-error-ink p-1.5 rounded hover:bg-state-error/10 transition-colors cursor-pointer"
                    title="Remove document"
                    aria-label="Remove document"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className={cn(CONSOLE_PANEL, "space-y-4 h-fit")}>
          <h2 className={CONSOLE_SECTION_TITLE}>Retrieval check</h2>
          <p className="text-xs text-ink-muted leading-relaxed">
            Test how customer questions match your indexed knowledge chunks
          </p>

          <div className="space-y-2.5">
            <input
              type="text"
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleRunTestSearch()}
              placeholder="What is your cancellation policy"
              className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
            />
            <button
              type="button"
              onClick={handleRunTestSearch}
              disabled={isSearching}
              className={cn(CONSOLE_BTN_SECONDARY, "w-full")}
            >
              {isSearching ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              <span>Run retrieval check</span>
            </button>
          </div>

          {retrievalError && (
            <div className="rounded-lg bg-state-error/10 border border-state-error/25 p-3 text-xs text-state-error-ink">
              {retrievalError}
            </div>
          )}

          {hasSearchedRetrieval && !retrievalError && !isSearching && testResults.length === 0 && (
            <div className="rounded-lg bg-surface border border-divider p-3 text-xs text-ink-muted">
              No matching knowledge chunks found above the similarity threshold.
            </div>
          )}

          {testResults.length > 0 && (
            <div className="space-y-2.5 pt-3 border-t border-divider">
              <p className="text-xs font-medium text-ink-secondary">
                Matches ({testResults.length})
              </p>
              {testResults.map((res, i) => (
                <div key={i} className={cn(CONSOLE_SUBCARD, "p-3 text-xs space-y-1.5")}>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono text-ink-secondary truncate">
                      #{i + 1} {res.documentTitle ? `· ${res.documentTitle}` : ""}
                    </span>
                    <span className="font-medium text-selected shrink-0">
                      {(res.score * 100).toFixed(0)}% hybrid score
                    </span>
                  </div>
                  <p className="text-ink-secondary leading-relaxed">{res.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {extractModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="rounded-2xl bg-canvas-alt border border-divider/12 w-full max-w-2xl p-6 space-y-4 shadow-[0_24px_64px_rgba(0,0,0,0.75)] max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-divider pb-3">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-action-hover" />
                <h3 className="text-sm font-semibold text-ink">Extract knowledge from your website</h3>
              </div>
              <button
                type="button"
                onClick={() => setExtractModalOpen(false)}
                aria-label="Close website extractor"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePreviewWebsiteExtract} className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={extractUrl}
                onChange={(e) => setExtractUrl(e.target.value)}
                placeholder="https://yourbusiness.com"
                required
                className={cn(CONSOLE_INPUT, "flex-1 px-3.5 py-2 text-xs")}
              />
              <button
                type="submit"
                disabled={extractBusy}
                className={CONSOLE_BTN_PRIMARY}
              >
                {extractBusy ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>{extractBusy ? "Scanning..." : "Scan pages"}</span>
              </button>
            </form>

            {extractError && (
              <div role="alert" className="rounded-lg border border-state-error/30 bg-state-error/10 p-3 text-xs text-state-error-ink">
                {extractError}
              </div>
            )}

            {extractPreview && (
              <div className="flex-1 overflow-y-auto console-scroll space-y-3 pr-1">
                {extractPreview.warnings.map((w, idx) => (
                  <div key={idx} className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                    {w}
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <span>
                    Scanned {extractPreview.pagesScanned.length} page(s) · Review &amp; edit drafts before saving
                  </span>
                  <span>{selectedDraftIds.length} selected</span>
                </div>

                {extractPreview.drafts.map((draft) => {
                  const checked = selectedDraftIds.includes(draft.id);
                  const current = editedDrafts[draft.id] || { title: draft.title, content: draft.content };
                  return (
                    <div key={draft.id} className={cn(CONSOLE_SUBCARD, "p-3 space-y-2")}>
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedDraftIds((prev) =>
                                prev.includes(draft.id) ? prev.filter((id) => id !== draft.id) : [...prev, draft.id]
                              )
                            }
                            className="accent-action-hover shrink-0"
                          />
                          <span className={CONSOLE_BADGE_MUTED}>{draft.category}</span>
                          <span className="truncate">{current.title}</span>
                        </label>
                        <span className="text-[10px] text-ink-muted shrink-0">{current.content.length} chars</span>
                      </div>
                      {checked && (
                        <div className="space-y-2 pt-1">
                          <input
                            type="text"
                            value={current.title}
                            onChange={(e) =>
                              setEditedDrafts((prev) => ({
                                ...prev,
                                [draft.id]: { ...current, title: e.target.value },
                              }))
                            }
                            className={cn(CONSOLE_INPUT, "w-full px-2.5 py-1.5 text-xs")}
                          />
                          <textarea
                            rows={4}
                            value={current.content}
                            onChange={(e) =>
                              setEditedDrafts((prev) => ({
                                ...prev,
                                [draft.id]: { ...current, content: e.target.value },
                              }))
                            }
                            className={cn(CONSOLE_INPUT, "w-full p-2.5 text-[11px] console-scroll")}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}

                <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={applyProfileHints}
                    onChange={(e) => setApplyProfileHints(e.target.checked)}
                    className="accent-action-hover"
                  />
                  <span>Also fill empty Business Profile description/contact &amp; extracted FAQs</span>
                </label>
              </div>
            )}

            {extractPreview && (
              <div className="border-t border-divider pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setExtractModalOpen(false)}
                  className={CONSOLE_BTN_SECONDARY}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={commitBusy || selectedDraftIds.length === 0}
                  onClick={() => void handleCommitWebsiteDrafts()}
                  className={CONSOLE_BTN_PRIMARY}
                >
                  {commitBusy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Import {selectedDraftIds.length} reviewed source(s)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {resolvingGap && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="rounded-2xl bg-canvas-alt border border-divider/12 w-full max-w-lg p-6 space-y-4 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
            <div className="flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">Resolve knowledge gap into FAQ</h3>
              <button
                type="button"
                onClick={() => setResolvingGap(null)}
                aria-label="Close gap resolution modal"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-ink-muted">
              Customer question ({resolvingGap.occurrenceCount}x): &ldquo;{resolvingGap.latestQuestion}&rdquo;
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-ink-secondary font-medium mb-1">Knowledge entry title</label>
                <input
                  type="text"
                  value={gapKbTitle}
                  onChange={(e) => setGapKbTitle(e.target.value)}
                  className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
                />
              </div>
              <div>
                <label className="block text-ink-secondary font-medium mb-1">Verified answer / policy</label>
                <textarea
                  rows={5}
                  value={gapKbContent}
                  onChange={(e) => setGapKbContent(e.target.value)}
                  placeholder="Write the verified answer customers should receive next time..."
                  className={cn(CONSOLE_INPUT, "w-full p-3 text-xs console-scroll")}
                />
              </div>
              {gapError && <p className="text-xs text-state-error-ink">{gapError}</p>}
            </div>
            <div className="border-t border-divider pt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setResolvingGap(null)} className={CONSOLE_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                disabled={gapActionBusy || gapKbContent.trim().length < 10}
                onClick={() => void handleResolveGap(resolvingGap, "resolve_with_kb")}
                className={CONSOLE_BTN_PRIMARY}
              >
                {gapActionBusy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Publish &amp; mark resolved</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="rounded-2xl bg-canvas-alt border border-divider/12 w-full max-w-lg p-6 space-y-4 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
            <div className="flex items-center justify-between border-b border-divider pb-3">
              <h3 className="text-sm font-semibold text-ink">Add knowledge document</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleIngest} className="space-y-4 text-xs">
              <div>
                <label className="block text-ink-secondary font-medium mb-1.5">Source type</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "faq", label: "FAQ" },
                    { id: "text", label: "Policy text" },
                    { id: "url", label: "Website URL" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDocType(opt.id as any)}
                      className={cn(
                        "py-2 rounded-lg border font-medium text-center transition-colors cursor-pointer",
                        docType === opt.id
                          ? "bg-raised border-action-hover/35 text-ink"
                          : "bg-surface border-divider text-ink-muted hover:text-ink"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-ink-secondary font-medium mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="E.g. Services, Pricing & Cancellation Terms"
                  required
                  className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs")}
                />
              </div>

              {docType === "url" ? (
                <div>
                  <label className="block text-ink-secondary font-medium mb-1">URL</label>
                  <input
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://example.com/pricing"
                    required
                    className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs")}
                  />
                  <p className="text-[11px] text-ink-muted mt-1">
                    Page content is parsed and chunked for semantic search
                  </p>
                </div>
              ) : (
                <div>
                  <label className="block text-ink-secondary font-medium mb-1">Content</label>
                  <textarea
                    rows={6}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Enter policies, service descriptions, or FAQ answers"
                    required
                    className={cn(CONSOLE_INPUT, "w-full p-3 text-xs console-scroll")}
                  />
                </div>
              )}

              {canManagePublication && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs text-ink-secondary">
                    <input type="checkbox" checked={saveAsDraft} onChange={(event) => setSaveAsDraft(event.target.checked)} />
                    Save as draft for review
                  </label>
                  <label className="flex items-center gap-2 text-xs text-ink-secondary">
                    <input type="checkbox" checked={staffOnly} onChange={(event) => setStaffOnly(event.target.checked)} />
                    Staff only
                  </label>
                </div>
              )}
              {error && <p role="alert" className="text-xs text-state-error-ink">{error}</p>}
              <div className="border-t border-divider pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className={CONSOLE_BTN_SECONDARY}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className={CONSOLE_BTN_PRIMARY}>
                  {isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{canManagePublication && saveAsDraft ? "Save draft" : "Save document"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
