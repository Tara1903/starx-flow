"use client";

import { StartingPlanRecommenderBand } from "@/components/flagship/StartingPlanRecommenderBand";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Check, ChevronDown, Info, Search, ShoppingBag } from "lucide-react";
import {
  ADDON_PRODUCTS,
  CANONICAL_PLANS,
  PLATFORM_CHANNEL_LABELS,
  SINGLE_PLATFORM_CHANNEL_AVAILABILITY,
  isSinglePlatformChannelAvailable,
  type AddonProduct,
  type BillingCycle,
  type PaidPlanTier,
  type PlatformChannel,
} from "@/lib/plans";
import { checkAddonEligibility, quoteAddonCart } from "@/lib/entitlements/upgradeRecommender";
import { useAuthStore } from "@/store/authStore";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

const plans = [
  CANONICAL_PLANS.single_platform,
  CANONICAL_PLANS.starter,
  CANONICAL_PLANS.growth,
  CANONICAL_PLANS.pro,
];

const COMPARISON_GROUPS = [
  {
    id: "core",
    title: "Core Capacity & Quotas",
    defaultOpen: true,
    rows: [
      ["Monthly AI credits", "ai_credits_per_month"],
      ["Workspaces", "workspaces"],
      ["Team members", "team_members"],
      ["Connected accounts", "connected_accounts"],
      ["CRM contacts", "crm_contacts"],
    ],
  },
  {
    id: "automation",
    title: "Automation, Messaging & Bookings",
    defaultOpen: false,
    rows: [
      ["Automation runs / month", "automation_executions_per_month"],
      ["Automated messages / month", "automated_outbound_messages_per_month"],
      ["Active workflows", "active_workflows"],
      ["Booking pages", "booking_pages"],
    ],
  },
  {
    id: "infra",
    title: "Storage, API & History",
    defaultOpen: false,
    rows: [
      ["Storage (MB)", "total_storage_mb"],
      ["Monthly bandwidth (MB)", "monthly_bandwidth_mb"],
      ["API requests / min", "api_requests_per_min"],
      ["Audit history (days)", "audit_history_days"],
    ],
  },
] as const;

