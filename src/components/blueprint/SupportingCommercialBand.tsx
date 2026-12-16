"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Clock, ShieldCheck } from "lucide-react";

const FEATURED_VERTICALS = [
  {
    id: "beauty-salons",
    label: "Beauty & Salons",
    trigger: "Guest asks for balayage availability on Friday afternoon",
    steps: [
      { stage: "Message Intake", note: "AI reads service duration & stylist calendar constraints" },
      { stage: "Policy Match", note: "Surfaces salon policy rules & verified open chairs" },
      { stage: "Slot Lock", note: "Confirms booking into Unified Inbox & syncs reminder schedule" },
    ],
    outcome: "Conflict-guarded stylist schedules",
    href: "/industries/beauty-salons",
    accent: "#C084FC",
  },
  {
    id: "dental-clinics",
    label: "Dental Clinics",
    trigger: "Patient requests urgent cleaning rescheduling via web chat",
    steps: [
      { stage: "Message Intake", note: "Verifies approved administrative intake guidelines & clinic hours" },
      { stage: "Slot Arbitration", note: "Reserves earliest hygienist opening via conflict-checked calendar" },
      { stage: "Audit & Handoff", note: "Logs confirmation with instant human operator escalation" },
    ],
    outcome: "Grounded administrative boundaries",
    href: "/industries/dental-clinics",
    accent: "#38BDF8",
  },
  {
    id: "gyms-fitness",
    label: "Gyms & Fitness",
    trigger: "Prospect asks about trial pass and evening group classes",
    steps: [
      { stage: "Policy Grounding", note: "Matches inquiry against active membership rules & class times" },
      { stage: "Checklist Intake", note: "Books trial session & shares pre-visit onboarding steps" },
      { stage: "Pipeline Sync", note: "Creates structured lead record with follow-up reminder" },
    ],
    outcome: "Consistent trial inquiry flow",
    href: "/industries/gyms-fitness",
    accent: "#34D399",
  },
  {
    id: "real-estate",
    label: "Real Estate",
    trigger: "Buyer requests property walkthrough details & viewing window",
    steps: [
      { stage: "Document Lookup", note: "Surfaces verified property facts from approved knowledge files" },
      { stage: "Calendar Match", note: "Coordinates agent calendar slot without scheduling overlap" },
      { stage: "CRM Update", note: "Routes qualified lead notes directly into team CRM pipeline" },
    ],
    outcome: "Coordinated viewing schedules",
    href: "/industries/real-estate",
    accent: "#FBBF24",
  },
] as const;

const ECOSYSTEM_NODES = [
  { id: "webchat", name: "Website Chat Widget", group: "Live Intake", available: true, statusLabel: "Available", side: "left", y: 52 },
  { id: "email", name: "Business Email (Resend)", group: "Inbox Routing", available: true, statusLabel: "Verified DNS", side: "left", y: 146 },
  { id: "gcal", name: "Google Calendar", group: "Slot Sync", available: true, statusLabel: "Available", side: "left", y: 240 },
  { id: "outlook", name: "Microsoft Outlook", group: "Calendar Sync", available: true, statusLabel: "Configurable OAuth", side: "right", y: 52 },
  { id: "whatsapp", name: "WhatsApp Cloud API", group: "Messaging", available: false, statusLabel: "Subject to Meta approval", side: "right", y: 146 },
  { id: "meta", name: "Instagram & Messenger", group: "Direct Channels", available: false, statusLabel: "Subject to Meta approval", side: "right", y: 240 },
] as const;

