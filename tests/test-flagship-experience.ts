import assert from "node:assert/strict";
import { recommendStartingPlan } from "../src/lib/flagship/planRecommender";
import {
  AUTHORED_SCENARIOS,
  FEATURED_CONFIG_INDUSTRIES,
  formatChannelMeta,
  resolveScenarioForSelection,
  VERIFIED_CATEGORIES,
  VERIFIED_INDUSTRIES,
  VERIFIED_INDUSTRY_COUNTS,
} from "../src/lib/flagship/demoCatalog";
import { CANONICAL_PLANS } from "../src/lib/plans";
import {
  createAdaptiveRuntimeQualityMonitor,
  isPortraitSpatialMode,
  resolveAdaptiveHeroPose,
  resolveCompositionProfile,
  resolveHeroStageGeometry,
} from "../src/lib/flagship/adaptiveExperience";

// 1. Verify universal industry catalog counts match canonical truth (19 / 153)
assert.equal(VERIFIED_CATEGORIES.length, 19, "Expected 19 verified industry categories");
assert.equal(VERIFIED_INDUSTRIES.length, 153, "Expected 153 verified business types");
assert.equal(VERIFIED_INDUSTRY_COUNTS.totalCategories, 19);
assert.equal(VERIFIED_INDUSTRY_COUNTS.totalBusinessTypes, 153);

// Every single one of the 153 business types resolves to a deterministic safe scenario without clinical/unverified claims
for (const entry of VERIFIED_INDUSTRIES) {
  const scenario = resolveScenarioForSelection(entry.id);
  assert.equal(scenario.registryIndustryId, entry.id);
  assert.deepEqual(scenario, resolveScenarioForSelection(entry.id));
  assert.equal(new Set(scenario.workflowSteps.map(step => step.id)).size, scenario.workflowSteps.length);
  assert.ok(scenario.sampleBusinessName.includes("Sample"), `Missing (Sample) qualification for ${entry.id}`);
  assert.ok(scenario.knowledgeFacts.length > 0, `Expected knowledge facts for ${entry.id}`);
  assert.ok(scenario.safetyGuardrail.length > 10, `Expected safety guardrail for ${entry.id}`);
}
for (const featured of FEATURED_CONFIG_INDUSTRIES) {
  assert.ok(VERIFIED_INDUSTRIES.some(industry => industry.id === featured.registryId), `Unknown registry ID for ${featured.id}`);
  assert.equal(resolveScenarioForSelection(featured.id).registryIndustryId, featured.registryId);
}
assert.equal(formatChannelMeta("web_chat").available, true);
for (const channel of ["whatsapp", "instagram", "messenger"] as const) {
  assert.equal(formatChannelMeta(channel).available, true);
  assert.match(formatChannelMeta(channel).statusLabel, /Available now/);
  assert.match(formatChannelMeta(channel).detail, /Meta App Review/);
}
assert.equal(AUTHORED_SCENARIOS["dental-clinics"].safetyGuardrail.toLowerCase().includes("administrative"), true);

// 2. Verify plan recommender selects lowest suitable tier from canonical CANONICAL_PLANS
{
  const rec = recommendStartingPlan({
    channelsNeeded: "single",
    preferredSingleChannel: "web_chat",
    teamSize: 2,
    workspacesNeeded: 1,
    requiresDigitalWaiversOrIntake: false,
    requiresAdvancedAnalytics: false,
    requiresCustomReporting: false,
    cycle: "monthly",
  });
  assert.equal(rec.recommendedTier, "single_platform");
  assert.equal(rec.displayedPrice, CANONICAL_PLANS.single_platform.price);
  assert.equal(rec.singleChannelBlockedByMeta, false);
}

// Approved Meta channel can now recommend Single Platform checkout
{
  const rec = recommendStartingPlan({
    channelsNeeded: "single",
    preferredSingleChannel: "whatsapp",
    teamSize: 2,
    workspacesNeeded: 1,
    requiresDigitalWaiversOrIntake: false,
    requiresAdvancedAnalytics: false,
    requiresCustomReporting: false,
    cycle: "monthly",
  });
  assert.equal(rec.singleChannelBlockedByMeta, false);
  assert.equal(rec.recommendedTier, "single_platform");
}

// Multi-workspace + advanced analytics -> Growth ($59/mo or $590/yr)
{
  const rec = recommendStartingPlan({
    channelsNeeded: "multi",
    preferredSingleChannel: "email",
    teamSize: 8,
    workspacesNeeded: 2,
    requiresDigitalWaiversOrIntake: true,
    requiresAdvancedAnalytics: true,
    requiresCustomReporting: false,
    cycle: "annual",
  });
  assert.equal(rec.recommendedTier, "growth");
  assert.equal(rec.displayedPrice, CANONICAL_PLANS.growth.annualPrice);
}

// Custom reporting -> Pro
{
  const rec = recommendStartingPlan({
    channelsNeeded: "multi",
    preferredSingleChannel: "web_chat",
    teamSize: 10,
    workspacesNeeded: 2,
    requiresDigitalWaiversOrIntake: false,
    requiresAdvancedAnalytics: true,
    requiresCustomReporting: true,
    cycle: "monthly",
  });
  assert.equal(rec.recommendedTier, "pro");
  assert.equal(rec.displayedPrice, CANONICAL_PLANS.pro.price);
}

