"use client";

import React, { useState, useEffect, useRef } from "react";
import type { HeroTimeSlot } from "@/lib/scheduling/heroSchedule";

export interface WorkflowTabDefinition {
  sideTitle: string;
  sideDesc: string;
  phoneHeader: string;
  phoneStatus: string;
  incomingText: string;
  botPrompt: string;
  confirmedTitle: string;
}

interface ChatEntry {
  id: string;
  sender: "client" | "ai";
  text: string;
  time: string;
  includeSlots?: boolean;
}

interface ActionSmartphoneProps {
  variant: "desktop" | "mobile";
  activeWorkflowTab: string;
  tabData: WorkflowTabDefinition;
  slots: HeroTimeSlot[];
  promptText: string;
  selectedSlot: string;
  selectedFullSlot: string;
  activeProvider: string;
  onSelectProvider: (provider: string) => void;
  onSelectSlot: (slotLabel: string) => void;
  onTriggerPulse: (summaryText?: string) => void;
  onShowToast: (msg: string) => void;
  onSelectTab: (tabKey: string) => void;
}

const PROVIDERS = [
  { id: "Dr. Elena", role: "Lead Specialist", badge: "EV", status: "Available today" },
  { id: "Coach Marcus", role: "Senior Advisor", badge: "CM", status: "2 slots left" },
];

const QUICK_PROMPTS: Record<string, string[]> = {
  whatsapp: ["Book tomorrow?", "Waitlist?"],
  ai: ["Evening slots?", "Pricing?"],
};

function buildAiReply(
  input: string,
  tab: string,
  slots: HeroTimeSlot[]
): { reply: string; includeSlots: boolean; toastMsg: string } {
  const lower = input.toLowerCase();
  if (lower.includes("price") || lower.includes("much") || lower.includes("cost") || lower.includes("$")) {
    return {
      reply: "Consultations start from $80 with $0 online booking fees. Want to lock a time below?",
      includeSlots: true,
      toastMsg: "StarX AI answered pricing & showed live slots",
    };
  }
  if (lower.includes("evening") || lower.includes("late") || lower.includes("night")) {
    return {
      reply: "Yes — we stay open until 7:30 PM Thu/Fri. Pick any verified opening below:",
      includeSlots: true,
      toastMsg: "StarX AI checked extended evening calendar hours",
    };
  }
  if (lower.includes("waitlist") || lower.includes("soon") || lower.includes("today")) {
    return {
      reply: `I locked priority alert access. Next immediate slot is ${slots[0]?.shortLabel || "open below"}:`,
      includeSlots: true,
      toastMsg: "Priority waitlist & nearest calendar opening loaded",
    };
  }
  if (tab === "ai") {
    return {
      reply: "Checked live team availability — choose a time to confirm instantaneously:",
      includeSlots: true,
      toastMsg: "StarX AI verified open provider times",
    };
  }
  return {
    reply: "Got it! Checking live staff calendars now — tap any verified time to confirm:",
    includeSlots: true,
    toastMsg: "StarX AI synced live openings into chat",
  };
}

