"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Check, ChevronDown, ShieldCheck, UserCheck } from "lucide-react";
import type { IndustryData } from "./industryData";

const CATEGORY_FAMILY_THEME: Record<string, { label: string; accent: string; soft: string; focusLabel: string }> = {
  "beauty-salons": { label: "Personal Care", accent: "#6D28D9", soft: "rgba(109, 40, 217, 0.08)", focusLabel: "Stylist Scheduling & Reminders" },
  barber: { label: "Personal Care", accent: "#6D28D9", soft: "rgba(109, 40, 217, 0.08)", focusLabel: "Chair Rotation & Reminders" },
  "med-spa": { label: "Personal Care", accent: "#6D28D9", soft: "rgba(109, 40, 217, 0.08)", focusLabel: "Consultation & Intake Screening" },
  "dental-clinics": { label: "Clinical Admin", accent: "#0369A1", soft: "rgba(3, 105, 161, 0.08)", focusLabel: "Non-Clinical Scheduling Boundary" },
  dentist: { label: "Clinical Admin", accent: "#0369A1", soft: "rgba(3, 105, 161, 0.08)", focusLabel: "Patient Recall & Intake" },
  "wellness-therapy": { label: "Clinical Admin", accent: "#0369A1", soft: "rgba(3, 105, 161, 0.08)", focusLabel: "Practitioner Privacy & Waivers" },
  "gyms-fitness": { label: "Fitness & Coaching", accent: "#047857", soft: "rgba(4, 120, 87, 0.08)", focusLabel: "Trial Onboarding & Class Capacity" },
  "personal-trainer": { label: "Fitness & Coaching", accent: "#047857", soft: "rgba(4, 120, 87, 0.08)", focusLabel: "1:1 Session & Trial Conversion" },
  hospitality: { label: "Hospitality & Dining", accent: "#0F766E", soft: "rgba(15, 118, 110, 0.09)", focusLabel: "Concierge Inquiries & Bookings" },
  restaurants: { label: "Hospitality & Dining", accent: "#0F766E", soft: "rgba(15, 118, 110, 0.09)", focusLabel: "Table Reservations & Events" },
  "real-estate": { label: "Property & Services", accent: "#B45309", soft: "rgba(180, 83, 9, 0.09)", focusLabel: "Viewing Sync & Buyer Pipeline" },
  education: { label: "Property & Services", accent: "#B45309", soft: "rgba(180, 83, 9, 0.09)", focusLabel: "Advisor Triage & Enrollment" },
  plumber: { label: "Property & Services", accent: "#B45309", soft: "rgba(180, 83, 9, 0.09)", focusLabel: "Service Zone & Dispatch Triage" },
};

