"use client";

import { useState } from "react";
import { SecurityPlaneStack } from "@/components/flagship/SecurityPlaneStack";
import { boundaryPlanes } from "@/lib/flagship/securityCatalog";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, KeyRound, Lock, ShieldCheck, UserCheck } from "lucide-react";

const safeguards = [
  {
    icon: Lock,
    code: "CTR-01",
    title: "Strict Workspace Isolation",
    detail:
      "Every business workspace is isolated per organization. Conversations, CRM leads, uploaded knowledge files, appointments, and orders remain accessible only to authorized workspace members.",
  },
  {
    icon: KeyRound,
    code: "CTR-02",
    title: "Encrypted Credentials & Client Intake",
    detail:
      "OAuth access/refresh tokens use AES-256-GCM encryption at rest; persistent records use AES-256 storage encryption; traffic is protected over TLS 1.3 with HSTS.",
  },
  {
    icon: ShieldCheck,
    code: "CTR-03",
    title: "Verified Webhooks & Server Roles",
    detail:
      "Inbound email (Svix) and Meta messaging callbacks (HMAC-SHA256) validate cryptographic signatures server-side, alongside strict workspace role and OAuth state checks.",
  },
  {
    icon: UserCheck,
    code: "CTR-04",
    title: "Human Override & GDPR Portability",
    detail:
      "Staff can pause AI automation on any customer thread in one click. Workspace owners can execute JSON exports and account deletion via Settings or GDPR endpoints.",
  },
] as const;

const governanceRows = [
  {
    label: "Row-level tenant enforcement",
    status: "Active on PostgreSQL",
    scope: "All workspace tables",
    note: "Cross-organization reads and writes are restricted by database RLS policies.",
  },
  {
    label: "Google & Outlook calendar OAuth",
    status: "AES-256-GCM token custody",
    scope: "Calendar integration",
    note: "Google Limited Use compliance; tokens revoked immediately on disconnect.",
  },
  {
    label: "AI model training boundary",
    status: "Excluded from generalized training",
    scope: "Merchant & Google OAuth data",
    note: "StarX Flow never trains generalized models on merchant or Google data (Privacy Policy §2 & §5); inference runs via configured Gemini/NVIDIA server APIs.",
  },
  {
    label: "Data portability & erasure",
    status: "Owner workflow & API",
    scope: "GDPR Art. 17 & 20 · Meta",
    note: "Includes self-serve JSON export/deletion and signed Meta deletion callback.",
  },
] as const;