export function SupportingCommercialBand() {
  const [selectedVertical, setSelectedVertical] = useState(0);
  const [hoveredEco, setHoveredEco] = useState<string | null>(null);
  const currentVertical = FEATURED_VERTICALS[selectedVertical];

  return (
    <section className="bp-commercial-band" aria-label="Commercial workflows and ecosystem discovery">
      <div className="bp-commercial-inner">
        {/* Band A — Asymmetric Editorial Industry Workflows (38% selector rail / 58% spatial pipeline diagram) */}
        <div className="bp-commercial-block">
          <div className="bp-commercial-head">
            <div>
              <p className="bp-commercial-eyebrow">Industry Solutions · 19 Categories / 153 Types</p>
              <h2 className="bp-commercial-h2">
                Configured around real service operations
              </h2>
            </div>
            <Link prefetch={false} href="/industries" className="bp-commercial-link">
              <span>All industry solutions</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>

          <div
            className="bp-commercial-asym-stage"
            style={{ "--sc-vertical-accent": currentVertical.accent } as React.CSSProperties}
          >
            <div className="bp-commercial-rail">
              <div className="bp-commercial-vertical-tabs" role="tablist" aria-label="Featured industry workflows">
                {FEATURED_VERTICALS.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedVertical === idx}
                    className="bp-commercial-vtab"
                    onClick={() => setSelectedVertical(idx)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="bp-commercial-stage-meta">
                <span className="bp-commercial-badge">Synthetic workflow sequence</span>
                <h3 className="bp-commercial-stage-title">{currentVertical.trigger}</h3>
                <p className="bp-commercial-outcome">{currentVertical.outcome}</p>
                <Link prefetch={false} href={currentVertical.href} className="bp-commercial-outline-btn">
                  <span>Inspect {currentVertical.label} flow</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="bp-commercial-pipeline">
              <svg
                viewBox="0 0 640 84"
                className="bp-commercial-pipeline-svg"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="bp-pipe-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.9" />
                    <stop offset="50%" stopColor="#F2D6A0" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#34D399" stopOpacity="0.9" />
                  </linearGradient>
                </defs>
                <path d="M 42 42 C 135 16, 195 68, 320 42 C 445 16, 505 68, 598 42" stroke="rgba(165,232,207,0.14)" strokeWidth="1.5" fill="none" />
                <path d="M 42 42 C 135 16, 195 68, 320 42 C 445 16, 505 68, 598 42" stroke="url(#bp-pipe-grad)" strokeWidth="2" fill="none" strokeDasharray="5 5" />
                <circle cx="42" cy="42" r="7" fill="#67E8F9" />
                <circle cx="320" cy="42" r="8" fill={currentVertical.accent} />
                <circle cx="598" cy="42" r="7" fill="#34D399" />
                <text x="42" y="72" textAnchor="middle" fill="#94A3B8" fontSize="10">01 MESSAGE</text>
                <text x="320" y="72" textAnchor="middle" fill={currentVertical.accent} fontSize="10">02 POLICY &amp; SLOT</text>
                <text x="598" y="72" textAnchor="middle" fill="#A5E8CF" fontSize="10">03 CONFIRMED</text>
              </svg>

              <ol className="bp-commercial-steps">
                {currentVertical.steps.map((step, idx) => (
                  <li key={step.stage} className="bp-commercial-step">
                    <span className="bp-commercial-step-idx">0{idx + 1}</span>
                    <div>
                      <strong className="bp-commercial-step-head">{step.stage}</strong>
                      <span>{step.note}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>

        {/* Band B — Spatial Connected Ecosystem Hub Diagram (zero uniform bento grid) */}
        <div className="bp-commercial-block">
          <div className="bp-commercial-head">
            <div>
              <p className="bp-commercial-eyebrow">Connected Ecosystem</p>
              <h2 className="bp-commercial-h2">
                Unified messaging, calendars, and workspace telemetry
              </h2>
            </div>
            <Link prefetch={false} href="/integrations" className="bp-commercial-link">
              <span>Explore integrations</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>

          <div className="bp-commercial-hub-wrap">
            <svg
              viewBox="0 0 1100 292"
              className="bp-commercial-hub-svg"
              aria-hidden="true"
            >
              {ECOSYSTEM_NODES.map((node) => {
                const startX = node.side === "left" ? 286 : 814;
                const ctrlX = node.side === "left" ? 410 : 690;
                const endX = node.side === "left" ? 492 : 608;
                const isLit = hoveredEco === null || hoveredEco === node.id;
                const strokeCol = node.available
                  ? isLit
                    ? node.side === "left"
                      ? "rgba(103, 232, 249, 0.58)"
                      : "rgba(52, 211, 153, 0.62)"
                    : "rgba(165, 232, 207, 0.12)"
                  : isLit
                    ? "rgba(245, 158, 11, 0.52)"
                    : "rgba(255, 255, 255, 0.08)";
                return (
                  <path
                    key={node.id}
                    d={`M ${startX} ${node.y} C ${ctrlX} ${node.y}, ${ctrlX} 146, ${endX} 146`}
                    stroke={strokeCol}
                    strokeWidth={hoveredEco === node.id ? 2.4 : 1.4}
                    strokeDasharray={node.available ? undefined : "5 5"}
                    fill="none"
                  />
                );
              })}
            </svg>

            <div className="bp-commercial-hub-col">
              {ECOSYSTEM_NODES.filter((n) => n.side === "left").map((ch) => (
                <Link
                  key={ch.id}
                  prefetch={false}
                  href="/integrations"
                  className="bp-commercial-hub-node"
                  data-highlighted={hoveredEco === ch.id ? "true" : "false"}
                  onMouseEnter={() => setHoveredEco(ch.id)}
                  onMouseLeave={() => setHoveredEco(null)}
                >
                  <div className="bp-commercial-hub-top">
                    <span className="bp-commercial-eco-group">{ch.group}</span>
                    <span className="bp-commercial-status" data-live={ch.available ? "true" : "false"}>
                      <CheckCircle2 size={11} aria-hidden="true" />
                      <span>{ch.statusLabel}</span>
                    </span>
                  </div>
                  <span className="bp-commercial-eco-name">{ch.name}</span>
                </Link>
              ))}
            </div>

            <div className="bp-commercial-hub-core">
              <div className="bp-commercial-hub-core-ring">
                <img src="/logo.svg" width={28} height={28} alt="" aria-hidden="true" />
              </div>
              <span className="bp-commercial-eco-group" style={{ color: "#34D399" }}>Workspace Core</span>
              <strong style={{ fontSize: "15px", color: "#EFF8F3" }}>StarX Flow Engine</strong>
              <span style={{ fontSize: "12px", color: "#9EADA6", lineHeight: 1.45 }}>
                Grounded AI routing, slot locks &amp; operator handoff
              </span>
            </div>

            <div className="bp-commercial-hub-col">
              {ECOSYSTEM_NODES.filter((n) => n.side === "right").map((ch) => (
                <Link
                  key={ch.id}
                  prefetch={false}
                  href="/integrations"
                  className="bp-commercial-hub-node"
                  data-highlighted={hoveredEco === ch.id ? "true" : "false"}
                  onMouseEnter={() => setHoveredEco(ch.id)}
                  onMouseLeave={() => setHoveredEco(null)}
                >
                  <div className="bp-commercial-hub-top">
                    <span className="bp-commercial-eco-group">{ch.group}</span>
                    <span className="bp-commercial-status" data-live={ch.available ? "true" : "false"}>
                      {ch.available ? (
                        <>
                          <CheckCircle2 size={11} aria-hidden="true" />
                          <span>{ch.statusLabel}</span>
                        </>
                      ) : (
                        <>
                          <Clock size={11} aria-hidden="true" />
                          <span>{ch.statusLabel}</span>
                        </>
                      )}
                    </span>
                  </div>
                  <span className="bp-commercial-eco-name">{ch.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Band C — Distinct Asymmetric Company Editorial + Security Architecture Panel */}
        <div className="bp-commercial-asym-duo">
          <Link prefetch={false} href="/about" className="bp-commercial-editorial-feature">
            <span className="bp-commercial-eyebrow">Company &amp; Philosophy</span>
            <h3>One coherent operating system, built around the work between teams</h3>
            <p>
              Designed so AI handles repetitive intake within explicit boundaries while staff retain full visibility and instant override.
            </p>
            <div className="bp-commercial-coord-diagram" aria-hidden="true">
              <span>Customer Signal</span>
              <i />
              <span>Policy Grounding</span>
              <i />
              <span>Human Control</span>
            </div>
            <span className="bp-commercial-inline-cta">
              <span>About StarX Flow</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </span>
          </Link>

          <Link prefetch={false} href="/security" className="bp-commercial-security-panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <span className="bp-commercial-eyebrow" style={{ margin: 0 }}>Security &amp; Workspace Control</span>
              <ShieldCheck size={16} color="#34D399" aria-hidden="true" />
            </div>
            <h3>Strict multi-tenant isolation with cryptographic key custody</h3>
            <div className="bp-commercial-stack-bars" aria-hidden="true">
              <div><span>Tenant Boundary</span><strong>PostgreSQL RLS</strong></div>
              <div><span>Channel Secrets</span><strong>Encrypted Vault</strong></div>
              <div><span>AI Actions</span><strong>Audit Logged</strong></div>
            </div>
            <span className="bp-commercial-inline-cta">
              <span>Review security architecture</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </span>
          </Link>
        </div>

        {/* Band D — Borderless Editorial Conversion Lead-In */}
        <div className="bp-commercial-leadin">
          <div>
            <p className="bp-commercial-eyebrow" style={{ marginBottom: "6px" }}>
              Plans &amp; Guided Walkthroughs
            </p>
            <p style={{ margin: 0, fontSize: "16.5px", color: "#EFF8F3", lineHeight: 1.45 }}>
              Flat USD plans starting at $19/mo with a 7-day free trial and zero booking commissions.
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
            <Link prefetch={false} href="/pricing" className="bp-commercial-outline-btn">
              <span>Compare pricing</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
            <Link prefetch={false} href="/demo" className="bp-commercial-solid-btn">
              <span>Book guided demo</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
            <Link prefetch={false} href="/contact" className="bp-commercial-outline-btn">
              <span>Contact team</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
