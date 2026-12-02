"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Scissors,
  Plus,
  Utensils,
  ChevronRight,
  RotateCcw,
  Send,
  Check,
  CalendarCheck,
  Sparkles,
  BookOpen,
  MessageSquare,
} from "lucide-react";
import { AI_NSFW_POLICY_REFUSAL, evaluateProhibitedSexualContent } from "../lib/ai/contentSafety";

type BusinessId = "salon" | "dental" | "restaurant";

interface ServiceItem {
  name: string;
  price: string;
  duration: string;
}

interface BusinessPreset {
  id: BusinessId;
  label: string;
  subtitle: string;
  studioName: string;
  greeting: string;
  prompts: string[];
  slots: string[];
  services: ServiceItem[];
  hours: string;
  extraFaq: string;
}

interface ChatMessage {
  id: string;
  sender: "ai" | "user";
  text: string;
  timestamp: string;
  slots?: string[];
  confirmedSlot?: string;
}

interface ActivityEntry {
  id: string;
  title: string;
  detail: string;
  kind: "delivered" | "booking" | "availability" | "processing" | "knowledge" | "received" | "ready";
  done: boolean;
}

const BUSINESS_PRESETS: Record<BusinessId, BusinessPreset> = {
  salon: {
    id: "salon",
    label: "Salon & spa",
    subtitle: "Bookings & services",
    studioName: "Luma Studio",
    greeting:
      "Hi! Welcome to Luma Studio. ✨ I'm your AI receptionist. Looking to book a service or ask a question?",
    prompts: ["Can I book a haircut?", "What are your prices?", "Are you open today?"],
    slots: ["2:00 PM", "4:30 PM", "6:00 PM"],
    services: [
      { name: "Precision Haircut & Finish", price: "$65", duration: "45 min" },
      { name: "Signature Blowout", price: "$48", duration: "35 min" },
      { name: "Custom Balayage", price: "$185", duration: "120 min" },
      { name: "Botanical Spa Facial", price: "$95", duration: "60 min" },
    ],
    hours: "We're open today from 9:00 AM – 7:30 PM with Senior Stylist Elena & Master Colorist Maya.",
    extraFaq: "Complimentary herbal tea and scalp massage are included with every studio visit.",
  },
  dental: {
    id: "dental",
    label: "Dental clinic",
    subtitle: "Appointments & FAQs",
    studioName: "Pearl Care Dental",
    greeting:
      "Hello! Welcome to Pearl Care Dental. 🦷 I can help book cleanings, share insurance details, or check urgent openings today.",
    prompts: ["Book a dental cleaning?", "Do you accept insurance?", "What are your hours?"],
    slots: ["10:30 AM", "1:15 PM", "4:00 PM"],
    services: [
      { name: "Routine Hygiene & Polish", price: "$110", duration: "45 min" },
      { name: "New Patient Exam + Digital X-Ray", price: "$145", duration: "60 min" },
      { name: "In-Clinic Whitening", price: "$260", duration: "75 min" },
      { name: "Urgent Same-Day Assessment", price: "$95", duration: "30 min" },
    ],
    hours: "Our clinic is open today from 8:00 AM – 6:30 PM, keeping two emergency slots reserved daily.",
    extraFaq: "We direct-bill all major PPO dental insurance plans including Delta, Cigna, MetLife, and Bupa.",
  },
  restaurant: {
    id: "restaurant",
    label: "Restaurant",
    subtitle: "Reservations & menu",
    studioName: "Vero Bistro",
    greeting:
      "Good evening! Welcome to Vero Bistro. 🍽️ Ask about our seasonal menu, dietary options, or reserve a table in seconds.",
    prompts: ["Reserve a table for 2?", "Any vegan options?", "Are you open tonight?"],
    slots: ["6:30 PM", "7:45 PM", "8:30 PM"],
    services: [
      { name: "Chef's 3-Course Tasting", price: "$68 / guest", duration: "90 min" },
      { name: "Handmade Truffle Tagliatelle", price: "$29", duration: "Main" },
      { name: "Wild Salmon & Herb Polenta", price: "$34", duration: "Main" },
      { name: "Charred Heirloom Risotto (Vegan)", price: "$26", duration: "GF / Vegan" },
    ],
    hours: "Kitchen & terrace bar are open tonight from 5:00 PM – 10:30 PM with indoor and heated patio seating.",
    extraFaq: "Our entire pasta and risotto selection has plant-based and gluten-free preparations available on request.",
  },
};

