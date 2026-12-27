import React, { useState, useRef, useEffect } from "react";
import {
  MessageCircle,
  MessageSquare,
  Phone,
  Instagram,
  Globe,
  Mail,
  Send,
  User,
  Bot,
  ShieldAlert,
  Lock,
  AlertTriangle,
  ArrowLeft,
  Sparkles,
  CalendarPlus,
  Loader2,
  CheckCircle2,
  Check,
  CheckCheck,
  Clock,
  FileText,
  MapPin,
  CornerUpLeft,
  X,
  LayoutTemplate,
} from "lucide-react";
import { GlassSheet } from "../ui/GlassSheet";
import {
  useDashboardStore,
  type ConversationThread as ConversationThreadType,
  type Message,
} from "../../store/dashboardStore";
import { useAuthStore } from "../../store/authStore";
import { crmFetch } from "../../lib/crm/crmApi";
import {
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BADGE_DANGER,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";
import { CustomerProfile } from "./CustomerProfile";

const CHANNEL_ICON: Record<string, React.ReactNode> = {
  WhatsApp: <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.65} />,
  SMS: <Phone className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Instagram: <Instagram className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Messenger: <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Email: <Mail className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Web: <Globe className="w-3.5 h-3.5" strokeWidth={1.65} />,
};

interface WindowStatusState {
  isOpen: boolean;
  lastInboundAt: string | null;
  expiresAt: string | null;
  remainingMinutes: number;
  requiresTemplate?: boolean;
  humanAgentEligible?: boolean;
  humanAgentExpiresAt?: string | null;
  humanAgentRemainingHours?: number;
  requiresHumanAgent?: boolean;
  windowClosed?: boolean;
}

interface TemplateOption {
  id: string;
  name: string;
  language: string;
  bodyText?: string;
}

function resolveAttachmentUrl(rawUrl: string, conversationId: string): string {
  if (rawUrl.startsWith("meta-media://")) {
    const mediaId = rawUrl.replace("meta-media://", "").trim();
    return `/api/whatsapp/media/${encodeURIComponent(mediaId)}?conversationId=${encodeURIComponent(conversationId)}`;
  }
  return rawUrl;
}