export function ActionSmartphone({
  variant,
  activeWorkflowTab,
  tabData,
  slots,
  promptText,
  selectedSlot,
  selectedFullSlot,
  activeProvider,
  onSelectProvider,
  onSelectSlot,
  onTriggerPulse,
  onShowToast,
  onSelectTab,
}: ActionSmartphoneProps) {
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [crmRebookSent, setCrmRebookSent] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset transient live conversation additions when switching high-level tab
  useEffect(() => {
    setMessages([]);
    setIsTyping(false);
    setDraft("");
    setCrmRebookSent(false);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
  }, [activeWorkflowTab]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const sendLiveMessage = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);

    const nowTime = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const clientEntry: ChatEntry = {
      id: `c-${Date.now()}`,
      sender: "client",
      text: clean,
      time: nowTime,
    };

    setMessages((prev) => [...prev, clientEntry]);
    setDraft("");
    setIsTyping(true);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const { reply, includeSlots, toastMsg } = buildAiReply(clean, activeWorkflowTab, slots);

    const finalizeReply = () => {
      setIsTyping(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "ai",
          text: reply,
          time: nowTime,
          includeSlots,
        },
      ]);
      onTriggerPulse("Live reply sent");
      onShowToast(toastMsg);
    };

    if (prefersReduced) {
      finalizeReply();
    } else {
      typingTimerRef.current = setTimeout(finalizeReply, 360);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendLiveMessage(draft);
  };

  const handleBookSlotInsidePhone = (slotLabel: string) => {
    onSelectSlot(slotLabel);
    onTriggerPulse(`Locked • ${slotLabel}`);
  };

  const handleCrmRebook = () => {
    setCrmRebookSent(true);
    const nextSlot = slots[0]?.shortLabel || selectedSlot;
    onSelectSlot(nextSlot);
    onTriggerPulse("Rebook link dispatched via WhatsApp");
    onShowToast(`Sent 1-tap WhatsApp rebook for Sarah Jenkins (${nextSlot})`);
  };

  const u = variant === "desktop" ? "var(--u)" : "1.28px";
  const sz = (n: number) => `calc(${n} * var(--pu))`;

  const quickPrompts = QUICK_PROMPTS[activeWorkflowTab] || QUICK_PROMPTS.whatsapp;
  const displayedPrompt = activeWorkflowTab === "whatsapp" ? promptText : tabData.botPrompt;

  return (
    <div
      className="relative w-full h-full select-none"
      style={{ "--pu": u } as React.CSSProperties}
    >
      {/* Physical Hardware Side Buttons — Left Rail (Action Switch + Volume Up/Down) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: sz(-3.6),
          top: sz(64),
          width: sz(3.6),
          height: sz(16),
          borderRadius: `${sz(2)} 0 0 ${sz(2)}`,
          background: "linear-gradient(180deg, #ecfdf5 0%, #6ee7b7 45%, #047857 100%)",
          boxShadow: "0 0 6px rgba(110, 231, 183, 0.35)",
          opacity: 0.9,
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: sz(-3.6),
          top: sz(92),
          width: sz(3.6),
          height: sz(28),
          borderRadius: `${sz(2)} 0 0 ${sz(2)}`,
          background: "linear-gradient(180deg, #d1fae5 0%, #34d399 50%, #047857 100%)",
          boxShadow: "0 0 6px rgba(52, 211, 153, 0.28)",
          opacity: 0.88,
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: sz(-3.6),
          top: sz(128),
          width: sz(3.6),
          height: sz(28),
          borderRadius: `${sz(2)} 0 0 ${sz(2)}`,
          background: "linear-gradient(180deg, #d1fae5 0%, #34d399 50%, #047857 100%)",
          boxShadow: "0 0 6px rgba(52, 211, 153, 0.28)",
          opacity: 0.88,
        }}
      />
      {/* Physical Hardware Side Button — Right Rail (Power / Wake) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          right: sz(-3.6),
          top: sz(102),
          width: sz(3.6),
          height: sz(40),
          borderRadius: `0 ${sz(2)} ${sz(2)} 0`,
          background: "linear-gradient(180deg, #ecfdf5 0%, #6ee7b7 45%, #047857 100%)",
          boxShadow: "0 0 6px rgba(110, 231, 183, 0.35)",
          opacity: 0.92,
        }}
      />

      {/* Titanium-Emerald Flagship Outer Bezel Chassis */}
      <div
        className="w-full h-full flex flex-col"
        style={{
          borderRadius: sz(34),
          padding: sz(6),
          background:
            "linear-gradient(142deg, rgba(209, 250, 229, 0.56) 0%, rgba(16, 84, 57, 0.52) 32%, rgba(4, 18, 12, 0.96) 66%, rgba(110, 231, 183, 0.42) 100%)",
          boxShadow: [
            `0 ${sz(22)} ${sz(46)} rgba(0, 0, 0, 0.88)`,
            `${sz(-5)} ${sz(6)} 0 rgba(5, 28, 19, 0.95)`,
            `0 0 ${sz(34)} rgba(52, 211, 153, 0.24)`,
            `inset 0 ${sz(1.5)} ${sz(1)} rgba(255, 255, 255, 0.68)`,
          ].join(", "),
        }}
      >
        {/* Crisp OLED Screen Display Canvas */}
        <div
          className="relative w-full h-full flex flex-col overflow-hidden"
          style={{
            borderRadius: sz(28),
            background:
              "radial-gradient(ellipse 100% 60% at 50% 0%, rgba(16, 72, 49, 0.58) 0%, rgba(3, 14, 10, 0.98) 55%, rgba(2, 9, 6, 1) 100%)",
            border: `${sz(1)} solid rgba(167, 243, 208, 0.16)`,
            boxShadow: `inset 0 0 ${sz(18)} rgba(0, 0, 0, 0.72)`,
          }}
        >
          {/* Diagonal Specular Ceramic Screen Reflection Strip */}
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              zIndex: 25,
              background:
                "linear-gradient(124deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.03) 26%, transparent 45%)",
            }}
          />

          {/* 1. OS Top Status Bar & Dynamic Island Hardware Pill */}
          <div
            className="flex items-center justify-between shrink-0"
            style={{
              height: sz(22),
              padding: `${sz(4)} ${sz(14)} 0`,
              fontSize: sz(8.5),
              fontWeight: 600,
              color: "rgba(226, 248, 236, 0.92)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span>9:41</span>
            {/* Hardware Dynamic Island Cutout */}
            <div
              aria-hidden="true"
              style={{
                width: sz(64),
                height: sz(14),
                borderRadius: "9999px",
                background: "#020705",
                border: `${sz(0.8)} solid rgba(255, 255, 255, 0.14)`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: `0 ${sz(6)}`,
                boxShadow: `0 ${sz(1)} ${sz(4)} rgba(0, 0, 0, 0.85)`,
              }}
            >
              <span
                style={{
                  width: sz(4.5),
                  height: sz(4.5),
                  borderRadius: "9999px",
                  background: "#34d399",
                  boxShadow: "0 0 6px #34d399",
                }}
              />
              <span
                style={{
                  width: sz(6),
                  height: sz(6),
                  borderRadius: "9999px",
                  background: "radial-gradient(circle at 35% 35%, #34d399 0%, #06281c 60%, #020906 100%)",
                  border: `${sz(0.8)} solid rgba(255,255,255,0.22)`,
                }}
              />
            </div>
            {/* Signal + Battery Micro Icons */}
            <div className="flex items-center" style={{ gap: sz(3.5) }}>
              <span style={{ fontSize: sz(7.5), letterSpacing: "-0.02em" }}>5G</span>
              <div
                style={{
                  width: sz(14),
                  height: sz(7.5),
                  borderRadius: sz(2),
                  border: `${sz(0.9)} solid rgba(226, 248, 236, 0.72)`,
                  padding: sz(1),
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <div
                  style={{
                    width: "85%",
                    height: "100%",
                    borderRadius: sz(1),
                    background: "#34d399",
                  }}
                />
              </div>
            </div>
          </div>

          {/* 2. StarX WhatsApp Business Header Bar */}
          <div
            className="flex items-center justify-between shrink-0"
            style={{
              padding: `${sz(5)} ${sz(10)} ${sz(6)}`,
              borderBottom: `${sz(1)} solid rgba(110, 231, 183, 0.14)`,
              background: "rgba(5, 24, 16, 0.78)",
            }}
          >
            <div className="flex items-center min-w-0" style={{ gap: sz(6.5) }}>
              <span style={{ fontSize: sz(13), color: "#6ee7b7", lineHeight: 1 }}>‹</span>
              <div
                style={{
                  width: sz(24),
                  height: sz(24),
                  borderRadius: "9999px",
                  background: "linear-gradient(135deg, #6ee7b7 0%, #059669 100%)",
                  border: `${sz(1)} solid rgba(236, 253, 245, 0.7)`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#02160d",
                  fontSize: sz(10.5),
                  fontWeight: 800,
                  flexShrink: 0,
                  boxShadow: "0 0 10px rgba(52, 211, 153, 0.45)",
                }}
              >
                ✦
              </div>
              <div className="min-w-0">
                <div
                  id="phone-header-title"
                  className="truncate font-semibold text-white"
                  style={{ fontSize: sz(11), lineHeight: 1.15 }}
                >
                  {tabData.phoneHeader}
                </div>
                <div
                  id="phone-header-status"
                  className="truncate flex items-center"
                  style={{ gap: sz(3), fontSize: sz(8.5), color: "#6ee7b7", lineHeight: 1.2 }}
                >
                  <span
                    style={{
                      width: sz(4.5),
                      height: sz(4.5),
                      borderRadius: "9999px",
                      background: "#34d399",
                      display: "inline-block",
                      flexShrink: 0,
                    }}
                  />
                  <span>{tabData.phoneStatus}</span>
                </div>
              </div>
            </div>

            {/* Verified StarX Badge inside Header */}
            <span
              style={{
                fontSize: sz(7.5),
                fontWeight: 700,
                color: "#a7f3d0",
                background: "rgba(16, 185, 129, 0.16)",
                border: `${sz(0.8)} solid rgba(110, 231, 183, 0.35)`,
                padding: `${sz(2)} ${sz(5)}`,
                borderRadius: "9999px",
                flexShrink: 0,
              }}
            >
              LIVE
            </span>
          </div>

          {/* 3. Main Interactive StarX Flow Screen Viewport */}
          <div
            ref={threadRef}
            className="flex-1 overflow-y-auto no-scrollbar flex flex-col"
            style={{
              padding: `${sz(8)} ${sz(9)}`,
              gap: sz(7),
            }}
          >
            {/* SCHEDULING MODE: Real Interactive Multi-Provider Calendar Sync inside Phone */}
            {activeWorkflowTab === "scheduling" ? (
              <div className="flex flex-col" style={{ gap: sz(7) }}>
                <div
                  style={{
                    borderRadius: sz(10),
                    background: "rgba(6, 26, 18, 0.85)",
                    border: `${sz(1)} solid rgba(110, 231, 183, 0.25)`,
                    padding: `${sz(6)} ${sz(8)}`,
                  }}
                >
                  <div
                    className="flex items-center justify-between"
                    style={{ fontSize: sz(8.5), color: "#6ee7b7", fontWeight: 600, marginBottom: sz(5) }}
                  >
                    <span>Provider Roster</span>
                    <span>Google + Outlook</span>
                  </div>
                  <div className="grid grid-cols-2" style={{ gap: sz(4.5) }}>
                    {PROVIDERS.map((prov) => {
                      const active = activeProvider === prov.id;
                      return (
                        <button
                          key={prov.id}
                          type="button"
                          onClick={() => {
                            onSelectProvider(prov.id);
                            onTriggerPulse(`Roster synced • ${prov.id}`);
                            onShowToast(`Filtered calendar availability for ${prov.id}`);
                          }}
                          className="text-left transition-all cursor-pointer"
                          style={{
                            borderRadius: sz(8),
                            padding: `${sz(4)} ${sz(4.5)}`,
                            background: active
                              ? "rgba(16, 185, 129, 0.24)"
                              : "rgba(3, 14, 10, 0.85)",
                            border: `${sz(1)} solid ${
                              active ? "rgba(110, 231, 183, 0.72)" : "rgba(110, 231, 183, 0.16)"
                            }`,
                          }}
                        >
                          <div className="flex items-center" style={{ gap: sz(3) }}>
                            <span
                              style={{
                                width: sz(12),
                                height: sz(12),
                                borderRadius: "9999px",
                                background: active ? "#34d399" : "rgba(52, 211, 153, 0.2)",
                                color: active ? "#02160d" : "#a7f3d0",
                                fontSize: sz(6.4),
                                fontWeight: 700,
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                              }}
                            >
                              {prov.badge}
                            </span>
                            <span
                              className="truncate font-semibold text-white"
                              style={{ fontSize: sz(8.1) }}
                            >
                              {prov.id}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Atomic Slot Locking Cards */}
                <div
                  style={{
                    borderRadius: sz(11),
                    background: "rgba(8, 30, 21, 0.9)",
                    border: `${sz(1)} solid rgba(110, 231, 183, 0.34)`,
                    padding: `${sz(7)} ${sz(8)}`,
                  }}
                >
                  <div
                    id="phone-bot-prompt"
                    style={{ fontSize: sz(9.5), fontWeight: 600, color: "#fff", marginBottom: sz(6) }}
                  >
                    {displayedPrompt}
                  </div>
                  <div className="flex flex-col" style={{ gap: sz(4.5) }}>
                    {slots.map((slot) => {
                      const isActive = slot.shortLabel === selectedSlot;
                      return (
                        <button
                          key={`sched-${slot.id}`}
                          type="button"
                          data-slot={slot.shortLabel}
                          onClick={() => handleBookSlotInsidePhone(slot.shortLabel)}
                          className={`wa-slot-pill phone-slot-btn ${isActive ? "active" : ""} flex items-center justify-between rounded-full`}
                          style={{
                            height: sz(24),
                            padding: `0 ${sz(9)}`,
                            fontSize: sz(9.5),
                            fontWeight: isActive ? 700 : 500,
                          }}
                        >
                          <span className="tabular-nums">{slot.shortLabel}</span>
                          <span style={{ fontSize: sz(8.5) }}>
                            {isActive ? "Locked ✓" : activeProvider.split(" ")[1] || "Lock"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : activeWorkflowTab === "crm" ? (
              /* CRM MODE: Real Client Profile + Intake Status + 1-Tap Rebook Action */
              <div className="flex flex-col" style={{ gap: sz(6.5) }}>
                <div
                  style={{
                    borderRadius: sz(10),
                    background: "rgba(7, 29, 20, 0.9)",
                    border: `${sz(1)} solid rgba(110, 231, 183, 0.28)`,
                    padding: `${sz(7)} ${sz(8)}`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-white" style={{ fontSize: sz(10.5) }}>
                        Sarah Jenkins
                      </div>
                      <div style={{ fontSize: sz(8.2), color: "#a7f3d0" }}>
                        VIP Member • 6 visits • 5★ Reviewer
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: sz(7.5),
                        padding: `${sz(1.5)} ${sz(5)}`,
                        borderRadius: "9999px",
                        background: "rgba(52, 211, 153, 0.18)",
                        border: `${sz(0.8)} solid rgba(52, 211, 153, 0.5)`,
                        color: "#6ee7b7",
                        fontWeight: 600,
                      }}
                    >
                      Waiver ✓
                    </span>
                  </div>
                </div>

                {/* Live Timeline Events */}
                <div
                  style={{
                    borderRadius: sz(10),
                    background: "rgba(5, 20, 14, 0.85)",
                    border: `${sz(1)} solid rgba(110, 231, 183, 0.16)`,
                    padding: `${sz(6)} ${sz(8)}`,
                    fontSize: sz(8.5),
                    color: "#d1fae5",
                  }}
                >
                  <div
                    id="phone-bot-prompt"
                    style={{ fontSize: sz(9.2), fontWeight: 600, color: "#fff", marginBottom: sz(5) }}
                  >
                    {displayedPrompt}
                  </div>
                  <div className="flex flex-col" style={{ gap: sz(4) }}>
                    {slots.slice(0, 2).map((slot) => {
                      const isActive = slot.shortLabel === selectedSlot;
                      return (
                        <button
                          key={`crm-${slot.id}`}
                          type="button"
                          data-slot={slot.shortLabel}
                          onClick={() => handleBookSlotInsidePhone(slot.shortLabel)}
                          className={`wa-slot-pill phone-slot-btn ${isActive ? "active" : ""} flex items-center justify-between rounded-full`}
                          style={{
                            height: sz(23),
                            padding: `0 ${sz(9)}`,
                            fontSize: sz(9.2),
                            fontWeight: isActive ? 700 : 500,
                          }}
                        >
                          <span className="tabular-nums">{slot.shortLabel}</span>
                          <span>{isActive ? "Booked ✓" : "Rebook"}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCrmRebook}
                  className="cursor-pointer transition-all"
                  style={{
                    borderRadius: sz(9),
                    padding: `${sz(6.5)} ${sz(8)}`,
                    background: crmRebookSent
                      ? "rgba(52, 211, 153, 0.28)"
                      : "linear-gradient(180deg, #6ee7b7 0%, #10b981 100%)",
                    color: crmRebookSent ? "#ecfdf5" : "#02160d",
                    border: `${sz(1)} solid rgba(167, 243, 208, 0.6)`,
                    fontSize: sz(9.2),
                    fontWeight: 700,
                    textAlign: "center",
                  }}
                >
                  {crmRebookSent ? `✓ Sent to WhatsApp (${selectedFullSlot})` : "Send 1-Tap Rebook Invite"}
                </button>
              </div>
            ) : (
              /* WHATSAPP & AI TRIAGE MODES: Real Interactive Conversation Thread + Live Slots */
              <>
                {/* Customer Initial Message Bubble */}
                <div
                  className="self-start"
                  style={{
                    maxWidth: "90%",
                    borderRadius: `${sz(11)} ${sz(11)} ${sz(11)} ${sz(3)}`,
                    background: "linear-gradient(95deg, rgba(226, 247, 236, 0.96) 0%, rgba(186, 224, 204, 0.94) 100%)",
                    color: "#042014",
                    padding: `${sz(6)} ${sz(8.5)}`,
                    fontSize: sz(9.5),
                    fontWeight: 600,
                    lineHeight: 1.32,
                    boxShadow: `0 ${sz(4)} ${sz(12)} rgba(0, 0, 0, 0.35)`,
                  }}
                >
                  <span id="phone-incoming-text">{tabData.incomingText}</span>
                </div>

                {/* StarX Bot Response Card with Selectable Open Times */}
                <div
                  className="self-end w-full"
                  style={{
                    borderRadius: `${sz(11)} ${sz(11)} ${sz(3)} ${sz(11)}`,
                    background: "rgba(9, 34, 24, 0.88)",
                    border: `${sz(1)} solid rgba(110, 231, 183, 0.38)`,
                    padding: `${sz(6.5)} ${sz(8)}`,
                    boxShadow: `0 0 ${sz(16)} rgba(52, 211, 153, 0.14)`,
                  }}
                >
                  <div
                    id="phone-bot-prompt"
                    style={{
                      fontSize: sz(9.4),
                      fontWeight: 600,
                      color: "#ffffff",
                      marginBottom: sz(5),
                      lineHeight: 1.25,
                    }}
                  >
                    {displayedPrompt}
                  </div>
                  <div className="flex flex-col" style={{ gap: sz(4) }}>
                    {slots.map((slot) => {
                      const isActive = slot.shortLabel === selectedSlot;
                      return (
                        <button
                          key={`phone-${slot.id}`}
                          type="button"
                          data-slot={slot.shortLabel}
                          onClick={() => handleBookSlotInsidePhone(slot.shortLabel)}
                          className={`wa-slot-pill phone-slot-btn ${isActive ? "active" : ""} flex items-center justify-between rounded-full`}
                          style={{
                            height: sz(23),
                            padding: `0 ${sz(9)}`,
                            fontSize: sz(9.2),
                            fontWeight: isActive ? 700 : 500,
                          }}
                        >
                          <span suppressHydrationWarning className="tabular-nums">
                            {slot.shortLabel}
                          </span>
                          <span style={{ fontSize: sz(8.2) }}>
                            {isActive ? "Confirmed ✓" : "Book"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Additional Live Interactive Messages Sent by Visitor */}
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={msg.sender === "client" ? "self-start" : "self-end w-full"}
                    style={{
                      maxWidth: msg.sender === "client" ? "90%" : "100%",
                      borderRadius: sz(10),
                      background:
                        msg.sender === "client"
                          ? "rgba(218, 244, 230, 0.94)"
                          : "rgba(10, 38, 26, 0.92)",
                      color: msg.sender === "client" ? "#042014" : "#ecfdf5",
                      border:
                        msg.sender === "ai"
                          ? `${sz(1)} solid rgba(110, 231, 183, 0.35)`
                          : "none",
                      padding: `${sz(5.5)} ${sz(8)}`,
                      fontSize: sz(9),
                      fontWeight: msg.sender === "client" ? 600 : 500,
                      lineHeight: 1.3,
                    }}
                  >
                    <div>{msg.text}</div>
                    {msg.includeSlots && (
                      <div className="flex flex-wrap" style={{ gap: sz(3.5), marginTop: sz(4) }}>
                        {slots.slice(0, 2).map((slot) => (
                          <button
                            key={`${msg.id}-${slot.id}`}
                            type="button"
                            onClick={() => handleBookSlotInsidePhone(slot.shortLabel)}
                            className={`wa-slot-pill ${slot.shortLabel === selectedSlot ? "active" : ""} rounded-full`}
                            style={{
                              padding: `${sz(2)} ${sz(7)}`,
                              fontSize: sz(8.2),
                            }}
                          >
                            {slot.shortLabel}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {/* Live AI Typing Indicator */}
                {isTyping && (
                  <div
                    className="self-end inline-flex items-center"
                    style={{
                      borderRadius: sz(10),
                      background: "rgba(9, 34, 24, 0.88)",
                      border: `${sz(1)} solid rgba(110, 231, 183, 0.28)`,
                      padding: `${sz(5)} ${sz(8)}`,
                      gap: sz(3.5),
                      fontSize: sz(8.2),
                      color: "#a7f3d0",
                    }}
                  >
                    <span className="sx-typing-dot" />
                    <span className="sx-typing-dot" style={{ animationDelay: "0.14s" }} />
                    <span className="sx-typing-dot" style={{ animationDelay: "0.28s" }} />
                  </div>
                )}
              </>
            )}
          </div>

          {/* 4. Interactive Bottom Prompt Chips + Live Composer Input */}
          {(activeWorkflowTab === "whatsapp" || activeWorkflowTab === "ai") && (
            <div
              className="shrink-0"
              style={{
                padding: `${sz(4)} ${sz(8)} ${sz(4)}`,
                borderTop: `${sz(1)} solid rgba(110, 231, 183, 0.14)`,
                background: "rgba(4, 17, 11, 0.92)",
              }}
            >
              {/* 1-Tap Quick Prompts */}
              <div className="flex items-center overflow-x-auto no-scrollbar" style={{ gap: sz(4), marginBottom: sz(4.5) }}>
                {quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => sendLiveMessage(qp)}
                    className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:border-emerald-300/60"
                    style={{
                      padding: `${sz(2.5)} ${sz(8)}`,
                      borderRadius: "9999px",
                      background: "rgba(16, 185, 129, 0.14)",
                      border: `${sz(0.8)} solid rgba(110, 231, 183, 0.34)`,
                      color: "#a7f3d0",
                      fontSize: sz(7.8),
                      fontWeight: 500,
                    }}
                  >
                    {qp}
                  </button>
                ))}
              </div>

              {/* Live Functional Message Composer */}
              <form onSubmit={handleFormSubmit} className="flex items-center" style={{ gap: sz(5) }}>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Try asking StarX AI..."
                  aria-label="Test interactive StarX Flow message inside phone"
                  className="flex-1 min-w-0 outline-none placeholder-ink-muted text-white"
                  style={{
                    height: sz(24),
                    borderRadius: "9999px",
                    padding: `0 ${sz(9)}`,
                    background: "rgba(8, 30, 21, 0.85)",
                    border: `${sz(0.9)} solid rgba(110, 231, 183, 0.26)`,
                    fontSize: sz(8.8),
                  }}
                />
                <button
                  type="submit"
                  aria-label="Send message inside phone demo"
                  className="flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95"
                  style={{
                    width: sz(24),
                    height: sz(24),
                    borderRadius: "9999px",
                    background: "linear-gradient(180deg, #6ee7b7 0%, #10b981 100%)",
                    color: "#02160d",
                    boxShadow: "0 0 10px rgba(52, 211, 153, 0.45)",
                  }}
                >
                  <svg style={{ width: sz(11), height: sz(11) }} viewBox="0 0 24 24" fill="currentColor">
                    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                  </svg>
                </button>
              </form>
            </div>
          )}

          {/* Switch Mode Pill Hint on Scheduling / CRM tabs so user can hop straight back to chat */}
          {(activeWorkflowTab === "scheduling" || activeWorkflowTab === "crm") && (
            <div
              className="shrink-0 flex items-center justify-between"
              style={{
                padding: `${sz(4.5)} ${sz(10)} ${sz(2)}`,
                borderTop: `${sz(1)} solid rgba(110, 231, 183, 0.12)`,
                fontSize: sz(8),
                color: "#8fb8a6",
              }}
            >
              <span>StarX Sync Engine v2</span>
              <button
                type="button"
                onClick={() => onSelectTab("whatsapp")}
                className="cursor-pointer font-semibold text-emerald-300 hover:text-white"
              >
                Open Live Chat →
              </button>
            </div>
          )}

          {/* 5. Physical OS Home Indicator Bar */}
          <div
            aria-hidden="true"
            className="flex justify-center shrink-0"
            style={{ padding: `${sz(4)} 0 ${sz(4.5)}` }}
          >
            <div
              style={{
                width: sz(68),
                height: sz(3),
                borderRadius: "9999px",
                background: "rgba(226, 248, 236, 0.38)",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
