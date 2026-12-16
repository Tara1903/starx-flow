import {
  CANONICAL_PLANS,
  isSinglePlatformChannelAvailable,
  type BillingCycle,
  type CanonicalPlan,
  type PaidPlanTier,
  type PlatformChannel,
} from "@/lib/plans";

export interface PlanRecommendationInput {
  channelsNeeded: "single" | "multi";
  preferredSingleChannel: PlatformChannel;
  teamSize: number;
  workspacesNeeded: number;
  requiresDigitalWaiversOrIntake: boolean;
  requiresAdvancedAnalytics: boolean;
  requiresCustomReporting: boolean;
  cycle: BillingCycle;
}

export interface PlanRecommendationResult {
  evaluated: boolean;
  exceedsStandardTiers: boolean;
  recommendedTier: PaidPlanTier;
  plan: CanonicalPlan;
  displayedPrice: number;
  displayedPeriodLabel: string;
  trialPlan: CanonicalPlan;
  singleChannelBlockedByMeta: boolean;
  suitabilityReasons: readonly string[];
  caveats: readonly string[];
  estimatorDisclaimer: string;
}

const ORDERED_PAID_TIERS: readonly PaidPlanTier[] = [
  "single_platform",
  "starter",
  "growth",
  "pro",
];

/**
 * Deterministically evaluates verified CANONICAL_PLANS allowances and selects
 * the lowest qualifying subscription tier rather than upselling unnecessarily.
 */
export function recommendStartingPlan(
  input: PlanRecommendationInput,
): PlanRecommendationResult {
  const team = Math.max(1, Math.round(input.teamSize || 1));
  const workspaces = Math.max(1, Math.round(input.workspacesNeeded || 1));
  const singlePendingMeta =
    input.channelsNeeded === "single" &&
    !isSinglePlatformChannelAvailable(input.preferredSingleChannel);

  const proLimits = CANONICAL_PLANS.pro.limits;
  if (team > proLimits.team_members || workspaces > proLimits.workspaces) {
    const pro = CANONICAL_PLANS.pro;
    const price = input.cycle === "annual" ? pro.annualPrice : pro.price;
    return {
      evaluated: false,
      exceedsStandardTiers: true,
      recommendedTier: "pro",
      plan: pro,
      displayedPrice: price,
      displayedPeriodLabel: input.cycle === "annual" ? "/year (2 months free)" : "/month",
      trialPlan: CANONICAL_PLANS.trial,
      singleChannelBlockedByMeta: singlePendingMeta,
      suitabilityReasons: [
        `Requested requirements (${team} team members, ${workspaces} workspaces) exceed standard Pro allowances (${proLimits.team_members} members / ${proLimits.workspaces} workspaces).`,
      ],
      caveats: [
        "Standard self-serve tiers top out at Pro ($99/mo or $990/yr). Contact sales or book a guided demo to discuss custom capacity.",
      ],
      estimatorDisclaimer:
        "Illustrative recommendation only — not an active quote or purchase. Actual workspace billing depends on live Creem configuration.",
    };
  }

  let selectedTier: PaidPlanTier = "pro";

  for (const tier of ORDERED_PAID_TIERS) {
    const candidate = CANONICAL_PLANS[tier];
    const limits = candidate.limits;
    const flags = candidate.featureFlags;

    if (team > limits.team_members) continue;
    if (workspaces > limits.workspaces) continue;
    if (input.channelsNeeded === "multi" && limits.platforms < 2) continue;
    // Pending Meta channels cannot purchase Single Platform checkout self-serve until approved
    if (tier === "single_platform" && singlePendingMeta) continue;
    if (input.requiresDigitalWaiversOrIntake && !flags.digital_waivers) continue;
    if (input.requiresAdvancedAnalytics && !flags.advanced_analytics) continue;
    if (input.requiresCustomReporting && !flags.custom_reporting) continue;

    selectedTier = tier;
    break;
  }

  const plan = CANONICAL_PLANS[selectedTier];
  const displayedPrice = input.cycle === "annual" ? plan.annualPrice : plan.price;

  const suitabilityReasons: string[] = [
    `Lowest qualifying plan supporting ${team} team ${team === 1 ? "member" : "members"} and ${workspaces} ${workspaces === 1 ? "workspace" : "workspaces"}.`,
    `${plan.limits.ai_credits_per_month.toLocaleString("en-US")} monthly AI credits, ${plan.limits.crm_contacts.toLocaleString("en-US")} CRM contacts, and ${plan.limits.automation_executions_per_month.toLocaleString("en-US")} automation runs included.`,
  ];

  if (selectedTier === "single_platform") {
    suitabilityReasons.push("Matches single-channel live usage (Web Chat or verified Business Email).");
  } else if (input.channelsNeeded === "multi") {
    suitabilityReasons.push("Includes unified inbox & cross-platform workflow allowances (all 5 platform slots; Meta channels await approval).");
  }

  const caveats: string[] = [
    "No per-booking commission; overage is governed cleanly by plan allowances or optional add-on packs.",
    "Start with the 7-day free trial (100 credits, 100 contacts, 100 automation runs, no card required).",
  ];

  if (singlePendingMeta) {
    caveats.unshift(
      "WhatsApp, Instagram, and Messenger await Meta App Review approval, so self-serve Single Platform checkout is restricted to Web Chat or Email. Starter ($29/mo) or the 7-day free trial prepares multi-channel workspaces cleanly.",
    );
  }

  return {
    evaluated: true,
    exceedsStandardTiers: false,
    recommendedTier: selectedTier,
    plan,
    displayedPrice,
    displayedPeriodLabel: input.cycle === "annual" ? "/year (2 months free)" : "/month",
    trialPlan: CANONICAL_PLANS.trial,
    singleChannelBlockedByMeta: singlePendingMeta,
    suitabilityReasons,
    caveats,
    estimatorDisclaimer:
      "Recommendation based on published plan entitlements — final checkout occurs only after signup in Creem where live billing is enabled.",
  };
}
