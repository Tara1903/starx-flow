"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import {
  buildPersistentNeuralBuffers,
  NEURAL_NODES,
  type ClusterNode,
} from "./neuralNetworkTopology";
import {
  JUNCTION_DETAILS,
  JUNCTION_ORDER,
  type JunctionId,
} from "./neuralExplorerCatalog";
import {
  NeuralDetailPanel,
  type DetailAnimPhase,
} from "./NeuralDetailPanel";
import {
  createAdaptiveRuntimeQualityMonitor,
  isPortraitSpatialMode,
  NATURAL_FLOW_QUERY,
  resolveAdaptiveExplorerCamZ,
  resolveAdaptiveHeroPose,
} from "@/lib/flagship/adaptiveExperience";

const CONTINUUM_CANVAS_FADE_END = 0.928;

const HERO_IDENTITY_PILLS = [
  {
    id: "ai-workforce",
    label: "AI Workforce",
    caption: "AI workers use your approved policies, services and tone.",
  },
  {
    id: "inbox",
    label: "Unified Inbox",
    caption: "Live Web Chat and verified DNS email threads with instant human takeover.",
  },
  {
    id: "crm",
    label: "CRM",
    caption: "Every customer conversation linked directly to lead profiles and history.",
  },
  {
    id: "calendar",
    label: "Calendar",
    caption: "Real-time availability, slot locks, and automated booking confirmation.",
  },
  {
    id: "automation",
    label: "Automation",
    caption: "Condition-based workflows connecting messages, tasks, and follow-ups.",
  },
] as const;

const DIVE_ANNOTATIONS = [
  {
    num: "01",
    title: "Understand your business",
    detail: "19 categories and 153 industry presets align services, policies, and responses from day one.",
    localP: 0.135,
  },
  {
    num: "02",
    title: "Understand your customers",
    detail: "Where a match exists, the team can see the customer record and prior conversation together.",
    localP: 0.235,
  },
  {
    num: "03",
    title: "Understand the next action",
    detail: "Reserve calendar slots, trigger follow-up workflows, or route seamlessly to human staff.",
    localP: 0.335,
  },
] as const;

const SCATTER_SPATIAL_TAGS = [
  { label: "Messages", accent: "#00F5A0" },
  { label: "Customers", accent: "#67E8F9" },
  { label: "Knowledge", accent: "#A5E8CF" },
  { label: "Calendars", accent: "#C084FC" },
  { label: "Workflows", accent: "#F2D6A0" },
] as const;

const JUNCTION_INDEX_TO_ID = new Map<number, JunctionId>(
  NEURAL_NODES.filter((n) => n.tier !== "secondary").map((n) => [
    n.index,
    n.id as JunctionId,
  ]),
);

