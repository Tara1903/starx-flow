"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CANONICAL_PLANS, type BillingCycle } from "@/lib/plans";
import { useAuthStore } from "@/store/authStore";
import { PublicHero, Questions } from "@/components/PublicStory";
import { MOTION_EASINGS, MOTION_SPRINGS } from "@/lib/motion/MotionConfig";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

const plans = [
  CANONICAL_PLANS.starter,
  CANONICAL_PLANS.growth,
  CANONICAL_PLANS.pro,
];

const quotaRows = [
  ["AI conversations / month", "ai_conversations"],
  ["CRM contacts", "contacts"],
  ["Team members", "team_members"],
  ["Connected calendars", "calendars"],
  ["Active workflows", "workflows"],
  ["Lead Finder searches / month", "lead_finder_searches"],
] as const;

const pricingFaqs = [
  {
    question: "Do you charge a fee or commission per booking?",
    answer:
      "No. StarX Flow operates on flat monthly or annual workspace subscriptions in USD with zero booking commissions.",
  },
  {
    question: "How are subscriptions billed?",
    answer:
      "Paid plans are processed through Creem as Merchant of Record. Workspace owners can manage upgrades, cancellations, and billing portals from Workspace Settings.",
  },
  {
    question: "Can I evaluate the platform before selecting a paid plan?",
    answer:
      "Yes. New workspaces start with a 14-day Free Trial evaluation covering essential receptionist, CRM, and scheduling features.",
  },
  {
    question: "Do all paid plans support Google Calendar and Outlook?",
    answer:
      "Yes. Starter, Growth, and Pro workspaces include Google Calendar and Microsoft Outlook synchronization within their plan calendar limits.",
  },
] as const;

const formatQuota = (val?: number) => {
  if (val === undefined) return "—";
  return val < 0 ? "Unlimited" : val.toLocaleString("en-US");
};

export function PricingClient() {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const loggedIn = useAuthStore((s) => s.isLoggedIn);
  const prefersReduced = useReducedMotion();

  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="Pricing"
        align="center"
        title={
          <>
            Flat subscriptions.{" "}
            <span className="text-[#34D399]">Zero booking commissions.</span>
          </>
        }
        lead="Predictable USD plans sized for solo practitioners, growing multi-staff teams, and multi-location service groups."
        showActions={false}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-16">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#0D4729] pb-6">
            <div>
              <h2 className="sx-display-md" data-optical-capture="text">
                Workspace plans
              </h2>
              <p className="text-sm text-[#A4C7B5] mt-1" data-optical-capture="text">
                Annual billing includes two months free compared to monthly billing.
              </p>
            </div>

            <div
              className="inline-flex p-1 rounded-full border border-[#0D4729] bg-[#010B06]"
              role="group"
              aria-label="Billing interval"
            >
              {(["monthly", "annual"] as const).map((value) => {
                const isSelected = cycle === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setCycle(value)}
                    className={`relative px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "text-[#010B06]"
                        : "text-[#A4C7B5] hover:text-[#FAFAFA]"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="pricing-cycle-pill"
                        transition={MOTION_SPRINGS.navPill}
                        className="absolute inset-0 rounded-full bg-[#D6F7E8]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">
                      {value === "monthly" ? "Monthly" : "Annual (2 months free)"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Plan Tiers */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {plans.map((plan) => {
              const price = cycle === "annual" ? plan.annualPrice : plan.price;
              const isPopular = Boolean(plan.popular);
              return (
                <article
                  key={plan.id}
                  className={`rounded-2xl p-7 flex flex-col justify-between gap-8 border transition-transform duration-200 hover:-translate-y-0.5 ${
                    isPopular
                      ? "bg-[#071D13] border-[#34D399]/60 shadow-[0_24px_60px_rgba(1,11,6,0.85)]"
                      : "bg-[#010B06] border-[#0D4729]"
                  }`}
                  data-optical-capture="box"
                >
                  <div className="space-y-6">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-medium text-[#FAFAFA]" data-optical-capture="text">
                        {plan.name}
                      </h3>
                      {isPopular && (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#10B981]/15 border border-[#34D399]/40 text-[#D6F7E8]" data-optical-capture="text">
                          Most popular
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                      {plan.description}
                    </p>

                    <div className="flex items-baseline gap-1.5" aria-live="polite">
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={`${plan.id}-${cycle}`}
                          initial={prefersReduced ? false : { opacity: 0.55, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReduced ? undefined : { opacity: 0.45, y: -4 }}
                          transition={
                            prefersReduced
                              ? { duration: 0 }
                              : { duration: 0.16, ease: MOTION_EASINGS.snappy }
                          }
                          className="text-4xl font-semibold tracking-tight text-[#FAFAFA] tabular-nums inline-block"
                          data-optical-capture="text"
                        >
                          ${price}
                        </motion.span>
                      </AnimatePresence>
                      <span className="text-sm text-[#A4C7B5]" data-optical-capture="text">
                        USD / {cycle === "annual" ? "year" : "month"}
                      </span>
                    </div>

                    <ul className="space-y-3 pt-4 border-t border-[#0D4729]">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2.5 text-sm text-[#E3F3E8]"
                          data-optical-capture="text"
                        >
                          <Check size={15} className="text-[#10B981] shrink-0 mt-1" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={loggedIn ? "/dashboard?section=settings#billing" : "/signup"}
                    className={isPopular ? "sx-cta-primary w-full" : "sx-cta-secondary w-full"}
                  >
                    <span>
                      {loggedIn ? "Open workspace billing" : `Start with ${plan.name}`}
                    </span>
                    <ArrowUpRight size={15} />
                  </Link>
                </article>
              );
            })}
          </div>

          {/* Capacity Comparison Matrix */}
          <div className="space-y-6 pt-4">
            <h2 className="sx-display-md" data-optical-capture="text">
              Compare workspace capacity
            </h2>
            <div className="overflow-x-auto rounded-2xl border border-[#0D4729] bg-[#010B06]" data-optical-capture="box">
              <table className="w-full text-left border-collapse min-w-[540px]">
                <caption className="sr-only">Workspace plan quotas</caption>
                <thead>
                  <tr className="border-b border-[#0D4729]">
                    <th scope="col" className="py-4 px-5 text-xs font-mono uppercase tracking-wider text-[#A4C7B5]">
                      Monthly Allowance
                    </th>
                    {plans.map((plan) => (
                      <th key={plan.id} scope="col" className="py-4 px-5 text-sm font-medium text-[#FAFAFA]">
                        {plan.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0D4729]">
                  {quotaRows.map(([label, key]) => (
                    <tr key={key}>
                      <th scope="row" className="py-3.5 px-5 text-sm font-normal text-[#E3F3E8]">
                        {label}
                      </th>
                      {plans.map((plan) => (
                        <td key={plan.id} className="py-3.5 px-5 text-sm font-mono text-[#D6F7E8] tabular-nums">
                          {formatQuota(plan.limits[key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
              Subscriptions are processed by Creem as Merchant of Record. Meta messaging channels require account authorization and applicable approvals. Questions? Contact{" "}
              <a href={getSupportMailto("Pricing & Plans")} className="text-[#34D399] underline">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </div>

          <Questions faqs={pricingFaqs} />
        </div>
      </section>
    </div>
  );
}