export function IndustryPageClient({ data }: { data: IndustryData }) {
  const workflow = data.workflowSteps?.length
    ? data.workflowSteps.map((step) => ({
        title: step.title,
        trigger: step.trigger,
        outcome: step.outcome,
      }))
    : data.painPoints.map((item) => ({
        title: item.title,
        trigger: "Customer inquiry or operational trigger",
        outcome: item.description,
      }));

  const theme = CATEGORY_FAMILY_THEME[data.id] ?? {
    label: "Service Operations",
    accent: "#176B50",
    soft: "rgba(23, 107, 80, 0.10)",
    focusLabel: "Workflow Arbitration",
  };

  const [activeStep, setActiveStep] = useState(0);
  const [openFaq, setOpenFaq] = useState<number>(0);

  return (
    <div data-surface="light" className="bp-page">
      {/* 09A — Mint Editorial Operational Snapshot Hero (#F5F4ED / #14231E) */}
      <section className="bp-sol-intercom pt-28 pb-14 sm:pt-32 sm:pb-20 px-5 sm:px-8 border-b border-[#CDDAD1]">
        <div className="max-w-[1160px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/industries"
                style={{
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "#52665C",
                  textDecoration: "none",
                }}
              >
                Industry Solutions
              </Link>
              <span style={{ color: "#9EADA6" }}>/</span>
              <span
                style={{
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: theme.accent,
                }}
              >
                {data.name}
              </span>
            </div>

            <h1
              style={{
                margin: 0,
                fontFamily: "var(--font-sx-serif), Georgia, serif",
                fontWeight: 400,
                fontSize: "clamp(38px, 4.6vw, 60px)",
                lineHeight: 1.04,
                letterSpacing: "-0.025em",
                color: "#14231E",
                maxWidth: "18ch",
              }}
            >
              StarX Flow for <span style={{ fontStyle: "italic" }}>{data.name}.</span>
            </h1>
            <p style={{ margin: 0, fontSize: "17px", lineHeight: 1.6, color: "#3B4D45", maxWidth: "56ch" }}>
              {data.aiSolutions[0]?.description || data.heroSubtitle}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/demo"
                className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 min-h-[42px] text-xs font-medium text-[#EFF8F3] hover:opacity-95 transition-opacity"
                style={{ background: "#176B50", textDecoration: "none" }}
              >
                <span>Schedule tailored demo</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 min-h-[42px] text-xs font-medium border border-[#CDDAD1] hover:bg-[#176B50]/[0.06] transition-colors"
                style={{ color: "#14231E", textDecoration: "none" }}
              >
                <span>Inspect plans</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div
              className="rounded-2xl border p-5 sm:p-6 space-y-4"
              style={{ borderColor: "#CDDAD1", background: "#FAFBF8" }}
            >
              <div className="flex items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "#CDDAD1" }}>
                <span className="text-[11px] font-mono uppercase tracking-wider" style={{ color: theme.accent }}>
                  {theme.label} Profile
                </span>
                <span className="text-[11px] font-mono" style={{ color: "#52665C" }}>
                  {theme.focusLabel}
                </span>
              </div>

              <div className="space-y-2.5">
                {workflow.slice(0, 3).map((step, i) => (
                  <div
                    key={step.title}
                    className="rounded-xl px-3.5 py-2.5 border flex items-start gap-2.5"
                    style={{
                      borderColor: i === activeStep ? theme.accent : "#CDDAD1",
                      background: i === activeStep ? theme.soft : "#F3F6F1",
                    }}
                  >
                    <span className="text-[11px] font-mono mt-0.5" style={{ color: theme.accent }}>
                      0{i + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium" style={{ color: "#14231E" }}>
                        {step.title}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: "#52665C" }}>
                        {step.trigger}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t text-[11px]" style={{ borderColor: "#CDDAD1", color: "#3B4D45" }}>
                <div className="inline-flex items-center gap-1">
                  <Calendar size={12} color={theme.accent} aria-hidden="true" />
                  <span>Calendar lock</span>
                </div>
                <div className="inline-flex items-center gap-1">
                  <ShieldCheck size={12} color={theme.accent} aria-hidden="true" />
                  <span>Policy KB</span>
                </div>
                <div className="inline-flex items-center gap-1">
                  <UserCheck size={12} color={theme.accent} aria-hidden="true" />
                  <span>1-click takeover</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 09B — Light Editorial Body (#F3F6F1 / #52665C) */}
      <section className="bp-sol-eleven py-16 sm:py-24 px-5 sm:px-8 pb-32 sm:pb-24">
        <div className="max-w-[1160px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <nav
            aria-label="Industry guide"
            className="lg:col-span-3 lg:sticky lg:top-28 rounded-2xl border p-5 space-y-2"
            style={{ borderColor: "#CDDAD1", background: "#FAFBF8" }}
          >
            <p
              style={{
                margin: "0 0 10px",
                fontFamily: "var(--font-sx-mono), monospace",
                fontSize: "11px",
                textTransform: "uppercase",
                letterSpacing: "0.14em",
                color: "#176B50",
              }}
            >
              On this page
            </p>
            <a href="#workflow" className="block py-1.5 text-sm hover:underline" style={{ color: "#14231E" }}>
              Sample workflow
            </a>
            <a href="#operations" className="block py-1.5 text-sm hover:underline" style={{ color: "#14231E" }}>
              Daily operations
            </a>
            <Link href="/integrations" className="block py-1.5 text-sm hover:underline" style={{ color: "#52665C" }}>
              Channel availability
            </Link>
          </nav>

          <div className="lg:col-span-9 space-y-16">
            <section id="workflow" className="space-y-6 scroll-mt-28">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-2xl sm:text-3xl font-medium tracking-tight" style={{ color: "#14231E" }}>
                  From first enquiry to follow-up
                </h2>
                <span className="text-xs font-mono" style={{ color: "#52665C" }}>
                  Select a step to inspect execution
                </span>
              </div>
              <div className="divide-y border-t border-b" style={{ borderColor: "#CDDAD1" }}>
                {workflow.map((step, i) => {
                  const isActive = activeStep === i;
                  return (
                    <button
                      key={step.title}
                      type="button"
                      onClick={() => setActiveStep(i)}
                      aria-expanded={isActive}
                      className="w-full text-left py-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-baseline transition-colors cursor-pointer"
                      style={isActive ? { background: "rgba(23, 107, 80, 0.08)" } : undefined}
                    >
                      <div className="sm:col-span-5 flex items-baseline gap-3 px-2">
                        <span
                          style={{
                            fontFamily: "var(--font-sx-mono), monospace",
                            fontSize: "12px",
                            color: isActive ? "#176B50" : "#52665C",
                          }}
                        >
                          0{i + 1}
                        </span>
                        <h3 className="text-base font-medium" style={{ color: "#14231E" }}>
                          {step.title}
                        </h3>
                      </div>
                      <div className="sm:col-span-7 px-2 space-y-1.5">
                        <p className="text-xs font-mono" style={{ color: "#52665C" }}>
                          {step.trigger}
                        </p>
                        <p className="text-sm leading-relaxed" style={{ color: "#3B4D45" }}>
                          {step.outcome}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section id="operations" className="space-y-6 scroll-mt-28">
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight" style={{ color: "#14231E" }}>
                Workspace capabilities for {data.name}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {data.aiSolutions.map((sol) => (
                  <article
                    key={sol.title}
                    className="rounded-2xl border p-6 space-y-2.5"
                    style={{ borderColor: "#CDDAD1", background: "#FAFBF8" }}
                  >
                    <div className="flex items-center gap-2">
                      <Check size={15} color="#176B50" aria-hidden="true" />
                      <h3 className="text-base font-medium" style={{ color: "#14231E" }}>
                        {sol.title}
                      </h3>
                    </div>
                    <p className="text-sm leading-relaxed" style={{ color: "#3B4D45" }}>
                      {sol.description}
                    </p>
                  </article>
                ))}
              </div>
            </section>

            <section
              className="rounded-2xl border p-6 space-y-4"
              style={{ borderColor: "#CDDAD1", background: "#FAFBF8" }}
            >
              <h2 className="text-base font-medium" style={{ color: "#14231E" }}>
                Scope of service &amp; channel disclosures
              </h2>
              {data.limitations?.length ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {data.limitations.map((lim) => (
                    <div key={lim.title} className="space-y-1">
                      <p
                        className="text-xs font-medium"
                        style={{ fontFamily: "var(--font-sx-mono), monospace", color: "#176B50" }}
                      >
                        {lim.title}
                      </p>
                      <p className="text-xs leading-relaxed" style={{ color: "#52665C" }}>
                        {lim.description}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
              <p
                className={`text-xs ${data.limitations?.length ? "pt-2 border-t" : ""}`}
                style={{ borderColor: "#CDDAD1", color: "#52665C" }}
              >
                Website Chat Widget, verified Business Email, and Meta-approved messaging channels (WhatsApp Cloud API, Instagram Direct, Messenger) are supported alongside built-in industry intelligence across 19 categories and 153 business types. Each workspace connects its own authorized Meta business accounts; clinical PHI intake and booking deposits remain disabled in production.
              </p>
            </section>

            {data.faqs?.length ? (
              <section className="space-y-4">
                <h2 className="text-xl font-medium" style={{ color: "#14231E" }}>
                  Frequently asked questions
                </h2>
                <div className="divide-y rounded-2xl border overflow-hidden" style={{ borderColor: "#CDDAD1", background: "#FAFBF8" }}>
                  {data.faqs.map((faq, idx) => {
                    const isOpen = openFaq === idx;
                    const panelId = `industry-faq-panel-${idx}`;
                    return (
                      <div key={faq.question} className="border-[#CDDAD1]">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                          className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-[#176B50]/[0.04]"
                        >
                          <h3 className="text-sm font-medium" style={{ color: "#14231E" }}>
                            {faq.question}
                          </h3>
                          <ChevronDown
                            size={16}
                            color="#52665C"
                            aria-hidden="true"
                            style={{
                              transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                              transition: "transform 180ms ease",
                              flexShrink: 0,
                            }}
                          />
                        </button>
                        <div
                          id={panelId}
                          className={isOpen ? "px-5 pb-4 text-xs leading-relaxed" : "hidden px-5 pb-4 text-xs leading-relaxed"}
                          style={{ color: "#3B4D45" }}
                        >
                          {faq.answer}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}

            <div>
              <Link
                href="/integrations"
                className="inline-flex items-center gap-2 text-sm font-medium hover:underline"
                style={{ color: "#176B50" }}
              >
                <span>Check integration availability</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