const BUSINESS_ORDER: BusinessId[] = ["salon", "dental", "restaurant"];

function StarXEmblem({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.5V21.5M2.5 12H21.5M5.2 5.2L18.8 18.8M18.8 5.2L5.2 18.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function createInitialMessages(preset: BusinessPreset): ChatMessage[] {
  return [
    {
      id: `${preset.id}-greeting`,
      sender: "ai",
      text: preset.greeting,
      timestamp: "StarX AI · now",
    },
  ];
}

function createInitialActivities(preset: BusinessPreset): ActivityEntry[] {
  return [
    {
      id: "act-init-ready",
      title: "Reply delivered",
      detail: "Simulated greeting ready",
      kind: "ready",
      done: true,
    },
    {
      id: "act-init-knowledge",
      title: "Business knowledge retrieval",
      detail: `${preset.studioName} catalog & hours loaded`,
      kind: "knowledge",
      done: true,
    },
  ];
}

function buildPlaygroundResponse(
  query: string,
  preset: BusinessPreset,
  bookedSlots: string[]
): {
  text: string;
  slots?: string[];
  activityDetail: { knowledge: string; availability: string };
} {
  const q = query.toLowerCase();
  const remainingSlots = preset.slots.filter((s) => !bookedSlots.includes(s));

  if (evaluateProhibitedSexualContent(query).blocked) {
    return {
      text: AI_NSFW_POLICY_REFUSAL,
      activityDetail: {
        knowledge: `${preset.studioName} AI acceptable use policy enforced`,
        availability: "Blocked prohibited content",
      },
    };
  }

  // Explicit attempt to pick an already confirmed slot in text -> duplicate-booking guard
  const matchedBookedSlot = bookedSlots.find((s) => q.includes(s.toLowerCase()));
  if (matchedBookedSlot) {
    return {
      text:
        remainingSlots.length > 0
          ? `That ${matchedBookedSlot} slot is already confirmed under your session — duplicate bookings are prevented automatically. Would you like an alternative opening?`
          : `All sample times for ${preset.studioName} are already confirmed! Use Reset demo anytime to test another booking flow.`,
      slots: remainingSlots.length > 0 ? preset.slots : undefined,
      activityDetail: {
        knowledge: `${preset.studioName} duplicate guard enforced`,
        availability: `${remainingSlots.length} open slot(s) remaining`,
      },
    };
  }

  // Services / pricing / menu / insurance / dietary
  if (
    q.includes("price") ||
    q.includes("cost") ||
    q.includes("much") ||
    q.includes("menu") ||
    q.includes("vegan") ||
    q.includes("insurance") ||
    q.includes("service")
  ) {
    const summary = preset.services
      .slice(0, 3)
      .map((s) => `${s.name} (${s.price})`)
      .join(" • ");
    const lead = q.includes("insurance") || q.includes("vegan") ? `${preset.extraFaq} ` : "";
    return {
      text: `${lead}Popular options at ${preset.studioName}: ${summary}. Would you like to lock a sample time below?`,
      slots: preset.slots,
      activityDetail: {
        knowledge: `Matched ${preset.services.length} services & FAQs`,
        availability: `${remainingSlots.length} example slots available`,
      },
    };
  }

  // Hours / open today / tonight
  if (q.includes("open") || q.includes("hour") || q.includes("today") || q.includes("tonight")) {
    return {
      text: `${preset.hours} Choose an open time below to confirm instantly:`,
      slots: preset.slots,
      activityDetail: {
        knowledge: `Verified ${preset.studioName} operating hours`,
        availability: `${remainingSlots.length} example slots available`,
      },
    };
  }

  // Booking / appointment / reservation / haircut / cleaning / table
  if (
    q.includes("book") ||
    q.includes("haircut") ||
    q.includes("clean") ||
    q.includes("reserve") ||
    q.includes("table") ||
    q.includes("slot") ||
    q.includes("time") ||
    q.includes("appointment") ||
    q.includes("schedule")
  ) {
    const noun =
      preset.id === "salon"
        ? "haircut"
        : preset.id === "dental"
          ? "dental cleaning"
          : "table reservation";

    if (remainingSlots.length === 0) {
      return {
        text: `All sample ${noun} slots in this simulation are already confirmed! Click "Reset demo" in the top right to run a fresh booking flow.`,
        slots: preset.slots,
        activityDetail: {
          knowledge: `${preset.studioName} conflict lock verified`,
          availability: "0 open slots remaining",
        },
      };
    }

    return {
      text: `Absolutely! Here are the available sample times. Choose one to confirm your ${noun}.`,
      slots: preset.slots,
      activityDetail: {
        knowledge: `${preset.studioName} booking rules checked`,
        availability: `${remainingSlots.length} example slots found`,
      },
    };
  }

  // Helpful fallback tailored to active business
  return {
    text: `Here is how ${preset.studioName} can help right now: ${preset.services[0].name} (${preset.services[0].price}) or ${preset.services[1].name} (${preset.services[1].price}). Pick an available sample slot to see live booking sync:`,
    slots: preset.slots,
    activityDetail: {
      knowledge: `Retrieved ${preset.studioName} assistant profile`,
      availability: `${remainingSlots.length} example slots ready`,
    },
  };
}

export function InteractiveAiPlayground() {
  const prefersReduced = useReducedMotion();
  const [selectedBusiness, setSelectedBusiness] = useState<BusinessId>("salon");
  const preset = BUSINESS_PRESETS[selectedBusiness];

  const [messages, setMessages] = useState<ChatMessage[]>(() => createInitialMessages(BUSINESS_PRESETS.salon));
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [activities, setActivities] = useState<ActivityEntry[]>(() =>
    createInitialActivities(BUSINESS_PRESETS.salon)
  );
  const [draft, setDraft] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [pipelineStatus, setPipelineStatus] = useState("Ready for the next message");
  const [messageCount, setMessageCount] = useState(1);
  const [bookingCount, setBookingCount] = useState(0);

  const threadRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const resetForBusiness = (bizId: BusinessId) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const nextPreset = BUSINESS_PRESETS[bizId];
    setSelectedBusiness(bizId);
    setMessages(createInitialMessages(nextPreset));
    setBookedSlots([]);
    setActivities(createInitialActivities(nextPreset));
    setDraft("");
    setIsTyping(false);
    setPipelineStatus("Ready for the next message");
    setMessageCount(1);
    setBookingCount(0);
  };

  const handleSendMessage = (raw: string) => {
    const clean = raw.trim();
    if (!clean || isTyping) return;
    if (timerRef.current) clearTimeout(timerRef.current);

    const activePreset = BUSINESS_PRESETS[selectedBusiness];
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: clean,
      timestamp: "You · now",
    };

    setMessages((prev) => [...prev, userMsg]);
    setDraft("");
    setIsTyping(true);
    setMessageCount((c) => c + 1);
    setPipelineStatus("AI processing enquiry...");

    const response = buildPlaygroundResponse(clean, activePreset, bookedSlots);

    setActivities([
      {
        id: `act-k-${Date.now()}`,
        title: "Business knowledge retrieval",
        detail: response.activityDetail.knowledge,
        kind: "knowledge",
        done: true,
      },
      {
        id: `act-p-${Date.now()}`,
        title: "AI processing",
        detail: "Intent & business context",
        kind: "processing",
        done: true,
      },
      {
        id: `act-r-${Date.now()}`,
        title: "Message received",
        detail: "WhatsApp simulation",
        kind: "received",
        done: true,
      },
    ]);

    const delayMs = prefersReduced ? 60 : 520;
    timerRef.current = setTimeout(() => {
      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        sender: "ai",
        text: response.text,
        timestamp: "StarX AI · now",
        slots: response.slots,
      };
      setIsTyping(false);
      setMessages((prev) => [...prev, botMsg]);
      setMessageCount((c) => c + 1);
      setPipelineStatus("Reply delivered • Awaiting selection");
      setActivities([
        {
          id: `act-d-${Date.now()}`,
          title: "Reply delivered",
          detail: "Simulated conversation",
          kind: "delivered",
          done: true,
        },
        {
          id: `act-a-${Date.now()}`,
          title: "Availability checked",
          detail: response.activityDetail.availability,
          kind: "availability",
          done: true,
        },
        {
          id: `act-p2-${Date.now()}`,
          title: "AI processing",
          detail: "Intent & business context",
          kind: "processing",
          done: true,
        },
        {
          id: `act-k2-${Date.now()}`,
          title: "Business knowledge retrieval",
          detail: response.activityDetail.knowledge,
          kind: "knowledge",
          done: true,
        },
        {
          id: `act-r2-${Date.now()}`,
          title: "Message received",
          detail: "WhatsApp simulation",
          kind: "received",
          done: true,
        },
      ]);
    }, delayMs);
  };

  const handleSelectSlot = (slot: string) => {
    if (isTyping) return;
    const activePreset = BUSINESS_PRESETS[selectedBusiness];

    // Duplicate-booking prevention guard
    if (bookedSlots.includes(slot)) {
      const remaining = activePreset.slots.filter((s) => !bookedSlots.includes(s));
      const guardMsg: ChatMessage = {
        id: `dup-${Date.now()}`,
        sender: "ai",
        text:
          remaining.length > 0
            ? `${slot} is already confirmed for this simulation — duplicate booking prevented. Choose another time if you need a second slot:`
            : `${slot} is already confirmed and all sample slots are locked. Click "Reset demo" to start a new booking.`,
        timestamp: "StarX AI · now",
        slots: remaining.length > 0 ? activePreset.slots : undefined,
      };
      setMessages((prev) => [...prev, guardMsg]);
      setMessageCount((c) => c + 1);
      setPipelineStatus(`Prevented duplicate lock on ${slot}`);
      return;
    }

    const userPick: ChatMessage = {
      id: `pick-${Date.now()}`,
      sender: "user",
      text: `Confirm ${slot}`,
      timestamp: "You · now",
    };

    const nextBooked = [...bookedSlots, slot];
    setBookedSlots(nextBooked);
    setMessages((prev) => [...prev, userPick]);
    setMessageCount((c) => c + 1);
    setIsTyping(true);
    setPipelineStatus(`Locking ${slot} on calendar...`);

    const delayMs = prefersReduced ? 60 : 420;
    timerRef.current = setTimeout(() => {
      const noun =
        activePreset.id === "salon"
          ? "appointment"
          : activePreset.id === "dental"
            ? "dental visit"
            : "table reservation";

      const confirmMsg: ChatMessage = {
        id: `conf-${Date.now()}`,
        sender: "ai",
        text: `Booking confirmed! Your ${noun} at ${activePreset.studioName} is locked for ${slot}. Calendar sync & WhatsApp confirmation sent.`,
        timestamp: "StarX AI · now",
        confirmedSlot: slot,
      };

      setIsTyping(false);
      setMessages((prev) => [...prev, confirmMsg]);
      setMessageCount((c) => c + 1);
      setBookingCount((b) => b + 1);
      setPipelineStatus(`Booking confirmed (${slot})`);
      setActivities([
        {
          id: `act-del-${Date.now()}`,
          title: "Reply delivered",
          detail: "Confirmation message sent",
          kind: "delivered",
          done: true,
        },
        {
          id: `act-bk-${Date.now()}`,
          title: "Booking confirmed",
          detail: `${slot} locked (conflict-free)`,
          kind: "booking",
          done: true,
        },
        {
          id: `act-av-${Date.now()}`,
          title: "Availability checked",
          detail: `${slot} reserved via calendar lock`,
          kind: "availability",
          done: true,
        },
        {
          id: `act-kn-${Date.now()}`,
          title: "Business knowledge retrieval",
          detail: `${activePreset.studioName} confirmation policy`,
          kind: "knowledge",
          done: true,
        },
        {
          id: `act-pr-${Date.now()}`,
          title: "AI processing",
          detail: "Booking intent validated",
          kind: "processing",
          done: true,
        },
        {
          id: `act-rc-${Date.now()}`,
          title: "Message received",
          detail: `Slot selection: ${slot}`,
          kind: "received",
          done: true,
        },
      ]);
    }, delayMs);
  };

  const renderBusinessIcon = (id: BusinessId, active: boolean) => {
    const colorClass = active ? "text-[#34d399]" : "text-emerald-300/75";
    if (id === "salon") return <Scissors className={`w-4 h-4 ${colorClass}`} />;
    if (id === "dental") return <Plus className={`w-4 h-4 stroke-[2.6] ${colorClass}`} />;
    return <Utensils className={`w-4 h-4 ${colorClass}`} />;
  };

  const renderActivityIcon = (kind: ActivityEntry["kind"]) => {
    switch (kind) {
      case "booking":
        return <CalendarCheck className="w-3.5 h-3.5 text-[#34d399]" />;
      case "availability":
        return <CalendarCheck className="w-3.5 h-3.5 text-emerald-300/90" />;
      case "knowledge":
        return <BookOpen className="w-3.5 h-3.5 text-emerald-300/85" />;
      case "processing":
        return <Sparkles className="w-3.5 h-3.5 text-[#34d399]" />;
      case "received":
        return <MessageSquare className="w-3.5 h-3.5 text-emerald-300/85" />;
      default:
        return <Check className="w-3.5 h-3.5 text-[#34d399]" />;
    }
  };

  return (
    <section
      id="scene-ai-playground"
      aria-labelledby="ai-playground-heading"
      className="relative py-14 sm:py-16 px-4 sm:px-6 lg:px-8 overflow-hidden"
    >
      {/* Subtle Sanctuary Environment Backdrop */}
      <img
        src="/assets/starx_clean_env.webp"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center opacity-[0.22]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 45% at 50% 24%, rgba(16, 185, 129, 0.14) 0%, transparent 72%), linear-gradient(180deg, rgba(2, 11, 8, 0.96) 0%, rgba(2, 11, 8, 0.72) 48%, rgba(2, 11, 8, 0.96) 100%)",
        }}
      />

      <div className="relative z-10 max-w-6xl mx-auto">
        {/* Section Heading */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0.9, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-2xl mx-auto mb-7 sm:mb-8"
        >
          <div className="inline-flex items-center gap-2.5 text-[11px] font-mono tracking-[0.2em] uppercase text-emerald-300/90 mb-3">
            <span>02 / EXPERIENCE</span>
            <span className="text-[#34d399] inline-block" aria-hidden="true">
              <StarXEmblem className="w-3 h-3" />
            </span>
          </div>

          <h2
            id="ai-playground-heading"
            className="text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.03em] leading-[1.03] text-white"
          >
            <span className="block">Don&apos;t just read it.</span>
            <span className="block text-[#28DFA0]">Talk to it.</span>
          </h2>

          <p className="mt-4 text-sm sm:text-base text-zinc-300/85 leading-relaxed max-w-xl mx-auto">
            Try a working interactive simulation. Choose a business, send a message, and see how automation can turn an enquiry into action.
          </p>
        </motion.div>

        {/* Main 3-Column Interactive Spatial Glass Window */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0.94, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="spatial-glass-card rounded-3xl overflow-hidden shadow-2xl border border-emerald-400/20"
        >
          {/* Window Top Bar */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-emerald-400/15 bg-[#03120c]/80">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-[#28DFA0] shadow-[0_0_10px_#28DFA0]" />
              <span className="text-sm font-medium text-white tracking-tight">StarX AI playground</span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-950/70 border border-emerald-400/25 text-emerald-200/85">
                Interactive demo
              </span>
            </div>

            <button
              type="button"
              id="playground-reset-btn"
              onClick={() => resetForBusiness(selectedBusiness)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-emerald-500/10 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset demo</span>
            </button>
          </div>

          {/* 3-Column Layout */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-y lg:divide-y-0 divide-emerald-400/15">
            {/* LEFT COLUMN: 01 / CHOOSE YOUR BUSINESS & 02 / TRY A PROMPT */}
            <div className="lg:col-span-3 p-4 sm:p-5 flex flex-col justify-between bg-[#03100a]/75">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-emerald-400/85 mb-3">
                  01 / CHOOSE YOUR BUSINESS
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2">
                  {BUSINESS_ORDER.map((id) => {
                    const item = BUSINESS_PRESETS[id];
                    const active = selectedBusiness === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        id={`pg-biz-${id}`}
                        onClick={() => resetForBusiness(id)}
                        className={`w-full rounded-xl px-3.5 py-3 text-left transition-all flex items-center justify-between gap-2 cursor-pointer border ${
                          active
                            ? "bg-emerald-900/35 border-emerald-400/55 shadow-[0_0_20px_rgba(40,223,160,0.14)]"
                            : "bg-[#051710]/70 border-white/[0.07] hover:border-emerald-400/30 hover:bg-emerald-950/50"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                              active
                                ? "bg-emerald-500/20 border-emerald-400/40"
                                : "bg-[#071f15] border-white/[0.08]"
                            }`}
                          >
                            {renderBusinessIcon(id, active)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{item.label}</div>
                            <div className="text-[11px] text-zinc-400 truncate">{item.subtitle}</div>
                          </div>
                        </div>
                        <ChevronRight
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active ? "text-[#34d399]" : "text-zinc-400"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Suggested Prompts */}
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-emerald-400/85 mt-5 mb-2.5">
                  02 / TRY A PROMPT
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2">
                  {preset.prompts.map((promptText, idx) => (
                    <button
                      key={`${preset.id}-prompt-${idx}`}
                      type="button"
                      onClick={() => handleSendMessage(promptText)}
                      disabled={isTyping}
                      className="w-full rounded-xl px-3.5 py-2.5 text-left text-xs text-emerald-100/90 hover:text-white bg-[#051811]/75 hover:bg-emerald-900/35 border border-white/[0.08] hover:border-emerald-400/40 transition-all cursor-pointer disabled:opacity-50"
                    >
                      {promptText} →
                    </button>
                  ))}
                </div>
              </div>

              {/* Simulation Disclosure Note */}
              <div className="mt-5 pt-3.5 border-t border-white/[0.07] flex items-start gap-2 text-[11px] text-zinc-400 leading-snug">
                <span className="text-[#34d399] font-bold shrink-0" aria-hidden="true">
                  ✳
                </span>
                <span>Sample data and scripted AI responses. No real messages or bookings are sent.</span>
              </div>
            </div>

            {/* CENTER COLUMN: INTERACTIVE WHATSAPP CONVERSATION */}
            <div className="lg:col-span-6 flex flex-col bg-[#020d09]/85 sx-pg-dot-grid">
              {/* Business Profile Header */}
              <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-emerald-400/15 bg-[#03110b]/90">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#28DFA0]/30 to-[#065f46]/50 border border-emerald-400/40 flex items-center justify-center text-[#8FFFD0] shrink-0 shadow-[0_0_14px_rgba(40,223,160,0.2)]">
                    <StarXEmblem className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div id="pg-business-header" className="text-sm font-semibold text-white truncate">
                      {preset.studioName}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-300/85">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#28DFA0]" />
                      <span>AI receptionist · Demo</span>
                    </div>
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-200/80 shrink-0">
                  <svg className="w-3.5 h-3.5 text-[#34d399]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 6.45 17.5 2 12.04 2Z" />
                  </svg>
                  <span>WhatsApp</span>
                </div>
              </div>

              {/* Conversation Thread */}
              <div
                ref={threadRef}
                id="pg-chat-thread"
                aria-live="polite"
                className="flex-1 h-[310px] sm:h-[344px] overflow-y-auto px-4 sm:px-5 py-4 space-y-3"
              >
                {messages.map((msg) => {
                  const isUser = msg.sender === "user";
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm leading-relaxed border ${
                          isUser
                            ? "max-w-[78%] rounded-tr-sm bg-[#125138]/90 border-emerald-300/35 text-white shadow-md"
                            : "max-w-[88%] rounded-tl-sm bg-[#092117]/90 border-emerald-400/20 text-zinc-100 shadow-md"
                        }`}
                      >
                        <p className="m-0">{msg.text}</p>

                        {/* Interactive Slot Pills inside AI Bubble */}
                        {msg.slots && msg.slots.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 mt-3">
                            {msg.slots.map((slot) => {
                              const isBooked = bookedSlots.includes(slot);
                              return (
                                <button
                                  key={`${msg.id}-${slot}`}
                                  type="button"
                                  data-pg-slot={slot}
                                  onClick={() => handleSelectSlot(slot)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-medium tabular-nums transition-all cursor-pointer border flex items-center gap-1.5 ${
                                    isBooked
                                      ? "bg-[#28DFA0]/25 border-[#28DFA0] text-emerald-100 shadow-[0_0_12px_rgba(40,223,160,0.28)]"
                                      : "bg-emerald-950/70 border-emerald-400/35 text-emerald-200 hover:bg-emerald-800/60 hover:border-emerald-300/70 hover:text-white"
                                  }`}
                                >
                                  {isBooked && <Check className="w-3 h-3 text-[#28DFA0]" />}
                                  <span>{isBooked ? `${slot} Confirmed` : slot}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {msg.confirmedSlot && (
                          <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/40 text-[11px] font-medium text-emerald-200 tabular-nums">
                            <Check className="w-3 h-3 text-[#28DFA0]" />
                            <span>Slot Locked: {msg.confirmedSlot}</span>
                          </div>
                        )}

                        <div
                          className={`mt-1.5 text-[10px] ${
                            isUser ? "text-emerald-200/80 text-right" : "text-zinc-400 text-right"
                          }`}
                        >
                          {msg.timestamp}
                          {isUser ? " ✓✓" : ""}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Animated AI Typing Indicator */}
                {isTyping && (
                  <div className="flex items-start" id="pg-typing-indicator">
                    <div className="rounded-2xl rounded-tl-sm bg-[#092117]/90 border border-emerald-400/25 px-4 py-3 inline-flex items-center gap-1.5">
                      <span className="sx-pg-typing-dot" />
                      <span className="sx-pg-typing-dot" style={{ animationDelay: "0.16s" }} />
                      <span className="sx-pg-typing-dot" style={{ animationDelay: "0.32s" }} />
                    </div>
                  </div>
                )}
              </div>

              {/* Message Composer Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage(draft);
                }}
                className="px-4 sm:px-5 py-3.5 border-t border-emerald-400/15 bg-[#03100a]/90 flex items-center gap-2.5"
              >
                <input
                  id="pg-chat-input"
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type a message..."
                  aria-label="Send a simulated customer message"
                  className="flex-1 min-w-0 h-10 rounded-xl px-4 text-xs sm:text-sm text-white placeholder-zinc-500 bg-[#051911]/90 border border-emerald-400/20 focus:outline-none focus:border-[#28DFA0]/70 transition-colors"
                />
                <button
                  type="submit"
                  id="pg-send-btn"
                  aria-label="Send message"
                  disabled={!draft.trim() || isTyping}
                  className="w-10 h-10 rounded-xl bg-[#28DFA0] hover:bg-[#3ee8ae] disabled:opacity-45 text-[#031a10] flex items-center justify-center shrink-0 transition-all cursor-pointer shadow-[0_0_18px_rgba(40,223,160,0.35)]"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>

            {/* RIGHT COLUMN: 03 / LIVE ACTIVITY */}
            <div className="lg:col-span-3 p-4 sm:p-5 flex flex-col justify-between bg-[#03100a]/75">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-emerald-400/85 mb-3">
                  03 / LIVE ACTIVITY
                </div>

                {/* StarX Intelligence Core Card */}
                <div className="rounded-xl p-3 bg-[#051811]/80 border border-emerald-400/20 flex items-center gap-3 mb-4">
                  <div className="relative w-9 h-9 rounded-full bg-emerald-950/90 border border-emerald-400/45 flex items-center justify-center text-[#28DFA0] shrink-0">
                    <span
                      className={`absolute inset-0 rounded-full border border-[#28DFA0]/50 ${
                        isTyping && !prefersReduced ? "animate-ping opacity-60" : "opacity-25"
                      }`}
                    />
                    <StarXEmblem className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">StarX Intelligence</div>
                    <div id="pg-pipeline-status" className="text-[11px] text-emerald-300/80 truncate">
                      {pipelineStatus}
                    </div>
                  </div>
                </div>

                {/* Activity Trace Steps */}
                <div id="pg-activity-list" className="space-y-1.5">
                  {activities.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl px-3 py-2 bg-[#051610]/70 border border-white/[0.06] flex items-start gap-2.5"
                    >
                      <div className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center shrink-0 mt-0.5">
                        {renderActivityIcon(entry.kind)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white leading-tight">{entry.title}</div>
                        <div className="text-[11px] text-zinc-400 leading-tight mt-0.5 truncate">
                          {entry.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Counters */}
              <div className="grid grid-cols-2 gap-2.5 pt-4 mt-4 border-t border-white/[0.07]">
                <div className="rounded-xl p-3 bg-[#051710]/85 border border-white/[0.07]">
                  <div className="text-[11px] text-zinc-400">Messages</div>
                  <div
                    id="pg-metric-messages"
                    className="text-2xl font-semibold text-white tabular-nums mt-0.5"
                  >
                    {messageCount}
                  </div>
                </div>
                <div className="rounded-xl p-3 bg-[#051710]/85 border border-white/[0.07]">
                  <div className="text-[11px] text-zinc-400">Bookings</div>
                  <div
                    id="pg-metric-bookings"
                    className="text-2xl font-semibold text-white tabular-nums mt-0.5"
                  >
                    {bookingCount}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