const VERTEX_SHADER = `
  attribute vec3 aBrainNormal;
  attribute vec3 aInternal;
  attribute vec3 aExpand;
  attribute vec3 aBurst;
  attribute vec3 aStream;
  attribute vec3 aBrainColor;
  attribute vec3 aNetColor;
  attribute vec4 aSizeMeta; // [brainSize, netSize, releaseDelay, isBrainShell]
  attribute vec4 aNetMeta;  // [clusterIdx, pathT, signalOrder, roleAndSeq]
  attribute float aSeed;

  uniform float uTime;
  uniform float uIntro;
  uniform float uShellOpen;    // 0..1->0 (Cortical shell opening during Brain -> Internal dive)
  uniform float uReveal;       // 0..1 (Brain -> Internal Neural Pathways)
  uniform float uExpand;       // 0..1 (Internal -> Expanded Explorer Sculpture)
  uniform float uScatter;      // 0..1 (Slow periphery-first loosen & scatter)
  uniform float uConverge;     // 0..1 (Scatter -> Directional Streams)
  uniform float uFibreStretch; // 0..1 (Stream -> Ambrel Energy Fibres)
  uniform float uActiveCluster;
  uniform float uDetailFactor; // 0..1 (Selected branch emphasis & unrelated dimming)
  uniform float uSelectPulse;  // 0..1 Transient pulse when clicking a junction
  uniform float uCamZ;         // Live camera Z for 3D depth attenuation
  uniform vec2 uPointer;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;
  varying float vOutlineMix;
  varying float vSpinOffset;
  varying float vFibreMix;

  void main() {
    float brainSize = aSizeMeta.x;
    float netSize = aSizeMeta.y;
    float releaseDelay = aSizeMeta.z;
    float isBrainShell = floor(aSizeMeta.w + 0.01);
    float gyrus = clamp((aSizeMeta.w - isBrainShell) / 0.9, 0.0, 1.0);

    float clusterRaw = aNetMeta.x;
    float pathT = aNetMeta.y;
    float signalOrder = aNetMeta.z;
    float roleDec = aNetMeta.w;
    float roleBase = floor(roleDec + 0.01); // 0=core, 1=primary path, 2=junction, 3=secondary, 4=atmos
    float seqTag = floor((roleDec - roleBase) * 10.0 + 0.5); // 0..5
    float hasPackedBridge = (roleBase > 0.5 && roleBase < 1.5) || clusterRaw >= 99.5 ? 1.0 : 0.0;
    float clusterFrom = hasPackedBridge > 0.5 ? floor(clusterRaw / 100.0 + 0.01) : clusterRaw;
    float clusterTo = hasPackedBridge > 0.5 ? floor(clusterRaw - clusterFrom * 100.0 + 0.5) : clusterRaw;

    // ------------------------------------------------------------------
    // 1. State A -> B -> C -> D -> E: Approach, Lateral Cortical Parting, Dive-In & Expansion
    // ------------------------------------------------------------------
    float revEase = smoothstep(0.0, 1.0, uReveal);
    float expEase = smoothstep(0.0, 1.0, uExpand);

    // Outer anterior/cortical shell parts laterally along twin hemisphere curtains instead of confetti explosion
    float shellOpenEnv = clamp(uShellOpen * (1.0 - expEase * 0.90), 0.0, 1.0);
    float sideSign = position.x >= -0.08 ? 1.0 : -1.0;
    float anteriorBias = smoothstep(-0.6, 1.4, position.x + position.z * 0.6);
    vec3 corticalPart = vec3(
      sideSign * (0.28 + anteriorBias * 0.55),
      sign(position.y) * (0.16 + 0.14 * aSeed),
      -0.32 + (aSeed - 0.5) * 0.30
    );
    vec3 brainPos = position + corticalPart * (shellOpenEnv * isBrainShell * mix(0.45, 0.92, aSeed));

    // Progressive 4-tier anatomical reveal:
    // 1) Deep core soma coalesces first inside parting frontal hemispheres
    // 2) Axonal tracts grow radially outward along pathT from soma to junctions
    // 3) Operational junction hubs crystallize at pathway terminals
    // 4) Peripheral micro-branches & cortical shell veil resolve last
    float revStart =
      roleBase < 0.5 ? 0.02 + aSeed * 0.08 :
      roleBase < 1.5 ? 0.12 + pathT * 0.30 + aSeed * 0.08 :
      roleBase < 2.5 ? 0.38 + aSeed * 0.12 :
      roleBase < 3.5 ? 0.50 + pathT * 0.16 + aSeed * 0.12 :
                       0.08 + aSeed * 0.25;
    float revSpan = roleBase < 0.5 ? 0.34 : (roleBase < 1.5 ? 0.28 : (roleBase < 2.5 ? 0.30 : (roleBase < 3.5 ? 0.24 : 0.52)));
    float revEnd = min(0.985, revStart + revSpan);
    float partRev = revEase <= 0.0001 ? 0.0 : (revEase >= 0.9999 ? 1.0 : smoothstep(revStart, revEnd, revEase));
    float localExp = (roleBase > 2.5 && roleBase < 3.5) ? smoothstep(0.08, 1.0, expEase) : expEase;
    vec3 netPos = mix(aInternal, aExpand, localExp);
    vec3 basePos = mix(brainPos, netPos, partRev);

    // Subtle multi-frequency biological breathing + depth-aware atmospheric drift
    float breathAmp = mix(0.016, 0.024, revEase) * (1.0 - smoothstep(0.0, 0.45, uScatter));
    float breathPhase = uTime * 0.62 + clusterTo * 0.78 + aSeed * 2.1;
    if (roleBase > 3.5) {
      float atmosBand = clamp(aBrainNormal.z, 0.1, 1.0);
      basePos += vec3(
        sin(uTime * 0.22 + aSeed * 14.0) * 0.26,
        cos(uTime * 0.17 + aSeed * 11.0) * 0.20,
        sin(uTime * 0.13 + aSeed * 8.0) * 0.16
      ) * atmosBand * (1.0 - uScatter * 0.5);
    } else {
      float subDrift = (1.0 - isBrainShell) * (1.0 - partRev) * 0.028;
      basePos += vec3(
        sin(breathPhase),
        cos(breathPhase * 0.84),
        sin(breathPhase * 0.67)
      ) * (breathAmp + subDrift);
    }

    // Gentle intro emergence set from tight outward shimmer
    basePos += aBurst * ((1.0 - uIntro) * 0.24);

    // ------------------------------------------------------------------
    // 2. State E -> F: Slow Hierarchy Periphery-First Release & Progressive Scatter
    // releaseDelay in [0..0.90]:
    //   atmos ~0..0.16, tips ~0.10..0.40, junctions ~0.30..0.56,
    //   paths ~0.42..0.72, core ~0.64..0.90
    // ------------------------------------------------------------------
    float relStart = releaseDelay * 0.72;
    float relEnd = min(1.0, relStart + 0.28);
    float pScatter = smoothstep(relStart, relEnd, uScatter);
    float s2 = pScatter * pScatter;

    // Curved tangential orbital spiral rather than uniform explosion
    float orbitAng = s2 * (0.95 + aSeed * 0.55) + uTime * 0.03 * s2;
    float cs = cos(orbitAng);
    float sn = sin(orbitAng);
    vec3 burstStep = aBurst * (s2 * mix(0.85, 1.35, aSeed));
    vec3 scatteredPos = basePos + burstStep;
    scatteredPos.xz = mat2(cs, -sn, sn, cs) * scatteredPos.xz;
    vec3 stateFPos = mix(basePos, scatteredPos, pScatter);

    // ------------------------------------------------------------------
    // 3. State G -> H: Directional Convergence -> Ambrel Energy Fibres
    // ------------------------------------------------------------------
    float convEase = smoothstep(0.0, 1.0, uConverge);
    vec3 streamTarget = aStream;
    streamTarget.y += sin(streamTarget.x * 0.88 - uTime * 1.05 + aSeed * 4.5) * 0.14 * (1.0 - uFibreStretch * 0.65);
    vec3 fibreHandoff = vec3(
      streamTarget.x * mix(1.0, 1.42, uFibreStretch),
      streamTarget.y * mix(1.0, 0.50, uFibreStretch) - uFibreStretch * 0.24,
      streamTarget.z * mix(1.0, 0.20, uFibreStretch)
    );
    vec3 finalPos = mix(stateFPos, fibreHandoff, convEase);

    // ------------------------------------------------------------------
    // 4. Localized Volumetric Cavity, Damped Ripples & Internal Reveal
    // ------------------------------------------------------------------
    vec3 delta = finalPos - vec3(uPointer.xy, 0.36);
    float distXY = length(delta.xy);
    float cavityR = mix(0.56, 0.86, expEase);
    float cavityCore = exp(-dot(delta.xy, delta.xy) / (2.0 * cavityR * cavityR));
    float pointerMask = (roleBase > 3.5 ? 0.25 : 1.0) * (1.0 - smoothstep(0.18, 0.72, uScatter)) * (1.0 - convEase * 0.85);
    float cavity = cavityCore * pointerMask;
    float rippleWave = sin(distXY * 7.8 - uTime * 3.8) * exp(-distXY * 1.45) * smoothstep(0.16, 0.62, distXY) * pointerMask;
    float rippleHalo = abs(rippleWave);
    vec2 pushDir = distXY > 0.001 ? delta.xy / distXY : vec2(0.0, 1.0);
    float isSurfaceShell = isBrainShell * (1.0 - partRev);
    float isInternalRevealed = (1.0 - isBrainShell) * (1.0 - partRev);
    // Surface separates gently outward & back around cursor; deeper internal layers emerge softly forward
    finalPos.xy += pushDir * (cavity * mix(0.16, 0.28, isSurfaceShell) + rippleWave * 0.044);
    finalPos.z += (isInternalRevealed * 0.16 - isSurfaceShell * 0.18) * cavity + rippleWave * 0.055;

    // ------------------------------------------------------------------
    // 5. Restrained Regional Activity, Subsurface Impulses & Signal Waves
    // ------------------------------------------------------------------
    vec3 focalA = vec3(cos(uTime * 0.29) * 1.35, sin(uTime * 0.23) * 0.85 + 0.15, sin(uTime * 0.31) * 0.8);
    vec3 focalB = vec3(sin(uTime * 0.21 + 2.2) * 1.45, cos(uTime * 0.27 + 1.1) * 0.75 - 0.1, cos(uTime * 0.19) * 0.85);
    float regionHubA = exp(-dot(position - focalA, position - focalA) / 2.2);
    float regionHubB = exp(-dot(position - focalB, position - focalB) / 2.6);
    float regionalWave = (regionHubA + regionHubB * 0.78) * 0.55 * (1.0 - revEase * 0.65);

    float subsurfacePhase = fract(uTime * 0.18 + signalOrder * 0.61 + seqTag * 0.19);
    float subsurfacePulse = smoothstep(0.10, 0.0, abs(pathT - subsurfacePhase)) * isInternalRevealed * 0.75;
    float brainPulse = clamp(regionalWave + subsurfacePulse, 0.0, 1.0);

    float activeSignal = 0.0;
    if (roleBase > 0.5 && roleBase < 1.5) {
      if (seqTag > 0.5 && seqTag < 1.5) {
        float w = fract(uTime * 0.22) * 1.15 - 0.08;
        activeSignal = smoothstep(0.12, 0.0, abs(signalOrder + pathT * 0.25 - w));
      } else if (seqTag > 1.5 && seqTag < 2.5) {
        float w = fract(uTime * 0.20 + 0.36) * 1.12 - 0.06;
        activeSignal = smoothstep(0.12, 0.0, abs(signalOrder + pathT * 0.28 - w));
      } else if (seqTag > 2.5 && seqTag < 3.5) {
        float w = fract(uTime * 0.19 + 0.68) * 1.12 - 0.06;
        activeSignal = smoothstep(0.12, 0.0, abs(signalOrder + pathT * 0.28 - w));
      } else {
        float w = fract(uTime * 0.16 + signalOrder + seqTag * 0.17);
        activeSignal = smoothstep(0.11, 0.0, abs(pathT - w)) * 0.68;
      }
    } else if (roleBase > 2.5 && roleBase < 3.5 && seqTag > 0.5) {
      float wb = fract(uTime * 0.15 + signalOrder + pathT * 0.35);
      activeSignal = smoothstep(0.14, 0.0, abs(pathT - wb)) * 0.44;
    }

    float isFocusedCluster = (uActiveCluster >= -0.5 && (abs(clusterFrom - uActiveCluster) < 0.25 || abs(clusterTo - uActiveCluster) < 0.25)) ? 1.0 : 0.0;
    float isCore = roleBase < 0.5 ? 1.0 : 0.0;
    float hasActiveHover = uActiveCluster >= -0.5 && uReveal > 0.35 && uScatter < 0.25 ? 1.0 : 0.0;
    float focusBoost = max(isFocusedCluster, isCore * 0.62 * max(uDetailFactor, hasActiveHover * 0.55));
    float hoverDimTarget = mix(0.62, 1.20, focusBoost);
    float selectDimTarget = mix(0.46, 1.24, focusBoost);
    float unrelatedDim = mix(1.0, mix(hoverDimTarget, selectDimTarget, uDetailFactor), max(hasActiveHover * 0.72, uDetailFactor));

    // Subtle spatial pull & scale emphasis on hovered / selected branch
    if (isFocusedCluster > 0.5 && uReveal > 0.35 && uScatter < 0.25) {
      float pullScale = (0.04 + uDetailFactor * 0.04 + uSelectPulse * 0.09);
      finalPos += vec3(0.0, 0.0, 0.14 * (0.5 + 0.5 * uDetailFactor + uSelectPulse));
      finalPos *= (1.0 + pullScale * 0.16);
    }

    vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    // Soft near-camera clipping fade prevents giant out-of-focus confetti triangles during inward dive
    float nearAtten = smoothstep(-1.35, -3.10, mvPos.z);

    // 3D cortical normal Fresnel + volumetric front/internal/back separation
    vec3 viewNormal = length(aBrainNormal) > 0.1 && roleBase <= 3.5 ? normalize(normalMatrix * aBrainNormal) : vec3(0.0, 0.0, 1.0);
    float absNz = clamp(abs(viewNormal.z), 0.0, 1.0);
    float fresnel = pow(1.0 - absNz, 2.75);
    float frontFacing = smoothstep(-0.30, 0.30, viewNormal.z);

    // Crisp perspective scaling: delicate rim taper, deeper volumetric relief, fine atmospheric sizing
    float brainRimSizeScale = roleBase > 3.5 ? 1.0 : mix(1.04, 0.76, fresnel) * mix(0.84, 1.05, frontFacing) * mix(0.88, 1.0, isBrainShell);
    float curBrainSize = brainSize * mix(brainRimSizeScale, 1.0, partRev);
    float curSize = mix(curBrainSize, mix(netSize, max(brainSize * 1.10, netSize * 1.95), pScatter), partRev);
    float scatterSizeBoost = 1.0 + pScatter * 0.65;
    float signalSizeBoost = 1.0 + activeSignal * 0.40 + isFocusedCluster * 0.26 + uSelectPulse * isFocusedCluster * 0.35;
    float hoverScale = 1.0 + rippleHalo * 0.14 + cavity * isInternalRevealed * 0.16 + uFibreStretch * 0.18;
    float basePointSize = curSize * uPixelRatio * scatterSizeBoost * signalSizeBoost * hoverScale;
    float minPt = (roleBase > 3.5 ? 1.8 : mix(3.1, 2.2, partRev * (1.0 - pScatter))) * uPixelRatio;
    gl_PointSize = clamp(basePointSize / max(1.35, -mvPos.z), minPt, (roleBase > 3.5 ? 14.0 : 38.0) * uPixelRatio);

    // Delicate multispectral rim accents while keeping cortical gyri richly colored
    vec3 rimSpec = mix(vec3(0.00, 0.96, 0.63), mix(vec3(0.40, 0.91, 0.98), vec3(0.75, 0.52, 0.99), smoothstep(0.45, 0.9, aSeed)), 0.48);
    vec3 colBrain = mix(aBrainColor, rimSpec, clamp(fresnel * 0.48 - 0.12, 0.0, 0.28) * (roleBase > 3.5 ? 0.0 : isBrainShell));
    vec3 colBlend = mix(colBrain, aNetColor, partRev);

    float relDepth = mvPos.z + uCamZ; // >0 closer to camera
    float brainDepthCurve = mix(0.70, 1.18, smoothstep(-1.45, 1.10, relDepth));
    float brainGyrusLum = mix(0.32, 1.24, pow(gyrus, 1.22)) * (1.0 + smoothstep(0.44, 0.94, fresnel) * 0.18);
    float tierLum = mix(
      1.20 * brainDepthCurve * brainGyrusLum,
      roleBase < 0.5 ? 0.92 : (roleBase < 2.5 ? 1.18 : (roleBase < 3.5 ? 1.18 : 0.68)),
      partRev
    );
    vec3 lit = colBlend * (
      tierLum +
      brainPulse * mix(0.32, 0.12, partRev) +
      activeSignal * mix(0.20, 1.08, partRev) +
      isFocusedCluster * (0.44 + uSelectPulse * 0.48)
    );
    lit *= unrelatedDim;

    // Subtle localized illumination & internal pathway reveal inside cursor cavity (preserves chromatic hues without white burnout)
    float cavityReveal = cavity * isInternalRevealed;
    vec3 spectralCavity = mix(vec3(0.20, 0.83, 0.60), mix(vec3(0.40, 0.91, 0.98), vec3(0.75, 0.52, 0.99), aSeed), 0.50);
    vec3 cavityAccent = mix(lit * (1.0 + 0.34 * rippleHalo + 0.20 * cavity), spectralCavity * 1.14, cavityReveal * 0.46);
    vec3 hoverLit = mix(lit, cavityAccent, clamp((cavity + rippleHalo) * (1.0 - uFibreStretch) * mix(0.90, 0.34, partRev), 0.0, 1.0));
    vec3 pulseTint = mix(hoverLit, colBlend * 1.28 + vec3(0.14, 0.18, 0.22), activeSignal * 0.34 * partRev + uSelectPulse * isFocusedCluster * 0.26);
    // Multispectral convergence target matching Energy Fibres (40% Emerald, 20% Cyan/Blue, 15% Violet/Indigo, 10% Pink/Magenta, 10% Champagne, 5% White)
    vec3 handoffBand = aSeed < 0.40
      ? mix(vec3(0.00, 0.92, 0.58), vec3(0.65, 0.91, 0.81), aSeed / 0.40)
      : aSeed < 0.60
        ? mix(vec3(0.22, 0.74, 0.97), vec3(0.40, 0.91, 0.98), (aSeed - 0.40) / 0.20)
        : aSeed < 0.75
          ? mix(vec3(0.50, 0.55, 0.97), vec3(0.75, 0.52, 0.99), (aSeed - 0.60) / 0.15)
          : aSeed < 0.85
            ? mix(vec3(0.96, 0.45, 0.71), vec3(0.91, 0.47, 0.98), (aSeed - 0.75) / 0.10)
            : aSeed < 0.95
              ? vec3(0.95, 0.84, 0.63)
              : vec3(0.97, 0.98, 0.99);
    vColor = mix(pulseTint, handoffBand * 1.26, smoothstep(0.22, 1.0, uFibreStretch));

    // Volumetric 3-stratum visibility with pronounced sulci creases & softened outer rim
    float sulcusAlpha = mix(0.54, 1.0, smoothstep(0.14, 0.68, gyrus));
    float shellFacingAlpha = mix(0.28, 0.96, max(frontFacing, smoothstep(0.46, 0.92, fresnel) * 0.36)) * sulcusAlpha;
    float interiorFacingAlpha = mix(0.46, 0.82, smoothstep(-1.1, 1.1, relDepth)) + cavityReveal * 0.22;
    float brainSurfaceAlpha = mix(interiorFacingAlpha, shellFacingAlpha, isBrainShell);
    float brainDepthAlpha = mix(roleBase > 3.5 ? clamp(aBrainNormal.z, 0.26, 1.0) : brainSurfaceAlpha, 1.0, partRev);
    float shellOpenAlpha = mix(1.0, mix(0.18, 0.44, aSeed), uShellOpen * isBrainShell * (1.0 - partRev));
    float baseAlpha = roleBase > 3.5 ? 0.56 : mix(0.80, roleBase < 0.5 ? 0.72 : 0.90, partRev);
    float secReveal = roleBase > 2.5 && roleBase < 3.5 ? mix(0.88, 1.0, max(expEase, isFocusedCluster)) : 1.0;
    float introFade = 0.22 + 0.78 * uIntro;
    vAlpha = baseAlpha * brainDepthAlpha * shellOpenAlpha * secReveal * introFade * unrelatedDim * nearAtten * (0.92 + 0.08 * sin(uTime * 1.25 + aSeed * 9.0)) * (1.0 - s2 * 0.12);

    vSeed = aSeed;
    vOutlineMix = partRev * (1.0 - smoothstep(0.25, 1.0, uFibreStretch));
    // Crisp individual triangle orientation with delicate continuous micro-twist on surface
    float brainTilt = (aSeed - 0.5) * 1.15;
    float netTilt = aSeed * 6.2831853 * partRev;
    vSpinOffset = mix(brainTilt, netTilt, partRev) + pScatter * (0.95 + aSeed * 3.1) + uTime * (0.055 + 0.44 * pScatter) * (aSeed > 0.5 ? 1.0 : -1.0);
    vFibreMix = smoothstep(0.25, 1.0, uFibreStretch);
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;
  varying float vOutlineMix;
  varying float vSpinOffset;
  varying float vFibreMix;

  float sdEquilateralTriangle(vec2 p, float r) {
    const float k = sqrt(3.0);
    p.x = abs(p.x) - r;
    p.y = p.y + r / k;
    if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
    p.x -= clamp(p.x, -2.0 * r, 0.0);
    return -length(p) * sign(p.y);
  }

  void main() {
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float ca = cos(vSpinOffset);
    float sa = sin(vSpinOffset);
    vec2 ruv = mat2(ca, -sa, sa, ca) * uv;

    // Razor-crisp hollow wireframe tetrahedron outline + delicate inner spine
    float d = sdEquilateralTriangle(ruv, 0.54);
    if (d > 0.08) discard;

    float wireWidth = mix(0.036, 0.044, vOutlineMix);
    float border = exp(-pow(d / wireWidth, 2.0));
    float inside = 1.0 - smoothstep(-0.018, 0.018, d);
    float centerSpine = exp(-pow(ruv.x / mix(0.025, 0.034, vOutlineMix), 2.0)) * inside * mix(0.54, 0.42, vOutlineMix);
    float hollowWire = clamp(max(border, centerSpine), 0.0, 1.0);
    float fillVal = mix(hollowWire, max(hollowWire, inside * 0.44), vFibreMix);

    float peak = max(vColor.r, max(vColor.g, vColor.b));
    vec3 crispColor = vColor / (1.0 + max(0.0, peak - 0.92) * 0.55);
    gl_FragColor = vec4(crispColor, fillVal * vAlpha);
  }
`;

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export interface HeroParticleBrainProps {
  continuumBandRef?: React.RefObject<HTMLDivElement | null>;
  continuumRange?: readonly [number, number];
  naturalFlow?: boolean;
  onWebGLUnavailable?: () => void;
}

