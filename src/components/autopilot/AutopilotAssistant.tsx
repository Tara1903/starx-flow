"use client";

import React, { useState, useRef, useEffect } from "react";
import { Sparkles, X, Send, ShieldCheck, AlertTriangle, CheckCircle2, Loader2, ExternalLink } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface AssistantCard {
  kind: "plan" | "execution_result" | "approval_required" | "capabilities" | "security_notice" | "citations";
  title: string;
  summary: string;
  status?: string;
}

interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  cards?: AssistantCard[];
  streamingMode?: string;
  provider?: string;
  model?: string;
}

const SUGGESTIONS_WORKSPACE = [
  "Check my setup readiness",
  "Find stale leads untouched for 7 days",
  "List open knowledge gaps",
  "Summarize my 30-day Impact Center",
];

const SUGGESTIONS_PLATFORM = [
  "Give me a 30-day platform overview",
  "Generate founder briefing (Facts/Estimates/Missing)",
  "Check AI provider, prompt registry & PQC health",
  "Run commercial reconciliation check",
];

export const ASSISTANT_TOGGLE_EVENT = "starx:toggle-assistant";

export interface AssistantActiveContext {
  route: string;
  module?: string;
  selectedEntityType?: string;
  selectedEntityId?: string;
}

export function AutopilotAssistant({
  scope,
  currentRoute,
  activeContext,
  defaultOpen = false,
}: {
  scope: "workspace" | "platform";
  currentRoute: string;
  activeContext?: AssistantActiveContext;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) setOpen(false);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onToggle = () => setOpen((prev) => !prev);
    const onWorkspaceChanged = () => {
      setConversationId(undefined);
      setMessages([]);
      setError(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(ASSISTANT_TOGGLE_EVENT, onToggle);
    window.addEventListener("starx:workspace-changed", onWorkspaceChanged);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(ASSISTANT_TOGGLE_EVENT, onToggle);
      window.removeEventListener("starx:workspace-changed", onWorkspaceChanged);
    };
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setError(null);
    setInput("");
    const userMsg: AssistantMessage = { id: `u-${Date.now()}`, role: "user", content: text };
    const assistantId = `a-${Date.now() + 1}`;
    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: "assistant", content: "" }]);
    setSending(true);

    try {
      if (scope === "platform") {
        const res = await fetch("/api/command/autopilot", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "chat", message: text, conversationId, currentRoute }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error?.message || json?.error || `Request failed (${res.status})`);
        }
        const d = json.data;
        if (d?.conversationId) setConversationId(d.conversationId);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: d.reply || "", cards: d.cards || [], streamingMode: d.streamingMode, provider: d.provider, model: d.model }
              : m
          )
        );
      } else {
        const res = await fetch("/api/autopilot/chat", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify({
            message: text,
            conversationId,
            currentRoute,
            activeContext: activeContext ?? { route: currentRoute },
            stream: true,
          }),
        });
        if (!res.ok || !res.body) {
          const json = await res.json().catch(() => null);
          throw new Error(json?.error || `Request failed (${res.status})`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let assembled = "";
        let currentEvent = "message";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (line.startsWith("event:")) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              const payload = line.slice(5).trim();
              if (!payload) continue;
              try {
                const parsed = JSON.parse(payload);
                if (currentEvent === "delta" && parsed.delta) {
                  assembled += parsed.delta;
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === assistantId
                        ? { ...m, content: assembled, provider: parsed.provider, model: parsed.model, streamingMode: parsed.streamingMode }
                        : m
                    )
                  );
                } else if (currentEvent === "complete" && parsed?.data) {
                  const d = parsed.data;
                  if (d.conversationId) setConversationId(d.conversationId);
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === assistantId
                        ? { ...m, content: d.reply || assembled, cards: d.cards || [], streamingMode: d.streamingMode, provider: d.provider, model: d.model }
                        : m
                    )
                  );
                } else if (currentEvent === "error") {
                  throw new Error(parsed?.error || "Stream failed.");
                }
              } catch {
                // Ignore partial frame
              }
            }
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not reach Autopilot.";
      setError(msg);
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.trim().length > 0));
    } finally {
      setSending(false);
    }
  };

  const suggestions = scope === "platform" ? SUGGESTIONS_PLATFORM : SUGGESTIONS_WORKSPACE;
  const fullHref = scope === "platform" ? "/command/autopilot" : "/dashboard/autopilot";

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={scope === "platform" ? "Open Command Autopilot" : "Open StarX Autopilot"}
          className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-5 right-4 md:right-5 z-40 inline-flex items-center gap-2 rounded-full bg-action hover:bg-action-hover text-on-action px-4 py-2.5 text-xs font-medium shadow-lg border border-selected/30 transition-transform active:scale-[0.98] cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span>{scope === "platform" ? "Command Autopilot" : "Autopilot"}</span>
        </button>
      )}

      {open && (
        <aside
          aria-label="StarX Autopilot Assistant"
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[420px] max-h-[74vh] md:max-h-[78vh] h-[560px] md:h-[600px] flex flex-col rounded-2xl bg-surface border border-divider-strong shadow-2xl overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-divider bg-canvas-alt flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-selected-surface border border-selected/25 flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-selected" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink truncate">StarX Autopilot</p>
                <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted uppercase tracking-wider truncate">
                  {scope === "platform" ? "Platform Scope · Command" : "Workspace Scope"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Link
                href={fullHref}
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium text-ink-secondary hover:text-ink hover:bg-raised"
              >
                <span>Open</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Autopilot panel"
                className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-raised cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {messages.length === 0 && (
              <div className="space-y-3 py-2">
                <div className="rounded-xl bg-raised border border-divider p-3 text-xs text-ink-secondary leading-relaxed">
                  <div className="flex items-center gap-1.5 text-ink font-medium mb-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-selected" />
                    <span>Policy-gated execution runtime</span>
                  </div>
                  Every tool call runs through the Unified Tool Gateway with RBAC, hierarchical autonomy limits, and verified outcomes.
                </div>
                <div className="space-y-1.5">
                  <p className="text-[10px] font-[family-name:var(--font-sx-mono)] uppercase tracking-wider text-ink-muted px-0.5">
                    Suggested checks
                  </p>
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void sendMessage(s)}
                      className="w-full text-left rounded-lg bg-canvas-alt hover:bg-raised border border-divider px-3 py-2 text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={cn("flex flex-col gap-1.5", m.role === "user" ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "max-w-[92%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap",
                    m.role === "user"
                      ? "bg-action text-on-action"
                      : "bg-raised border border-divider text-ink"
                  )}
                >
                  {m.content || (sending && m.role === "assistant" ? "Running verified gateway checks…" : "")}
                </div>

                {m.cards && m.cards.length > 0 && (
                  <div className="w-full max-w-[95%] space-y-1.5">
                    {m.cards.map((c, idx) => (
                      <div
                        key={`${m.id}-card-${idx}`}
                        className={cn(
                          "rounded-lg border px-2.5 py-2 text-[11px]",
                          c.kind === "approval_required"
                            ? "bg-state-warning/10 border-state-warning/30 text-state-warning-ink"
                            : c.kind === "security_notice"
                            ? "bg-state-error/10 border-state-error/30 text-state-error-ink"
                            : "bg-canvas-alt border-divider text-ink-secondary"
                        )}
                      >
                        <div className="flex items-center gap-1.5 font-medium text-ink">
                          {c.kind === "approval_required" ? (
                            <AlertTriangle className="w-3 h-3 shrink-0 text-state-warning-ink" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3 shrink-0 text-selected" />
                          )}
                          <span className="truncate">{c.title}</span>
                          {c.status && (
                            <span className="ml-auto text-[9px] font-[family-name:var(--font-sx-mono)] uppercase px-1.5 py-0.5 rounded bg-surface border border-divider shrink-0">
                              {c.status}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug">{c.summary}</p>
                      </div>
                    ))}
                  </div>
                )}

                {m.role === "assistant" && m.streamingMode && (
                  <span className="text-[9px] font-[family-name:var(--font-sx-mono)] text-ink-muted px-1">
                    {m.provider ? `${m.provider}${m.model ? ` · ${m.model}` : ""} · ` : ""}
                    {m.streamingMode}
                  </span>
                )}
              </div>
            ))}

            {error && (
              <div className="rounded-lg bg-state-error/10 border border-state-error/30 px-3 py-2 text-[11px] text-state-error-ink">
                {error}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="p-3 border-t border-divider bg-canvas-alt flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={scope === "platform" ? "Ask Command Autopilot…" : "Ask Workspace Autopilot…"}
              disabled={sending}
              className="flex-1 min-w-0 rounded-lg bg-surface border border-control-border px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-selected focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center rounded-lg bg-action hover:bg-action-hover disabled:opacity-50 text-on-action w-9 h-8 shrink-0 cursor-pointer"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
