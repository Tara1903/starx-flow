"use client";

import React, { useState, useEffect } from "react";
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
} from "lucide-react";
import { useKnowledgeStore } from "../../store/knowledgeStore";
import { crmFetch } from "../../lib/crm/crmApi";
import type {
  EffectiveIndustryIntelligence,
  KnowledgeCompletenessReport,
} from "../../lib/industries/types";
import { formatEuropeanDate } from "../../lib/locale";
import {
  CONSOLE_PANEL,
  CONSOLE_SUBCARD,
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_HEADING,
  CONSOLE_SECTION_TITLE,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

export function KnowledgeSection() {
  const { documents, isLoading, fetchDocuments, ingestDocument, deleteDocument } = useKnowledgeStore();
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState<"text" | "faq" | "url">("faq");
  const [sourceUrl, setSourceUrl] = useState("");
  const [content, setContent] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [testQuery, setTestQuery] = useState("");
  const [testResults, setTestResults] = useState<
    Array<{ content: string; score: number; documentTitle?: string; sourceUrl?: string | null }>
  >([]);
  const [retrievalError, setRetrievalError] = useState<string | null>(null);
  const [hasSearchedRetrieval, setHasSearchedRetrieval] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const [industryIntel, setIndustryIntel] = useState<EffectiveIndustryIntelligence | null>(null);
  const [completeness, setCompleteness] = useState<KnowledgeCompletenessReport | null>(null);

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

  useEffect(() => {
    fetchDocuments();
    loadIndustryGuidance();
  }, [fetchDocuments]);

  const filteredDocs = documents.filter(
    (d) =>
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.content?.toLowerCase().includes(search.toLowerCase())
  );

  const totalChunks = documents.reduce((acc, d) => acc + (d.chunks_count || 1), 0);

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    const res = await ingestDocument({
      title,
      documentType: docType,
      content: content.trim(),
      sourceUrl: docType === "url" ? sourceUrl.trim() : undefined,
    });

    setIsSubmitting(false);
    if (res.success) {
      setIsModalOpen(false);
      setTitle("");
      setContent("");
      setSourceUrl("");
      loadIndustryGuidance();
    }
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

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className={CONSOLE_BTN_PRIMARY}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Document / FAQ</span>
        </button>
      </div>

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
                  setContent("");
                  setIsModalOpen(true);
                }}
                className={cn(
                  CONSOLE_SUBCARD,
                  "p-3 text-left hover:border-action-hover/40 transition-colors cursor-pointer space-y-1"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">{rec.label}</span>
                  <Plus className="w-3.5 h-3.5 text-action-hover shrink-0" />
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
                      <span>{doc.chunks_count || 1} chunks</span>
                      <span>·</span>
                      <span>Indexed {formatEuropeanDate(doc.created_at)}</span>
                    </div>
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
                  <span>Save document</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