function renderStatusIndicator(msg: Message, channel?: string) {
  if (msg.sender === "user" || msg.is_internal) return null;
  const st = msg.status || "sent";

  if (st === "sending") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-ink-muted" title="Sending">
        <Clock className="w-3 h-3" />
      </span>
    );
  }
  if (st === "failed") {
    return (
      <span
        className="inline-flex items-center gap-1 text-[10px] text-red-400"
        title={msg.error_message || "Delivery failed"}
      >
        <AlertTriangle className="w-3 h-3" />
        <span>Failed</span>
      </span>
    );
  }
  if (st === "bounced") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-red-400" title={msg.error_message || "Email bounced"}>
        <AlertTriangle className="w-3 h-3" />
        <span>Bounced</span>
      </span>
    );
  }
  if (st === "delayed") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-amber-300" title="The email provider has delayed delivery">
        <Clock className="w-3 h-3" />
        <span>Delayed</span>
      </span>
    );
  }
  if (st === "read") {
    return (
      <span className="inline-flex items-center gap-0.5 text-action-hover" title="Read by recipient">
        <CheckCheck className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (st === "delivered") {
    return (
      <span className="inline-flex items-center gap-0.5 text-ink-secondary" title="Delivered to recipient">
        <CheckCheck className="w-3.5 h-3.5" />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-ink-muted" title={channel === "Email" ? "Sent to email provider" : `Sent to ${channel || "WhatsApp"}`}>
      <Check className="w-3.5 h-3.5" />
      {channel === "Email" && <span>Sent</span>}
    </span>
  );
}

export function ConversationThread() {
  const selectedId = useDashboardStore((s) => s.selectedConversationId);
  const selectConversation = useDashboardStore((s) => s.selectConversation);
  const conversations = useDashboardStore((s) => s.conversations);
  const sendMessageToThread = useDashboardStore((s) => s.sendMessageToThread);
  const toggleThreadStatus = useDashboardStore((s) => s.toggleThreadStatus);
  const toggleThreadControlMode = useDashboardStore((s) => s.toggleThreadControlMode);
  const setConversationPriority = useDashboardStore((s) => s.setConversationPriority);
  const isInternalMode = useDashboardStore((s) => s.isInternalMode);
  const setIsInternalMode = useDashboardStore((s) => s.setIsInternalMode);
  const collisionWarning = useDashboardStore((s) => s.collisionWarning);
  const setCollisionWarning = useDashboardStore((s) => s.setCollisionWarning);
  const addActivityEntry = useDashboardStore((s) => s.addActivityEntry);

  const currentUser = useAuthStore((s) => s.user);
  const activeThread = conversations.find((c) => c.id === selectedId);
  const [input, setInput] = useState("");
  const [isHumanControl, setIsHumanControl] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isDrafting, setIsDrafting] = useState(false);
  const [draftSources, setDraftSources] = useState<string[]>([]);
  const [replyVariants, setReplyVariants] = useState<Array<{ id: string; label: string; text: string }>>([]);
  const [deliveryFeedback, setDeliveryFeedback] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [showCustomerSheet, setShowCustomerSheet] = useState(false);
  const [windowStatus, setWindowStatus] = useState<WindowStatusState | null>(null);
  const [showTemplateBar, setShowTemplateBar] = useState(false);
  const [templates, setTemplates] = useState<TemplateOption[]>([
    { id: "hello_world", name: "hello_world", language: "en_US", bodyText: "Default Meta WhatsApp test template" },
  ]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("hello_world");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages.length]);

  useEffect(() => {
    setIsHumanControl(activeThread?.control_mode === "human");
    setIsInternalMode(false);
    setDraftSources([]);
    setReplyVariants([]);
    setDeliveryFeedback(null);
    setReplyingTo(null);
    setShowTemplateBar(false);
  }, [selectedId, activeThread?.control_mode, setIsInternalMode]);

  useEffect(() => {
    if (!selectedId || !activeThread || !["WhatsApp", "Messenger", "Instagram"].includes(activeThread.channel)) {
      setWindowStatus(null);
      return;
    }

    let cancelled = false;
    const includeTplQuery = activeThread.channel === "WhatsApp" ? "&includeTemplates=true" : "";
    crmFetch<{
      windowStatus?: WindowStatusState;
      templates?: TemplateOption[];
    }>(`/api/conversations/${selectedId}/messages?limit=50${includeTplQuery}`).then((res) => {
      if (cancelled || !res.ok || !res.data) return;
      if (res.data.windowStatus) setWindowStatus(res.data.windowStatus);
      if (Array.isArray(res.data.templates) && res.data.templates.length > 0) {
        setTemplates(res.data.templates);
        setSelectedTemplate(res.data.templates[0].name);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [selectedId, activeThread?.channel, activeThread?.messages.length]);

  useEffect(() => {
    if (!selectedId || !currentUser) return;

    const pingPresence = async () => {
      // Skip background-tab presence writes to eliminate idle server/DB overhead
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const res = await fetch(`/api/conversations/${selectedId}/presence`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            agentId: currentUser.id,
            agentName: currentUser.name || currentUser.email || "Agent",
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.hasCollision) {
            setCollisionWarning({
              isCollision: true,
              activeViewers: data.activeViewers || [],
            });
          } else {
            setCollisionWarning(null);
          }
        }
      } catch {
        // Offline ignore
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pingPresence();
      }
    };
    void pingPresence();
    const interval = setInterval(pingPresence, 20000);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [selectedId, currentUser, setCollisionWarning]);

  if (!activeThread) return null;

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;

    const isMetaTagChannel = activeThread.channel === "Messenger" || activeThread.channel === "Instagram";
    const isHumanAgentApproved = process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true";
    const isExtendedWindow = Boolean(!isInternalMode && isMetaTagChannel && windowStatus && !windowStatus.isOpen);
    const useHumanAgentTag = Boolean(isExtendedWindow && isHumanAgentApproved && windowStatus?.humanAgentEligible);

    if (isExtendedWindow && !isHumanAgentApproved) {
      setDeliveryFeedback("Meta 24-hour customer care window has elapsed. Extended 7-day HUMAN_AGENT replies require separate Meta approval — use an internal note or wait for a new customer message.");
      return;
    }
    if (isExtendedWindow && !useHumanAgentTag && windowStatus?.lastInboundAt) {
      setDeliveryFeedback("Meta 7-day support window has elapsed. Use Internal note or wait for a new customer message.");
      return;
    }
    if (useHumanAgentTag && !isHumanControl) {
      setDeliveryFeedback("Click 'Take over for Human Reply' first — Meta HUMAN_AGENT requires human operator control.");
      return;
    }

    setIsSending(true);
    setDeliveryFeedback(null);

    try {
      const outcome = await sendMessageToThread(
        activeThread.id,
        trimmed,
        "human",
        isInternalMode,
        !isInternalMode && (replyingTo?.external_message_id || useHumanAgentTag)
          ? {
              ...(replyingTo?.external_message_id ? { inReplyTo: replyingTo.external_message_id } : {}),
              ...(useHumanAgentTag ? { useHumanAgentTag: true } : {}),
            }
          : undefined
      );

      if (isInternalMode) {
        addActivityEntry({
          channel: (activeThread.channel as any) || "WhatsApp",
          type: "info",
          message: `Staff note added to ${activeThread.customerName} thread`,
        });
        setDeliveryFeedback("Internal team note saved (hidden from customer).");
      } else {
        addActivityEntry({
          channel: (activeThread.channel as any) || "WhatsApp",
          type: outcome?.deliveredToCustomer === false ? "warning" : "success",
          message: `Operator replied to ${activeThread.customerName} via ${activeThread.channel}`,
        });

        if (outcome?.delivery?.attempted) {
          setDeliveryFeedback(
            outcome.delivery.success
              ? `Dispatched via ${outcome.delivery.channel || activeThread.channel}${
                  outcome.delivery.externalMessageId ? ` (${outcome.delivery.externalMessageId.slice(0, 18)}…)` : ""
                }`
              : `Saved in inbox · dispatch error: ${outcome.delivery.error || "delivery pending"}`
          );
        } else {
          setDeliveryFeedback(`Reply saved to ${activeThread.channel} thread.`);
        }
      }

      setInput("");
      setDraftSources([]);
      setReplyingTo(null);
    } finally {
      setIsSending(false);
    }
  };

  const handleSendTemplate = async () => {
    if (!selectedTemplate || isSending) return;
    const tplObj = templates.find((t) => t.name === selectedTemplate);
    setIsSending(true);
    setDeliveryFeedback(null);

    try {
      const outcome = await sendMessageToThread(
        activeThread.id,
        `[Template: ${selectedTemplate}]`,
        "human",
        false,
        {
          templateName: selectedTemplate,
          templateLanguage: tplObj?.language || "en_US",
          inReplyTo: replyingTo?.external_message_id || undefined,
        }
      );

      if (outcome?.delivery?.success) {
        setDeliveryFeedback(`Template "${selectedTemplate}" sent via WhatsApp Cloud API.`);
        setShowTemplateBar(false);
        setReplyingTo(null);
      } else {
        setDeliveryFeedback(`Template failed: ${outcome?.delivery?.error || "Verify recipient and template status"}`);
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleSuggestDraft = async () => {
    if (isDrafting) return;
    setIsDrafting(true);
    setDeliveryFeedback(null);
    const res = await crmFetch<{
      success: boolean;
      draft?: string;
      variants?: Array<{ id: string; label: string; text: string }>;
      sources?: string[];
      provider?: string;
      detectedLanguage?: string;
    }>(`/api/conversations/${activeThread.id}/suggest`, {
      method: "POST",
      body: JSON.stringify({ role: "receptionist" }),
    });
    if (res.ok && res.data?.draft) {
      setInput(res.data.draft);
      setReplyVariants(Array.isArray(res.data.variants) ? res.data.variants : []);
      setDraftSources(res.data.sources || []);
      const langNote = res.data.detectedLanguage ? ` · ${res.data.detectedLanguage.toUpperCase()}` : "";
      setDeliveryFeedback(
        `AI smart reply options generated${langNote}. Review and edit before sending.`
      );
    } else {
      setDeliveryFeedback(res.error || "Unable to draft reply right now.");
    }
    setIsDrafting(false);
  };

  const handleInsertBookingLink = () => {
    const targetOrg = activeThread.organization_id || currentUser?.id || "default-org";
    const origin = typeof window !== "undefined" ? window.location.origin : "https://starx-flow.runs-on.dev";
    const url = `${origin}/book/${encodeURIComponent(targetOrg)}`;
    setInput((prev) => (prev.trim() ? `${prev.trim()} Book directly here: ${url}` : `You can pick your preferred slot directly here: ${url}`));
  };

  const handleStatusChange = (status: ConversationThreadType["status"]) => {
    toggleThreadStatus(activeThread.id, status);
    addActivityEntry({
      channel: (activeThread.channel as any) || "WhatsApp",
      type: "info",
      message: `Thread status set to ${status} for ${activeThread.customerName}`,
    });
  };

  const handlePriorityChange = (priority: "low" | "medium" | "high" | "urgent") => {
    setConversationPriority(activeThread.id, priority);
    addActivityEntry({
      channel: (activeThread.channel as any) || "WhatsApp",
      type: "info",
      message: `Thread priority set to ${priority} for ${activeThread.customerName}`,
    });
  };

  const channelKey = activeThread.channel || "WhatsApp";
  const icon = CHANNEL_ICON[channelKey] || <MessageCircle className="w-3.5 h-3.5" />;

  return (
    <div className="flex-1 flex h-full min-w-0 bg-surface">
      <div className="flex-1 flex flex-col h-full relative select-none min-w-0">
        {/* Thread Header */}
        <div className="px-4 py-3 border-b border-divider flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => selectConversation(null)}
              aria-label="Back to thread list"
              className="md:hidden text-ink-secondary hover:text-ink p-1 rounded hover:bg-raised transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary shrink-0">
              <User className="w-4 h-4" strokeWidth={1.65} />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-medium text-ink truncate">
                  {activeThread.customerName}
                </h2>
                <span className={CONSOLE_BADGE_MUTED}>
                  {icon}
                  <span className="hidden sm:inline">{channelKey}</span>
                </span>
                {(channelKey === "WhatsApp" || channelKey === "Messenger" || channelKey === "Instagram") && windowStatus && (
                  <span
                    className={cn(
                      "text-[10px] px-2 py-0.5 rounded-full border font-mono",
                      windowStatus.isOpen
                        ? "bg-selected/10 border-selected/25 text-selected"
                        : channelKey !== "WhatsApp" && process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible
                          ? "bg-amber-400/10 border-amber-400/25 text-amber-300"
                          : "bg-rose-400/10 border-rose-400/25 text-rose-300"
                    )}
                    title={
                      windowStatus.isOpen && windowStatus.expiresAt
                        ? `24h window expires ${new Date(windowStatus.expiresAt).toLocaleString()}`
                        : process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible && windowStatus.humanAgentExpiresAt
                          ? `7-day Human Agent support window expires ${new Date(windowStatus.humanAgentExpiresAt).toLocaleString()}`
                          : "Outside standard 24-hour Meta customer support window"
                    }
                  >
                    {windowStatus.isOpen
                      ? `24h open (${Math.floor(windowStatus.remainingMinutes / 60)}h ${windowStatus.remainingMinutes % 60}m)`
                      : channelKey === "WhatsApp"
                        ? "Template required (24h closed)"
                        : process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible
                          ? `Human Agent 7d (${windowStatus.humanAgentRemainingHours || 0}h left)`
                          : windowStatus.lastInboundAt
                            ? "24h window closed"
                            : "No inbound window"}
                  </span>
                )}
              </div>

              <p className="text-xs text-ink-muted mt-0.5 flex items-center gap-1.5">
                <span
                  className={cn(
                    "w-1.5 h-1.5 rounded-full shrink-0",
                    isHumanControl ? "bg-amber-400" : "bg-selected"
                  )}
                />
                <span>{isHumanControl ? "Manual operator active" : "AI auto-reply active"}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Conversation priority"
              value={activeThread.priority || "medium"}
              onChange={(e) => handlePriorityChange(e.target.value as any)}
              className={cn(CONSOLE_INPUT, "text-xs px-2.5 py-1.5 cursor-pointer")}
            >
              <option value="low">Low priority</option>
              <option value="medium">Medium priority</option>
              <option value="high">High priority</option>
              <option value="urgent">Urgent</option>
            </select>

            <select
              aria-label="Conversation status"
              value={activeThread.status}
              onChange={(e) => handleStatusChange(e.target.value as ConversationThreadType["status"])}
              className={cn(CONSOLE_INPUT, "text-xs px-2.5 py-1.5 cursor-pointer")}
            >
              <option value="active">Active</option>
              <option value="needs_attention">Needs review</option>
              <option value="resolved">Resolved</option>
            </select>

            <button
              type="button"
              aria-pressed={isHumanControl}
              onClick={() => {
                const nextHuman = !isHumanControl;
                setIsHumanControl(nextHuman);
                toggleThreadControlMode(
                  activeThread.id,
                  nextHuman ? "human" : "ai",
                  nextHuman ? "needs_attention" : "active"
                );
              }}
              className={cn(
                CONSOLE_BTN_SECONDARY,
                isHumanControl && "border-amber-400/30 text-amber-300"
              )}
            >
              {isHumanControl ? (
                <ShieldAlert className="w-3.5 h-3.5" />
              ) : (
                <Bot className="w-3.5 h-3.5 text-ink-secondary" />
              )}
              <span className="sm:hidden">
                {isHumanControl ? "Release" : "Take over"}
              </span>
              <span className="hidden sm:inline">
                {isHumanControl ? "Release to AI" : "Take over"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowCustomerSheet(true)}
              aria-label="Customer details"
              className={cn(CONSOLE_BTN_SECONDARY, "xl:hidden min-h-[36px] px-2.5")}
            >
              <User className="w-3.5 h-3.5 text-ink-secondary" />
              <span className="hidden sm:inline">Profile</span>
            </button>
          </div>
        </div>

        {/* Collision Banner */}
        {collisionWarning?.isCollision && (
          <div
            className={cn(
              CONSOLE_BADGE_DANGER,
              "rounded-none border-x-0 border-t-0 px-5 py-2 justify-start"
            )}
          >
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>
              {collisionWarning.activeViewers.join(", ")}{" "}
              {collisionWarning.activeViewers.length > 1 ? "are" : "is"} also viewing this thread
            </span>
          </div>
        )}

        {/* Takeover Banner */}
        {isHumanControl && (
          <div
            className={cn(
              CONSOLE_BADGE_WARN,
              "rounded-none border-x-0 border-t-0 px-5 py-2 justify-between"
            )}
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />
              <span>AI auto-replies paused while manual reply mode is active</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsHumanControl(false);
                toggleThreadControlMode(activeThread.id, "ai", "active");
              }}
              className="underline hover:opacity-80 cursor-pointer"
            >
              Resume AI
            </button>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3.5 console-scroll select-text" aria-live="polite">
          {activeThread.messages.map((msg) => {
            const isInternal = !!msg.is_internal;
            const isAI = msg.sender === "ai";
            const isUser = msg.sender === "user";
            const quotedTarget = msg.reply_to_external_id
              ? activeThread.messages.find((m) => m.external_message_id === msg.reply_to_external_id)
              : null;

            if (isInternal) {
              return (
                <div key={msg.id} className="mx-auto max-w-[90%] w-full my-1">
                  <div className="bg-amber-400/10 border border-amber-400/20 rounded-xl p-3.5 text-xs text-amber-100">
                    <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-amber-400/15">
                      <span className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                        <Lock className="w-3 h-3" />
                        Internal staff note
                      </span>
                      <span className="text-[11px] font-mono text-amber-300/70">
                        {msg.timestamp}
                      </span>
                    </div>
                    <p className="break-words leading-relaxed">{msg.text}</p>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={cn(
                  "group flex flex-col max-w-[85%]",
                  isUser ? "mr-auto items-start" : "ml-auto items-end"
                )}
              >
                <div className="flex items-center gap-2 mb-1 px-1 select-none">
                  <span className="text-[11px] text-ink-muted">
                    {isUser ? "Customer" : isAI ? "AI receptionist" : "Operator"}
                  </span>
                  {channelKey === "WhatsApp" && msg.external_message_id && (
                    <button
                      type="button"
                      onClick={() => setReplyingTo(msg)}
                      className="opacity-85 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 text-[10px] text-ink-muted hover:text-action-hover inline-flex items-center gap-0.5 transition-opacity cursor-pointer"
                      aria-label="Reply to this message"
                    >
                      <CornerUpLeft className="w-3 h-3" />
                      <span>Reply</span>
                    </button>
                  )}
                </div>

                <div
                  className={cn(
                    "rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border space-y-2",
                    isUser
                      ? "bg-raised border-divider text-ink"
                      : isAI
                        ? "bg-selected/10 border-selected/25 text-ink"
                        : "bg-surface border-divider/14 text-ink"
                  )}
                >
                  {msg.reply_to_external_id && (
                    <div className="pl-2 border-l-2 border-action-hover/50 text-[11px] text-ink-secondary bg-raised rounded-r px-2 py-1">
                      <span className="block text-[10px] text-action-hover/80 font-mono">Replying to message</span>
                      <span className="line-clamp-1">{quotedTarget?.text || msg.reply_to_external_id}</span>
                    </div>
                  )}

                  {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                    <div className="space-y-1.5">
                      {msg.attachments.map((att, idx) => {
                        const resolvedUrl = resolveAttachmentUrl(att.url, activeThread.id);
                        if (att.type === "image") {
                          return (
                            <a key={idx} href={resolvedUrl} target="_blank" rel="noreferrer" className="block">
                              <img
                                src={resolvedUrl}
                                alt={att.fileName || "WhatsApp image"}
                                className="max-h-56 rounded-lg border border-divider object-cover"
                              />
                            </a>
                          );
                        }
                        if (att.type === "audio") {
                          return (
                            <audio key={idx} controls src={resolvedUrl} className="max-w-full h-9" />
                          );
                        }
                        if (att.type === "video") {
                          return (
                            <video key={idx} controls src={resolvedUrl} className="max-h-56 rounded-lg border border-divider" />
                          );
                        }
                        if (att.type === "location") {
                          return (
                            <a
                              key={idx}
                              href={resolvedUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-action-hover hover:underline"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>Open shared location</span>
                            </a>
                          );
                        }
                        return (
                          <a
                            key={idx}
                            href={resolvedUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-raised border border-divider text-ink hover:border-action-hover/40"
                          >
                            <FileText className="w-3.5 h-3.5 text-action-hover" />
                            <span>{att.fileName || "Download attachment"}</span>
                          </a>
                        );
                      })}
                    </div>
                  )}

                  <p className="break-words">{msg.text}</p>

                  {msg.status === "failed" && msg.error_message && (
                    <p className="text-[11px] text-red-400 border-t border-red-400/20 pt-1">
                      {msg.error_message}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 mt-1 px-1">
                  <span className="text-[11px] text-ink-muted font-mono">
                    {msg.timestamp}
                  </span>
                  {renderStatusIndicator(msg, activeThread.channel)}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Composer */}
        <div className="p-4 border-t border-divider bg-surface space-y-2.5">
          {deliveryFeedback && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-selected bg-selected/10 border border-selected/25 px-3 py-1.5 rounded-lg">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {deliveryFeedback}
              </span>
              {draftSources.length > 0 && (
                <span className="text-ink-secondary font-mono">
                  Sources: {draftSources.slice(0, 2).join(", ")}
                </span>
              )}
            </div>
          )}

          {(channelKey === "Messenger" || channelKey === "Instagram") &&
            windowStatus &&
            !windowStatus.isOpen &&
            !isInternalMode && (
              <div
                className={cn(
                  "flex items-center justify-between gap-2 text-[11px] px-3 py-2 rounded-lg border",
                  process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible && isHumanControl
                    ? "bg-raised border-action-hover/35 text-selected"
                    : process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible
                      ? "bg-amber-400/10 border-amber-400/30 text-amber-200"
                      : "bg-rose-400/10 border-rose-400/30 text-rose-200"
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible && isHumanControl
                      ? `Human Agent 7-day support active (${windowStatus.humanAgentRemainingHours || 0}h left) — manual staff reply sends with HUMAN_AGENT tag.`
                      : process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible
                        ? "24h window elapsed. Take over as Human Operator to send a 7-day HUMAN_AGENT reply (AI disabled)."
                        : windowStatus.humanAgentEligible
                          ? "24h standard Meta window closed. Extended 7-day HUMAN_AGENT replies require separate Meta approval — use an internal note or wait for a new customer message."
                          : "Meta standard customer support window has closed. Switch to Internal note or wait for a new customer message."}
                  </span>
                </div>
                {process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible && !isHumanControl && (
                  <button
                    type="button"
                    onClick={() => toggleThreadControlMode(activeThread.id, "human")}
                    className={cn(CONSOLE_BTN_SECONDARY, "h-6 px-2.5 text-[10px] shrink-0")}
                  >
                    Take over for Human Reply
                  </button>
                )}
              </div>
            )}

          {replyingTo && (
            <div className="flex items-center justify-between gap-2 text-[11px] bg-raised border border-action-hover/30 px-3 py-1.5 rounded-lg text-ink-secondary">
              <div className="flex items-center gap-2 min-w-0">
                <CornerUpLeft className="w-3.5 h-3.5 text-action-hover shrink-0" />
                <span className="truncate">Replying to: {replyingTo.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                aria-label="Cancel reply"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showTemplateBar && channelKey === "WhatsApp" && (
            <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-raised border border-divider">
              <LayoutTemplate className="w-3.5 h-3.5 text-action-hover shrink-0" />
              <select
                aria-label="Select approved WhatsApp template"
                value={selectedTemplate}
                onChange={(e) => setSelectedTemplate(e.target.value)}
                className={cn(CONSOLE_INPUT, "text-xs px-2.5 py-1 flex-1 min-w-[160px]")}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name} ({t.language})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleSendTemplate}
                disabled={isSending}
                className={cn(CONSOLE_BTN_PRIMARY, "h-7 px-3 text-[11px]")}
              >
                {isSending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Send Template"}
              </button>
            </div>
          )}

          {replyVariants.length > 0 && !isInternalMode && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-ink-muted mr-1">Smart replies:</span>
              {replyVariants.map((variant) => (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setInput(variant.text)}
                  title={variant.text}
                  className="inline-flex items-center gap-1 rounded-lg border border-divider bg-surface hover:border-action-hover/40 px-2.5 py-1 text-[11px] text-ink-secondary hover:text-ink cursor-pointer transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-action-hover" />
                  <span>{variant.label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsInternalMode(false)}
                className={cn(
                  "text-xs font-medium px-2.5 py-1 rounded-md transition-colors cursor-pointer border",
                  !isInternalMode
                    ? "bg-raised text-ink border-action-hover/35"
                    : "border-transparent text-ink-muted hover:text-ink"
                )}
              >
                Customer reply
              </button>
              <button
                type="button"
                onClick={() => setIsInternalMode(true)}
                className={cn(
                  "text-xs font-medium px-2.5 py-1 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer border",
                  isInternalMode
                    ? "bg-amber-400/10 text-amber-300 border-amber-400/25"
                    : "border-transparent text-ink-muted hover:text-ink"
                )}
              >
                <Lock className="w-3 h-3" />
                <span>Internal note</span>
              </button>
            </div>

            {!isInternalMode && (
              <div className="flex items-center gap-1.5">
                {channelKey === "WhatsApp" && (
                  <button
                    type="button"
                    onClick={() => setShowTemplateBar((v) => !v)}
                    className={cn(
                      CONSOLE_BTN_SECONDARY,
                      "h-7 px-2.5 text-[11px]",
                      showTemplateBar && "border-action-hover/40 text-action-hover"
                    )}
                    title="Send an approved WhatsApp template message"
                  >
                    <LayoutTemplate className="w-3 h-3 text-action-hover" />
                    <span>Templates</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleInsertBookingLink}
                  className={cn(CONSOLE_BTN_SECONDARY, "h-7 px-2.5 text-[11px]")}
                  title="Insert self-service booking link"
                >
                  <CalendarPlus className="w-3 h-3 text-selected" />
                  <span>Booking link</span>
                </button>
                {!(
                  (channelKey === "Messenger" || channelKey === "Instagram") &&
                  windowStatus &&
                  !windowStatus.isOpen &&
                  !(process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible)
                ) && (
                  <button
                    type="button"
                    onClick={handleSuggestDraft}
                    disabled={isDrafting}
                    className={cn(CONSOLE_BTN_SECONDARY, "h-7 px-2.5 text-[11px]")}
                  >
                    {isDrafting ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3 text-action-hover" />
                    )}
                    <span>{isDrafting ? "Drafting..." : "AI Draft"}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex gap-2">
            <input
              aria-label={
                isInternalMode
                  ? "Internal staff note"
                  : isHumanControl
                    ? "Manual customer reply"
                    : "Customer reply via channel"
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={Boolean(
                !isInternalMode &&
                  (channelKey === "Messenger" || channelKey === "Instagram") &&
                  windowStatus &&
                  !windowStatus.isOpen &&
                  (process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED !== "true" || !windowStatus.humanAgentEligible || !isHumanControl)
              )}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSend();
              }}
              placeholder={
                isInternalMode
                  ? "Add internal staff note"
                  : channelKey === "WhatsApp" && windowStatus && !windowStatus.isOpen
                    ? "24h window closed — use Templates or reply if window is open"
                    : (channelKey === "Messenger" || channelKey === "Instagram") && windowStatus && !windowStatus.isOpen
                      ? process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED === "true" && windowStatus.humanAgentEligible
                        ? isHumanControl
                          ? "Type manual staff reply (sent via 7-day HUMAN_AGENT tag)"
                          : "Take over conversation above to reply via 7-day HUMAN_AGENT window"
                        : "24h standard window closed — use Internal note"
                      : isHumanControl
                        ? "Send manual customer reply"
                        : "Send customer reply via channel"
              }
              className={cn(CONSOLE_INPUT, "flex-1 min-h-[42px] md:min-h-0 md:h-9 px-3.5 text-base md:text-xs")}
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={
                !input.trim() ||
                isSending ||
                Boolean(
                  !isInternalMode &&
                    (channelKey === "Messenger" || channelKey === "Instagram") &&
                    windowStatus &&
                    !windowStatus.isOpen &&
                    (process.env.NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED !== "true" || !windowStatus.humanAgentEligible || !isHumanControl)
                )
              }
              className={cn(CONSOLE_BTN_PRIMARY, "h-9 px-4")}
              aria-label={isInternalMode ? "Save internal note" : "Send message"}
            >
              {isSending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isInternalMode ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="hidden xl:block">
        <CustomerProfile thread={activeThread} />
      </div>
      <GlassSheet
        open={showCustomerSheet}
        onClose={() => setShowCustomerSheet(false)}
        side="bottom"
        title={activeThread.customerName || "Customer details"}
        className="xl:hidden"
      >
        <CustomerProfile thread={activeThread} />
      </GlassSheet>
    </div>
  );
}
