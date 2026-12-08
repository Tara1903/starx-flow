"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Check, Search, ShoppingBag } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ADDON_PRODUCTS,
  CANONICAL_PLANS,
  PLATFORM_CHANNELS,
  PLATFORM_CHANNEL_LABELS,
  SINGLE_PLATFORM_CHANNEL_AVAILABILITY,
  isSinglePlatformChannelAvailable,
  type BillingCycle,
  type PaidPlanTier,
  type PlatformChannel,
} from "@/lib/plans";
import { checkAddonEligibility, quoteAddonCart } from "@/lib/entitlements/upgradeRecommender";
import { useAuthStore } from "@/store/authStore";
import { PublicHero, Questions } from "@/components/PublicStory";
import { MOTION_EASINGS, MOTION_SPRINGS } from "@/lib/motion/MotionConfig";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

const plans = [
  CANONICAL_PLANS.single_platform,
  CANONICAL_PLANS.starter,
  CANONICAL_PLANS.growth,
  CANONICAL_PLANS.pro,
];

const quotaRows = [
  ["Monthly AI credits", "ai_credits_per_month"],
  ["Workspaces", "workspaces"],
  ["Team members", "team_members"],
  ["Connected accounts", "connected_accounts"],
  ["CRM contacts", "crm_contacts"],
  ["Automation runs / month", "automation_executions_per_month"],
  ["Automated messages / month", "automated_outbound_messages_per_month"],
  ["Storage (MB)", "total_storage_mb"],
  ["API requests / min", "api_requests_per_min"],
] as const;

const pricingFaqs = [
  {
    question: "Do you charge a fee or commission per booking?",
    answer:
      "No. StarX Flow operates on flat monthly or annual workspace subscriptions in USD with zero booking commissions and no automatic overage billing.",
  },
  {
    question: "How does the 7-day free trial work?",
    answer:
      "New workspaces receive a 7-day free trial with fixed, non-renewable allowances (100 AI credits, 100 CRM contacts, 100 automation runs, 100 MB storage) across all 5 platforms. No credit card is required, and workspaces become read-only with 30-day export access after expiry.",
  },
  {
    question: "How does Single Platform work?",
    answer:
      "Single Platform ($19/mo or $190/yr) includes one communication channel and 2,000 monthly AI credits. Web Chat and Email are commercially available today, while WhatsApp, Instagram, and Messenger await Meta provider approval. Upgrade to Starter or higher anytime for all 5 platforms.",
  },
  {
    question: "How are subscriptions and add-ons billed?",
    answer:
      "Paid plans and eligible add-ons are processed through Creem as Merchant of Record. Consumption packs are valid for 12 months, and included monthly allowances are always consumed first.",
  },
] as const;

const formatQuota = (val?: number) => {
  if (val === undefined) return "—";
  return val < 0 ? "Unlimited" : val.toLocaleString("en-US");
};