// Over Pro capacity -> evaluated=false & exceedsStandardTiers=true
{
  const rec = recommendStartingPlan({
    channelsNeeded: "multi",
    preferredSingleChannel: "web_chat",
    teamSize: 45,
    workspacesNeeded: 1,
    requiresDigitalWaiversOrIntake: false,
    requiresAdvancedAnalytics: false,
    requiresCustomReporting: false,
    cycle: "monthly",
  });
  assert.equal(rec.evaluated, false);
  assert.equal(rec.exceedsStandardTiers, true);
}

// 3. Adaptive composition profiles, aspect-aware camera framing, and hysteresis quality controller
assert.equal(resolveCompositionProfile(2560, 1080), "ultrawide");
assert.equal(resolveCompositionProfile(1920, 1080), "large-desktop");
assert.equal(resolveCompositionProfile(1440, 900), "standard-desktop");
assert.equal(resolveCompositionProfile(1440, 750), "compact-laptop");
assert.equal(resolveCompositionProfile(1280, 720), "compact-laptop");
assert.equal(resolveCompositionProfile(1280, 650), "compact-laptop");
assert.equal(resolveCompositionProfile(1024, 768), "tablet-landscape");
assert.equal(resolveCompositionProfile(768, 1024), "tablet-portrait");
assert.equal(resolveCompositionProfile(844, 390), "mobile-landscape");
assert.equal(resolveCompositionProfile(390, 844), "mobile-portrait");
assert.equal(isPortraitSpatialMode(768, 1024), true);
assert.equal(isPortraitSpatialMode(844, 390), false);

for (const [w, h] of [
  [2560, 1080], [1920, 1080], [1536, 864], [1440, 900],
  [1440, 750], [1366, 768], [1280, 720], [1280, 650],
  [1024, 768], [768, 1024], [844, 390], [390, 844], [360, 800], [320, 700],
]) {
  const pose = resolveAdaptiveHeroPose(w, h, h > w || w < 768 ? 0.78 : 1.0);
  assert.ok(pose.camZ >= 7.5 && pose.camZ <= 15.8, `Unexpected camZ ${pose.camZ} at ${w}x${h}`);
  assert.ok(Number.isFinite(pose.fov) && pose.fov >= 34 && pose.fov <= 42);
  if (!isPortraitSpatialMode(w, h)) {
    const stage = resolveHeroStageGeometry(w, h, 68);
    assert.ok(stage.brainRight < w, `Brain right region must stay inside viewport at ${w}x${h}`);
    assert.ok(stage.brainLeft > stage.stageLeft + stage.contentWidth, `Content/Brain separation violated at ${w}x${h}`);
    assert.ok(stage.safeTop > 68 && stage.safeBottom < h, `Vertical safe clearance invalid at ${w}x${h}`);
  }
}

{
  const mon = createAdaptiveRuntimeQualityMonitor("high");
  // Transient spikes stay inside hysteresis cooldown (3600ms) -> zero oscillation
  assert.equal(mon.recordFrameMs(48, 100), false);
  assert.equal(mon.level, "high");
  // Sustained overload after cooldown steps cleanly to med once
  let downgraded = false;
  for (let i = 0; i < 40; i++) {
    if (mon.recordFrameMs(42, 4000 + i * 42)) downgraded = true;
  }
  assert.equal(downgraded, true);
  assert.equal(mon.level, "med");
}

{
  const monitor = createAdaptiveRuntimeQualityMonitor("high");
  assert.equal(monitor.recordFrameMs(210, 4500), false);
  for (let step = 1; step <= 22; step++) monitor.recordFrameMs(180, 4500 + step * 180);
  assert.equal(monitor.level, "med", "Repeated late frames must be included in adaptation");
  for (let step = 0; step < 245; step++) monitor.recordFrameMs(16.7, 9800 + step * 16.7);
  assert.equal(monitor.level, "high", "Sustained recovery restores the original tier");
}

{
  const monitor = createAdaptiveRuntimeQualityMonitor("high", { downgradeFrames: 5, cooldownMs: 720 });
  assert.equal(monitor.recordFrameMs(120, 1000), false);
  for (let time = 1017; time <= 1255; time += 17) monitor.recordFrameMs(16.7, time);
  assert.equal(monitor.level, "high", "A single delayed frame must preserve the fibre tier");
  for (let time = 2000; time <= 2470; time += 47) monitor.recordFrameMs(47, time);
  assert.equal(monitor.level, "med", "Sustained pressure must reduce fibre demand during the handoff");
  for (let time = 3000; time <= 3450; time += 45) monitor.recordFrameMs(45, time);
  assert.equal(monitor.level, "low", "Pressure after the cooldown must activate the existing low tier");
  for (let time = 4000; time <= 11200; time += 17) monitor.recordFrameMs(16.7, time);
  assert.equal(monitor.level, "high", "Normal frame delivery must restore full quality");
}

console.log("[PASS] Flagship Experience demoCatalog (19 categories / 153 types), planRecommender & adaptiveExperience tests passed.");