const ADDON_CATEGORY_LABELS: Record<AddonProduct["category"], string> = {
  ai_credits: "AI Credits",
  automated_messages: "Automated Messaging",
  email_delivery: "Email Delivery",
  automation_executions: "Workflow Execution Packs",
  appointments: "Appointment Volume Packs",
  orders: "Order Volume Packs",
  form_submissions: "Intake Form Packs",
  campaigns: "Campaign Packs",
  bandwidth: "Bandwidth Packs",
  team_workspace: "Team Seats & Workspaces",
  storage_kb: "Storage & Knowledge Base",
  crm: "CRM Contacts & Pipelines",
  calendar_booking: "Calendars & Booking Pages",
  business_os: "Business OS Capacity",
  automation_comms: "Workflows & Saved Replies",
};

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
  const [showPendingChannels, setShowPendingChannels] = useState(false);
  const [addonKind, setAddonKind] = useState<"consumption_pack" | "recurring_capacity">("consumption_pack");
  const [addonSearch, setAddonSearch] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [openAddonCategories, setOpenAddonCategories] = useState<Record<string, boolean>>({
    ai_credits: true,
    team_workspace: true,
  });
  const [openCompareGroups, setOpenCompareGroups] = useState<Record<string, boolean>>({
    core: true,
    automation: false,
    infra: false,
  });
  const [cart, setCart] = useState<Record<string, number>>({});
  const [expandedPlan, setExpandedPlan] = useState<string | null>(null);
  const loggedIn = useAuthStore((s) => s.isLoggedIn);

  const groupedAddons = useMemo(() => {
    const q = addonSearch.trim().toLowerCase();
    const map = new Map<AddonProduct["category"], AddonProduct[]>();
    for (const prod of ADDON_PRODUCTS) {
      if (prod.kind !== addonKind) continue;
      if (availableOnly && !prod.enabled) continue;
      if (
        q &&
        !prod.name.toLowerCase().includes(q) &&
        !ADDON_CATEGORY_LABELS[prod.category].toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = map.get(prod.category) ?? [];
      list.push(prod);
      map.set(prod.category, list);
    }
    return Array.from(map.entries());
  }, [addonKind, addonSearch, availableOnly]);

  const totalMatchingAddons = useMemo(
    () => groupedAddons.reduce((sum, [, items]) => sum + items.length, 0),
    [groupedAddons],
  );

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([productId, quantity]) => ({ productId, quantity })),
    [cart],
  );

  const totalCartUnits = useMemo(
    () => cartLines.reduce((sum, line) => sum + line.quantity, 0),
    [cartLines],
  );

  const quote = useMemo(
    () => quoteAddonCart(cartLines, selectedPlan, selectedPlatform, false),
    [cartLines, selectedPlan, selectedPlatform],
  );

  const baseMonthlyUsd = CANONICAL_PLANS[selectedPlan].price;
  const basePeriodUsd = cycle === "annual" ? CANONICAL_PLANS[selectedPlan].annualPrice : baseMonthlyUsd;

  const isSearchingAddons = addonSearch.trim().length > 0;

  return (
    <div data-surface="dark" className="bp-page">
      {/* 07A — Linear Obsidian Pricing Matrix (#08090A / #0F1011) */}
      <section id="pricing-plans" className="bp-pricing-linear pt-28 pb-20 sm:pt-36 sm:pb-24 px-5 sm:px-8">
        <div className="max-w-[1220px] mx-auto space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/10 pb-8">
            <div className="space-y-4 max-w-2xl">
              <p
                style={{
                  margin: 0,
                  fontFamily: "var(--font-sx-mono), monospace",
                  fontSize: "11px",
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  color: "#67E8F9",
                }}
              >
                Pricing
              </p>
              <h1
                style={{
                  margin: 0,
                  fontSize: "clamp(38px, 4.8vw, 60px)",
                  fontWeight: 500,
                  lineHeight: 1.04,
                  letterSpacing: "-0.03em",
                  color: "#F8FAFC",
                }}
              >
                Flat subscriptions.{" "}
                <span style={{ color: "#94A3B8" }}>Zero booking commissions.</span>
              </h1>
              <p style={{ margin: 0, fontSize: "16px", lineHeight: 1.55, color: "#CBD5E1" }}>
                Predictable USD plans with a 7-day free trial, cost-weighted AI credits, and annual billing with two months free (16.67% savings).
              </p>
            </div>

            <div
              className="inline-flex p-1 rounded-full border border-white/15 bg-[#0F1011] self-start shrink-0"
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
                    className="px-4 py-2 min-h-[42px] rounded-full text-xs font-medium transition-colors cursor-pointer"
                    style={
                      isSelected
                        ? { background: "#34D399", color: "#06070B" }
                        : { background: "transparent", color: "#CBD5E1" }
                    }
                  >
                    {value === "monthly" ? "Monthly" : "Annual (2 months free)"}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Uniform Height 4-Column Plan Matrix */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
            {plans.map((plan) => {
              const price = cycle === "annual" ? plan.annualPrice : plan.price;
              const isPopular = Boolean(plan.popular);
              const isSingle = plan.id === "single_platform";

              return (
                <article
                  key={plan.id}
                  className="bp-pricing-linear-card rounded-2xl p-6 flex flex-col justify-between gap-6"
                  style={
                    isPopular
                      ? {
                          borderColor: "rgba(52, 211, 153, 0.58)",
                          boxShadow: "0 20px 60px rgba(0, 245, 160, 0.12)",
                        }
                      : undefined
                  }
                >
                  <div className="space-y-5 flex-1 flex flex-col">
                    <div className="flex items-center justify-between gap-2 min-h-[28px]">
                      <h2 className="text-lg font-medium text-[#F8FAFC]">{plan.name}</h2>
                      {isPopular && (
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[11px] border"
                          style={{
                            fontFamily: "var(--font-sx-mono), monospace",
                            borderColor: "rgba(52, 211, 153, 0.48)",
                            background: "rgba(52, 211, 153, 0.14)",
                            color: "#A5E8CF",
                          }}
                        >
                          Recommended
                        </span>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed min-h-[38px]" style={{ color: "#CBD5E1" }}>
                      {plan.description}
                    </p>

                    <div key={`${plan.id}-${cycle}`} className="flex items-baseline gap-1.5" aria-live="polite">
                      <span className="text-4xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums">
                        ${price}
                      </span>
                      <span className="text-xs" style={{ color: "#94A3B8" }}>
                        USD / {cycle === "annual" ? "year" : "month"}
                      </span>
                    </div>

                    <ul className="space-y-2.5 pt-4 border-t border-white/10">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs" style={{ color: "#E2E8F0" }}>
                          <Check size={14} color="#34D399" className="shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    {/* Compact Single-Platform Channel Selector aligned cleanly without inflating card height */}
                    {isSingle && (
                      <div className="rounded-xl p-2.5 border border-white/12 bg-[#0B0C10] space-y-2">
                        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#CBD5E1]">
                          <span>Active Channel (1)</span>
                          <button
                            type="button"
                            aria-expanded={showPendingChannels}
                            onClick={() => setShowPendingChannels((v) => !v)}
                            className="text-amber-300 hover:underline cursor-pointer"
                          >
                            {showPendingChannels ? "Hide Meta status" : "3 Meta pending"}
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Single Platform channels">
                          {(["web_chat", "email"] as const).map((ch) => {
                            const availability = SINGLE_PLATFORM_CHANNEL_AVAILABILITY[ch];
                            const selected = selectedPlatform === ch;
                            return (
                              <button
                                key={ch}
                                type="button"
                                aria-pressed={selected}
                                aria-label={`${availability.label} (Live channel)`}
                                onClick={() => {
                                  setShowPendingChannels(false);
                                  setSelectedPlatform(ch);
                                }}
                                className="px-2.5 py-1.5 rounded-md text-[11px] border transition-colors cursor-pointer truncate"
                                style={
                                  selected
                                    ? {
                                        borderColor: "#34D399",
                                        background: "rgba(52, 211, 153, 0.16)",
                                        color: "#F8FAFC",
                                      }
                                    : {
                                        borderColor: "rgba(255, 255, 255, 0.14)",
                                        color: "#CBD5E1",
                                      }
                                }
                              >
                                {availability.label} • Live
                              </button>
                            );
                          })}
                        </div>
                        {showPendingChannels && (
                          <div className="pt-1.5 border-t border-white/10 space-y-1 text-[11px] text-amber-200/95" role="status">
                            <p className="leading-snug m-0">
                              WhatsApp, Instagram &amp; Messenger are currently awaiting Meta App Review approval.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="pt-1 mt-auto">
                      <button
                        type="button"
                        aria-expanded={expandedPlan === plan.id}
                        onClick={() => setExpandedPlan(expandedPlan === plan.id ? null : plan.id)}
                        className="w-full py-2 px-3 rounded-lg border border-white/12 bg-[#0B0C10]/85 flex items-center justify-between text-[11px] text-[#CBD5E1] hover:border-[#34D399]/50 cursor-pointer"
                      >
                        <span style={{ fontFamily: "var(--font-sx-mono), monospace" }}>
                          Plan limits summary
                        </span>
                        <ChevronDown
                          size={13}
                          aria-hidden="true"
                          style={{
                            transform: expandedPlan === plan.id ? "rotate(180deg)" : "rotate(0deg)",
                            transition: "transform 180ms ease",
                          }}
                        />
                      </button>
                      {expandedPlan === plan.id && (
                        <dl className="mt-2.5 p-3 rounded-lg bg-[#06070B]/90 border border-white/10 space-y-1.5 text-[11px]">
                          <div className="flex justify-between gap-2">
                            <dt style={{ color: "#94A3B8" }}>AI Credits / mo</dt>
                            <dd className="text-[#F8FAFC] font-mono">{formatQuota(plan.limits.ai_credits_per_month)}</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt style={{ color: "#94A3B8" }}>Team / Workspaces</dt>
                            <dd className="text-[#F8FAFC] font-mono">
                              {plan.limits.team_members} / {plan.limits.workspaces}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt style={{ color: "#94A3B8" }}>Storage</dt>
                            <dd className="text-[#F8FAFC] font-mono">{formatQuota(plan.limits.total_storage_mb)} MB</dd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <dt style={{ color: "#94A3B8" }}>CRM Contacts</dt>
                            <dd className="text-[#F8FAFC] font-mono">{formatQuota(plan.limits.crm_contacts)}</dd>
                          </div>
                        </dl>
                      )}
                    </div>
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
                    className="w-full min-h-[44px] rounded-lg px-4 py-2.5 inline-flex items-center justify-center gap-2 text-xs font-semibold transition-colors"
                    style={
                      isPopular
                        ? { background: "#34D399", color: "#06070B", textDecoration: "none" }
                        : {
                            background: "rgba(255, 255, 255, 0.05)",
                            border: "1px solid rgba(255, 255, 255, 0.14)",
                            color: "#F8FAFC",
                            textDecoration: "none",
                          }
                    }
                  >
                    <span>
                      {loggedIn
                        ? "Open workspace billing"
                        : isSingle
                          ? `Start 7-day trial · ${PLATFORM_CHANNEL_LABELS[selectedPlatform]}`
                          : "Start 7-day trial"}
                    </span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                </article>
              );
            })}
          </div>

          {/* 7-Day Trial Baseline Note */}
          <div className="rounded-xl border border-white/12 bg-[#0F1011] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#CBD5E1]">
              <strong className="text-[#F8FAFC] font-medium">7-Day Free Trial:</strong> Non-renewable evaluation across all 5 channels (100 AI credits · 100 CRM contacts · 100 automation runs · 100 MB storage). No credit card required.
            </span>
            <Link href="/signup" className="text-[#34D399] hover:underline font-medium shrink-0">
              Begin free trial →
            </Link>
          </div>
        </div>
      </section>

      {/* 07B — Supabase Midnight Indigo Grouped Comparison & Categorized 92-Addon Marketplace (#020624) */}
      <StartingPlanRecommenderBand compact />

      <section className="bp-pricing-supabase py-20 sm:py-24 pb-36 sm:pb-28 px-5 sm:px-8">
        <div className="max-w-[1220px] mx-auto space-y-16">
          {/* Grouped Expandable Comparison */}
          <div className="space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#F8FAFC]">
                Compare workspace capacity
              </h2>
              <span className="text-xs font-mono text-[#A5B4FC]">
                Select any group below to inspect full quota limits
              </span>
            </div>

            <div className="space-y-3">
              {COMPARISON_GROUPS.map((group) => {
                const isOpen = openCompareGroups[group.id] ?? false;
                return (
                  <div key={group.id} className="rounded-2xl border border-indigo-400/20 bg-[#0A1038]/80 overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setOpenCompareGroups((prev) => ({ ...prev, [group.id]: !isOpen }))
                      }
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-indigo-500/10 cursor-pointer"
                    >
                      <span className="text-sm font-medium text-[#F8FAFC]">{group.title}</span>
                      <ChevronDown
                        size={16}
                        color="#67E8F9"
                        aria-hidden="true"
                        style={{
                          transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 180ms ease",
                        }}
                      />
                    </button>

                    {isOpen && (
                      <div className="border-t border-indigo-400/20">
                        <div className="hidden md:grid grid-cols-5 px-5 py-2.5 text-[11px] font-mono uppercase tracking-wider text-[#A5B4FC] border-b border-indigo-400/15">
                          <div>Allowance</div>
                          {plans.map((p) => (
                            <div key={p.id}>{p.name}</div>
                          ))}
                        </div>
                        <div className="divide-y divide-indigo-400/15">
                          {group.rows.map(([label, key]) => (
                            <div
                              key={key}
                              className="px-5 py-3.5 grid grid-cols-1 md:grid-cols-5 gap-2.5 md:items-center"
                            >
                              <div className="text-sm text-[#E2E8F0]">{label}</div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 md:contents gap-2">
                                {plans.map((plan) => (
                                  <div key={plan.id} className="flex flex-col md:block">
                                    <span className="md:hidden text-[10px] font-mono uppercase text-[#A5B4FC]">
                                      {plan.name}
                                    </span>
                                    <span
                                      className="text-sm tabular-nums"
                                      style={{ fontFamily: "var(--font-sx-mono), monospace", color: "#34D399" }}
                                    >
                                      {formatQuota(plan.limits[key])}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Categorized 92-Product Add-On Catalog + Sticky Simulator */}
          <div className="space-y-6" id="addons">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#F8FAFC]">
                  Add-on marketplace ({ADDON_PRODUCTS.length} products)
                </h2>
                <p className="text-sm mt-1" style={{ color: "#CBD5E1" }}>
                  $5 minimum standalone purchase · 12-month consumption validity · Included monthly credits used first.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Simulate base plan"
                  value={selectedPlan}
                  onChange={(e) => setSelectedPlan(e.target.value as PaidPlanTier)}
                  className="px-3 py-2 min-h-[42px] rounded-lg border border-indigo-400/25 bg-[#0A1038] text-xs text-[#F8FAFC]"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (${p.price}/mo)
                    </option>
                  ))}
                </select>
                <div className="inline-flex p-1 rounded-lg border border-indigo-400/25 bg-[#0A1038]">
                  <button
                    type="button"
                    onClick={() => setAddonKind("consumption_pack")}
                    className="px-3 py-1.5 min-h-[38px] rounded-md text-xs cursor-pointer"
                    style={
                      addonKind === "consumption_pack"
                        ? { background: "rgba(103, 232, 249, 0.18)", color: "#67E8F9" }
                        : { color: "#CBD5E1" }
                    }
                  >
                    Usage Packs
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddonKind("recurring_capacity")}
                    className="px-3 py-1.5 min-h-[38px] rounded-md text-xs cursor-pointer"
                    style={
                      addonKind === "recurring_capacity"
                        ? { background: "rgba(103, 232, 249, 0.18)", color: "#67E8F9" }
                        : { color: "#CBD5E1" }
                    }
                  >
                    Capacity Upgrades
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:max-w-md">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" color="#67E8F9" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search add-on products"
                  value={addonSearch}
                  onChange={(e) => setAddonSearch(e.target.value)}
                  placeholder="Search AI credits, storage, CRM, workflows..."
                  className="w-full min-h-[42px] pl-9 pr-4 py-2 rounded-lg border border-indigo-400/25 bg-[#0A1038] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8] outline-none focus:border-[#34D399]"
                />
              </div>

              <div className="flex items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                    className="w-4 h-4 rounded border-indigo-400/30 bg-[#060A28]"
                  />
                  <span>Available now only</span>
                </label>
                <span className="font-mono text-[#67E8F9]">{totalMatchingAddons} matching</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Collapsible Addon Categories */}
              <div className="lg:col-span-8 space-y-3">
                {groupedAddons.length === 0 ? (
                  <div className="rounded-xl p-6 border border-indigo-400/20 bg-[#0A1038]/80 text-center space-y-2">
                    <p className="text-sm text-[#F8FAFC]">No add-ons match your current filter.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setAddonSearch("");
                        setAvailableOnly(false);
                      }}
                      className="text-xs underline text-[#34D399] cursor-pointer"
                    >
                      Reset add-on filters
                    </button>
                  </div>
                ) : (
                  groupedAddons.map(([category, items]) => {
                    const catOpen = isSearchingAddons || (openAddonCategories[category] ?? false);
                    return (
                      <div key={category} className="rounded-xl border border-indigo-400/20 bg-[#0A1038]/75 overflow-hidden">
                        <button
                          type="button"
                          aria-expanded={catOpen}
                          onClick={() =>
                            setOpenAddonCategories((prev) => ({
                              ...prev,
                              [category]: !catOpen,
                            }))
                          }
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-indigo-500/10 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-medium text-[#F8FAFC]">
                              {ADDON_CATEGORY_LABELS[category]}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono bg-[#060A28] border border-indigo-400/25 text-[#67E8F9]">
                              {items.length}
                            </span>
                          </div>
                          <ChevronDown
                            size={15}
                            color="#67E8F9"
                            aria-hidden="true"
                            style={{
                              transform: catOpen ? "rotate(180deg)" : "rotate(0deg)",
                              transition: "transform 180ms ease",
                            }}
                          />
                        </button>

                        {catOpen && (
                          <div className="p-3.5 pt-0 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-indigo-400/15 mt-1 pt-3.5">
                            {items.map((prod) => {
                              const elig = checkAddonEligibility(prod, selectedPlan, selectedPlatform, false, 1);
                              const qty = cart[prod.id] ?? 0;
                              return (
                                <div
                                  key={prod.id}
                                  className="rounded-xl p-3.5 border border-indigo-400/20 bg-[#060A28]/90 flex flex-col justify-between gap-3"
                                >
                                  <div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-sm font-medium text-[#F8FAFC]">{prod.name}</span>
                                      <span
                                        className="text-sm shrink-0"
                                        style={{ fontFamily: "var(--font-sx-mono), monospace", color: "#34D399" }}
                                      >
                                        ${prod.priceUsd}
                                        {prod.kind === "recurring_capacity" ? "/mo" : ""}
                                      </span>
                                    </div>
                                    <p className="text-[11px] mt-1" style={{ color: "#94A3B8" }}>
                                      {prod.kind === "consumption_pack"
                                        ? "One-time · 12-mo validity"
                                        : `Recurring · $${prod.annualPriceUsd}/yr`}
                                      {!prod.enabled && " · Pending activation"}
                                    </p>
                                  </div>

                                  <div className="flex items-center justify-between gap-2">
                                    {elig.eligible ? (
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          aria-label={`Decrease quantity of ${prod.name}`}
                                          onClick={() =>
                                            setCart((c) => ({ ...c, [prod.id]: Math.max(0, (c[prod.id] ?? 0) - 1) }))
                                          }
                                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg border border-indigo-400/30 text-xs text-[#F8FAFC] cursor-pointer"
                                        >
                                          -
                                        </button>
                                        <span
                                          className="text-xs min-w-[16px] text-center"
                                          style={{ fontFamily: "var(--font-sx-mono), monospace", color: "#34D399" }}
                                        >
                                          {qty}
                                        </span>
                                        <button
                                          type="button"
                                          aria-label={`Increase quantity of ${prod.name}`}
                                          onClick={() =>
                                            setCart((c) => ({ ...c, [prod.id]: (c[prod.id] ?? 0) + 1 }))
                                          }
                                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg border text-xs text-[#F8FAFC] cursor-pointer"
                                          style={{ borderColor: "#34D399" }}
                                        >
                                          +
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="text-[11px]" style={{ color: "#94A3B8" }}>
                                        {elig.reason}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Sticky Desktop Pricing Simulator Summary */}
              <div
                id="simulator-summary"
                className="lg:col-span-4 lg:sticky lg:top-28 rounded-2xl p-6 border border-indigo-400/25 bg-[#0A1038]/90 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#F8FAFC] font-medium">
                    <ShoppingBag size={16} color="#34D399" aria-hidden="true" />
                    <span>Pricing Simulator Cart</span>
                  </div>
                  {totalCartUnits > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[#34D399]/15 text-[#A5E8CF]">
                      {totalCartUnits} selected
                    </span>
                  )}
                </div>

                <div className="space-y-2 text-xs border-t border-indigo-400/20 pt-3" style={{ color: "#CBD5E1" }}>
                  <div className="flex justify-between">
                    <span>Base ({CANONICAL_PLANS[selectedPlan].name})</span>
                    <span className="text-[#F8FAFC]" style={{ fontFamily: "var(--font-sx-mono), monospace" }}>
                      ${basePeriodUsd}/{cycle === "annual" ? "yr" : "mo"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Recurring add-ons</span>
                    <span className="text-[#F8FAFC]" style={{ fontFamily: "var(--font-sx-mono), monospace" }}>
                      ${(quote.recurringMonthlyCents / 100).toFixed(2)}/mo
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>One-time packs</span>
                    <span className="text-[#F8FAFC]" style={{ fontFamily: "var(--font-sx-mono), monospace" }}>
                      ${(quote.oneTimeCents / 100).toFixed(2)}
                    </span>
                  </div>
                </div>

                {quote.recommendation && (
                  <div
                    className="rounded-lg p-3 border text-xs flex items-start gap-2"
                    style={{
                      borderColor: "rgba(52, 211, 153, 0.42)",
                      background: "rgba(52, 211, 153, 0.12)",
                      color: "#F8FAFC",
                    }}
                  >
                    <Info size={14} color="#34D399" className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{quote.recommendation.reason}</span>
                  </div>
                )}

                {!quote.valid && quote.errors.length > 0 && (
                  <div className="text-xs text-amber-300">{quote.errors[0]}</div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCart({})}
                    className="text-xs text-[#CBD5E1] underline hover:text-[#F8FAFC] cursor-pointer"
                  >
                    Clear cart
                  </button>
                  <Link
                    href={loggedIn ? "/dashboard?section=settings#billing" : "/signup"}
                    className="text-xs font-medium text-[#34D399] hover:underline"
                  >
                    {loggedIn ? "Manage in billing →" : "Start 7-day trial →"}
                  </Link>
                </div>

                <p className="text-[11px]" style={{ color: "#94A3B8" }}>
                  Simulator only. Excludes taxes and proration. Actual purchases require an active paid workspace and server validation.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-indigo-400/20">
            {pricingFaqs.map((faq) => (
              <article key={faq.question} className="rounded-2xl p-6 border border-indigo-400/20 bg-[#0A1038]/80 space-y-2">
                <h3 className="text-base font-medium text-[#F8FAFC]">{faq.question}</h3>
                <p className="text-sm leading-relaxed" style={{ color: "#CBD5E1" }}>
                  {faq.answer}
                </p>
              </article>
            ))}
          </div>

          <p className="text-xs leading-relaxed" style={{ color: "#94A3B8" }}>
            Subscriptions are processed by Creem as Merchant of Record. Meta messaging channels require account authorization and applicable approvals. Questions? Contact{" "}
            <a href={getSupportMailto("Pricing & Plans")} className="underline" style={{ color: "#34D399" }}>
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
