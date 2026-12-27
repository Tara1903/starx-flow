"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CheckCircle2, PauseCircle, ShieldCheck } from "lucide-react";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

const PIPELINE_STAGES = [
  {
    step: "01",
    label: "Channel Intake",
    title: "Unified customer queue without scattered apps",
    detail:
      "Inbound questions arriving via Website Chat and verified Business Email land in a single workspace thread tied directly to customer history and previous bookings.",
    guardrail: "Meta App Review approved — each workspace connects its own authorized WhatsApp, Instagram, or Messenger account.",
  },
  {
    step: "02",
    label: "Grounded Knowledge",
    title: "Replies restricted to verified studio & clinic policy files",
    detail:
      "AI workers answer pricing, preparation rules, hours, and service durations solely from workspace documents uploaded and approved by your team.",
    guardrail: "Unlisted questions trigger structured clarification or escalate cleanly to human staff rather than guessing.",
  },
  {
    step: "03",
    label: "Slot Arbitration",
    title: "Two-way calendar locking prevents double-bookings",
    detail:
      "Before offering times, the workspace checks open intervals against synced Google Calendar or Microsoft Outlook schedules and enforces duration and buffer rules.",
    guardrail: "Booking reservations hold strict conflict locks rather than optimistic polling.",
  },
  {
    step: "04",
    label: "Operator Takeover",
    title: "Instant human override on every conversation",
    detail:
      "Any team member can pause automated replies with one click, respond directly from the Unified Inbox, and inspect the full trace of actions taken beforehand.",
    guardrail: "Human control overrides AI automation immediately across web and Android consoles.",
  },
] as const;