export function PricingClient() {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [selectedPlan, setSelectedPlan] = useState<PaidPlanTier>("starter");
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformChannel>("web_chat");
  const [addonKind, setAddonKind] = useState<"consumption_pack" | "recurring_capacity">("consumption_pack");
  const [addonSearch, setAddonSearch] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const loggedIn = useAuthStore((s) => s.isLoggedIn);
  const prefersReduced = useReducedMotion();

  const filteredAddons = useMemo(() => {
    const q = addonSearch.trim().toLowerCase();
    return ADDON_PRODUCTS.filter((p) => {
      if (p.kind !== addonKind) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [addonKind, addonSearch]);

  const cartLines = useMemo(
    () => Object.entries(cart).filter(([, qty]) => qty > 0).map(([productId, quantity]) => ({ productId, quantity })),
    [cart],
  );

  const quote = useMemo(
    () => quoteAddonCart(cartLines, selectedPlan, selectedPlatform, false),
    [cartLines, selectedPlan, selectedPlatform],
  );

  const baseMonthlyUsd = CANONICAL_PLANS[selectedPlan].price;
  const basePeriodUsd = cycle === "annual" ? CANONICAL_PLANS[selectedPlan].annualPrice : baseMonthlyUsd;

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
        lead="Predictable USD plans with a 7-day free trial, cost-weighted AI credits, and optional capacity add-ons."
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
                Annual billing includes two months free (16.67% savings) compared to monthly billing.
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
                    className={`relative px-4 py-2 min-h-[44px] sm:min-h-0 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      isSelected ? "text-[#010B06]" : "text-[#A4C7B5] hover:text-[#FAFAFA]"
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

          {/* 4 Paid Plan Tiers */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
            {plans.map((plan) => {
              const price = cycle === "annual" ? plan.annualPrice : plan.price;
              const isPopular = Boolean(plan.popular);
              const isSingle = plan.id === "single_platform";
              return (
                <article
                  key={plan.id}
                  className={`rounded-2xl p-6 flex flex-col justify-between gap-6 border transition-transform duration-200 hover:-translate-y-0.5 ${
                    isPopular
                      ? "bg-[#071D13] border-[#34D399]/60 shadow-[0_24px_60px_rgba(1,11,6,0.85)]"
                      : "bg-[#010B06] border-[#0D4729]"
                  }`}
                  data-optical-capture="box"
                >
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-medium text-[#FAFAFA]" data-optical-capture="text">
                        {plan.name}
                      </h3>
                      {isPopular && (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#10B981]/15 border border-[#34D399]/40 text-[#D6F7E8]" data-optical-capture="text">
                          Most popular
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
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
                      <span className="text-xs text-[#A4C7B5]" data-optical-capture="text">
                        USD / {cycle === "annual" ? "year" : "month"}
                      </span>
                    </div>

                    {isSingle && (
                      <div className="space-y-2 pt-2">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-[#A4C7B5]">
                          Choose 1 available channel
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {PLATFORM_CHANNELS.map((ch) => {
                            const availability = SINGLE_PLATFORM_CHANNEL_AVAILABILITY[ch];
                            const selected = selectedPlatform === ch;
                            return (
                              <button
                                key={ch}
                                type="button"
                                disabled={!availability.available}
                                title={!availability.available ? availability.detail : availability.statusLabel}
                                onClick={() => {
                                  if (!availability.available) return;
                                  setSelectedPlatform(ch);
                                }}
                                className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                                  !availability.available
                                    ? "bg-[#010B06] border-[#0D4729]/60 text-[#6D9481] opacity-70 cursor-not-allowed"
                                    : selected
                                      ? "bg-[#10B981]/20 border-[#34D399] text-[#D6F7E8] cursor-pointer"
                                      : "bg-[#02110A] border-[#0D4729] text-[#A4C7B5] hover:text-[#FAFAFA] cursor-pointer"
                                }`}
                              >
                                <span>{availability.label}</span>
                                <span className="ml-1.5 text-[10px] font-mono opacity-80">
                                  {availability.available ? "• Live" : "• Meta pending"}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-[#A4C7B5] leading-snug">
                          Web Chat and Email are available for purchase today. WhatsApp, Instagram, and Messenger await Meta approval and remain blocked from checkout until approved.
                        </p>
                      </div>
                    )}

                    <ul className="space-y-2.5 pt-4 border-t border-[#0D4729]">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2 text-xs text-[#E3F3E8]"
                          data-optical-capture="text"
                        >
                          <Check size={14} className="text-[#10B981] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={
                      loggedIn
                        ? isSingle
                          ? `/dashboard?section=settings&plan=single_platform&channel=${selectedPlatform}#billing`
                          : "/dashboard?section=settings#billing"
                        : "/signup"
                    }
                    onClick={() => {
                      if (typeof window !== "undefined" && isSingle && isSinglePlatformChannelAvailable(selectedPlatform)) {
                        window.localStorage.setItem("starx_selected_single_platform", selectedPlatform);
                      }
                    }}
                    className={isPopular ? "sx-cta-primary w-full" : "sx-cta-secondary w-full"}
                  >
                    <span>
                      {loggedIn
                        ? "Open workspace billing"
                        : isSingle
                          ? `Start 7-day trial · ${PLATFORM_CHANNEL_LABELS[selectedPlatform]}`
                          : `Start 7-day trial`}
                    </span>
                    <ArrowUpRight size={15} />
                  </Link>
                </article>
              );
            })}
          </div>

          {/* Capacity Comparison Matrix */}
          <div className="space-y-6 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="sx-display-md" data-optical-capture="text">
                Compare workspace capacity
              </h2>
              <span className="md:hidden text-[11px] font-mono text-[#A4C7B5]">
                Swipe table &rarr;
              </span>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-[#0D4729] bg-[#010B06]" data-optical-capture="box">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <caption className="sr-only">Workspace plan quotas</caption>
                <thead>
                  <tr className="border-b border-[#0D4729]">
                    <th scope="col" className="py-4 px-5 text-xs font-mono uppercase tracking-wider text-[#A4C7B5]">
                      Allowance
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
          </div>

          {/* Interactive Add-ons v1.0 Marketplace Simulator */}
          <div className="space-y-6 pt-4" id="addons">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="sx-display-md" data-optical-capture="text">
                  Add-on marketplace ({ADDON_PRODUCTS.length} products)
                </h2>
                <p className="text-sm text-[#A4C7B5] mt-1">
                  $5 minimum standalone purchase · 12-month consumption validity · Included monthly credits used first.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Simulate base plan"
                  value={selectedPlan}
                  onChange={(e) => setSelectedPlan(e.target.value as PaidPlanTier)}
                  className="px-3 py-2 min-h-[44px] rounded-lg bg-[#010B06] border border-[#0D4729] text-base md:text-xs text-[#FAFAFA]"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (${p.price}/mo)
                    </option>
                  ))}
                </select>
                <div className="inline-flex p-1 rounded-lg border border-[#0D4729] bg-[#010B06]">
                  <button
                    type="button"
                    onClick={() => setAddonKind("consumption_pack")}
                    className={`px-3 py-1.5 min-h-[40px] rounded-md text-xs cursor-pointer ${
                      addonKind === "consumption_pack" ? "bg-[#10B981]/20 text-[#D6F7E8]" : "text-[#A4C7B5]"
                    }`}
                  >
                    Usage Packs
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddonKind("recurring_capacity")}
                    className={`px-3 py-1.5 min-h-[40px] rounded-md text-xs cursor-pointer ${
                      addonKind === "recurring_capacity" ? "bg-[#10B981]/20 text-[#D6F7E8]" : "text-[#A4C7B5]"
                    }`}
                  >
                    Capacity Upgrades
                  </button>
                </div>
              </div>
            </div>

            <div className="relative max-w-md">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#A4C7B5]" />
              <input
                type="search"
                value={addonSearch}
                onChange={(e) => setAddonSearch(e.target.value)}
                placeholder="Search AI credits, storage, CRM, workflows..."
                className="w-full min-h-[44px] pl-9 pr-4 py-2 rounded-lg bg-[#010B06] border border-[#0D4729] text-base md:text-sm text-[#FAFAFA] placeholder:text-[#6D9481]"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
                {filteredAddons.map((prod) => {
                  const elig = checkAddonEligibility(prod, selectedPlan, selectedPlatform, false, 1);
                  const qty = cart[prod.id] ?? 0;
                  return (
                    <div
                      key={prod.id}
                      className="rounded-xl p-4 border border-[#0D4729] bg-[#010B06] flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#FAFAFA]">{prod.name}</span>
                          <span className="text-sm font-mono text-[#34D399]">
                            ${prod.priceUsd}
                            {prod.kind === "recurring_capacity" ? "/mo" : ""}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#A4C7B5] mt-1">
                          {prod.kind === "consumption_pack" ? "One-time · 12-mo validity" : `Recurring · $${prod.annualPriceUsd}/yr`}
                          {!prod.enabled && " · Pending capacity activation"}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        {elig.eligible ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${prod.name}`}
                              onClick={() => setCart((c) => ({ ...c, [prod.id]: Math.max(0, (c[prod.id] ?? 0) - 1) }))}
                              className="min-w-[38px] min-h-[38px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center rounded-lg border border-[#0D4729] text-sm sm:text-xs text-[#FAFAFA] cursor-pointer"
                            >
                              -
                            </button>
                            <span className="text-xs font-mono text-[#D6F7E8] min-w-[16px] text-center">{qty}</span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${prod.name}`}
                              onClick={() => setCart((c) => ({ ...c, [prod.id]: (c[prod.id] ?? 0) + 1 }))}
                              className="min-w-[38px] min-h-[38px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center rounded-lg border border-[#34D399]/50 text-sm sm:text-xs text-[#D6F7E8] cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#6D9481]">{elig.reason}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Cart & Upgrade Recommendation */}
              <div className="rounded-2xl p-6 border border-[#0D4729] bg-[#071D13] space-y-4">
                <div className="flex items-center gap-2 text-[#FAFAFA] font-medium">
                  <ShoppingBag size={16} className="text-[#34D399]" />
                  <span>Pricing Simulator Cart</span>
                </div>
                <div className="space-y-2 text-xs text-[#A4C7B5] border-t border-[#0D4729] pt-3">
                  <div className="flex justify-between">
                    <span>Base ({CANONICAL_PLANS[selectedPlan].name})</span>
                    <span className="font-mono text-[#FAFAFA]">
                      ${basePeriodUsd}/{cycle === "annual" ? "yr" : "mo"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Recurring add-ons</span>
                    <span className="font-mono text-[#FAFAFA]">${(quote.recurringMonthlyCents / 100).toFixed(2)}/mo</span>
                  </div>
                  <div className="flex justify-between">
                    <span>One-time packs</span>
                    <span className="font-mono text-[#FAFAFA]">${(quote.oneTimeCents / 100).toFixed(2)}</span>
                  </div>
                </div>
                {quote.recommendation && (
                  <div className="rounded-lg p-3 bg-[#10B981]/10 border border-[#34D399]/40 text-xs text-[#D6F7E8]">
                    {quote.recommendation.reason}
                  </div>
                )}
                {!quote.valid && quote.errors.length > 0 && (
                  <div className="text-xs text-amber-300">{quote.errors[0]}</div>
                )}
                <button
                  type="button"
                  onClick={() => setCart({})}
                  className="text-xs text-[#A4C7B5] underline cursor-pointer"
                >
                  Clear cart
                </button>
                <p className="text-[11px] text-[#6D9481]">
                  Simulator only. Excludes taxes and proration. Actual purchases require an active paid workspace and server validation.
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
            Subscriptions are processed by Creem as Merchant of Record. Meta messaging channels require account authorization and applicable approvals. Questions? Contact{" "}
            <a href={getSupportMailto("Pricing & Plans")} className="text-[#34D399] underline">
              {SUPPORT_EMAIL}
            </a>
            .
          </p>

          <Questions faqs={pricingFaqs} />
        </div>
      </section>
    </div>
  );
}