export function HeroParticleBrain({
  continuumBandRef,
  continuumRange,
  naturalFlow = false,
  onWebGLUnavailable,
}: HeroParticleBrainProps = {}) {
  const bandRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stickyRef = useRef<HTMLDivElement | null>(null);
  const heroCopyRef = useRef<HTMLDivElement | null>(null);
  const diveCaptionRef = useRef<HTMLDivElement | null>(null);
  const explorerStageRef = useRef<HTMLDivElement | null>(null);
  const statementRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLElement | null>>({});

  // Live animation / interaction refs shared cleanly inside RAF without React churn
  const hoveredClusterRef = useRef<number>(-1);
  const selectedClusterRef = useRef<number>(-1);
  const detailFactorTargetRef = useRef<number>(0);
  const selectPulseRef = useRef<number>(0);
  const activeDetailIdRef = useRef<JunctionId | null>(null);
  const projectedScreenRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const detailTimerRef = useRef<number | null>(null);

  const [webglOk, setWebglOk] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [portraitLayout, setPortraitLayout] = useState<boolean | null>(null);
  const [activeClusterUi, setActiveClusterUi] = useState<number>(-1);
  const [activeHeroPillId, setActiveHeroPillId] = useState<string>(HERO_IDENTITY_PILLS[0].id);
  const [activeDiveIdx, setActiveDiveIdx] = useState<number>(0);

  const [detailState, setDetailState] = useState<{
    junctionId: JunctionId | null;
    phase: DetailAnimPhase | null;
    originPx: { x: number; y: number };
  }>({
    junctionId: null,
    phase: null,
    originPx: { x: 720, y: 450 },
  });

  const [scrollGates, setScrollGates] = useState({
    heroHidden: false,
    diveHidden: true,
    explorerMounted: false,
    explorerInteractive: false,
    stmtHidden: true,
    pointerPassThrough: false,
    hoverInteractive: false,
  });
  const latestVisualsRef = useRef({
    heroOpacity: 1,
    diveOpacity: 0,
    explorerOpacity: 0,
    stmtOpacity: 0,
    stmtBlur: 3,
  });

  const continuumRangeRef = useRef(continuumRange);
  continuumRangeRef.current = continuumRange;

  useEffect(() => {
    const sync = () => setPortraitLayout(isPortraitSpatialMode(window.innerWidth, window.innerHeight));
    sync();
    window.addEventListener("resize", sync, { passive: true });
    return () => window.removeEventListener("resize", sync);
  }, []);

  const trackGeometry = useRef({ top: 0, travel: 1 });
  const computeBandProgress = useCallback(() => {
    const { top, travel } = trackGeometry.current;
    const rawGlobal = Math.max(0, Math.min(1, (window.scrollY - top) / travel));
    const range = continuumRangeRef.current;
    if (continuumBandRef?.current && range) {
      const [start, end] = range;
      return Math.max(0, Math.min(1, (rawGlobal - start) / Math.max(0.001, end - start)));
    }
    return rawGlobal;
  }, [continuumBandRef]);

  const scrollToLocalProgress = useCallback(
    (localP: number) => {
      const measureEl = continuumBandRef?.current ?? bandRef.current;
      if (!measureEl) return;
      const rect = measureEl.getBoundingClientRect();
      const bandTopDoc = window.scrollY + rect.top;
      const scrollable = Math.max(1, measureEl.offsetHeight - window.innerHeight);
      const range = continuumRangeRef.current;
      const clampedLocal = Math.max(0, Math.min(1, localP));
      const globalP =
        continuumBandRef?.current && range
          ? range[0] + clampedLocal * (range[1] - range[0])
          : clampedLocal;
      window.scrollTo({
        top: Math.round(bandTopDoc + scrollable * globalP),
        behavior: "smooth",
      });
    },
    [continuumBandRef],
  );

  // Open Detail View in-place inside right editorial stage while highlighting selected left 3D branch
  const openDetailForJunction = useCallback(
    (junctionId: JunctionId, originOverride?: { x: number; y: number }) => {
      const node = NEURAL_NODES.find((n) => n.id === junctionId);
      if (!node) return;

      const proj = projectedScreenRef.current.get(node.index);
      const originPx = originOverride ??
        proj ?? {
          x: Math.round(window.innerWidth * 0.31),
          y: Math.round(window.innerHeight * 0.5),
        };

      if (detailTimerRef.current !== null) {
        window.clearTimeout(detailTimerRef.current);
        detailTimerRef.current = null;
      }

      selectedClusterRef.current = node.index;
      detailFactorTargetRef.current = 1;
      selectPulseRef.current = 1;
      activeDetailIdRef.current = junctionId;
      setActiveClusterUi(node.index);

      const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setDetailState({
        junctionId,
        phase: mqReduce ? "open" : "opening",
        originPx,
      });

      if (!mqReduce) {
        detailTimerRef.current = window.setTimeout(() => {
          setDetailState((prev) =>
            prev.junctionId === junctionId && prev.phase === "opening"
              ? { ...prev, phase: "open" }
              : prev,
          );
          detailTimerRef.current = null;
        }, 28);
      }
    },
    [],
  );

  // Switch cleanly while detail panel is already active
  const switchDetailJunction = useCallback((nextId: JunctionId) => {
    const node = NEURAL_NODES.find((n) => n.id === nextId);
    if (!node) return;

    if (detailTimerRef.current !== null) {
      window.clearTimeout(detailTimerRef.current);
      detailTimerRef.current = null;
    }

    const proj = projectedScreenRef.current.get(node.index);
    const originPx = proj ?? {
      x: Math.round(window.innerWidth * 0.31),
      y: Math.round(window.innerHeight * 0.5),
    };

    selectedClusterRef.current = node.index;
    detailFactorTargetRef.current = 1;
    selectPulseRef.current = 0.85;
    activeDetailIdRef.current = nextId;
    setActiveClusterUi(node.index);

    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setDetailState({
      junctionId: nextId,
      phase: mqReduce ? "open" : "switching",
      originPx,
    });

    if (!mqReduce) {
      detailTimerRef.current = window.setTimeout(() => {
        setDetailState((prev) =>
          prev.junctionId === nextId && prev.phase === "switching"
            ? { ...prev, phase: "open" }
            : prev,
        );
        detailTimerRef.current = null;
      }, 48);
    }
  }, []);

  // Return smoothly to in-place Explorer Overview (or continue scrolling down to Scatter stage)
  const closeDetailPanel = useCallback((advanceToScatter = false) => {
    const curId = activeDetailIdRef.current;
    if (!curId && !advanceToScatter) return;

    if (detailTimerRef.current !== null) {
      window.clearTimeout(detailTimerRef.current);
      detailTimerRef.current = null;
    }

    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finalizeClose = () => {
      activeDetailIdRef.current = null;
      selectedClusterRef.current = -1;
      detailFactorTargetRef.current = 0;
      hoveredClusterRef.current = -1;
      setActiveClusterUi(-1);
      setDetailState({
        junctionId: null,
        phase: null,
        originPx: { x: 720, y: 450 },
      });

      if (!advanceToScatter && curId) {
        window.requestAnimationFrame(() => {
          explorerStageRef.current?.querySelector<HTMLElement>(`[data-junction="${curId}"]`)?.focus({ preventScroll: true });
        });
      }

      if (advanceToScatter) {
        window.requestAnimationFrame(() => {
          const measureEl = continuumBandRef?.current ?? bandRef.current;
          if (!measureEl) return;
          const top = measureEl.getBoundingClientRect().top + window.scrollY;
          const scrollable = Math.max(1, measureEl.offsetHeight - window.innerHeight);
          const localTarget = 0.80;
          const range = continuumRangeRef.current;
          const globalTarget =
            continuumBandRef?.current && range
              ? range[0] + localTarget * (range[1] - range[0])
              : localTarget;
          window.scrollTo({
            top: Math.round(top + scrollable * globalTarget),
            behavior: mqReduce ? "auto" : "smooth",
          });
        });
      }
    };

    if (mqReduce || !curId) {
      finalizeClose();
      return;
    }

    detailFactorTargetRef.current = 0;
    setDetailState((prev) =>
      prev.junctionId
        ? {
            ...prev,
            phase: "closing",
          }
        : prev,
    );

    detailTimerRef.current = window.setTimeout(() => {
      detailTimerRef.current = null;
      finalizeClose();
    }, 150);
  }, []);

  // Escape key closes open detail modal cleanly
  useEffect(() => {
    if (!detailState.phase) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDetailPanel(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailState.phase, closeDetailPanel]);

  // Three.js WebGL Engine + 8-State Choreography
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMq = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onMq);

    const band = bandRef.current;
    const canvas = canvasRef.current;
    if (!band || !canvas || mq.matches || portraitLayout === null || naturalFlow ||
      (continuumBandRef && window.matchMedia(NATURAL_FLOW_QUERY).matches)) {
      return () => {
        mq.removeEventListener("change", onMq);
        if (detailTimerRef.current !== null) {
          window.clearTimeout(detailTimerRef.current);
        }
      };
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: "high-performance",
      });
      renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    } catch {
      setWebglOk(false);
      onWebGLUnavailable?.();
      return () => {
        mq.removeEventListener("change", onMq);
      };
    }

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglOk(false);
      onWebGLUnavailable?.();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    const initPortrait = portraitLayout;
    const meshScaleFactor = initPortrait ? 0.78 : 1.0;
    const isMobile = initPortrait;
    const runtimeQuality = createAdaptiveRuntimeQualityMonitor(
      (navigator.hardwareConcurrency || 4) <= 4 ? "med" : "high",
    );
    const dpr = Math.min(window.devicePixelRatio || 1, runtimeQuality.dprCap);
    renderer.setPixelRatio(dpr);
    canvas.dataset.renderTier = runtimeQuality.level;

    const scene = new THREE.Scene();

    const readNavBottom = () => {
      const bar = document.querySelector<HTMLElement>(".sx-nav-bar");
      const barVisible = Boolean(bar && getComputedStyle(bar).display !== "none" && bar.offsetHeight > 0);
      return barVisible && bar ? Math.ceil(bar.getBoundingClientRect().bottom) : 0;
    };

    const initialPose = resolveAdaptiveHeroPose(
      window.innerWidth,
      window.innerHeight,
      meshScaleFactor,
      readNavBottom(),
    );
    const camera = new THREE.PerspectiveCamera(initialPose.fov, 1, 0.1, 140);

    const net = buildPersistentNeuralBuffers(initPortrait);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(net.brainPositions, 3));
    geometry.setAttribute("aBrainNormal", new THREE.BufferAttribute(net.brainNormals, 3));
    geometry.setAttribute("aInternal", new THREE.BufferAttribute(net.internalPositions, 3));
    geometry.setAttribute("aExpand", new THREE.BufferAttribute(net.expandedPositions, 3));
    geometry.setAttribute("aBurst", new THREE.BufferAttribute(net.burstVectors, 3));
    geometry.setAttribute("aStream", new THREE.BufferAttribute(net.streamPositions, 3));
    geometry.setAttribute("aBrainColor", new THREE.BufferAttribute(net.brainColors, 3));
    geometry.setAttribute("aNetColor", new THREE.BufferAttribute(net.netColors, 3));
    geometry.setAttribute("aSizeMeta", new THREE.BufferAttribute(net.sizeMeta, 4));
    geometry.setAttribute("aNetMeta", new THREE.BufferAttribute(net.netMeta, 4));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(net.seeds, 1));

    const uniforms = {
      uTime: { value: 0 },
      uIntro: { value: 0.48 },
      uShellOpen: { value: 0 },
      uReveal: { value: 0 },
      uExpand: { value: 0 },
      uScatter: { value: 0 },
      uConverge: { value: 0 },
      uFibreStretch: { value: 0 },
      uActiveCluster: { value: -1 },
      uDetailFactor: { value: 0 },
      uSelectPulse: { value: 0 },
      uCamZ: { value: isMobile ? 11.7 : 8.64 },
      uPointer: { value: new THREE.Vector2(99, 99) },
      uPixelRatio: { value: dpr },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.rotation.y = isMobile ? 0.14 : -0.22;
    scene.add(points);

    // 11 Lightweight invisible 3D raycast hit-spheres tracking primary/core junctions in world space
    const hitGeo = new THREE.SphereGeometry(isMobile ? 0.46 : 0.44, 8, 8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const interactiveNodes = NEURAL_NODES.filter((n) => n.tier !== "secondary");
    const hitMeshes = interactiveNodes.map((node) => {
      const m = new THREE.Mesh(hitGeo, hitMat);
      m.userData = { junctionIndex: node.index, junctionId: node.id };
      points.add(m);
      return m;
    });

    let syncHeroViewportPose: ((w: number, h: number) => void) | null = null;
    const track = continuumBandRef?.current ?? band;
    const measureTrack = () => {
      trackGeometry.current = {
        top: track.getBoundingClientRect().top + window.scrollY,
        travel: Math.max(1, track.offsetHeight - window.innerHeight),
      };
    };
    let frameWidth = window.innerWidth;
    let frameHeight = window.innerHeight;
    let navClearance = 0;
    const resize = () => {
      const rect = band.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, window.innerHeight);
      frameWidth = w;
      frameHeight = h;
      const nav = document.querySelector<HTMLElement>(".sx-nav-bar");
      navClearance = nav?.offsetHeight ? nav.getBoundingClientRect().bottom : 0;
      measureTrack();
      const nextDpr = Math.min(window.devicePixelRatio || 1, runtimeQuality.dprCap, Math.sqrt(1_500_000 / (w * h)));
      renderer.setPixelRatio(nextDpr);
      uniforms.uPixelRatio.value = h < 480 ? nextDpr * 0.72 : nextDpr;
      camera.aspect = w / h;
      syncHeroViewportPose?.(w, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    window.addEventListener("resize", resize);

    let pointerWorldX = 99;
    let pointerWorldY = 99;
    let curPX = 99;
    let curPY = 99;
    let normPtrX = 0;
    let normPtrY = 0;
    let curNdcX = 0;
    let curNdcY = 0;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const rayOrigin = new THREE.Vector3();
    const rayDir = new THREE.Vector3();
    const hitPoint = new THREE.Vector3();
    const invMatrix = new THREE.Matrix4();
    const projVec = new THREE.Vector3();
    const nodePosVec = new THREE.Vector3();

    let latestExpand = 0;
    let latestExplorerActive = false;

    const onPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;

      const ndcX = (e.clientX / w) * 2 - 1;
      const ndcY = -(e.clientY / h) * 2 + 1;
      normPtrX = ndcX;
      normPtrY = ndcY;
      pointerNdc.set(ndcX, ndcY);

      rayOrigin.copy(camera.position);
      rayDir.set(ndcX, ndcY, 0.5).unproject(camera).sub(rayOrigin).normalize();
      if (Math.abs(rayDir.z) > 0.001) {
        const distT = -rayOrigin.z / rayDir.z;
        hitPoint.copy(rayOrigin).addScaledVector(rayDir, distT);
        invMatrix.copy(points.matrixWorld).invert();
        hitPoint.applyMatrix4(invMatrix);
        pointerWorldX = hitPoint.x;
        pointerWorldY = hitPoint.y;
      }

      if (!latestExplorerActive) {
        if (hoveredClusterRef.current !== -1) {
          hoveredClusterRef.current = -1;
          if (activeDetailIdRef.current === null) setActiveClusterUi(-1);
        }
        return;
      }

      // Preserve explicit label / right-stage capability row hover instead of overriding it from 3D raycast
      const hoverTarget = e.target as HTMLElement | null;
      if (hoverTarget?.closest(".bp-explorer-index-btn, .bp-explorer-stage, .bp-nn-node-label")) {
        return;
      }

      // Check 3D hit-sphere intersection first (true spatial picking across left sculpture)
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      let bestCluster = -1;
      if (hits.length > 0) {
        bestCluster = Number(hits[0].object.userData.junctionIndex ?? -1);
      } else {
        // Fallback screen-space tolerance around projected left-region landmarks
        let bestDist = isMobile ? 52 : 64;
        projectedScreenRef.current.forEach((pos, idxKey) => {
          const d = Math.hypot(pos.x - e.clientX, pos.y - e.clientY);
          if (d < bestDist) {
            bestDist = d;
            bestCluster = idxKey;
          }
        });
      }

      if (hoveredClusterRef.current !== bestCluster) {
        hoveredClusterRef.current = bestCluster;
        if (activeDetailIdRef.current === null) {
          setActiveClusterUi(bestCluster);
        }
      }
    };

    const onPointerLeave = () => {
      pointerWorldX = 99;
      pointerWorldY = 99;
      normPtrX = 0;
      normPtrY = 0;
      if (hoveredClusterRef.current !== -1) {
        hoveredClusterRef.current = -1;
        if (activeDetailIdRef.current === null) {
          setActiveClusterUi(-1);
        }
      }
    };

    const onBandClick = (e: MouseEvent) => {
      if (!latestExplorerActive) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, .bp-explorer-stage")) return;

      const idxHit = hoveredClusterRef.current;
      if (idxHit < 0) return;
      const jId = JUNCTION_INDEX_TO_ID.get(idxHit);
      if (!jId) return;

      if (activeDetailIdRef.current === jId) return;
      if (activeDetailIdRef.current !== null) {
        switchDetailJunction(jId);
      } else {
        openDetailForJunction(jId, {
          x: Math.round(e.clientX),
          y: Math.round(e.clientY),
        });
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    band.addEventListener("click", onBandClick);

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(
      (entries) => {
        visible = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.01 },
    );
    io.observe(continuumBandRef?.current ?? band);

    const startMs = performance.now();
    let prevMs = startMs;
    let smoothedProgress = computeBandProgress();
    let detailFactor = 0;
    let selectPulse = 0;
    let currentPortrait = initPortrait;
    let camX = initialPose.camX;
    let camY = initialPose.camY;
    let camZ = initialPose.camZ;
    let lookX = initialPose.lookX;
    let lookY = initialPose.lookY;
    uniforms.uCamZ.value = camZ;
    camera.position.set(camX, camY, camZ);
    camera.lookAt(lookX, lookY, 0);
    renderer.render(scene, camera);

    const buildSplinePoints = (w: number, h: number, portrait: boolean) => {
      const heroPose = resolveAdaptiveHeroPose(w, h, meshScaleFactor, readNavBottom());
      if (portrait) {
        const expZ = resolveAdaptiveExplorerCamZ(w, h, 14.2, true);
        return {
          fov: heroPose.fov,
          cam: [
            new THREE.Vector3(heroPose.camX, heroPose.camY, heroPose.camZ),
            new THREE.Vector3(0.02, -1.2 * meshScaleFactor, 7.8),
            new THREE.Vector3(0.0, -0.35 * meshScaleFactor, 5.2),
            new THREE.Vector3(0.0, -1.55 * meshScaleFactor, 9.8),
            new THREE.Vector3(0.0, -2.28 * meshScaleFactor, expZ),
            new THREE.Vector3(0.0, -2.28 * meshScaleFactor, expZ),
            new THREE.Vector3(0.0, 0.1, expZ * 0.89),
          ],
          look: [
            new THREE.Vector3(heroPose.lookX, heroPose.lookY, 0),
            new THREE.Vector3(0.0, -1.05 * meshScaleFactor, 0.1),
            new THREE.Vector3(0.0, -0.15 * meshScaleFactor, -0.25),
            new THREE.Vector3(0.0, -1.45 * meshScaleFactor, 0),
            new THREE.Vector3(0.0, -2.28 * meshScaleFactor, 0),
            new THREE.Vector3(0.0, -2.28 * meshScaleFactor, 0),
            new THREE.Vector3(0.0, 0.04, 0),
          ],
        };
      }
      const expZ = resolveAdaptiveExplorerCamZ(w, h, 11.4 * meshScaleFactor, false);
      const scatterZ = resolveAdaptiveExplorerCamZ(w, h, 10.65 * meshScaleFactor, false);
      return {
        fov: heroPose.fov,
        cam: [
          new THREE.Vector3(heroPose.camX, heroPose.camY, heroPose.camZ),
          new THREE.Vector3(-0.62 * meshScaleFactor, 0.24 * meshScaleFactor, 6.25 * meshScaleFactor),
          new THREE.Vector3(-0.14 * meshScaleFactor, 0.1 * meshScaleFactor, 4.18 * meshScaleFactor),
          new THREE.Vector3(1.4 * meshScaleFactor, 0.08 * meshScaleFactor, 8.65 * meshScaleFactor),
          new THREE.Vector3(2.4 * meshScaleFactor, 0.06 * meshScaleFactor, expZ),
          new THREE.Vector3(2.4 * meshScaleFactor, 0.06 * meshScaleFactor, expZ),
          new THREE.Vector3(0.0, 0.12 * meshScaleFactor, scatterZ),
        ],
        look: [
          new THREE.Vector3(heroPose.lookX, heroPose.lookY, 0),
          new THREE.Vector3(-0.38 * meshScaleFactor, 0.14 * meshScaleFactor, 0.15),
          new THREE.Vector3(0.06 * meshScaleFactor, 0.04 * meshScaleFactor, -0.32),
          new THREE.Vector3(1.42 * meshScaleFactor, 0.06 * meshScaleFactor, 0),
          new THREE.Vector3(2.4 * meshScaleFactor, 0.06 * meshScaleFactor, 0),
          new THREE.Vector3(2.4 * meshScaleFactor, 0.06 * meshScaleFactor, 0),
          new THREE.Vector3(0.0, 0.04 * meshScaleFactor, 0),
        ],
      };
    };

    const initCurveSet = buildSplinePoints(window.innerWidth, window.innerHeight, currentPortrait);
    const camSpline = new THREE.CatmullRomCurve3(
      initCurveSet.cam,
      false,
      "centripetal",
      0.45,
    );
    const lookSpline = new THREE.CatmullRomCurve3(
      initCurveSet.look,
      false,
      "centripetal",
      0.45,
    );
    const camPosOut = new THREE.Vector3();
    const lookAtOut = new THREE.Vector3();

    syncHeroViewportPose = (w: number, h: number) => {
      currentPortrait = isPortraitSpatialMode(w, h);
      const nextSet = buildSplinePoints(w, h, currentPortrait);
      camera.fov = nextSet.fov;
      nextSet.cam.forEach((v, i) => camSpline.points[i]?.copy(v));
      nextSet.look.forEach((v, i) => lookSpline.points[i]?.copy(v));
      if (smoothedProgress <= 0.004) {
        camX = nextSet.cam[0].x;
        camY = nextSet.cam[0].y;
        camZ = nextSet.cam[0].z;
        lookX = nextSet.look[0].x;
        lookY = nextSet.look[0].y;
        uniforms.uCamZ.value = camZ;
        camera.position.set(camX, camY, camZ);
        camera.lookAt(lookX, lookY, 0);
      }
    };

    const backgroundHost = continuumBandRef?.current?.querySelector<HTMLElement>(".bp-continuum-sticky") ?? stickyRef.current;
    let lastDiveIdx = -1;
    let lastGates = "";
    let lastAtmosphere = "";
    let hadLabels = false;
    const syncScrollState = (p: number) => {
      // Scene 01 -> Immediate gentle hero exit as frontal approach begins (0.004..0.082)
      const heroOpacity = clamp01(1 - (p - 0.004) / 0.078);
      // Scene 02 Spatial Dive Whisper + 3 Sequential Annotations (0.07..0.405)
      const diveIn = clamp01((p - 0.07) / 0.045);
      const diveOut = clamp01(1 - (p - 0.34) / 0.065);
      const diveOpacity = Math.min(diveIn, diveOut);
      const nextDiveIdx = p < 0.185 ? 0 : p < 0.285 ? 1 : 2;
      if (lastDiveIdx !== nextDiveIdx) {
        lastDiveIdx = nextDiveIdx;
        setActiveDiveIdx(nextDiveIdx);
      }
      // Scene 03 Settled Explorer Stage (0.42..0.765)
      const expIn = clamp01((p - 0.42) / 0.06);
      const expOut = clamp01(1 - (p - 0.72) / 0.045);
      const explorerOpacity = Math.min(expIn, expOut);
      // Scene 04A: Release the scatter statement before the Fan inquiry becomes interactive.
      const stmtIn = clamp01((p - 0.76) / 0.05);
      const stmtOut = continuumBandRef
        ? clamp01(1 - (p - 0.884) / 0.042)
        : clamp01(1 - (p - 0.90) / 0.045);
      const stmtOpacity = Math.min(stmtIn, stmtOut);
      const stmtBlur = (1 - stmtIn) * 3.0;
      // The overlapping fields blend first, then the Fan hold owns the visible foreground.
      const bgMix = smoothstep(0.895, 0.968, p);
      const canvasFade = 1 - (continuumBandRef ? smoothstep(0.895, CONTINUUM_CANVAS_FADE_END, p) : smoothstep(0.915, 0.972, p));

      const heroHidden = heroOpacity < 0.05;
      const diveHidden = diveOpacity < 0.05;
      const explorerMounted = explorerOpacity > 0.015;
      const explorerInteractive = explorerOpacity >= 0.08;
      const stmtHidden = stmtOpacity < 0.05;
      const pointerPassThrough = p >= 0.90;
      const hoverInteractive = p >= 0.415 && p < 0.755 && hoveredClusterRef.current >= 0;

      latestVisualsRef.current = {
        heroOpacity,
        diveOpacity,
        explorerOpacity,
        stmtOpacity,
        stmtBlur,
      };

      if (canvasRef.current) {
        canvasRef.current.style.opacity = canvasFade.toFixed(3);
      }
      if (continuumBandRef) {
        const atmosphere = canvasFade.toFixed(3);
        if (atmosphere !== lastAtmosphere) {
          lastAtmosphere = atmosphere;
          band.style.setProperty("--bp-brain-atmosphere", atmosphere);
        }
      }
      if (backgroundHost) {
        const r = continuumBandRef ? 6 : Math.round(5 + 2 * bgMix);
        const g = continuumBandRef ? Math.round(7 + bgMix) : Math.round(9 + 5 * bgMix);
        const b = continuumBandRef ? Math.round(11 + 2 * bgMix) : Math.round(8 + 3 * bgMix);
        backgroundHost.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
      }

      if (hadLabels && (p >= 0.755 || p < 0.415)) {
        hadLabels = false;
        projectedScreenRef.current.clear();
        Object.values(labelRefs.current).forEach((el) => {
          if (el) {
            el.style.opacity = "0";
            el.style.pointerEvents = "none";
          }
        });
      }

      // Clear selected capability cleanly if visitor scrolls past Explorer into Scatter
      if ((p > 0.76 || p < 0.38) && activeDetailIdRef.current !== null) {
        activeDetailIdRef.current = null;
        selectedClusterRef.current = -1;
        detailFactorTargetRef.current = 0;
        setActiveClusterUi(-1);
        setDetailState({
          junctionId: null,
          phase: null,
          originPx: { x: 720, y: 450 },
        });
      }

      // Immediate phase-locked DOM sync alongside WebGL uniforms
      if (heroCopyRef.current) {
        heroCopyRef.current.style.opacity = heroOpacity.toFixed(3);
        heroCopyRef.current.style.transform = `translate3d(0, ${((1 - heroOpacity) * -28).toFixed(1)}px, 0)`;
        heroCopyRef.current.style.pointerEvents = heroOpacity > 0.1 && activeDetailIdRef.current === null ? "auto" : "none";
      }
      if (diveCaptionRef.current) {
        diveCaptionRef.current.style.opacity = diveOpacity.toFixed(3);
        diveCaptionRef.current.style.pointerEvents = diveOpacity > 0.25 ? "auto" : "none";
      }
      if (explorerStageRef.current) {
        explorerStageRef.current.style.opacity = explorerOpacity.toFixed(3);
        explorerStageRef.current.style.pointerEvents = explorerOpacity > 0.14 ? "auto" : "none";
      }
      if (statementRef.current) {
        statementRef.current.style.opacity = stmtOpacity.toFixed(3);
        statementRef.current.style.filter = `blur(${stmtBlur.toFixed(1)}px)`;
      }

      const gateKey = `${heroHidden}:${diveHidden}:${explorerMounted}:${explorerInteractive}:${stmtHidden}:${pointerPassThrough}:${hoverInteractive}`;
      if (lastGates !== gateKey) {
        lastGates = gateKey;
        setScrollGates({ heroHidden, diveHidden, explorerMounted, explorerInteractive, stmtHidden, pointerPassThrough, hoverInteractive });
      }
    };

    let heroCanvasVis: "visible" | "hidden" = "visible";
    const syncHeroCanvasVisibility = (show: boolean) => {
      const next = show ? "visible" : "hidden";
      if (next !== heroCanvasVis) {
        heroCanvasVis = next;
        canvas.style.visibility = next;
      }
    };

    const getCamT = (p: number) =>
      clamp01(
        p <= 0.004
          ? 0
          : p <= 0.48
            ? ((p - 0.004) / 0.476) * 0.667
            : p <= 0.72
              ? 0.667 + ((p - 0.48) / 0.24) * 0.166
              : 0.833 + ((p - 0.72) / 0.28) * 0.167,
      );

    if (smoothedProgress > 0.004) {
      const initCamT = getCamT(smoothedProgress);
      camSpline.getPoint(initCamT, camPosOut);
      lookSpline.getPoint(initCamT, lookAtOut);
      camX = camPosOut.x;
      camY = camPosOut.y;
      camZ = camPosOut.z;
      lookX = lookAtOut.x;
      lookY = lookAtOut.y;
      camera.position.set(camX, camY, camZ);
      camera.lookAt(lookX, lookY, lookAtOut.z);
    }
    syncScrollState(smoothedProgress);

    let rawP = computeBandProgress();
    const onScroll = () => {
      rawP = computeBandProgress();
      syncHeroCanvasVisibility(
        visible && (continuumBandRef === undefined || smoothedProgress < 0.985 || rawP < 0.985),
      );
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const measureObserver = new ResizeObserver(() => { measureTrack(); onScroll(); });
    measureObserver.observe(track);
    let previousDomProgress = -1;
    let previousHover = -2;
    let previousProjection = -Infinity;
    let wasDrawing = false;

    const animate = (now: number) => {
      const rawDtMs = now - prevMs;
      const dt = Math.min(0.08, Math.max(0.004, rawDtMs * 0.001));
      prevMs = now;

      const rawNow = rawP;
      const shouldDrawHero =
        visible && !document.hidden && (continuumBandRef === undefined || smoothedProgress < 0.977 || rawNow < 0.977);
      syncHeroCanvasVisibility(shouldDrawHero);

      if (shouldDrawHero) {
        if (wasDrawing && runtimeQuality.recordFrameMs(rawDtMs, now)) {
          canvas.dataset.renderTier = runtimeQuality.level;
          const nextDpr = Math.min(window.devicePixelRatio || 1, runtimeQuality.dprCap,
            Math.sqrt(1_500_000 / (frameWidth * frameHeight)));
          renderer.setPixelRatio(nextDpr * (runtimeQuality.level === "low" ? 0.82 : 1));
          uniforms.uPixelRatio.value = nextDpr;
        }
        const elapsed = (now - startMs) * 0.001;
        const introProgress = Math.min(1, elapsed / 0.95);
        const easeIntro = 0.48 + 0.52 * (1 - Math.pow(1 - introProgress, 3));
        uniforms.uIntro.value = easeIntro;
        uniforms.uTime.value = elapsed;

        const targetRawP = rawNow;
        const k = 1 - Math.exp(-32 * dt);
        const scrollDiff = targetRawP - smoothedProgress;
        smoothedProgress =
          Math.abs(scrollDiff) < 0.00035 ? targetRawP : smoothedProgress + scrollDiff * k;

        // Unhurried, slow, multi-layered 8-stage Catmull-Rom cinematic progression:
        // A (0.000 - 0.004): Untouched initial Hero Particle Brain frame (A01 unchanged)
        // B (0.004 - 0.210): Immediate responsive frontal approach toward anterior cortex
        // C (0.080 - 0.590): Slow lateral cortical hemisphere parting
        // D (0.150 - 0.520): Staggered 4-layer biological emergence inside brain (core -> tracts -> hubs -> tips)
        // E (0.360 - 0.590): Graceful curved exit + side-switch & unfurl into left Explorer sculpture
        // F (0.550 - 0.760): Settled Interactive Neural Explorer plateau
        // G (0.760 - 0.940): Periphery-first spiral loosening & hierarchical scatter
        // H (0.905 - 1.000): Directional laminar inflow streams -> Energy Fibres handoff
        const approach = smoothstep(0.004, 0.15, smoothedProgress);
        const shellOpen =
          smoothstep(0.05, 0.22, smoothedProgress) *
          (1 - smoothstep(0.32, 0.45, smoothedProgress));
        const reveal = smoothstep(0.10, 0.42, smoothedProgress);
        const sideSwitch = smoothstep(0.24, 0.44, smoothedProgress);
        const expand = smoothstep(0.28, 0.46, smoothedProgress);
        const scatter = smoothstep(0.74, 0.935, smoothedProgress);
        const converge = smoothstep(0.905, 0.975, smoothedProgress);
        const fibreStretch = smoothstep(0.955, 1.0, smoothedProgress);

        latestExpand = expand;
        latestExplorerActive = smoothedProgress >= 0.415 && smoothedProgress < 0.755;

        // Damped Detail Mode & Click Pulse
        detailFactor += (detailFactorTargetRef.current - detailFactor) * (1 - Math.exp(-9 * dt));
        selectPulseRef.current = Math.max(0, selectPulseRef.current - dt * 1.45);
        selectPulse = selectPulseRef.current;

        const activeIdx =
          selectedClusterRef.current >= 0
            ? selectedClusterRef.current
            : hoveredClusterRef.current;

        uniforms.uShellOpen.value = shellOpen;
        uniforms.uReveal.value = reveal;
        uniforms.uExpand.value = expand;
        uniforms.uScatter.value = scatter * (1 - converge * 0.92);
        uniforms.uConverge.value = converge;
        uniforms.uFibreStretch.value = fibreStretch;
        uniforms.uActiveCluster.value = activeIdx;
        uniforms.uDetailFactor.value = detailFactor;
        uniforms.uSelectPulse.value = selectPulse;

        const ptrK = 1 - Math.exp(-7.5 * dt);
        curPX += (pointerWorldX - curPX) * ptrK;
        curPY += (pointerWorldY - curPY) * ptrK;
        curNdcX += (normPtrX - curNdcX) * (1 - Math.exp(-4.5 * dt));
        curNdcY += (normPtrY - curNdcY) * (1 - Math.exp(-4.5 * dt));
        uniforms.uPointer.value.set(curPX, curPY);
        uniforms.uCamZ.value = camZ;

        // Continuous spline sampling phase-locked directly to smoothedProgress
        const uCamT = getCamT(smoothedProgress);
        camSpline.getPoint(uCamT, camPosOut);
        lookSpline.getPoint(uCamT, lookAtOut);
        void approach;

        let wantCamX = camPosOut.x;
        let wantCamY = camPosOut.y;
        let wantCamZ = camPosOut.z - scatter * 0.55 + converge * 0.65;
        let wantLookX = lookAtOut.x;
        let wantLookY = lookAtOut.y;
        const wantLookZ = lookAtOut.z;

        // Subtle branch camera response when a junction is clicked (keeps full sculpture visible on left)
        if (detailFactor > 0.005 && selectedClusterRef.current >= 0) {
          const selNode = NEURAL_NODES[selectedClusterRef.current];
          if (selNode) {
            const pArr = currentPortrait ? selNode.mobileExpand : selNode.desktopExpand;
            if (currentPortrait) {
              wantLookX = THREE.MathUtils.lerp(wantLookX, pArr[0] * 0.40, detailFactor);
              wantLookY = THREE.MathUtils.lerp(wantLookY, -2.1 * meshScaleFactor + pArr[1] * 0.34, detailFactor);
              wantCamX = THREE.MathUtils.lerp(wantCamX, pArr[0] * 0.40, detailFactor);
              wantCamY = THREE.MathUtils.lerp(wantCamY, -2.1 * meshScaleFactor + pArr[1] * 0.34, detailFactor);
              wantCamZ = THREE.MathUtils.lerp(wantCamZ, 12.8, detailFactor);
            } else {
              wantLookX = THREE.MathUtils.lerp(wantLookX, 2.26 * meshScaleFactor + pArr[0] * 0.22, detailFactor);
              wantLookY = THREE.MathUtils.lerp(wantLookY, pArr[1] * 0.20, detailFactor);
              wantCamX = THREE.MathUtils.lerp(wantCamX, 2.26 * meshScaleFactor + pArr[0] * 0.22, detailFactor);
              wantCamY = THREE.MathUtils.lerp(wantCamY, pArr[1] * 0.20, detailFactor);
              wantCamZ = THREE.MathUtils.lerp(wantCamZ, resolveAdaptiveExplorerCamZ(window.innerWidth, window.innerHeight, 10.6 * meshScaleFactor, false), detailFactor);
            }
          }
        }

        const detailTransitioning = Math.abs(detailFactorTargetRef.current - detailFactor) > 0.015;
        const camK = 1 - Math.exp(-(detailTransitioning ? 16 : 36) * dt);
        camX += (wantCamX - camX) * camK;
        camY += (wantCamY - camY) * camK;
        camZ += (wantCamZ - camZ) * camK;
        lookX += (wantLookX - lookX) * camK;
        lookY += (wantLookY - lookY) * camK;

        const driftAmp = (1 - converge) * (1 - detailFactor * 0.72);
        const driftX = Math.sin(elapsed * 0.24) * 0.09 * driftAmp;
        const driftY = Math.cos(elapsed * 0.19) * 0.06 * driftAmp;

        camera.position.set(camX + driftX, camY + driftY, camZ);
        camera.lookAt(lookX, lookY, wantLookZ * (1 - scatter));

        const baseYaw = isMobile ? 0.14 : -0.22;
        const ptrTiltY = curNdcX * 0.24 * (1 - reveal * 0.55);
        const ptrTiltX = -curNdcY * 0.08 * (1 - reveal * 0.55);
        const brainSway = Math.sin(elapsed * 0.22) * 0.10 * (1 - reveal * 0.55);
        const explorerYaw = THREE.MathUtils.lerp(baseYaw + brainSway + ptrTiltY, isMobile ? 0.10 : 0.24, sideSwitch);
        points.rotation.y =
          (explorerYaw + Math.sin(elapsed * 0.18) * 0.035 * (1 - detailFactor * 0.6)) *
          (1 - converge);
        points.rotation.x = (ptrTiltX + Math.cos(elapsed * 0.15) * 0.02) * (1 - converge);

        // Update 3D invisible raycast spheres to live interpolated positions
        if (latestExplorerActive) for (const m of hitMeshes) {
          const nIdx = Number(m.userData.junctionIndex);
          const n = NEURAL_NODES[nIdx];
          if (!n) continue;
          const base = isMobile ? n.mobilePos : n.desktopPos;
          const exp = isMobile ? n.mobileExpand : n.desktopExpand;
          m.position.set(
            THREE.MathUtils.lerp(base[0], exp[0], latestExpand),
            THREE.MathUtils.lerp(base[1], exp[1], latestExpand),
            THREE.MathUtils.lerp(base[2], exp[2], latestExpand),
          );
        }

        if (!continuumBandRef || smoothedProgress < CONTINUUM_CANVAS_FADE_END) renderer.render(scene, camera);

        // ------------------------------------------------------------------
        // Minimal Left-Constrained Typographic Labels (sculptural restraint)
        // Idle Explorer: <= 5 Priority-1 spatial landmarks inside left zone (<=54% W desktop)
        // Hovered / Selected: Reveal focused Priority-2 node + <= 3 contextual branches
        // ------------------------------------------------------------------
        if (latestExplorerActive && now - previousProjection >= 30) {
          previousProjection = now;
          hadLabels = true;
          points.updateMatrixWorld();
          camera.updateMatrixWorld();
          const vw = frameWidth;
          const vh = frameHeight;

          const labelRevealIn = smoothstep(0.42, 0.49, smoothedProgress);
          const labelScatterOut = 1 - smoothstep(0.715, 0.755, smoothedProgress);
          const labelStageOpacity = labelRevealIn * labelScatterOut * easeIntro;

          const activeParentId = activeIdx >= 0 ? NEURAL_NODES[activeIdx]?.id : null;
          projectedScreenRef.current.clear();

          interface PlacedBox {
            left: number;
            right: number;
            top: number;
            bottom: number;
          }
          const placedBoxes: PlacedBox[] = [];

          const rawProj = NEURAL_NODES.map((node) => {
            const base = isMobile ? node.mobilePos : node.desktopPos;
            const exp = isMobile ? node.mobileExpand : nGetExp(node, isMobile);
            nodePosVec.set(
              THREE.MathUtils.lerp(base[0], exp[0], expand),
              THREE.MathUtils.lerp(base[1], exp[1], expand),
              THREE.MathUtils.lerp(base[2], exp[2], expand),
            );
            nodePosVec.applyMatrix4(points.matrixWorld);
            projVec.copy(nodePosVec).project(camera);
            const sx = (projVec.x * 0.5 + 0.5) * vw;
            const sy = (-projVec.y * 0.5 + 0.5) * vh;
            if (node.tier !== "secondary" && projVec.z < 1) {
              projectedScreenRef.current.set(node.index, { x: sx, y: sy });
            }
            return { node, sx, sy, behind: projVec.z >= 1 };
          });

          const coreProj = rawProj.find((r) => r.node.index === 0);
          const coreCenterX = coreProj ? coreProj.sx : vw * (isMobile ? 0.5 : 0.31);
          const coreCenterY = coreProj ? coreProj.sy : vh * (isMobile ? 0.27 : 0.52);

          const sortedProj = [...rawProj].sort((a, b) => {
            const aFocus =
              a.node.index === activeIdx || a.node.parentId === activeParentId ? -10 : 0;
            const bFocus =
              b.node.index === activeIdx || b.node.parentId === activeParentId ? -10 : 0;
            return a.node.priority + aFocus - (b.node.priority + bFocus);
          });

          let secondaryShown = 0;

          for (const item of sortedProj) {
            const { node, sx, sy, behind } = item;
            const el = labelRefs.current[node.id];
            if (!el) continue;

            const isActive = activeIdx === node.index;
            const isChildOfActive = Boolean(
              activeParentId && node.parentId === activeParentId,
            );

            let wantAlpha = 0;
            if (activeDetailIdRef.current !== null) {
              // Keep view uncluttered when a branch detail is open in right panel; label only active node + up to 2 sub-hints
              if (isActive) wantAlpha = 0.96;
              else if (isChildOfActive && secondaryShown < (isMobile ? 2 : 3)) wantAlpha = 0.78;
            } else if (node.tier === "core") {
              wantAlpha = isMobile ? 0.88 : 0.96;
            } else if (node.priority === 1) {
              const mobileKeepIdle = node.id === "ai-workforce" || node.id === "workflows";
              wantAlpha = isActive
                ? 1.0
                : isMobile
                  ? (mobileKeepIdle ? 0.86 * expand : 0)
                  : 0.92 * expand;
            } else if (node.priority === 2) {
              // Secondary-priority landmarks reveal cleanly ONLY on hover / focus / selection
              wantAlpha = isActive ? 0.98 : 0;
            } else if (node.priority === 3) {
              if (isChildOfActive && secondaryShown < (isMobile ? 2 : 3)) {
                wantAlpha = 0.92;
              }
            }

            if (wantAlpha < 0.06 || labelStageOpacity < 0.04 || behind) {
              el.style.opacity = "0";
              el.style.pointerEvents = "none";
              continue;
            }

            // Radially push anchor outward away from branches into dark negative space (with tangential cleft offset)
            let dx = sx - coreCenterX;
            let dy = sy - coreCenterY;
            const dist = Math.hypot(dx, dy);
            if (node.index === 0) {
              dx = isMobile ? 0.0 : -0.94;
              dy = isMobile ? 1.0 : -0.34;
            } else if (dist > 1) {
              dx /= dist;
              dy /= dist;
            } else {
              dx = 1;
              dy = 0;
            }
            const pushDist = node.index === 0 ? (isMobile ? 118 : 88) : (isMobile ? 34 : 42);
            const cleftSign = node.index % 2 === 0 ? 1 : -1;
            const tangClear = node.index === 0 ? 0 : (isMobile ? 10 : 18) * cleftSign;
            const estW = Math.max(76, Math.min(182, node.label.length * 6.9 + 28));
            let anchorX =
              isMobile && node.index === 0
                ? Math.max(16, (vw - estW) * 0.5)
                : sx + dx * pushDist + (-dy) * tangClear;
            let anchorY =
              isMobile && node.index === 0
                ? sy + pushDist
                : sy + dy * (pushDist * 0.72) + dx * tangClear;
            let alignRight = isMobile && node.index === 0 ? false : dx < -0.15;

            const safeTop = Math.max(isMobile ? 24 : 52, navClearance + 18);
            const safeBottom = isMobile ? vh * 0.445 : vh - 54;
            const rightZoneMax = isMobile ? vw - 14 : vw * 0.555;
            if (!alignRight && !(isMobile && node.index === 0) && anchorX + estW > rightZoneMax - 8) {
              if (!isMobile && sx > coreCenterX + 48) {
                // Keep outward right-side trunk labels facing outward rather than flipping back across soma
                anchorX = Math.max(coreCenterX + 42, rightZoneMax - estW - 10);
                anchorY = sy + (sy >= coreCenterY ? 22 : -24);
              } else {
                alignRight = true;
                anchorX = sx - 22;
                anchorY = sy - 22;
              }
            }
            const leftBound = alignRight ? estW + 14 : 16;
            // Constrain labels strictly to left canvas region on desktop so right editorial panel stays untouched
            const rightBound = alignRight ? rightZoneMax - 8 : Math.max(leftBound + 20, rightZoneMax - estW);

            if (leftBound > rightBound || anchorY < safeTop - 26 || anchorY > safeBottom + 24) {
              el.style.opacity = "0";
              el.style.pointerEvents = "none";
              continue;
            }

            const clampedX = Math.max(leftBound, Math.min(rightBound, anchorX));
            const clampedBaseY = Math.max(safeTop, Math.min(safeBottom, anchorY));
            const nudgeCandidates = [0, 26, -26, 48, -48];
            let chosenY: number | null = null;
            for (const dyCand of nudgeCandidates) {
              const tryY = clampedBaseY + dyCand;
              if (tryY < safeTop || tryY > safeBottom) continue;
              const cand: PlacedBox = alignRight
                ? {
                    left: clampedX - estW,
                    right: clampedX,
                    top: tryY - 13,
                    bottom: tryY + 13,
                  }
                : {
                    left: clampedX,
                    right: clampedX + estW,
                    top: tryY - 13,
                    bottom: tryY + 13,
                  };
              const collides = placedBoxes.some(
                (b) =>
                  cand.left < b.right + 12 &&
                  cand.right > b.left - 12 &&
                  cand.top < b.bottom + 8 &&
                  cand.bottom > b.top - 8,
              );
              if (!collides) {
                chosenY = tryY;
                placedBoxes.push(cand);
                break;
              }
            }

            if (chosenY === null) {
              el.style.opacity = "0";
              el.style.pointerEvents = "none";
              continue;
            }

            if (node.priority === 3) secondaryShown++;
            const finalAlpha = clamp01(wantAlpha * labelStageOpacity);
            el.dataset.align = alignRight ? "right" : "left";
            el.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(chosenY)}px, 0) translate(${alignRight ? "-100%" : "0%"}, -50%)`;
            el.style.opacity = finalAlpha.toFixed(2);
            el.style.pointerEvents =
              finalAlpha > 0.25 && node.tier !== "secondary" ? "auto" : "none";
          }

        }
        if (Math.abs(previousDomProgress - smoothedProgress) >= .00035 || previousHover !== activeIdx) {
          previousDomProgress = smoothedProgress;
          previousHover = activeIdx;
          syncScrollState(smoothedProgress);
        }
      }

      wasDrawing = shouldDrawHero;
      raf = window.requestAnimationFrame(animate);
    };
    raf = window.requestAnimationFrame(animate);

    return () => {
      io.disconnect();
      measureObserver.disconnect();
      band.style.removeProperty("--bp-brain-atmosphere");
      mq.removeEventListener("change", onMq);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      band.removeEventListener("click", onBandClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      window.cancelAnimationFrame(raf);
      if (detailTimerRef.current !== null) {
        window.clearTimeout(detailTimerRef.current);
      }
      hitGeo.dispose();
      hitMat.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, [computeBandProgress, openDetailForJunction, reducedMotion, portraitLayout, naturalFlow, onWebGLUnavailable, continuumBandRef]);

  useLayoutEffect(() => {
    if (!scrollGates.explorerMounted || !explorerStageRef.current) return;
    const op = latestVisualsRef.current.explorerOpacity;
    explorerStageRef.current.style.opacity = op.toFixed(3);
    explorerStageRef.current.style.pointerEvents = op > 0.14 ? "auto" : "none";
  }, [scrollGates.explorerMounted]);

  const showFallback = naturalFlow || reducedMotion || !webglOk;

  const detailActive = detailState.junctionId !== null && detailState.phase !== null;
  const explorerInteractive = showFallback || scrollGates.explorerInteractive;

  const isContinuum = Boolean(continuumBandRef);

  return (
    <section
      ref={bandRef}
      id="scene-intelligence"
      className="bp-brain-band"
      data-continuum={isContinuum ? "true" : "false"}
      data-fallback={showFallback ? "true" : "false"}
      style={
        isContinuum && !showFallback && scrollGates.pointerPassThrough
          ? { pointerEvents: "none" }
          : undefined
      }
      aria-label="Particle Brain and Neural Intelligence Explorer showcase"
    >
      <div
        ref={stickyRef}
        className="bp-brain-sticky"
        data-continuum={isContinuum ? "true" : "false"}
        data-fallback={showFallback ? "true" : "false"}
        style={
          showFallback || isContinuum
            ? {
                cursor: !showFallback && scrollGates.hoverInteractive && !detailActive ? "pointer" : undefined,
              }
            : {
                cursor: scrollGates.hoverInteractive && !detailActive ? "pointer" : undefined,
              }
        }
      >
        {!showFallback ? (
          <canvas ref={canvasRef} className="bp-brain-canvas" aria-hidden="true" />
        ) : (
          <div className="bp-brain-fallback" aria-hidden="true">
            <svg
              className="bp-brain-fallback-svg"
              viewBox="0 0 680 560"
              fill="none"
            >
              <defs>
                <radialGradient id="bp-nn-static-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#00F5A0" stopOpacity="0.20" />
                  <stop offset="45%" stopColor="#67E8F9" stopOpacity="0.14" />
                  <stop offset="75%" stopColor="#C084FC" stopOpacity="0.10" />
                  <stop offset="100%" stopColor="#06070B" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="340" cy="280" r="240" fill="url(#bp-nn-static-glow)" />
              <path
                d="M170 280 C 150 185, 225 110, 345 105 C 465 100, 535 170, 530 265 C 525 320, 480 355, 425 348 C 465 375, 468 422, 422 430 C 378 438, 355 405, 340 480 C 332 415, 305 375, 255 370 C 195 362, 178 330, 170 280 Z"
                stroke="rgba(103, 232, 249, 0.42)"
                strokeWidth="1.2"
                strokeDasharray="4 5"
                fill="rgba(52, 211, 153, 0.04)"
              />
              {[
                { d: "M340 270 C 310 210, 290 160, 285 130", stroke: "#00F5A0" },
                { d: "M340 270 C 400 220, 440 195, 470 170", stroke: "#67E8F9" },
                { d: "M340 270 C 420 265, 470 250, 505 238", stroke: "#C084FC" },
                { d: "M340 270 C 415 310, 450 325, 470 335", stroke: "#E879F9" },
                { d: "M340 270 C 370 340, 390 380, 405 408", stroke: "#F2D6A0" },
                { d: "M340 270 C 260 325, 220 335, 195 345", stroke: "#38BDF8" },
                { d: "M340 270 C 250 275, 210 268, 185 258", stroke: "#34D399" },
                { d: "M340 270 C 275 215, 245 190, 215 175", stroke: "#818CF8" },
              ].map((branch) => (
                <path
                  key={branch.d}
                  d={branch.d}
                  stroke={branch.stroke}
                  strokeWidth="1.3"
                  strokeDasharray="3 4"
                  opacity="0.78"
                />
              ))}
              <polygon
                points="340,248 360,284 320,284"
                stroke="#00F5A0"
                strokeWidth="1.6"
                fill="rgba(0,245,160,0.16)"
              />
            </svg>
          </div>
        )}

        <div className="bp-brain-vignette" aria-hidden="true" />
        <div className="bp-brain-grain" aria-hidden="true" />

        {/* State A Opening Hero Copy FIRST in DOM reading & focus order (§105) */}
        <div
          ref={heroCopyRef}
          className="bp-brain-hero"
          data-fallback={showFallback ? "true" : "false"}
          inert={!showFallback && scrollGates.heroHidden}
          aria-hidden={!showFallback && scrollGates.heroHidden}
        >
          <p className="bp-brain-eyebrow">The AI Business Operating System</p>
          <h1 className="bp-brain-h1">
            <span className="bp-brain-h1-line">Your business.</span>
            <span className="bp-brain-h1-line">Powered by AI.</span>
          </h1>
          <p className="bp-brain-body">
            Give your service business an AI receptionist and workforce that understands your services, answers customer conversations, coordinates bookings and connects daily operations — all from one workspace.
          </p>
          <p className="bp-brain-trial-note">
            7-day free trial · No card required
          </p>
          <div className="bp-brain-cta-wrap">
            <Link prefetch={false} href="/signup" className="bp-brain-cta">
              Start free trial
            </Link>
            <button
              type="button"
              onClick={() => showFallback ? document.getElementById("scene-network")?.scrollIntoView() : scrollToLocalProgress(0.11)}
              className="bp-brain-cta bp-brain-cta-secondary"
            >
              Explore how it works
            </button>
          </div>
          <div className="bp-hero-strip" aria-label="Core workspace pillars">
            <div className="bp-hero-strip-pills">
              {HERO_IDENTITY_PILLS.map((pill) => {
                const isActive = pill.id === activeHeroPillId;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    className="bp-hero-strip-pill"
                    data-active={isActive ? "true" : "false"}
                    onMouseEnter={() => setActiveHeroPillId(pill.id)}
                    onFocus={() => setActiveHeroPillId(pill.id)}
                    onClick={() => setActiveHeroPillId(pill.id)}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
            <p className="bp-hero-strip-caption">
              {HERO_IDENTITY_PILLS.find((p) => p.id === activeHeroPillId)?.caption}
            </p>
          </div>
        </div>

        {/* Scene 02 Compressed Anatomical Dive: 3 Sequential Interactive Annotations */}
        {!showFallback && (
          <div
            ref={diveCaptionRef}
            className="bp-brain-dive"
            aria-hidden={scrollGates.diveHidden}
          >
            <p className="bp-dive-annotation"><span>{DIVE_ANNOTATIONS[activeDiveIdx].num}</span>{DIVE_ANNOTATIONS[activeDiveIdx].title}</p>
            <div className="bp-dive-steps" role="group" aria-label="Intelligence stages">
              {DIVE_ANNOTATIONS.map((step, i) => {
                const isActive = i === activeDiveIdx;
                return (
                  <button
                    key={step.num}
                    type="button"
                    aria-pressed={isActive}
                    aria-label={step.title}
                    className="bp-dive-step-btn"
                    data-active={isActive ? "true" : "false"}
                    tabIndex={scrollGates.diveHidden ? -1 : 0}
                    disabled={scrollGates.diveHidden}
                    onClick={() => scrollToLocalProgress(step.localP)}
                  >
                    <span className="bp-dive-step-num">{step.num}</span>
                    <span className="bp-dive-step-label">{step.title}</span>
                  </button>
                );
              })}
            </div>
            <p className="bp-brain-dive-text">
              {DIVE_ANNOTATIONS[activeDiveIdx]?.detail}
            </p>
          </div>
        )}

        {showFallback && (
          <section className="bp-brain-dive" aria-label="Intelligence built around you">
            <h2>Intelligence built around you.</h2>
            <dl>{DIVE_ANNOTATIONS.map(step => <div key={step.num}><dt>{step.title}</dt><dd>{step.detail}</dd></div>)}</dl>
          </section>
        )}

        {/* Typographic 3D Landmarks AFTER Hero in DOM; disabled & unfocusable when inactive */}
        {!showFallback && (
          <div
            className="bp-nn-labels"
            aria-hidden={!explorerInteractive}
          >
            {NEURAL_NODES.map((node) => {
              const isActive = activeClusterUi === node.index;
              if (node.tier === "secondary") {
                return (
                  <span
                    key={node.id}
                    ref={(el) => {
                      labelRefs.current[node.id] = el;
                    }}
                    className="bp-nn-node-label"
                    data-tier={node.tier}
                    style={{ opacity: 0 }}
                  >
                    <span
                      className="bp-nn-node-dot"
                      style={{ backgroundColor: node.colorHex }}
                      aria-hidden="true"
                    />
                    <span className="bp-nn-node-leader" aria-hidden="true" />
                    <span>{node.label}</span>
                  </span>
                );
              }

              const jId = node.id as JunctionId;
              return (
                <button
                  key={node.id}
                  ref={(el) => {
                    labelRefs.current[node.id] = el;
                  }}
                  type="button"
                  tabIndex={explorerInteractive ? 0 : -1}
                  disabled={!explorerInteractive}
                  className="bp-nn-node-label"
                  data-tier={node.tier}
                  data-active={isActive ? "true" : "false"}
                  style={{ opacity: 0 }}
                  onMouseEnter={() => {
                    if (activeDetailIdRef.current !== null) return;
                    hoveredClusterRef.current = node.index;
                    setActiveClusterUi(node.index);
                  }}
                  onMouseLeave={() => {
                    if (activeDetailIdRef.current !== null) return;
                    hoveredClusterRef.current = -1;
                    setActiveClusterUi(-1);
                  }}
                  onFocus={() => {
                    if (activeDetailIdRef.current !== null) return;
                    hoveredClusterRef.current = node.index;
                    setActiveClusterUi(node.index);
                  }}
                  onBlur={() => {
                    if (activeDetailIdRef.current !== null) return;
                    hoveredClusterRef.current = -1;
                    setActiveClusterUi(-1);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (activeDetailIdRef.current !== null && activeDetailIdRef.current !== jId) {
                      switchDetailJunction(jId);
                      return;
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    openDetailForJunction(jId, {
                      x: Math.round(rect.left + rect.width * 0.5),
                      y: Math.round(rect.top + rect.height * 0.5),
                    });
                  }}
                >
                  <span
                    className="bp-nn-node-dot"
                    style={{ backgroundColor: node.colorHex }}
                    aria-hidden="true"
                  />
                  <span className="bp-nn-node-leader" aria-hidden="true" />
                  <span>{node.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Right-Side Editorial Neural Explorer Stage (Desktop 56%..92% / Mobile lower drawer) */}
        {(showFallback || scrollGates.explorerMounted) && (
          <div
            ref={explorerStageRef}
            id="scene-network"
            className="bp-explorer-stage"
            data-mode={detailActive ? "detail" : "overview"}
            data-fallback={showFallback ? "true" : "false"}
            aria-hidden={!explorerInteractive}
          >
            {detailActive && detailState.junctionId && detailState.phase ? (
              <NeuralDetailPanel
                junctionId={detailState.junctionId}
                phase={detailState.phase}
                originPx={detailState.originPx}
                reducedMotion={reducedMotion}
                onClose={() => closeDetailPanel(false)}
                onContinueWebsite={() => closeDetailPanel(true)}
                onSelectJunction={switchDetailJunction}
              />
            ) : (
              <div className="bp-explorer-editorial">
                <p className="bp-explorer-kicker">Inside the system</p>
                <h2 className="bp-explorer-h2">Connected Operating System.</h2>
                <p className="bp-explorer-sub">
                  Inspect how live channels, industry knowledge presets, scheduling locks, CRM, and human takeover operate as one system.
                </p>
                <p className="bp-explorer-hint">
                  Select a capability to inspect its workflow and current availability.
                </p>

                <div className="bp-explorer-index" role="group" aria-label="Neural capabilities">
                  {JUNCTION_ORDER.map((jId, idxNum) => {
                    const spec = JUNCTION_DETAILS[jId];
                    const node = NEURAL_NODES.find((n) => n.id === jId);
                    const isActive = Boolean(node && activeClusterUi === node.index);
                    const paddedNum = String(idxNum + 1).padStart(2, "0");
                    return (
                      <button
                        key={jId}
                        type="button"
                        aria-pressed={isActive}
                        tabIndex={explorerInteractive ? 0 : -1}
                        disabled={!explorerInteractive}
                        data-junction={jId}
                        className="bp-explorer-index-btn"
                        data-active={isActive ? "true" : "false"}
                        onMouseEnter={() => {
                          if (!node) return;
                          hoveredClusterRef.current = node.index;
                          setActiveClusterUi(node.index);
                        }}
                        onMouseLeave={() => {
                          hoveredClusterRef.current = -1;
                          setActiveClusterUi(-1);
                        }}
                        onFocus={() => {
                          if (!node) return;
                          hoveredClusterRef.current = node.index;
                          setActiveClusterUi(node.index);
                        }}
                        onBlur={() => {
                          hoveredClusterRef.current = -1;
                          setActiveClusterUi(-1);
                        }}
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          openDetailForJunction(jId, {
                            x: Math.round(rect.left + rect.width * 0.5),
                            y: Math.round(rect.top + rect.height * 0.5),
                          });
                        }}
                      >
                        <span className="bp-explorer-index-num" aria-hidden="true">
                          {paddedNum}
                        </span>
                        <span
                          className="bp-explorer-index-dot"
                          style={{ backgroundColor: node?.colorHex ?? "#34D399" }}
                          aria-hidden="true"
                        />
                        <span className="bp-explorer-index-copy">
                          <span className="bp-explorer-index-title">{spec.title}</span>
                          <span className="bp-explorer-index-purpose">{spec.shortPurpose}</span>
                        </span>
                        <span className="bp-explorer-index-arrow" aria-hidden="true">
                          ↗
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Scene 04A Scattered Triangles Editorial Statement + 5 Spatial Group Tags */}
        <div
          ref={statementRef}
          className="bp-brain-statement"
          style={showFallback ? { opacity: 0 } : undefined}
          aria-hidden={showFallback || scrollGates.stmtHidden}
        >
          <div className="bp-scatter-tags" aria-label="Converging operational elements">
            {SCATTER_SPATIAL_TAGS.map((tag) => (
              <span key={tag.label} className="bp-scatter-tag">
                <span
                  className="bp-scatter-tag-dot"
                  style={{ backgroundColor: tag.accent }}
                  aria-hidden="true"
                />
                {tag.label}
              </span>
            ))}
          </div>
          <p>Less fragmentation. More flow.</p>
          <p>Scattered channels and manual follow-ups converge into one coordinated workspace.</p>
        </div>
      </div>
    </section>
  );
}

function nGetExp(node: ClusterNode, isMobile: boolean): [number, number, number] {
  return isMobile ? node.mobileExpand : node.desktopExpand;
}