export function SecurityClient() {
  const [selectedPlane, setSelectedPlane] = useState(0);
  const currentPlane = boundaryPlanes[selectedPlane];

  return (
    <div className="bp-page">
      {/* 10A — Vercel Structural Blueprint Light Grid & Nested Spatial Boundaries */}
      <section
        data-surface="light"
        className="bp-sec-vercel pt-28 pb-20 sm:pt-36 sm:pb-24 px-5 sm:px-8 border-b border-black/10"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(17, 24, 39, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(17, 24, 39, 0.04) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      >
        <div className="max-w-[1180px] mx-auto space-y-12">
          {/* Asymmetric Technical Hero */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "4px 12px",
                  borderRadius: "999px",
                  border: "1px solid rgba(0, 112, 243, 0.24)",
                  background: "rgba(0, 112, 243, 0.07)",
                  color: "#0070F3",
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                }}
              >
                Security &amp; Trust Architecture
              </span>
              <h1
                style={{
                  margin: 0,
                  fontSize: "clamp(38px, 4.6vw, 60px)",
                  fontWeight: 600,
                  lineHeight: 1.04,
                  letterSpacing: "-0.035em",
                  color: "#111827",
                }}
              >
                Private isolation and{" "}
                <span style={{ color: "#176B50", fontWeight: 500 }}>workspace control.</span>
              </h1>
              <p style={{ margin: 0, fontSize: "16.5px", lineHeight: 1.6, color: "#4B5563", maxWidth: "52ch" }}>
                How StarX Flow enforces tenant boundaries in PostgreSQL, encrypts channel credentials outside model context, and keeps human operators in command.
              </p>
            </div>

            {/* Expressive Multi-Plane Containment Architecture SVG */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono uppercase tracking-wider text-[#6B7280] mb-3">
                  <span>Multi-Tenant Containment Architecture</span>
                  <span style={{ color: "#0070F3" }}>Selected: {currentPlane.label}</span>
                </div>
                <SecurityPlaneStack selected={selectedPlane} />
              </div>
            </div>
          </div>

          {/* Non-Linear Architectural Containment Plane Explorer */}
          <div
            className="rounded-2xl border border-black/10 p-6 sm:p-8 space-y-6 bg-white"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-4">
              <div>
                <span
                  style={{
                    fontFamily: "var(--font-sx-mono), monospace",
                    fontSize: "11px",
                    letterSpacing: "0.12em",
                    textTransform: "uppercase",
                    color: "#111827",
                  }}
                >
                  Orthogonal Security Architecture Planes
                </span>
                <p className="text-xs mt-0.5 m-0" style={{ color: "#4B5563" }}>
                  Independent enforcement layers operating concurrently across request validation, SQL isolation, credential custody, and operator control.
                </p>
              </div>
              <span className="text-xs font-mono" style={{ color: "#0070F3" }}>
                Select a plane to inspect enforcement
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Concentric Spatial Plane Stack */}
              <div className="lg:col-span-5 space-y-2" role="tablist" aria-label="Security architecture planes">
                {boundaryPlanes.map((plane, idx) => {
                  const active = selectedPlane === idx;
                  const planeColors = ["#0070F3", "#176B50", "#4F46E5", "#0E7490", "#6D28D9"];
                  const pColor = planeColors[idx % planeColors.length];
                  return (
                    <button
                      key={plane.code}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedPlane(idx)}
                      className="w-full rounded-xl px-4 py-3 text-left border transition-all flex items-center justify-between gap-3 cursor-pointer"
                      style={
                        active
                          ? {
                              borderColor: pColor,
                              background: "#F8FAFC",
                              boxShadow: "0 4px 16px rgba(15, 23, 42, 0.08)",
                            }
                          : {
                              borderColor: "rgba(17, 24, 39, 0.12)",
                              background: "#FFFFFF",
                            }
                      }
                    >
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: active ? pColor : "#6B7280" }}>
                          {plane.code}
                        </div>
                        <div className="text-sm font-medium mt-0.5" style={{ color: "#111827" }}>
                          {plane.label}
                        </div>
                      </div>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: active ? pColor : "#D1D5DB" }}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              {/* Active Plane Specification Detail */}
              <div
                key={currentPlane.code}
                className="lg:col-span-7 rounded-2xl border border-black/10 p-6 sm:p-7 space-y-4 bg-[#F8FAFC]"
                role="region"
                aria-live="polite"
              >
                <span className="inline-block px-2.5 py-1 rounded-md text-[10.5px] font-mono bg-white border border-black/10 text-[#176B50]">
                  {currentPlane.code}
                </span>
                <h2 className="text-xl font-medium" style={{ color: "#111827" }}>
                  {currentPlane.label}
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: "#374151" }}>
                  {currentPlane.summary}
                </p>
                <div className="pt-3 border-t border-black/10 text-xs leading-relaxed" style={{ color: "#4B5563" }}>
                  <strong className="text-[#111827] font-medium">Architectural Enforcement: </strong>
                  {currentPlane.enforcement}
                </div>
              </div>
            </div>
          </div>

          {/* 2x2 Architectural Safeguards Hairline Grid */}
          <div
            className="grid grid-cols-1 md:grid-cols-2 border border-black/10 rounded-xl overflow-hidden bg-white"
          >
            {safeguards.map((item, idx) => {
              const Icon = item.icon;
              const badgeThemes = [
                { color: "#0070F3", bg: "rgba(0, 112, 243, 0.08)", bd: "rgba(0, 112, 243, 0.22)" },
                { color: "#176B50", bg: "rgba(23, 107, 80, 0.08)", bd: "rgba(23, 107, 80, 0.22)" },
                { color: "#4F46E5", bg: "rgba(79, 70, 229, 0.08)", bd: "rgba(79, 70, 229, 0.22)" },
                { color: "#0E7490", bg: "rgba(14, 116, 144, 0.08)", bd: "rgba(14, 116, 144, 0.22)" },
              ];
              const bt = badgeThemes[idx % badgeThemes.length];
              return (
                <article
                  key={item.title}
                  className={`p-7 sm:p-8 space-y-3 border-black/10 ${
                    idx % 2 === 0 ? "md:border-r" : ""
                  } ${idx < 2 ? "border-b" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      style={{
                        display: "inline-flex",
                        padding: "6px",
                        borderRadius: "8px",
                        border: `1px solid ${bt.bd}`,
                        background: bt.bg,
                        color: bt.color,
                      }}
                    >
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <span
                      style={{
                        fontFamily: "var(--font-sx-mono), monospace",
                        fontSize: "11px",
                        color: "#6B7280",
                      }}
                    >
                      {item.code}
                    </span>
                  </div>
                  <h2 className="text-lg font-medium" style={{ color: "#111827" }}>
                    {item.title}
                  </h2>
                  <p className="text-sm leading-relaxed" style={{ color: "#4B5563" }}>
                    {item.detail}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 10B — Drata Obsidian Trust Controls & Factual Disclosures (#09090A / #18191D) */}
      <section data-surface="dark" className="bp-sec-drata py-20 sm:py-24 pb-32 sm:pb-24 px-5 sm:px-8 border-t border-white/10">
        <div className="max-w-[1180px] mx-auto space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p
                style={{
                  margin: "0 0 8px",
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: "#67E8F9",
                }}
              >
                Implemented platform controls
              </p>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#F8FAFC]">
                Platform controls &amp; disclosure matrix
              </h2>
            </div>

            <Link
              href="/contact"
              className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium text-[#F8FAFC] border border-white/15 bg-white/5 hover:border-[#34D399]/60 transition-colors"
              style={{ textDecoration: "none" }}
            >
              <span>Request security briefing</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {governanceRows.map((row) => (
              <div key={row.label} className="bp-sec-drata-card rounded-xl p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      style={{
                        width: "7px",
                        height: "7px",
                        borderRadius: "999px",
                        background: "#34D399",
                      }}
                      aria-hidden="true"
                    />
                    <span
                      style={{
                        fontFamily: "var(--font-sx-mono), monospace",
                        fontSize: "10.5px",
                        color: "#94A3B8",
                      }}
                    >
                      {row.scope}
                    </span>
                  </div>
                  <h3 className="text-sm font-medium text-[#F8FAFC]">{row.label}</h3>
                  <p className="text-xs font-medium" style={{ color: "#34D399" }}>
                    {row.status}
                  </p>
                </div>
                <p className="text-[11.5px] leading-relaxed pt-2 border-t border-white/10" style={{ color: "#CBD5E1" }}>
                  {row.note}
                </p>
              </div>
            ))}
          </div>

          <div className="bp-sec-drata-card rounded-2xl p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="text-base font-medium text-[#F8FAFC]">
                Google Calendar Limited Use &amp; Meta Disclosures
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "#CBD5E1" }}>
                StarX Flow adheres to the Google API Services User Data Policy (Limited Use) and Workspace API User Data Policy, and never uses merchant conversations or Google user data to train generalized AI models. External third-party audit frameworks are published strictly only if formally certified.
              </p>
            </div>
            <div className="flex flex-wrap gap-5 shrink-0">
              <Link href="/privacy" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A5E8CF] hover:text-[#34D399] hover:underline">
                <span>Privacy Policy</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/terms" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#67E8F9] hover:text-[#34D399] hover:underline">
                <span>Terms of Service</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
