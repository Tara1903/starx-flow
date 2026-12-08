"use client";
import React, { useState, useRef, useEffect, useCallback } from "react";
import { AlertCircle, Brain, CheckCircle2, MessageSquare, RotateCcw, Send, Sparkles, Wrench } from "lucide-react";
import { useAuthStore, type Workflow } from "../../store/authStore";
import { useCrmStore } from "../../store/crmStore";
import { crmFetch } from "../../lib/crm/crmApi";
import type { AgentRole, AIIntelligenceTrace } from "../../lib/ai/types";
import type {
  EffectiveIndustryIntelligence,
  KnowledgeCompletenessReport,
  PendingIndustryReviewProposal,
} from "../../lib/industries/types";
import {
  CONSOLE_PANEL_FLUSH,
  CONSOLE_SUBCARD,
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_GHOST,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

interface PlaygroundMessage {
  sender: "user" | "ai";
  text: string;
  provider?: string;
  model?: string;
  sources?: string[];
  requiresHumanHandoff?: boolean;
  trace?: AIIntelligenceTrace | null;
}

interface SandboxApiResponse {
  success: boolean;
  configured: boolean;
  simulationMode?: boolean;
  providerMode?: "live_model" | "rule_fallback";
  reply: string;
  model: string;
  provider: string;
  requiresHumanHandoff: boolean;
  handoffReason?: string;
  sources?: string[];
  trace?: AIIntelligenceTrace | null;
}

interface IndustryIntelligencePayload {
  success: boolean;
  intelligence?: EffectiveIndustryIntelligence;
  completeness?: KnowledgeCompletenessReport;
  pendingReview?: PendingIndustryReviewProposal | null;
  profile?: {
    servicesCount?: number;
    faqsCount?: number;
    isConfigured?: boolean;
  };
}

const ROLE_OPTIONS: Array<{ value: AgentRole; label: string }> = [
  { value: "receptionist", label: "Receptionist" },
  { value: "sales", label: "Sales" },
  { value: "support", label: "Support" },
  { value: "appointment", label: "Booking" },
  { value: "order", label: "Orders" },
];

export function AIChatTester() {
  const workflows = useAuthStore((s) => s.workflows);
  const selectedId = useAuthStore((s) => s.selectedWorkflowId);
  const selected: Workflow | undefined = workflows.find((w) => w.id === selectedId) || workflows[0];

  const leads = useCrmStore((s) => s.leads);
  const fetchLeads = useCrmStore((s) => s.fetchLeads);

  const [selectedLeadId, setSelectedLeadId] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<AgentRole>("receptionist");
  const [languageOverride, setLanguageOverride] = useState<string>("");
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<PlaygroundMessage[]>([]);
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [industryInfo, setIndustryInfo] = useState<IndustryIntelligencePayload | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadIndustryState = useCallback(() => {
    crmFetch<IndustryIntelligencePayload>("/api/industries/intelligence", { cache: "no-store" })
      .then((res) => {
        if (res.ok && res.data?.success) {
          setIndustryInfo(res.data);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadIndustryState();
  }, [loadIndustryState]);

  useEffect(() => {
    if (leads.length === 0) {
      fetchLeads().catch(() => {});
    }
  }, [leads.length, fetchLeads]);

  const handleResolveReview = async (action: "apply_defaults" | "dismiss") => {
    setReviewBusy(true);
    await crmFetch("/api/industries/intelligence/review", {
      method: "POST",
      body: JSON.stringify({ action }),
    });
    setReviewBusy(false);
    loadIndustryState();
  };

  const handleSendChat = async (overrideText?: string) => {
    const trimmed = (overrideText ?? chatInput).trim();
    if (!trimmed || isAiTyping) return;

    const historySnapshot = chatMessages.slice(-16).map((m) => ({
      role: (m.sender === "user" ? "user" : "ai") as "user" | "ai",
      text: m.text,
    }));

    if (!overrideText) setChatInput("");
    setErrorBanner(null);
    setChatMessages((prev) => [...prev, { sender: "user", text: trimmed }]);
    setIsAiTyping(true);

    const res = await crmFetch<SandboxApiResponse>("/api/ai/sandbox", {
      method: "POST",
      body: JSON.stringify({
        message: trimmed,
        role: selectedRole,
        agentName: selected?.name,
        channel: selected ? (selected.channel === "Reviews" ? "Sandbox" : selected.channel) : "Sandbox",
        tone: selected?.aiTone || "Professional",
        ...(languageOverride ? { languageOverride } : {}),
        customPrompt: selected?.customPrompt,
        leadId: selectedLeadId || null,
        history: historySnapshot,
        enableTools: true,
      }),
    });

    if (!res.ok || !res.data?.reply) {
      setErrorBanner(res.error || "Unable to reach AI intelligence pipeline.");
      setIsAiTyping(false);
      return;
    }

    const aiReply: PlaygroundMessage = {
      sender: "ai",
      text: res.data.reply,
      provider: res.data.provider,
      model: res.data.model,
      sources: res.data.sources || [],
      requiresHumanHandoff: res.data.requiresHumanHandoff,
      trace: res.data.trace || null,
    };

    setChatMessages((prev) => [...prev, aiReply]);
    setIsAiTyping(false);
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isAiTyping]);

  const intel = industryInfo?.intelligence;
  const completeness = industryInfo?.completeness;
  const pendingReview = industryInfo?.pendingReview;
  const suggestedQuestions = intel?.suggestedSandboxQuestions || [
    "What services do you offer?",
    "What are your operating hours?",
    "How do I book an appointment?",
  ];

  return (
    <div className={cn(CONSOLE_PANEL_FLUSH, "flex flex-col h-[620px]")}>
      <div className="px-4 py-3 border-b border-divider bg-canvas-alt flex flex-wrap items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-action-hover" />
          <span className="text-xs font-medium text-ink">
            {selected ? `${selected.name} live simulator` : "AI intelligence simulator"}
          </span>
          <span className={CONSOLE_BADGE_LIVE}>Simulation Only · No Live Writes</span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value as AgentRole)}
            aria-label="Specialist role"
            className={cn(CONSOLE_INPUT, "px-2 py-1 text-[11px] cursor-pointer")}
          >
            {ROLE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Role: {opt.label}
              </option>
            ))}
          </select>

          <select
            value={languageOverride}
            onChange={(e) => setLanguageOverride(e.target.value)}
            aria-label="Test response language"
            className={cn(CONSOLE_INPUT, "px-2 py-1 text-[11px] cursor-pointer")}
          >
            <option value="">Lang: Workspace Policy</option>
            <option value="en">Lang: English (en)</option>
            <option value="es">Lang: Spanish (es)</option>
            <option value="de">Lang: German (de)</option>
            <option value="fr">Lang: French (fr)</option>
            <option value="hi">Lang: Hindi (hi)</option>
            <option value="ar">Lang: Arabic (ar)</option>
          </select>

          <select
            value={selectedLeadId}
            onChange={(e) => setSelectedLeadId(e.target.value)}
            aria-label="CRM customer context"
            className={cn(CONSOLE_INPUT, "px-2 py-1 text-[11px] max-w-[180px] cursor-pointer")}
          >
            <option value="">Visitor (no CRM lead)</option>
            {leads.slice(0, 40).map((lead) => (
              <option key={lead.id} value={lead.id}>
                CRM: {lead.name || lead.email || lead.phone || lead.id.slice(0, 8)}
              </option>
            ))}
          </select>

          {chatMessages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setChatMessages([]);
                setErrorBanner(null);
              }}
              aria-label="Reset conversation"
              className={CONSOLE_BTN_GHOST}
              title="Reset conversation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Industry Intelligence & Knowledge Status Strip */}
      {intel && (
        <div className="px-4 py-2.5 border-b border-divider bg-surface/80 text-[11px] space-y-1.5 select-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={CONSOLE_BADGE_LIVE}>
                <CheckCircle2 className="w-3 h-3" />
                {intel.industryLabel}
              </span>
              <span className={CONSOLE_BADGE_MUTED}>{intel.categoryLabel}</span>
              <span className={CONSOLE_BADGE_MUTED}>
                Template: {intel.templateId}@{intel.templateVersion}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-ink-muted">
              <span>KB docs: {completeness?.status.knowledgeDocsCount ?? 0}</span>
              <span>·</span>
              <span>Services: {industryInfo?.profile?.servicesCount ?? 0}</span>
              {completeness && (
                <>
                  <span>·</span>
                  <span>
                    Readiness: {completeness.completedChecks}/{completeness.totalChecks}
                  </span>
                </>
              )}
            </div>
          </div>

          {completeness && completeness.missingRecommendations.length > 0 && (
            <p className="text-[11px] text-amber-300/90">
              Missing business info (AI will avoid guessing):{" "}
              {completeness.missingRecommendations.slice(0, 2).join(" · ")}
            </p>
          )}

          {pendingReview && (
            <div className="mt-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 flex flex-wrap items-center justify-between gap-2 text-amber-200">
              <span className="text-[11px]">
                Industry changed to <strong>{pendingReview.nextIndustryLabel}</strong>. Custom instructions were preserved.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={reviewBusy}
                  onClick={() => handleResolveReview("apply_defaults")}
                  className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-medium cursor-pointer"
                >
                  Apply recommended handoff
                </button>
                <button
                  type="button"
                  disabled={reviewBusy}
                  onClick={() => handleResolveReview("dismiss")}
                  className="px-2 py-0.5 rounded bg-surface border border-divider text-ink-muted text-[10px] cursor-pointer"
                >
                  Keep custom
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 console-scroll" aria-live="polite">
        {chatMessages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 select-none space-y-3">
            <MessageSquare className="w-7 h-7 text-ink-muted" />
            <div>
              <p className="text-sm font-medium text-ink">
                Test {intel ? `${intel.industryLabel} AI` : "multi-turn AI intelligence"}
              </p>
              <p className="text-xs text-ink-muted mt-1 max-w-md leading-relaxed">
                Industry intelligence, workspace profile, CRM 360 dossier, and Hybrid RAG retrieval load automatically — no manual system prompt required.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg pt-1">
              {suggestedQuestions.slice(0, 5).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void handleSendChat(q)}
                  className="px-2.5 py-1.5 rounded-lg border border-divider bg-raised/70 hover:border-action-hover/50 text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer text-left"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {chatMessages.map((msg, i) => (
          <div
            key={i}
            className={cn(
              "flex flex-col max-w-[88%]",
              msg.sender === "user" ? "ml-auto items-end" : "mr-auto items-start"
            )}
          >
            <span className="text-[11px] text-ink-muted mb-1 px-1 select-none">
              {msg.sender === "user" ? "Customer" : "Assistant"}
            </span>
            <div
              className={cn(
                "rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border space-y-2",
                msg.sender === "user"
                  ? "bg-raised border-divider text-ink"
                  : "bg-selected/10 border-selected/25 text-ink"
              )}
            >
              <p className="whitespace-pre-wrap">{msg.text}</p>

              {msg.sender === "ai" && msg.trace && (
                <div className="pt-2 border-t border-divider flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className={CONSOLE_BADGE_MUTED}>
                    {msg.provider} · {msg.trace.latencyMs}ms
                  </span>
                  <span className={CONSOLE_BADGE_MUTED}>
                    KB chunks: {msg.trace.ragChunksCount}
                  </span>
                  <span className={CONSOLE_BADGE_MUTED}>
                    Memories: {msg.trace.memoriesCount}
                  </span>
                  {msg.trace.resolvedTone && (
                    <span className={CONSOLE_BADGE_MUTED}>
                      Tone: {msg.trace.resolvedTone}
                    </span>
                  )}
                  {msg.trace.targetResponseLanguage && (
                    <span className={CONSOLE_BADGE_MUTED}>
                      Lang: {msg.trace.targetResponseLanguage.toUpperCase()}
                    </span>
                  )}
                  {msg.trace.crmLinked && (
                    <span className={CONSOLE_BADGE_LIVE}>CRM 360 linked</span>
                  )}
                  {msg.trace.toolNamesUsed.length > 0 && (
                    <span className={CONSOLE_BADGE_LIVE}>
                      <Wrench className="w-3 h-3" />
                      {msg.trace.toolNamesUsed.join(", ")}
                    </span>
                  )}
                  {msg.requiresHumanHandoff && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                      Human handoff
                    </span>
                  )}
                </div>
              )}

              {msg.sender === "ai" && msg.sources && msg.sources.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {msg.sources.slice(0, 4).map((src, sIdx) => (
                    <span
                      key={sIdx}
                      className="inline-flex items-center gap-1 rounded bg-surface border border-divider px-1.5 py-0.5 text-[11px] text-ink-secondary"
                    >
                      <Sparkles className="w-2.5 h-2.5 text-selected" />
                      {src}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {errorBanner && (
          <div role="alert" className={cn(CONSOLE_SUBCARD, "p-3 border-state-error/30 bg-state-error/10 flex items-center justify-between gap-2 text-xs text-state-error-ink")}>
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setChatMessages([]);
                setErrorBanner(null);
              }}
              className="text-[11px] font-medium text-ink underline hover:opacity-80 cursor-pointer shrink-0"
            >
              Reset session
            </button>
          </div>
        )}

        {isAiTyping && (
          <div className="flex flex-col items-start max-w-[85%] select-none">
            <span className="text-[11px] text-ink-muted mb-1 px-1">Assembling context & generating reply...</span>
            <div className="bg-surface border border-divider rounded-xl px-4 py-3 flex gap-1.5 items-center">
              <span className="w-1.5 h-1.5 bg-action-hover rounded-full animate-[typing-dot_1.4s_infinite_0s]" />
              <span className="w-1.5 h-1.5 bg-action-hover rounded-full animate-[typing-dot_1.4s_infinite_0.2s]" />
              <span className="w-1.5 h-1.5 bg-action-hover rounded-full animate-[typing-dot_1.4s_infinite_0.4s]" />
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <div className="p-3.5 border-t border-divider bg-surface space-y-2">
        <div className="flex gap-2">
          <input
            aria-label="Test customer message"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSendChat();
            }}
            placeholder="Type a customer message to test real AI context..."
            className={cn(CONSOLE_INPUT, "flex-1 px-3.5 py-2 text-xs")}
          />
          <button
            type="button"
            onClick={() => void handleSendChat()}
            disabled={!chatInput.trim() || isAiTyping}
            className={cn(CONSOLE_BTN_PRIMARY, "px-4")}
          >
            <Send className="w-3.5 h-3.5" />
            <span className="sr-only">Send</span>
          </button>
        </div>
        <p className="text-[11px] text-ink-muted">
          Isolated simulation mode: tests live KB, memory, and tool previews without creating real appointments, orders, or outbound messages.
        </p>
      </div>
    </div>
  );
}
