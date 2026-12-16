"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { NATURAL_FLOW_QUERY } from "@/lib/flagship/adaptiveExperience";
import { HeroParticleBrain } from "./HeroParticleBrain";
import { EnergyFibresBlueprint } from "./EnergyFibresBlueprint";
import { CapabilitiesLiquidGlass } from "./CapabilitiesLiquidGlass";
import { GlassmorphicFeatureTabs } from "./GlassmorphicFeatureTabs";
import { LiquidGlassCTA } from "./LiquidGlassCTA";
import { BusinessConfigurator } from "@/components/flagship/BusinessConfigurator";
import { IndustryScenarioTheatre } from "@/components/flagship/IndustryScenarioTheatre";
import { MobileShowcase3D } from "@/components/flagship/MobileShowcase3D";
import { ConnectedEcosystemBand } from "@/components/flagship/ConnectedEcosystemBand";
import { TrustBoundariesBand } from "@/components/flagship/TrustBoundariesBand";
import { StartingPlanRecommenderBand } from "@/components/flagship/StartingPlanRecommenderBand";
import { ExperienceNavigator } from "@/components/flagship/ExperienceNavigator";

const HERO_CONTINUUM_RANGE = [0.0, 0.62] as const;
const FIBRES_CONTINUUM_RANGE = [0.555, 1.0] as const;

export function HomeBlueprint() {
  const continuumRef = useRef<HTMLDivElement | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const markUnavailable = useCallback(() => setWebglUnavailable(true), []);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const space = window.matchMedia(NATURAL_FLOW_QUERY);
    const update = () => setFallbackMode(motion.matches || space.matches);
    update();
    motion.addEventListener("change", update);
    space.addEventListener("change", update);
    return () => {
      motion.removeEventListener("change", update);
      space.removeEventListener("change", update);
    };
  }, []);
  const naturalFlow = fallbackMode || webglUnavailable;

  return (
    <div className="bp-home">
      <ExperienceNavigator />
      {/* 01 -> 02 Unified Continuum Viewport (eliminates sticky scroll seam at handoff) */}
      <div
        ref={continuumRef}
        className="bp-continuum-band"
        data-fallback={naturalFlow ? "true" : "false"}
      >
        <div
          className="bp-continuum-sticky"
          data-fallback={naturalFlow ? "true" : "false"}
        >
          <HeroParticleBrain
            continuumBandRef={continuumRef}
            continuumRange={HERO_CONTINUUM_RANGE}
            naturalFlow={naturalFlow}
            onWebGLUnavailable={markUnavailable}
          />
          <EnergyFibresBlueprint
            continuumBandRef={continuumRef}
            continuumRange={FIBRES_CONTINUUM_RANGE}
            naturalFlow={naturalFlow}
            onWebGLUnavailable={markUnavailable}
          />
        </div>
      </div>

      <BusinessConfigurator />
      <CapabilitiesLiquidGlass />
      <GlassmorphicFeatureTabs />
      <IndustryScenarioTheatre />
      <MobileShowcase3D />
      <ConnectedEcosystemBand />
      <TrustBoundariesBand />
      <StartingPlanRecommenderBand />
      <LiquidGlassCTA />
    </div>
  );
}
