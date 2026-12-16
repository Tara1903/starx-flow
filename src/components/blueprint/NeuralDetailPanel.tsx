"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, CheckCircle2, Clock, PauseCircle, Play, Sparkles, X } from "lucide-react";
import { JUNCTION_DETAILS, JUNCTION_ORDER, type JunctionId } from "./neuralExplorerCatalog";
import { STARX_REGION_COLORS } from "@/lib/brand/tokens";
import { useDemoBusiness } from "@/components/flagship/DemoBusinessContext";

export type DetailAnimPhase = "opening" | "open" | "switching" | "closing";

interface NeuralDetailPanelProps {
  junctionId: JunctionId;
  phase: DetailAnimPhase;
  originPx: { x: number; y: number };
  reducedMotion: boolean;
  onClose: () => void;
  onContinueWebsite: () => void;
  onSelectJunction: (nextId: JunctionId) => void;
}

function VariantShowcase({ specId }: { specId: JunctionId }) {
  const spec = JUNCTION_DETAILS[specId];
  const { scenario, humanTakeover, setHumanTakeover } = useDemoBusiness();

  const [coreRequestIdx, setCoreRequestIdx] = useState(0);
  const [aiScopeIdx, setAiScopeIdx] = useState(0);
  const [selectedChannelIdx, setSelectedChannelIdx] = useState(0);
  const [selectedCrmIdx, setSelectedCrmIdx] = useState(0);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(1);
  const [taskStatuses, setTaskStatuses] = useState<readonly string[]>(["Queued", "In Review", "Ready"]);
  const [ruleStep, setRuleStep] = useState(0);
  const [kbIdx, setKbIdx] = useState(0);
  const [analyticsTab, setAnalyticsTab] = useState(0);

  switch (spec.layoutVariant) {
    case "orchestration-hub": {
      const requests: readonly { label: string; activeModules: readonly string[]; outcome: string }[] = [
        { label: "Booking request", activeModules: ["Channels", "Knowledge", "Shared Core", "Booking & CRM"], outcome: "Checks stylist hours & reserves Saturday open slot." },
        { label: "Policy question", activeModules: ["Channels", "Knowledge", "Shared Core"], outcome: "Answers strictly from verified cancellation rules." },
        { label: "Complex exception", activeModules: ["Channels", "Shared Core", "Team Takeover"], outcome: "Pauses automation & hands context directly to staff." },
      ];
      const req = requests[coreRequestIdx];
      return (
        <div className="bp-detail-visual">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="bp-detail-visual-head">Select an incoming signal to trace active modules</div>
            <span className="text-[10px] font-mono text-[#A5E8CF]">Illustrative routing</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {requests.map((r, i) => (
              <button
                key={r.label}
                type="button"
                onClick={() => setCoreRequestIdx(i)}
                className="bp-detail-mini-btn"
                data-selected={coreRequestIdx === i ? "true" : "false"}
              >
                {r.label}
              </button>
            ))}
          </div>
          <svg
            viewBox="0 0 360 118"
            className="bp-detail-svg"
            aria-label="Intelligence core routing inbound signal to policy grounding and action dispatch"
          >
            <defs>
              <linearGradient id="hubBeam" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.92" />
                <stop offset="50%" stopColor="#34D399" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#F2D6A0" stopOpacity="0.92" />
              </linearGradient>
            </defs>
            <path d="M 38 30 C 110 30, 128 59, 180 59" stroke="url(#hubBeam)" strokeWidth={2} fill="none" />
            <path d="M 38 88 C 110 88, 128 59, 180 59" stroke="url(#hubBeam)" strokeWidth={req.activeModules.includes("Knowledge") ? 2 : 0.8} opacity={req.activeModules.includes("Knowledge") ? 1 : 0.35} fill="none" />
            <path d="M 180 59 C 232 59, 250 30, 322 30" stroke="url(#hubBeam)" strokeWidth={req.activeModules.includes("Booking & CRM") ? 2 : 0.8} opacity={req.activeModules.includes("Booking & CRM") ? 1 : 0.35} fill="none" />
            <path d="M 180 59 C 232 59, 250 88, 322 88" stroke="url(#hubBeam)" strokeWidth={req.activeModules.includes("Team Takeover") ? 2 : 0.8} opacity={req.activeModules.includes("Team Takeover") ? 1 : 0.35} fill="none" />
            <circle cx="38" cy="30" r="5" fill="#67E8F9" />
            <circle cx="38" cy="88" r="5" fill="#D3C5E8" opacity={req.activeModules.includes("Knowledge") ? 1 : 0.4} />
            <circle cx="180" cy="59" r="14" fill="rgba(52,211,153,0.18)" stroke="#34D399" strokeWidth="1.5" />
            <circle cx="180" cy="59" r="5" fill="#34D399" />
            <circle cx="322" cy="30" r="5" fill="#F2D6A0" opacity={req.activeModules.includes("Booking & CRM") ? 1 : 0.4} />
            <circle cx="322" cy="88" r="5" fill="#A5E8CF" opacity={req.activeModules.includes("Team Takeover") ? 1 : 0.4} />
            <text x="52" y="34" fill="#EFF8F3" fontSize="9.5">Channels</text>
            <text x="52" y="92" fill="#EFF8F3" fontSize="9.5" opacity={req.activeModules.includes("Knowledge") ? 1 : 0.5}>Knowledge</text>
            <text x="180" y="90" textAnchor="middle" fill="#34D399" fontSize="9.5" fontWeight="600">Shared Core</text>
            <text x="308" y="34" textAnchor="end" fill="#EFF8F3" fontSize="9.5" opacity={req.activeModules.includes("Booking & CRM") ? 1 : 0.5}>Booking &amp; CRM</text>
            <text x="308" y="92" textAnchor="end" fill="#EFF8F3" fontSize="9.5" opacity={req.activeModules.includes("Team Takeover") ? 1 : 0.5}>Team Takeover</text>
          </svg>
          <p className="m-0 text-[12px] text-[#DDF7EC]">{req.outcome}</p>
        </div>
      );
    }

    case "channel-matrix": {
      const ch = spec.subCapabilities[selectedChannelIdx] ?? spec.subCapabilities[0];
      return (
        <div className="bp-detail-visual">
          <div className="bp-detail-visual-head">Verified intake convergence · select a source</div>
          <div className="bp-detail-channel-list">
            {spec.subCapabilities.map((item, idx) => {
              const live = item.status === "Available";
              const isSelected = selectedChannelIdx === idx;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setSelectedChannelIdx(idx)}
                  className="bp-detail-channel-row text-left w-full cursor-pointer"
                  data-selected={isSelected ? "true" : "false"}
                >
                  <div>
                    <div className="bp-detail-channel-name">{item.name}</div>
                    <div className="bp-detail-channel-note">{item.note}</div>
                  </div>
                  <span className={live ? "bp-detail-badge-live" : "bp-detail-badge-pending"}>
                    {item.status}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="text-[11.5px] text-[#CBD5E1] pt-1">
            Selected channel: <strong className="text-white">{ch.name}</strong> —{" "}
            {ch.status === "Available"
              ? "Commercially active per workspace setup and queued into Unified Inbox."
              : "Implementation prepared; awaits external Meta App Review before activation."}
          </div>
        </div>
      );
    }

    case "inbox-stream":
      return (
        <div className="bp-detail-visual">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="bp-detail-visual-head">
              Thread preview · {scenario.sampleCustomerName} (Sample)
            </div>
            <button
              type="button"
              onClick={() => setHumanTakeover(!humanTakeover)}
              className="bp-detail-mini-btn"
              data-selected={humanTakeover ? "true" : "false"}
            >
              {humanTakeover ? (
                <><Play size={11} aria-hidden="true" /> Resume AI demo</>
              ) : (
                <><PauseCircle size={11} aria-hidden="true" /> Take over thread</>
              )}
            </button>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/40 p-3 space-y-2">
            <div className="text-[11.5px] text-zinc-200">
              <strong className="text-[#67E8F9]">{scenario.sampleCustomerName}:</strong> {scenario.inquiryMessage}
            </div>
            <div className="text-[11.5px] text-[#DDF7EC] border-t border-white/10 pt-2">
              <strong className={humanTakeover ? "text-[#FBBF24]" : "text-[#34D399]"}>
                {humanTakeover ? "Human Operator (AI paused):" : "AI Receptionist (KB grounded):"}
              </strong>{" "}
              {humanTakeover ? scenario.humanTakeoverReply : scenario.aiPreparedReply}
            </div>
          </div>
        </div>
      );

    case "ai-pipeline": {
      const modes = [
        {
          label: "Grounded knowledge",
          action: "Reads verified catalog & cancellation policies",
          sample: scenario.knowledgeFacts[0],
        },
        {
          label: "Permitted calendar check",
          action: "Queries Google/Outlook availability safely",
          sample: `Offers open slot (${scenario.calendarSlots.find((s) => s.status === "Open")?.label ?? "Sat 11:30 AM"}) with buffer enforced.`,
        },
        {
          label: "Escalation rule",
          action: "Yields cleanly on out-of-scope exceptions",
          sample: scenario.safetyGuardrail,
        },
      ] as const;
      const cur = modes[aiScopeIdx];
      return (
        <div className="bp-detail-visual">
          <div className="bp-detail-visual-head">Configure knowledge &amp; permitted actions (illustrative)</div>
          <div className="flex flex-wrap gap-1.5">
            {modes.map((m, i) => (
              <button
                key={m.label}
                type="button"
                onClick={() => setAiScopeIdx(i)}
                className="bp-detail-mini-btn"
                data-selected={aiScopeIdx === i ? "true" : "false"}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="rounded-lg border border-white/10 bg-black/40 p-3 space-y-1">
            <div className="text-[11px] font-mono text-[#A5E8CF] uppercase">{cur.action}</div>
            <p className="m-0 text-[12px] text-white leading-relaxed">{cur.sample}</p>
          </div>
        </div>
      );
    }

    case "knowledge-grounding": {
      const qas = [
        {
          q: "What are your cancellation terms?",
          grounded: true,
          source: "Studio Policy Document · Verified",
          answer: scenario.knowledgeFacts[1] ?? "24-hour advance notice policy retrieved cleanly.",
        },
        {
          q: "Which services & durations apply?",
          grounded: true,
          source: "Services Catalog · Synced",
          answer: scenario.knowledgeFacts[0],
        },
        {
          q: "Do you offer unverified exceptions?",
          grounded: false,
          source: "Knowledge Gap Alert Logged",
          answer: "No unverified doc matched — flagged for team review rather than guessing an answer.",
        },
      ] as const;
      const activeQa = qas[kbIdx];
      return (
        <div className="bp-detail-visual">
          <div className="bp-detail-visual-head">Select a customer question to inspect source matching</div>
          <div className="flex flex-wrap gap-1.5">
            {qas.map((item, i) => (
              <button
                key={item.q}
                type="button"
                onClick={() => setKbIdx(i)}
                className="bp-detail-mini-btn"
                data-selected={kbIdx === i ? "true" : "false"}
              >
                {item.q}
              </button>
            ))}
          </div>
          <div className="rounded-lg border border-white/10 bg-black/40 p-3 space-y-1">
            <div className="text-[10.5px] font-mono" style={{ color: activeQa.grounded ? "#34D399" : "#FBBF24" }}>
              {activeQa.source}
            </div>
            <p className="m-0 text-[12px] text-white leading-relaxed">{activeQa.answer}</p>
          </div>
        </div>
      );
    }

    case "booking-flow": {
      const activeSlot = scenario.calendarSlots[selectedSlotIdx] ?? scenario.calendarSlots[0];
      return (
        <div className="bp-detail-visual">
          <div className="bp-detail-visual-head">Select a sample slot · conflict check enabled</div>
          <div className="bp-detail-slot-grid">
            {scenario.calendarSlots.map((slot, i) => {
              const isBusy = slot.status === "Busy";
              return (
                <button
                  key={slot.label}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setSelectedSlotIdx(i)}
                  className="bp-detail-slot-cell text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  data-locked={selectedSlotIdx === i && !isBusy ? "true" : "false"}
                >
                  <span className="bp-detail-slot-time">
                    {slot.label} · {slot.status}
                  </span>
                  <p>{slot.staffOrResource}</p>
                </button>
              );
            })}
          </div>
          <div className="text-[11.5px] text-[#CBD5E1]">
            Selection: <strong className="text-[#34D399]">{activeSlot.label}</strong> ({activeSlot.staffOrResource}).{" "}
            Conflict checks verify external free/busy windows and exclusion locks help prevent overlapping database commits.
          </div>
        </div>
      );
    }

    case "handoff-timeline":
      return (
        <div className="bp-detail-visual">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="bp-detail-visual-head">Live operator takeover demonstration</div>
            <button
              type="button"
              onClick={() => setHumanTakeover(!humanTakeover)}
              className="bp-detail-mini-btn"
              data-selected={humanTakeover ? "true" : "false"}
            >
              {humanTakeover ? "Return to AI preview" : "Take over conversation"}
            </button>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/40 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span style={{ color: humanTakeover ? "#FBBF24" : "#34D399" }}>
                {humanTakeover ? "STATE: STAFF CONTROL ACTIVE (AI PAUSED)" : "STATE: AI ASSISTED (MONITORED)"}
              </span>
              <span className="text-zinc-400">{scenario.sampleBusinessName}</span>
            </div>
            <p className="m-0 text-[12px] text-white">
              {humanTakeover ? scenario.humanTakeoverReply : scenario.aiPreparedReply}
            </p>
          </div>
        </div>
      );

    case "crm-records": {
      const sampleInquiries = [
        { name: scenario.sampleCustomerName, channel: "Web Chat", stage: scenario.crmRecord.stage, note: scenario.crmRecord.nextFollowUp },
        { name: "Robin Taylor (Sample)", channel: "Business Email", stage: "Duplicate Checked", note: "Merged secondary email contact cleanly without duplicate rows." },
        { name: "Morgan Park (Sample)", channel: "Web Chat", stage: "Stale Lead Alert (>48h)", note: "Flagged for team follow-up via saved CRM filter." },
      ] as const;
      const rec = sampleInquiries[selectedCrmIdx];
      return (
        <div className="bp-detail-visual">
          <div className="bp-detail-visual-head">Select an inquiry to inspect its CRM lead card</div>
          <div className="flex flex-wrap gap-1.5">
            {sampleInquiries.map((inq, idx) => (
              <button
                key={inq.name}
                type="button"
                onClick={() => setSelectedCrmIdx(idx)}
                className="bp-detail-mini-btn"
                data-selected={selectedCrmIdx === idx ? "true" : "false"}
              >
                {inq.name}
              </button>
            ))}
          </div>
          <div className="bp-detail-ledger">
            <div className="bp-detail-ledger-row">
              <span className="bp-detail-ledger-key">Pipeline stage</span>
              <span className="bp-detail-ledger-val">{rec.stage}</span>
            </div>
            <div className="bp-detail-ledger-row">
              <span className="bp-detail-ledger-key">Intake channel</span>
              <span className="bp-detail-ledger-val">{rec.channel}</span>
            </div>
            <div className="bp-detail-ledger-row">
              <span className="bp-detail-ledger-key">Follow-up status</span>
              <span className="bp-detail-ledger-val">{rec.note}</span>
            </div>
          </div>
        </div>
      );
    }

    case "task-board": {
      const items = [
        { title: "Prepare client intake checklist", owner: "Front Desk" },
        { title: "Confirm supplier stock allocation", owner: "Operations" },
        { title: "Service Order #SX-104 (Unpaid)", owner: "Assigned Staff" },
      ] as const;
      const cycleStatus = (idx: number) => {
        const order = ["Queued", "In Review", "Ready"];
        setTaskStatuses((prev) =>
          prev.map((s, i) => (i === idx ? order[(order.indexOf(s) + 1) % order.length] : s)),
        );
      };
      return (
        <div className="bp-detail-visual">
          <div className="bp-detail-visual-head">Interactive task &amp; order status · click any item to advance</div>
          <div className="bp-detail-kanban">
            {items.map((item, i) => (
              <button
                key={item.title}
                type="button"
                onClick={() => cycleStatus(i)}
                className="bp-detail-kanban-col text-left cursor-pointer"
              >
                <div className="bp-detail-kanban-head">
                  <span className="bp-detail-kanban-dot" data-col={i} />
                  <span>{taskStatuses[i]}</span>
                </div>
                <p className="bp-detail-kanban-desc font-medium text-white">{item.title}</p>
                <span className="text-[10px] font-mono text-zinc-400">Owner: {item.owner}</span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    case "rule-builder":
      return (
        <div className="bp-detail-visual">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="bp-detail-visual-head">Trigger → condition → action rule test</div>
            <button
              type="button"
              onClick={() => setRuleStep((s) => (s + 1) % 3)}
              className="bp-detail-mini-btn"
              data-selected="true"
            >
              <Play size={11} aria-hidden="true" /> Run step {ruleStep + 1}/3
            </button>
          </div>
          <div className="bp-detail-rule-flow">
            {spec.workflowSteps.map((step, i) => (
              <React.Fragment key={step.label}>
                <div
                  className="bp-detail-rule-node"
                  style={
                    ruleStep === i
                      ? { borderColor: "rgba(52, 211, 153, 0.72)", background: "rgba(23, 107, 80, 0.24)" }
                      : undefined
                  }
                >
                  <span>{i === 0 ? "IF" : i === 1 ? "CHECK" : "THEN"}</span>
                  <strong>{step.label}</strong>
                  <small>{step.detail}</small>
                </div>
                {i < spec.workflowSteps.length - 1 && (
                  <ArrowRight size={13} className="bp-detail-rule-arrow" aria-hidden="true" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      );

    case "telemetry-grid":
    default: {
      const views = [
        { label: "Channel Mix", rows: [["Web Chat Widget", "Active · Primary"], ["Verified Business Email", "Configured DNS"], ["Meta Channels", "Pending App Review"]] },
        { label: "AI Activity Log", rows: [["KB retrieval turns", "Document sourced"], ["Calendar checks", "Conflict verified"], ["Human overrides", "Audit stamped"]] },
        { label: "Integration Health", rows: [["Google Calendar OAuth", "Healthy"], ["Email Webhooks (Svix)", "Signed OK"], ["Workspace Credits", "Flat monthly quota"]] },
      ] as const;
      const curView = views[analyticsTab];
      return (
        <div className="bp-detail-visual">
          <div className="bp-detail-visual-head">Sample operational views (illustrative state only)</div>
          <div className="flex flex-wrap gap-1.5">
            {views.map((v, i) => (
              <button
                key={v.label}
                type="button"
                onClick={() => setAnalyticsTab(i)}
                className="bp-detail-mini-btn"
                data-selected={analyticsTab === i ? "true" : "false"}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="bp-detail-ledger">
            {curView.rows.map(([k, v]) => (
              <div key={k} className="bp-detail-ledger-row">
                <span className="bp-detail-ledger-key">{k}</span>
                <span className="bp-detail-ledger-val">{v}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }
  }
}

export function NeuralDetailPanel({
  junctionId,
  phase,
  originPx: _originPx,
  reducedMotion,
  onClose,
  onContinueWebsite,
  onSelectJunction,
}: NeuralDetailPanelProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const spec = JUNCTION_DETAILS[junctionId];
  const curIdx = JUNCTION_ORDER.indexOf(junctionId);
  const prevId = JUNCTION_ORDER[(curIdx - 1 + JUNCTION_ORDER.length) % JUNCTION_ORDER.length];
  const nextId = JUNCTION_ORDER[(curIdx + 1) % JUNCTION_ORDER.length];
  const regionTokens = STARX_REGION_COLORS[junctionId];
  void _originPx;

  useEffect(() => {
    const t = window.setTimeout(() => {
      closeBtnRef.current?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(t);
  }, [junctionId]);

  const staggerOpen = phase === "open";

  return (
    <div
      className="bp-detail-inline"
      role="region"
      aria-labelledby="bp-detail-title"
      data-phase={phase}
      style={
        {
          "--sf-region-accent": regionTokens.hex,
          "--sf-region-ink": regionTokens.ink,
        } as React.CSSProperties
      }
    >
      <div
        className="bp-detail-surface"
        style={
          reducedMotion
            ? { opacity: phase === "closing" ? 0 : 1 }
            : {
                opacity: phase === "closing" ? 0 : 1,
                transform: phase === "opening" ? "translateY(10px)" : phase === "closing" ? "translateY(6px)" : "translateY(0)",
              }
        }
      >
        <div className="bp-detail-scroll">
          <div className="bp-detail-topbar">
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              className="bp-detail-back-btn"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back to Network</span>
            </button>

            <div className="bp-detail-nav-pair">
              <button
                type="button"
                onClick={() => onSelectJunction(prevId)}
                className="bp-detail-step-btn"
                aria-label={`Previous junction: ${JUNCTION_DETAILS[prevId].title}`}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectJunction(nextId)}
                className="bp-detail-step-btn"
                aria-label={`Next junction: ${JUNCTION_DETAILS[nextId].title}`}
              >
                <span>Next</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="bp-detail-close-btn"
                aria-label="Return to explorer overview"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="bp-detail-header bp-detail-stagger-1" data-open={staggerOpen ? "true" : "false"}>
            <p className="bp-detail-eyebrow">{spec.title} · Overview</p>
            <h3 id="bp-detail-title" className="bp-detail-title">
              {spec.eyebrow}
            </h3>
            <p className="bp-detail-summary">{spec.summary}</p>
          </div>

          <div className="bp-detail-stagger-2" data-open={staggerOpen ? "true" : "false"}>
            <VariantShowcase specId={junctionId} />
          </div>

          <div className="bp-detail-connected bp-detail-stagger-3" data-open={staggerOpen ? "true" : "false"}>
            <div className="bp-detail-visual-head">Connected neural pathways</div>
            <div className="bp-detail-conn-row">
              {spec.connectedIds.map((cid) => (
                <button
                  key={cid}
                  type="button"
                  onClick={() => onSelectJunction(cid)}
                  className="bp-detail-conn-chip"
                >
                  <span>{JUNCTION_DETAILS[cid].title}</span>
                  <ArrowRight size={12} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          <div className="bp-detail-footer bp-detail-stagger-4" data-open={staggerOpen ? "true" : "false"}>
            <Link prefetch={false} href={spec.learnMoreHref} className="bp-detail-primary-cta">
              <span>{spec.learnMoreLabel}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={onContinueWebsite}
              className="bp-detail-secondary-cta"
            >
              <span>Continue exploring website</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