export function AboutClient() {
  const [activeStage, setActiveStage] = useState(0);
  const currentStage = PIPELINE_STAGES[activeStage];

  return (
    <div data-surface="light" className="bp-page">
      {/* 06A — Anthropic Warm Editorial Paper (#F0EEE6 / #FAF9F5 / #141413) */}
      <section className="bp-about-anthropic pt-28 pb-20 sm:pt-36 sm:pb-28 px-5 sm:px-8">
        <div className="max-w-[1180px] mx-auto space-y-20 sm:space-y-28">
          {/* Asymmetric Hero Composition (Left 48% Editorial / Right 48% Abstract Coordination SVG) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p
                style={{
                  margin: 0,
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  color: "#176B50",
                }}
              >
                About · StarX Flow
              </p>
              <h1
                style={{
                  margin: 0,
                  fontFamily: "var(--font-sx-serif), Georgia, serif",
                  fontWeight: 400,
                  fontSize: "clamp(40px, 5vw, 68px)",
                  lineHeight: 1.02,
                  letterSpacing: "-0.025em",
                  color: "#141413",
                  maxWidth: "15ch",
                }}
              >
                Software built around the <span style={{ fontStyle: "italic" }}>work between teams.</span>
              </h1>
              <p
                style={{
                  margin: 0,
                  fontSize: "clamp(16px, 1.3vw, 18.5px)",
                  lineHeight: 1.62,
                  color: "#3F3F46",
                  maxWidth: "52ch",
                }}
              >
                A customer sees one business. StarX Flow gives the people behind it an AI-powered Business Operating System unifying conversations, AI workers, scheduling, and CRM follow-through.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href="#architecture"
                  className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 min-h-[42px] text-xs font-medium text-[#F8FAFC] hover:opacity-95 transition-opacity"
                  style={{ background: "#176B50", textDecoration: "none" }}
                >
                  <span>Explore architecture</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </a>
                <Link
                  href="/product"
                  className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 min-h-[42px] text-xs font-medium border hover:bg-black/5 transition-colors"
                  style={{ color: "#141413", borderColor: "rgba(20, 20, 19, 0.16)", textDecoration: "none" }}
                >
                  <span>Platform overview</span>
                </Link>
              </div>
            </div>

            {/* Expressive Interactive Anthropic-Style Orchestration Illustration */}
            <div className="lg:col-span-6">
              <div
                className="rounded-3xl border p-5 sm:p-6 shadow-xs"
                style={{
                  background: "linear-gradient(160deg, #FAF9F5 0%, #F0EDE3 100%)",
                  borderColor: "rgba(20, 20, 19, 0.14)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono uppercase tracking-wider mb-3" style={{ color: "#57534E" }}>
                  <span>Orchestration Architecture</span>
                  <span>Human + AI Boundary · Stage {currentStage.step}</span>
                </div>
                <svg
                  viewBox="0 0 480 330"
                  className="w-full h-auto block select-none"
                  role="img"
                  aria-label="Expressive interactive orchestration schematic linking inbound channels and grounded knowledge through a central StarX workspace core into calendar locks and CRM records under human operator takeover control"
                >
                  <defs>
                    <pattern id="about-grid" width="22" height="22" patternUnits="userSpaceOnUse">
                      <circle cx="11" cy="11" r="1" fill="rgba(20, 20, 19, 0.11)" />
                    </pattern>
                    <radialGradient id="about-core-halo" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="rgba(23, 107, 80, 0.18)" />
                      <stop offset="55%" stopColor="rgba(14, 116, 144, 0.08)" />
                      <stop offset="100%" stopColor="rgba(23, 107, 80, 0)" />
                    </radialGradient>
                  </defs>
                  <rect width="480" height="330" rx="16" fill="url(#about-grid)" />

                  {/* Concentric Accountability Orbits & Architectural Sightlines */}
                  <circle cx="240" cy="176" r="134" fill="none" stroke="rgba(20, 20, 19, 0.08)" strokeWidth="1" strokeDasharray="3 5" />
                  <circle cx="240" cy="176" r="96" fill="none" stroke="rgba(20, 20, 19, 0.13)" strokeWidth="1" />
                  <circle cx="240" cy="176" r="78" fill="url(#about-core-halo)" />

                  {/* Background Signal Conduits + Expressive Multi-Hued Moving Flow Dash */}
                  <path
                    d="M 118 106 C 164 106, 174 162, 198 172"
                    fill="none"
                    stroke={activeStage === 0 ? "#0E7490" : "rgba(20, 20, 19, 0.24)"}
                    strokeWidth={activeStage === 0 ? 2.4 : 1.5}
                  />
                  <path
                    d="M 118 246 C 164 246, 174 190, 198 180"
                    fill="none"
                    stroke={activeStage === 1 ? "#4F46E5" : "rgba(20, 20, 19, 0.24)"}
                    strokeWidth={activeStage === 1 ? 2.4 : 1.5}
                  />
                  <path
                    d="M 282 172 C 306 162, 316 106, 362 106"
                    fill="none"
                    stroke={activeStage === 2 ? "#B45309" : "rgba(20, 20, 19, 0.24)"}
                    strokeWidth={activeStage === 2 ? 2.4 : 1.5}
                  />
                  <path
                    d="M 282 180 C 306 190, 316 246, 362 246"
                    fill="none"
                    stroke="rgba(20, 20, 19, 0.24)"
                    strokeWidth="1.5"
                  />
                  {/* Live Animated Flow Trace Overlays */}
                  <path
                    d="M 118 106 C 164 106, 174 162, 198 172"
                    fill="none"
                    stroke="#0E7490"
                    strokeWidth="2"
                    className="bp-svg-pulse"
                    opacity={activeStage === 0 ? 0.95 : 0.45}
                  />
                  <path
                    d="M 282 172 C 306 162, 316 106, 362 106"
                    fill="none"
                    stroke="#B45309"
                    strokeWidth="2"
                    className="bp-svg-pulse"
                    opacity={activeStage === 2 ? 0.95 : 0.45}
                  />

                  {/* Oversight Arch Line Connecting Operator Gate -> Core */}
                  <path
                    d="M 240 66 L 240 132"
                    fill="none"
                    stroke={activeStage === 3 ? "#176B50" : "#141413"}
                    strokeWidth={activeStage === 3 ? 2.4 : 1.5}
                    strokeDasharray="4 3"
                  />
                  <circle cx="240" cy="100" r="10" fill="#FAF9F5" stroke="#141413" strokeWidth="1.2" />
                  <path d="M 237 96 L 237 104 M 243 96 L 243 104" stroke="#141413" strokeWidth="1.6" strokeLinecap="round" />

                  {/* Top Human Override Gate (Interactive Stage 04) */}
                  <g
                    transform="translate(132, 18)"
                    onClick={() => setActiveStage(3)}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      width="216"
                      height="48"
                      rx="24"
                      fill="#141413"
                      stroke={activeStage === 3 ? "#34D399" : "rgba(255,255,255,0.22)"}
                      strokeWidth={activeStage === 3 ? 2.2 : 1}
                    />
                    <text x="108" y="21" textAnchor="middle" fill="#FAF9F5" fontSize="11.5" fontWeight="600">
                      Operator Takeover Gate
                    </text>
                    <text x="108" y="36" textAnchor="middle" fill="#A5E8CF" fontSize="9.5" fontFamily="monospace">
                      1-CLICK HUMAN PAUSE · OVERRIDE
                    </text>
                  </g>

                  {/* Center Coherent StarX Workspace Nexus */}
                  <g transform="translate(178, 132)">
                    <rect width="124" height="88" rx="22" fill="#F0EEE6" stroke="#176B50" strokeWidth="1.8" />
                    <rect x="6" y="6" width="112" height="76" rx="17" fill="#FFFFFF" stroke="rgba(20,20,19,0.10)" />
                    <text x="62" y="30" textAnchor="middle" fill="#176B50" fontSize="9.5" fontFamily="monospace" fontWeight="600">
                      WORKSPACE RLS
                    </text>
                    <text x="62" y="50" textAnchor="middle" fill="#141413" fontSize="14.5" fontWeight="700">
                      StarX Engine
                    </text>
                    <text x="62" y="68" textAnchor="middle" fill="#57534E" fontSize="9.5" fontFamily="monospace">
                      Single Context Thread
                    </text>
                  </g>

                  {/* Left Stage 01: Channel Intake (Interactive — Cyan) */}
                  <g
                    transform="translate(10, 72)"
                    onClick={() => setActiveStage(0)}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      width="120"
                      height="64"
                      rx="14"
                      fill="#FFFFFF"
                      stroke={activeStage === 0 ? "#0E7490" : "rgba(20,20,19,0.18)"}
                      strokeWidth={activeStage === 0 ? 2 : 1}
                    />
                    <text x="12" y="22" fill="#0E7490" fontSize="9" fontFamily="monospace">
                      01 · INTAKE
                    </text>
                    <text x="12" y="39" fill="#141413" fontSize="11.5" fontWeight="600">
                      Customer Queue
                    </text>
                    <text x="12" y="53" fill="#57534E" fontSize="9.5">
                      Web Chat · Email
                    </text>
                  </g>

                  {/* Left Stage 02: Grounded Knowledge (Interactive — Indigo) */}
                  <g
                    transform="translate(10, 214)"
                    onClick={() => setActiveStage(1)}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      width="120"
                      height="64"
                      rx="14"
                      fill="#FFFFFF"
                      stroke={activeStage === 1 ? "#4F46E5" : "rgba(20,20,19,0.18)"}
                      strokeWidth={activeStage === 1 ? 2 : 1}
                    />
                    <text x="12" y="22" fill="#4F46E5" fontSize="9" fontFamily="monospace">
                      02 · POLICY KB
                    </text>
                    <text x="12" y="39" fill="#141413" fontSize="11.5" fontWeight="600">
                      Policy Grounding
                    </text>
                    <text x="12" y="53" fill="#57534E" fontSize="9.5">
                      Verified Docs Only
                    </text>
                  </g>

                  {/* Right Stage 03: Calendar Lock (Interactive — Amber) */}
                  <g
                    transform="translate(350, 72)"
                    onClick={() => setActiveStage(2)}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      width="120"
                      height="64"
                      rx="14"
                      fill="#FFFFFF"
                      stroke={activeStage === 2 ? "#B45309" : "rgba(20,20,19,0.18)"}
                      strokeWidth={activeStage === 2 ? 2 : 1}
                    />
                    <text x="12" y="22" fill="#B45309" fontSize="9" fontFamily="monospace">
                      03 · ARBITRATE
                    </text>
                    <text x="12" y="39" fill="#141413" fontSize="11.5" fontWeight="600">
                      Calendar Lock
                    </text>
                    <text x="12" y="53" fill="#57534E" fontSize="9.5">
                      Google · Outlook
                    </text>
                  </g>

                  {/* Right CRM & Follow-up */}
                  <g transform="translate(350, 214)">
                    <rect width="120" height="64" rx="14" fill="#FFFFFF" stroke="rgba(20,20,19,0.18)" />
                    <text x="12" y="22" fill="#176B50" fontSize="9" fontFamily="monospace">
                      OUTCOME SYNC
                    </text>
                    <text x="12" y="39" fill="#141413" fontSize="11.5" fontWeight="600">
                      CRM &amp; Follow-up
                    </text>
                    <text x="12" y="53" fill="#57534E" fontSize="9.5">
                      Leads · Audit Trail
                    </text>
                  </g>
                </svg>
                <div className="mt-3 pt-2.5 border-t border-black/10 flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: "#57534E" }}>
                  <span>
                    Active focus: <strong style={{ color: "#141413" }}>{currentStage.label}</strong>
                  </span>
                  <span className="font-mono text-[10.5px]">Select any stage node to inspect</span>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive 4-Stage Accountable Execution Pipeline */}
          <div id="architecture" className="scroll-mt-28 bp-about-surface rounded-3xl p-6 sm:p-10 space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end border-b pb-6" style={{ borderColor: "rgba(20, 20, 19, 0.12)" }}>
              <div className="lg:col-span-7 space-y-2">
                <p
                  style={{
                    margin: 0,
                    fontFamily: "var(--font-sx-mono), monospace",
                    fontSize: "11px",
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    color: "#176B50",
                  }}
                >
                  Accountable execution pipeline
                </p>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: "var(--font-sx-serif), Georgia, serif",
                    fontWeight: 400,
                    fontSize: "clamp(28px, 3vw, 40px)",
                    lineHeight: 1.1,
                    color: "#141413",
                  }}
                >
                  One coherent workspace, <span style={{ fontStyle: "italic" }}>not stitched widgets.</span>
                </h2>
              </div>
              <p className="lg:col-span-5 text-sm leading-relaxed m-0" style={{ color: "#3F3F46" }}>
                Every customer thread moves through verifiable stages with strict workspace isolation and human override.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" role="tablist" aria-label="Execution architecture stages">
              {PIPELINE_STAGES.map((stage, idx) => {
                const active = activeStage === idx;
                const stageAccents = ["#0E7490", "#4F46E5", "#176B50", "#B45309"];
                const stAcc = stageAccents[idx % stageAccents.length];
                return (
                  <button
                    key={stage.step}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveStage(idx)}
                    className="rounded-xl p-4 text-left border transition-colors cursor-pointer space-y-1.5"
                    style={
                      active
                        ? { background: "#141413", color: "#F8FAFC", borderColor: "#141413" }
                        : { background: "#FAF9F5", color: "#141413", borderColor: "rgba(20, 20, 19, 0.14)" }
                    }
                  >
                    <div
                      style={{
                        fontFamily: "var(--font-sx-mono), monospace",
                        fontSize: "10.5px",
                        color: active ? "#34D399" : stAcc,
                      }}
                    >
                      STAGE {stage.step}
                    </div>
                    <div className="text-sm font-medium">{stage.label}</div>
                  </button>
                );
              })}
            </div>

            <div
              key={currentStage.step}
              className="rounded-2xl border p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
              style={{ background: "#F7F5EE", borderColor: "rgba(20, 20, 19, 0.12)" }}
              role="region"
              aria-live="polite"
            >
              <div className="lg:col-span-7 space-y-2">
                <span className="text-[11px] font-mono uppercase tracking-wider" style={{ color: "#176B50" }}>
                  Stage {currentStage.step} · {currentStage.label}
                </span>
                <h3 className="text-xl font-medium" style={{ color: "#141413" }}>
                  {currentStage.title}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "#3F3F46" }}>
                  {currentStage.detail}
                </p>
              </div>
              <div
                className="lg:col-span-5 rounded-xl p-4 border space-y-1.5"
                style={{ background: "#FFFFFF", borderColor: "rgba(20, 20, 19, 0.12)" }}
              >
                <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-wider" style={{ color: "#4F46E5" }}>
                  <ShieldCheck size={13} aria-hidden="true" />
                  <span>Architectural boundary</span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: "#3F3F46" }}>
                  {currentStage.guardrail}
                </p>
              </div>
            </div>
          </div>

          {/* 3 Distinct Editorial Principle Compositions (Avoiding Uniform Repeated Boxes) */}
          <div className="space-y-16">
            {/* Principle 01 — Editorial Typographic Contrast Statement */}
            <article className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start border-t pt-10" style={{ borderColor: "rgba(20, 20, 19, 0.14)" }}>
              <div className="lg:col-span-4 space-y-2">
                <span className="text-xs font-mono" style={{ color: "#0E7490" }}>
                  01 · GLOBAL SERVICE OPERATIONS
                </span>
                <h3
                  style={{
                    margin: 0,
                    fontFamily: "var(--font-sx-serif), Georgia, serif",
                    fontSize: "clamp(26px, 2.5vw, 34px)",
                    lineHeight: 1.12,
                    fontWeight: 400,
                    color: "#141413",
                  }}
                >
                  Built for service businesses worldwide
                </h3>
              </div>
              <div className="lg:col-span-8 space-y-5">
                <p className="text-base leading-relaxed" style={{ color: "#3F3F46" }}>
                  Across 19 industry categories and 153 business types, clinics, salons, fitness studios, educational teams, and local operators share the same bottleneck: customer requests arrive in one place while calendars, client records, intake forms, and follow-ups sit scattered across disconnected tools.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="border-l-2 pl-4 py-1 space-y-1" style={{ borderColor: "rgba(20, 20, 19, 0.18)" }}>
                    <div className="font-mono uppercase text-[10.5px]" style={{ color: "#52525B" }}>
                      Fragmented stack
                    </div>
                    <p style={{ color: "#52525B" }}>Manual copy-pasting between inboxes, paper waivers, and un-synced personal calendars.</p>
                  </div>
                  <div className="border-l-2 border-[#176B50] pl-4 py-1 space-y-1">
                    <div className="font-mono uppercase text-[10.5px]" style={{ color: "#176B50" }}>
                      StarX Flow workspace
                    </div>
                    <p style={{ color: "#141413" }}>Single conflict-locked schedule, shared inbox, knowledge base, and CRM pipeline.</p>
                  </div>
                </div>
              </div>
            </article>

            {/* Principle 02 — Interactive Oversight & Playground Control Visual */}
            <article className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center border-t pt-10" style={{ borderColor: "rgba(20, 20, 19, 0.14)" }}>
              <div className="lg:col-span-6 space-y-3">
                <span className="text-xs font-mono" style={{ color: "#4F46E5" }}>
                  02 · BOUNDARIES &amp; OVERSIGHT
                </span>
                <h3
                  style={{
                    margin: 0,
                    fontFamily: "var(--font-sx-serif), Georgia, serif",
                    fontSize: "clamp(26px, 2.5vw, 34px)",
                    lineHeight: 1.12,
                    fontWeight: 400,
                    color: "#141413",
                  }}
                >
                  AI with clear boundaries and human takeover
                </h3>
                <p className="text-base leading-relaxed" style={{ color: "#3F3F46" }}>
                  Automation earns trust only when operators can inspect what an AI worker knows, test policy changes safely inside the Playground prior to publishing, and step into any live thread without delay.
                </p>
              </div>
              <div className="lg:col-span-6 rounded-2xl border p-5 space-y-3" style={{ background: "#FAF9F5", borderColor: "rgba(20, 20, 19, 0.14)" }}>
                <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "rgba(20, 20, 19, 0.12)" }}>
                  <span className="text-xs font-medium" style={{ color: "#141413" }}>
                    Thread Control Mode
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#ECFDF5] text-[#176B50]">
                    <PauseCircle size={12} aria-hidden="true" />
                    Operator override enabled
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="rounded-lg p-2.5" style={{ background: "#FFFFFF", border: "1px solid rgba(20, 20, 19, 0.12)" }}>
                    <div className="font-mono text-[10px]" style={{ color: "#0E7490" }}>Sandbox</div>
                    <div className="font-medium mt-0.5" style={{ color: "#141413" }}>Playground test</div>
                  </div>
                  <div className="rounded-lg p-2.5" style={{ background: "#FFFFFF", border: "1px solid rgba(20, 20, 19, 0.12)" }}>
                    <div className="font-mono text-[10px]" style={{ color: "#4F46E5" }}>Scope</div>
                    <div className="font-medium mt-0.5" style={{ color: "#141413" }}>Grounded KB only</div>
                  </div>
                  <div className="rounded-lg p-2.5" style={{ background: "#141413", color: "#F8FAFC" }}>
                    <div className="font-mono text-[10px] text-[#34D399]">Manual</div>
                    <div className="font-medium mt-0.5">1-click pause</div>
                  </div>
                </div>
              </div>
            </article>

            {/* Principle 03 — Honest Engineering Commitment Ledger */}
            <article className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start border-t border-b py-10" style={{ borderColor: "rgba(20, 20, 19, 0.14)" }}>
              <div className="lg:col-span-5 space-y-3">
                <span className="text-xs font-mono" style={{ color: "#B45309" }}>
                  03 · ENGINEERING TRANSPARENCY
                </span>
                <h3
                  style={{
                    margin: 0,
                    fontFamily: "var(--font-sx-serif), Georgia, serif",
                    fontSize: "clamp(26px, 2.5vw, 34px)",
                    lineHeight: 1.12,
                    fontWeight: 400,
                    color: "#141413",
                  }}
                >
                  Honest engineering over inflated promises
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "#3F3F46" }}>
                  We separate platform approval from individual workspace account connections, enforce tenant isolation at the database layer, and keep subscription terms flat with zero per-booking commissions.
                </p>
              </div>
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  ["Tenant Isolation", "PostgreSQL Row Level Security enforces workspace scope server-side.", "#176B50"],
                  ["Channel Honesty", "Platform approval is tracked separately from each workspace's connected Web Chat, Email, WhatsApp, Instagram, Messenger, and Calendar accounts.", "#0E7490"],
                  ["Calendar Accuracy", "Google Calendar OAuth verification and encrypted token custody protect schedules.", "#4F46E5"],
                  ["Flat Subscriptions", "Explore plans and usage caps separately on Pricing without hidden commissions.", "#B45309"],
                ].map(([head, text, badgeClr]) => (
                  <div key={head} className="rounded-xl p-4 border" style={{ background: "#FAF9F5", borderColor: "rgba(20, 20, 19, 0.12)" }}>
                    <div className="flex items-center gap-1.5 font-medium" style={{ color: "#141413" }}>
                      <CheckCircle2 size={13} color={badgeClr} aria-hidden="true" />
                      <span>{head}</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed" style={{ color: "#3F3F46" }}>
                      {text}
                    </p>
                  </div>
                ))}
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 06B — Mercury Indigo-Slate Governance & Directory Band */}
      <section className="bp-about-mercury py-20 sm:py-24 pb-32 sm:pb-24 px-5 sm:px-8 border-t border-black/10">
        <div className="max-w-[1180px] mx-auto space-y-10">
          <div className="bp-about-mercury-card rounded-2xl p-7 sm:p-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div>
              <p
                style={{
                  margin: 0,
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "#4F46E5",
                }}
              >
                Brand &amp; Product
              </p>
              <p className="text-base font-medium mt-1" style={{ color: "#171721" }}>
                StarX Flow
              </p>
              <p className="text-sm mt-1" style={{ color: "#4B5563" }}>
                AI-powered Business Operating System for service businesses worldwide.
              </p>
            </div>

            <div>
              <p
                style={{
                  margin: 0,
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "#0E7490",
                }}
              >
                Founder &amp; Operations
              </p>
              <p className="text-base font-medium mt-1" style={{ color: "#171721" }}>
                Tara Singh
              </p>
              <p className="text-sm mt-1" style={{ color: "#4B5563" }}>
                Building unified customer operations across web chat, email, calendars, and CRM workflows.
              </p>
            </div>

            <div>
              <p
                style={{
                  margin: 0,
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "#176B50",
                }}
              >
                Direct Correspondence
              </p>
              <p className="text-sm mt-1" style={{ color: "#171721" }}>
                Engineering, security, and merchant support
              </p>
              <a
                href={getSupportMailto()}
                className="inline-block text-sm hover:underline mt-1"
                style={{ color: "#176B50" }}
              >
                {SUPPORT_EMAIL}
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              ["Platform overview", "Explore capabilities and Unified Inbox", "/product"],
              ["Security & privacy", "Review isolation and GDPR controls", "/security"],
              ["Transparent pricing", "Compare workspace tiers and quotas", "/pricing"],
              ["Book a demo", "Arrange a guided product walkthrough", "/demo"],
            ].map(([title, desc, href]) => (
              <Link
                key={href}
                href={href}
                className="bp-about-mercury-card rounded-2xl p-6 flex flex-col justify-between gap-4 transition-transform hover:-translate-y-0.5"
                style={{ textDecoration: "none" }}
              >
                <div>
                  <h3 className="text-base font-medium" style={{ color: "#171721" }}>
                    {title}
                  </h3>
                  <p className="text-sm mt-1" style={{ color: "#4B5563" }}>
                    {desc}
                  </p>
                </div>
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-medium"
                  style={{ color: "#176B50" }}
                >
                  <span>Open</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-black/10">
            <p className="text-sm" style={{ color: "#4B5563" }}>
              Questions about onboarding, workspace boundaries, or deployment?
            </p>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-medium text-white hover:opacity-95 transition-opacity"
              style={{ background: "#176B50", textDecoration: "none" }}
            >
              <span>Contact engineering team</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
