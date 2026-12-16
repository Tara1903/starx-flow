"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { evaluateEnergyFibres } from "@/lib/motionPrototype/energyFibres";
import { useDemoBusiness } from "@/components/flagship/DemoBusinessContext";
import { ProductCapture } from "@/components/flagship/ProductCapture";
import { WorkspaceSampleInteraction } from "@/components/flagship/WorkspaceSampleInteraction";
import { WORKSPACE_CAPTURES, WORKSPACE_MODULES } from "@/lib/flagship/workspaceCaptures";
import {
  FEATURED_CONFIG_INDUSTRIES,
  formatChannelMeta,
} from "@/lib/flagship/demoCatalog";
import {
  createAdaptiveRuntimeQualityMonitor,
  isPortraitSpatialMode,
  NATURAL_FLOW_QUERY,
} from "@/lib/flagship/adaptiveExperience";

const STRAND_COUNT = 460;
const SEGMENTS = 84;
const BEAD_COUNT = 300;
const BOKEH_COUNT = 30;
const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const STAGE_LINEAR = new THREE.Color(0x06070b);

function ScrambleText({
  text,
  active,
  immediate,
  delayMs = 0,
}: {
  text: string;
  active: boolean;
  immediate: boolean;
  delayMs?: number;
}) {
  const [rendered, setRendered] = useState(text);
  const resolvedOnceRef = useRef(false);

  useEffect(() => {
    if (immediate) {
      setRendered(text);
      resolvedOnceRef.current = true;
      return;
    }
    if (!active) {
      resolvedOnceRef.current = false;
      setRendered(text);
      return;
    }
    if (resolvedOnceRef.current) return;
    resolvedOnceRef.current = true;
    let raf = 0;
    const startAt = performance.now() + delayMs;
    const stepMs = 13;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startAt);
      const settled = Math.floor(elapsed / stepMs);
      if (settled >= text.length) {
        setRendered(text);
        return;
      }
      let out = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === " " || ch === "." || ch === "," || ch === "—" || ch === "·") {
          out += ch;
        } else if (i < settled) {
          out += ch;
        } else if (i < settled + 5) {
          const idx = (i * 7 + Math.floor(elapsed / 32)) % SCRAMBLE_CHARS.length;
          out += SCRAMBLE_CHARS[idx];
        } else {
          out += ch;
        }
      }
      setRendered(out);
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [text, active, immediate, delayMs]);

  return <>{rendered}</>;
}

const SHARED_PATHS_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uPortrait;
  uniform float uGrowth;
  uniform float uFan;
  uniform float uBrush;
  uniform float uBeam;
  uniform float uHourglass;
  uniform float uTube;
  uniform float uIris;
  uniform float uWallX;
  uniform float uBrushLift;
  uniform float uTwist;
  uniform float uIrisOpen;
  uniform float uTubeScale;
  uniform float uOpening;
  uniform vec2 uPointer;
  uniform sampler2D uPath;

  const float TAU = 6.2831853;

  vec3 pathAt(float t) {
    float sampleIndex = clamp(t, 0.0, 1.0) * 127.0;
    float left = floor(sampleIndex);
    return mix(
      texture2D(uPath, vec2((left + 0.5) / 128.0, 0.5)).xyz,
      texture2D(uPath, vec2((min(left + 1.0, 127.0) + 0.5) / 128.0, 0.5)).xyz,
      fract(sampleIndex)
    );
  }

  vec3 centre(float t, vec4 a, vec4 b, float strand) {
    vec3 weighted = vec3(0.0);
    float wave = 0.0;
    if (uFan + uBrush + uBeam > 0.0) {
      wave = sin(t * (3.6 + b.x * 3.4) + a.z * TAU - uTime * (0.64 + b.y * 0.88));
    }
    float root = mix(4.45, 2.45, uPortrait);
    float span = mix(7.9, 4.45, uPortrait);
    if (uFan > 0.0) {
      float waveAmt = mix(0.032, 0.175, clamp(1.0 - uOpening, 0.0, 1.0));
      float lane = mix(a.x, floor(a.x * 7.0 + 0.5) / 7.0, step(0.45, b.w) * 0.56);
      float fanSpread = mix(2.65, 1.48, uPortrait);
      float bent = mix(1.0 - exp(-t * 4.8), 1.0 - exp(-t * t * 3.9), a.w);
      float shiftY = mix(0.10, 0.72, uPortrait) - (1.0 - uOpening) * 0.28;
      weighted += uFan * vec3(
        root - span * t,
        shiftY + (lane - 0.5) * fanSpread * bent + t * t * 0.44 +
          wave * (waveAmt + 0.14 * b.z) * sin(t * 2.0),
        (b.w - 0.5) * (0.9 + 1.55 * t) + step(0.955, a.y) * 1.05
      );
    }
    if (uBrush > 0.0) {
      float neck = clamp((t - 0.40) / 0.60, 0.0, 1.0);
      float throat = mix(uWallX + 0.15, root * 0.78, uBrushLift);
      float bx = t < 0.40 ? mix(root, throat, t / 0.40) : throat - neck * span * 0.88;
      float by = mix(0.04, 0.72, uBrushLift) + uPortrait * 0.30;
      float split = (a.x - 0.5) * mix(1.85, 2.85, uBrushLift) * (1.0 - exp(-neck * 4.1));
      float droop = pow(neck, 1.8) * mix(1.42, 0.08, uBrushLift);
      weighted += uBrush * vec3(bx, by + split - droop + wave * neck * 0.21, (a.w - 0.5) * neck * 1.58);
    }

    float phase = strand * TAU;
    float spread = mix(1.0, 0.70, uPortrait);
    if (uBeam > 0.0) {
      float axis = 2.0 * t - 1.0;
      float horn = 0.045 + axis * axis * 0.56;
      weighted += uBeam * vec3(mix(4.0, -4.0, t) * spread, sin(phase) * horn + wave * 0.075, cos(phase) * horn);
    }
    if (uHourglass > 0.0) {
      float ordered = floor(strand * 72.0) / 72.0 * TAU;
      float radius = mix(1.45, 0.90, uPortrait) * (1.0 - uTube * 0.85);
      float angle = ordered + mix(0.55, 2.78, uTwist);
      vec3 hourglass = mix(
        vec3(-2.15 * spread, cos(ordered) * radius, sin(ordered) * radius),
        vec3(2.15 * spread, cos(angle) * radius, sin(angle) * radius), t
      );
      float roll = mix(-0.26, -1.28, uTwist);
      hourglass.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * hourglass.xy;
      hourglass.y += 0.35 * uPortrait;
      weighted += uHourglass * hourglass;
    }

    if (uTube > 0.001) {
      vec3 spine = pathAt(t);
      float braid = 0.026 + 0.068 * sqrt(b.x);
      float orbit = a.z * TAU + t * 14.0 - uTime * 0.22;
      vec3 tube = spine * mix(uTubeScale, uTubeScale * 0.72, uPortrait) +
        vec3(cos(orbit), sin(orbit), cos(orbit + 0.80) * 0.62) * braid;
      weighted += uTube * tube;
    }

    if (uIris > 0.0) {
      float aperture = mix(0.08, 0.68, uIrisOpen);
      float ray = mix(aperture, aperture + mix(1.45, 2.25, uIrisOpen) * (0.84 + 0.30 * b.y), t);
      vec3 iris = vec3(cos(phase) * ray, sin(phase) * ray * 0.74, -0.85 - t * 0.42);
      iris.xy += vec2(mix(1.15, 0.0, uPortrait), mix(0.30, 0.74, uPortrait));
      weighted += uIris * iris;
    }

    float weight = max(0.0001, uFan + uBrush + uBeam + uHourglass + uTube + uIris);
    vec3 pos = weighted / weight;
    vec2 pointerOffset = pos.xy - uPointer * vec2(2.6, 1.6);
    float distanceSquared = dot(pointerOffset, pointerOffset);
    if (distanceSquared < 1.69) {
      float deflect = (1.0 - smoothstep(0.0, 1.3, sqrt(distanceSquared))) * 0.14;
      pos += normalize(vec3(pointerOffset, 0.25)) * deflect * (1.0 - uIris);
    }
    return pos + vec3(uPointer * 0.08, 0.0);
  }
`;

const SPECTRAL_RIBBON_GLSL = /* glsl */ `
  void sampleSpectralRibbon(float band, out vec3 deepC, out vec3 bodyC, out vec3 hiC) {
    // 50% Emerald & True Mint (0.00..0.30 & 0.46..0.66) anchored firmly in 132-148 deg green hue,
    // 16% Electric Cyan & Sky (0.30..0.46), 13% Royal Indigo & Violet (0.66..0.79),
    // 10% Pink & Magenta (0.79..0.89), 7% Amber & Champagne (0.89..0.96), 4% Optical White
    if (band < 0.30) {
      deepC = vec3(0.015, 0.22, 0.09);
      bodyC = vec3(0.02, 0.94, 0.38);
      hiC   = vec3(0.24, 1.00, 0.50);
    } else if (band < 0.46) {
      float sub = (band - 0.30) / 0.16;
      deepC = mix(vec3(0.02, 0.12, 0.28), vec3(0.06, 0.10, 0.32), sub);
      bodyC = mix(vec3(0.16, 0.64, 0.86), vec3(0.28, 0.74, 0.90), sub);
      hiC   = mix(vec3(0.32, 0.78, 0.92), vec3(0.24, 0.62, 0.92), sub);
    } else if (band < 0.66) {
      float sub = (band - 0.46) / 0.20;
      deepC = mix(vec3(0.02, 0.24, 0.10), vec3(0.04, 0.32, 0.15), sub);
      bodyC = mix(vec3(0.10, 0.88, 0.42), vec3(0.08, 0.84, 0.38), sub);
      hiC   = vec3(0.26, 0.98, 0.52);
    } else if (band < 0.79) {
      float sub = (band - 0.66) / 0.13;
      deepC = mix(vec3(0.12, 0.10, 0.36), vec3(0.20, 0.08, 0.38), sub);
      bodyC = mix(vec3(0.50, 0.55, 0.97), vec3(0.75, 0.52, 0.99), sub);
      hiC   = mix(vec3(0.66, 0.71, 0.96), vec3(0.78, 0.44, 1.00), sub);
    } else if (band < 0.89) {
      float sub = (band - 0.79) / 0.10;
      deepC = vec3(0.30, 0.06, 0.22);
      bodyC = mix(vec3(0.96, 0.45, 0.71), vec3(0.91, 0.47, 0.98), sub);
      hiC   = vec3(1.0, 0.42, 0.80);
    } else if (band < 0.96) {
      float sub = (band - 0.89) / 0.07;
      deepC = vec3(0.34, 0.16, 0.05);
      bodyC = mix(vec3(0.98, 0.75, 0.14), vec3(0.95, 0.84, 0.58), sub);
      hiC   = vec3(1.0, 0.74, 0.39);
    } else {
      deepC = vec3(0.22, 0.30, 0.28);
      bodyC = vec3(0.84, 0.92, 0.90);
      hiC   = vec3(0.95, 0.98, 0.97);
    }
  }
`;

const FIBRE_VERT_SHADER = /* glsl */ `
  attribute float aT;
  attribute float aSide;
  attribute float aIdxNorm;
  attribute vec4 aSeedA;
  attribute vec4 aSeedB;

  uniform float uWidth;
  uniform float uFocus;

  varying float vSide;
  varying float vLength;
  varying float vEnergy;
  varying float vSeed;
  varying float vSatin;
  varying float vBand;
  varying vec3 vDeep;
  varying vec3 vBody;
  varying vec3 vHighlight;

  ${SHARED_PATHS_GLSL}
  ${SPECTRAL_RIBBON_GLSL}

  void main() {
    vec3 at = centre(aT, aSeedA, aSeedB, aIdxNorm);
    vec3 next = centre(aT < 0.985 ? aT + 0.014 : aT - 0.014, aSeedA, aSeedB, aIdxNorm);
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    vec4 other = modelViewMatrix * vec4(next, 1.0);
    vec2 delta = other.xy - view.xy;
    if (aT >= 0.985) delta = -delta;
    vec2 norm = normalize(vec2(-delta.y, delta.x) + vec2(0.00001));
    float distCam = max(0.7, -view.z);
    float base = uWidth * (6.0 / distCam) * (0.62 + 0.84 * aSeedB.w);
    float haze = min(0.022, abs(distCam - uFocus) * 0.0016);
    view.xy += norm * aSide * (base + haze);
    gl_Position = projectionMatrix * view;

    vSide = aSide;
    vLength = aT;
    vSeed = aSeedA.y;
    // Decoupled spectral distribution across fan, wall, beam, hourglass, braided cylinder & iris
    float spread = fract(aSeedA.x * 1.37 + aSeedA.y * 0.61);
    float lane = mix(spread, aIdxNorm, clamp(uBeam + uHourglass + uIris, 0.0, 1.0));
    lane = mix(lane, fract(aSeedA.z * 1.29 + aSeedB.x * 0.43), uTube);
    vBand = min(0.999, lane);
    sampleSpectralRibbon(vBand, vDeep, vBody, vHighlight);
    float feather = smoothstep(uWallX - 0.72, uWallX + 0.18, at.x + (aSeedA.y - 0.5) * 0.26);
    float satin = 0.20 + 1.15 * pow(abs(cos(aSeedA.z * TAU)), 1.9);
    vSatin = satin;
    vEnergy = (base / (base + haze)) * mix(1.0, 0.14 + feather * 0.86, uFan) * mix(1.0, satin, uTube);
  }
`;

const FIBRE_FRAG_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uGrowth;
  uniform float uIntensity;
  uniform float uIris;
  uniform float uTube;
  uniform float uBrush;
  uniform float uHourglass;
  uniform float uBeam;
  uniform float uStageBand;
  uniform float uTargetScale;

  varying float vSide;
  varying float vLength;
  varying float vEnergy;
  varying float vSeed;
  varying float vSatin;
  varying float vBand;
  varying vec3 vDeep;
  varying vec3 vBody;
  varying vec3 vHighlight;


  void main() {
    float side = abs(vSide);
    float core = exp(-side * side * 17.5);
    float body = exp(-side * side * 2.8);
    float reveal = min(1.0, uGrowth * (0.92 + vSeed * 0.16));
    // The composite reads only RGB. Unrevealed additive fragments carry no light.
    if (vLength >= reveal) discard;
    float tip = 1.0 - smoothstep(reveal - 0.06, reveal, vLength);
    float origin = smoothstep(0.0, 0.032, vLength);
    float pulse = 0.5 + 0.5 * sin(vLength * 21.0 + vSeed * 2.3 - uTime * 2.8);
    float pulse4 = pulse * pulse * pulse * pulse;
    float signal = pulse4 * pulse4;

    vec3 col = mix(vDeep, vBody, clamp(core * 0.58 + signal * 0.17 + body * 0.25, 0.0, 1.0));
    float hiMix = clamp(
      core * 0.29 +
      signal * 0.36 +
      uIris * (1.0 - vLength) * 0.20 +
      uTube * core * clamp(vSatin - 0.35, 0.0, 0.65) * 0.28,
      0.0,
      1.0
    );
    col = mix(col, vHighlight, hiMix);

    // Calibrated formation overlap damping keeps silk threads crisp without white burnout at convergence waists or braided tube
    float brushOffset = (vLength - 0.38) * 5.2;
    float centreOffset = vLength - 0.50;
    float brushDensity = uBrush * exp(-brushOffset * brushOffset);
    float hourglassDensity = uHourglass * exp(-centreOffset * centreOffset * 14.44);
    float overlapFactor = clamp(brushDensity * 0.62 + hourglassDensity * 0.70 + uTube * 0.80, 0.0, 0.82);
    float waist = uBeam * exp(-centreOffset * centreOffset * 25.0);
    float overlapDamp = mix(1.0, 0.20, min(1.0, overlapFactor + waist * .36));
    float stageLight = 1.0 + .17 * (1.0 - smoothstep(.04, .16, abs(vBand - uStageBand)));
    if (vBand < .30 || (vBand >= .46 && vBand < .66)) stageLight *= 1.15;

    float energy = (body * 0.48 + core * 0.52) * tip * origin * vEnergy * uIntensity * overlapDamp * (0.36 + vSeed * 0.54 + signal * 0.24);
    gl_FragColor = vec4(col * col * energy * stageLight * uTargetScale, 1.0);
  }
`;

const BEAD_VERT_SHADER = /* glsl */ `
  attribute float aIdxNorm;
  attribute vec4 aSeedA;
  attribute vec4 aSeedB;

  uniform float uWallVisibility;
  uniform float uBokeh;
  uniform float uNode;
  uniform float uPixelRatio;

  varying float vOpacity;
  varying float vSoft;
  varying float vBeadBand;
  varying float vIsNode;

  ${SHARED_PATHS_GLSL}

  void main() {
    float soft = step(0.93, aSeedB.w);
    float wall = uWallX + (aSeedA.y - 0.5) * 0.27;
    float lo = 0.0;
    float hi = 1.0;
    for (int i = 0; i < 8; i++) {
      float mid = (lo + hi) * 0.5;
      if (centre(mid, aSeedA, aSeedB, aIdxNorm).x > wall) lo = mid;
      else hi = mid;
    }
    float t = (lo + hi) * 0.5;
    vec3 p = centre(t, aSeedA, aSeedB, aIdxNorm);
    bool isNode = aIdxNorm < 0.0001;
    if (soft > 0.5 && !isNode) {
      p = mix(
        p,
        vec3(
          (aSeedA.x - 0.5) * 6.5,
          (aSeedA.z - 0.5) * 3.6 + sin(uTime * 0.45 + aSeedA.y * TAU) * 0.18,
          (aSeedA.w - 0.5) * 2.8 + 1.15
        ),
        uBokeh
      );
    }
    if (isNode) {
      p = vec3(uWallX + 0.16, 0.06 + uPortrait * 0.30, 0.05);
    }
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float point = mix(2.4 + aSeedA.z * 3.6, 22.0 + aSeedA.z * 26.0, soft);
    if (isNode) point = 44.0;
    gl_PointSize = clamp(point * uPixelRatio * (5.6 / max(1.1, -view.z)), 1.5, 92.0);
    float sparkle = 0.62 + sin(uTime * 1.7 + aSeedB.x * TAU) * 0.26;
    vOpacity = isNode
      ? uNode * 0.82
      : max(uWallVisibility, uBokeh * soft * 0.64) * sparkle * mix(0.84, 0.26, soft) * step(t, uGrowth);
    vSoft = isNode ? 1.0 : soft;
    vBeadBand = fract(aSeedA.x * 0.78 + aIdxNorm * 0.22);
    vIsNode = isNode ? 1.0 : 0.0;
  }
`;

const BEAD_FRAG_SHADER = /* glsl */ `
  uniform float uTargetScale;
  varying float vOpacity;
  varying float vSoft;
  varying float vBeadBand;
  varying float vIsNode;

  void main() {
    vec2 pt = (gl_PointCoord - 0.5) * 2.0;
    float r2 = dot(pt, pt);
    if (r2 > 1.0) discard;
    float br = exp(-r2 * mix(6.8, 3.6, vSoft)) * (1.0 - smoothstep(0.46, 1.0, r2));
    vec3 spectralCol = vBeadBand < 0.48
      ? vec3(0.03, 0.90, 0.40)
      : vBeadBand < 0.64
        ? vec3(0.24, 0.78, 0.92)
        : vBeadBand < 0.78
          ? vec3(0.68, 0.52, 0.98)
          : vBeadBand < 0.90
            ? vec3(0.94, 0.46, 0.80)
            : vec3(0.95, 0.82, 0.56);
    vec3 nodeCol = mix(vec3(0.02, 0.94, 0.48), vec3(0.95, 0.98, 0.96), br * 0.64);
    vec3 beadCol = mix(mix(spectralCol, vec3(0.92, 0.98, 0.95), br * 0.34), nodeCol, vIsNode);
    gl_FragColor = vec4(beadCol * br * vOpacity * uTargetScale, 1.0);
  }
`;

const BOKEH_VERT_SHADER = /* glsl */ `
  attribute vec4 aBokehSeed;
  uniform float uTime;
  uniform float uBokehAlpha;
  uniform float uPixelRatio;
  uniform float uScrollParallax;
  varying float vAlpha;
  varying float vHueMix;

  void main() {
    float driftX = mod(aBokehSeed.x - uTime * 0.015 - uScrollParallax * 0.18 + 1.5, 2.4) - 1.2;
    float bobY = (aBokehSeed.y - 0.5) * 2.2 + sin(uTime * 0.42 + aBokehSeed.z * 6.28318) * 0.16;
    vec3 pos = vec3(driftX * 3.4, bobY * 1.4, -1.2 + aBokehSeed.w * 2.6);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float r = aBokehSeed.z * aBokehSeed.z;
    float px = (14.0 + r * 124.0) * uPixelRatio;
    gl_PointSize = clamp(px * (5.2 / max(1.2, -mv.z)), 4.0, 160.0);
    vAlpha = uBokehAlpha * (0.14 + 0.24 * (1.0 - r));
    vHueMix = aBokehSeed.y;
  }
`;

const BOKEH_FRAG_SHADER = /* glsl */ `
  uniform float uTargetScale;
  varying float vAlpha;
  varying float vHueMix;
  void main() {
    vec2 pt = (gl_PointCoord - 0.5) * 2.0;
    float r2 = dot(pt, pt);
    if (r2 > 1.0) discard;
    float soft = exp(-r2 * 2.8) * (1.0 - smoothstep(0.4, 1.0, r2));
    vec3 col = vHueMix < 0.50
      ? vec3(0.04, 0.86, 0.40)
      : vHueMix < 0.66
        ? vec3(0.24, 0.72, 0.90)
        : vHueMix < 0.84
          ? vec3(0.68, 0.52, 0.96)
          : vec3(0.92, 0.72, 0.42);
    gl_FragColor = vec4(col * soft * vAlpha * uTargetScale, 1.0);
  }
`;

const QUAD_VERT_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BLUR_FRAG_SHADER = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec4 acc = texture2D(tDiffuse, vUv) * 0.227027;
    acc += texture2D(tDiffuse, vUv + uDir * 1.384615) * 0.316216;
    acc += texture2D(tDiffuse, vUv - uDir * 1.384615) * 0.316216;
    acc += texture2D(tDiffuse, vUv + uDir * 3.230769) * 0.070270;
    acc += texture2D(tDiffuse, vUv - uDir * 3.230769) * 0.070270;
    gl_FragColor = acc;
  }
`;

const COMPOSITE_FRAG_SHADER = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom4;
  uniform sampler2D tBloom8;
  uniform float uEntryBlend;
  uniform float uUseBloom;
  uniform float uIsContinuum;
  uniform float uTargetScale;
  varying vec2 vUv;

  void main() {
    vec3 sharp = texture2D(tScene, vUv).rgb / uTargetScale;
    vec3 b4 = vec3(0.0);
    vec3 b8 = vec3(0.0);
    if (uUseBloom > 0.5) {
      b4 = texture2D(tBloom4, vUv).rgb / uTargetScale;
      b8 = texture2D(tBloom8, vUv).rgb / uTargetScale;
    }
    vec3 stageLin = vec3(0.0004, 0.0007, 0.0006);
    float bgMix = uIsContinuum > 0.5 ? smoothstep(0.0, 0.16, uEntryBlend) : 1.0;

    // Compress the shared exposure instead of flattening each channel into white.
    // Bloom carries a fraction of the sharp colour, keeping concentrated cores legible and emerald-led.
    float sharpPeak = max(sharp.r, max(sharp.g, sharp.b));
    vec3 hdr = sharp + (b4 * .12 + b8 * .09) / (1.0 + .46 * sharpPeak);
    float peak = max(0.0001, max(hdr.r, max(hdr.g, hdr.b)));
    vec3 chroma = hdr / peak;
    float mixture = min(chroma.r, min(chroma.g, chroma.b));
    float dense = smoothstep(.38, 2.8, peak) * smoothstep(.24, .88, mixture);
    chroma = mix(chroma, chroma * vec3(.40, 1.0, .54), dense * .80);
    float shoulder = .81 * (1.0 - exp(-peak * .82));
    vec3 mapped = stageLin * bgMix + chroma * shoulder * uEntryBlend;
    vec3 srgb = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
    float fibLum = max(sharp.r, max(sharp.g, sharp.b)) * 1.45 + max(max(b4.r, b4.g), max(b8.r, b8.g)) * 0.45;
    float alphaOut = uIsContinuum > 0.5 ? clamp(max(bgMix, fibLum * uEntryBlend), 0.0, 1.0) : 1.0;
    gl_FragColor = vec4(srgb * alphaOut, alphaOut);
  }
`;


const FIBRES_STAGE_BEATS: readonly {
  readonly index: string;
  readonly formation: string;
  readonly label: string;
  readonly range: readonly [number, number];
  readonly targetP: number;
  readonly summaryFor: (business: string, customer: string, channel: string, slot: string, action: string) => string;
}[] = [
  {
    index: "01",
    formation: "Fan",
    label: "Customer inquiry arrives",
    range: [0.0, 0.08],
    targetP: 0.06,
    summaryFor: (b, c, ch) => `${c} sends a message on ${ch} to ${b}.`,
  },
  {
    index: "02",
    formation: "Wall",
    label: "Workspace & channel check",
    range: [0.08, 0.16],
    targetP: 0.135,
    summaryFor: (b, _c, ch) => `${b} workspace tenant isolation and ${ch} intake rules verified.`,
  },
  {
    index: "03",
    formation: "Convergence",
    label: "CRM & customer lookup",
    range: [0.16, 0.23],
    targetP: 0.195,
    summaryFor: (_b, c) => `Existing CRM contact card and conversation history resolved for ${c}.`,
  },
  {
    index: "04",
    formation: "Brush",
    label: "Industry knowledge retrieval",
    range: [0.23, 0.36],
    targetP: 0.28,
    summaryFor: (b) => `${b} service catalog, pricing boundaries, and tone instructions loaded.`,
  },
  {
    index: "05",
    formation: "Beam",
    label: "Language & intent analysis",
    range: [0.36, 0.49],
    targetP: 0.415,
    summaryFor: () => `Intent scored and reply drafted cleanly in the customer's active language.`,
  },
  {
    index: "06",
    formation: "Hourglass",
    label: "Real-time calendar check",
    range: [0.49, 0.62],
    targetP: 0.555,
    summaryFor: (_b, _c, _ch, slot) => `This example checks availability around ${slot} before offering a time.`,
  },
  {
    index: "07",
    formation: "Braided Tube",
    label: "Workflow & follow-up routing",
    range: [0.62, 0.74],
    targetP: 0.685,
    summaryFor: (_b, _c, _ch, _s, action) => `Automation rules prepare: ${action}.`,
  },
  {
    index: "08",
    formation: "Iris",
    label: "Command Centre materialization",
    range: [0.74, 0.87],
    targetP: 0.797,
    summaryFor: (b) => `Full response, schedule update, and CRM log surface in ${b}'s Command Centre.`,
  },
];

interface EnergyFibresBlueprintProps {
  continuumBandRef?: React.RefObject<HTMLDivElement | null>;
  continuumRange?: readonly [number, number];
  naturalFlow?: boolean;
  onWebGLUnavailable?: () => void;
}

export function EnergyFibresBlueprint({
  continuumBandRef,
  continuumRange,
  naturalFlow = false,
  onWebGLUnavailable,
}: EnergyFibresBlueprintProps = {}) {
  const {
    industryId,
    setIndustryId,
    channel,
    scenario,
    activeModule,
    setActiveModule,
    resetDemo,
  } = useDemoBusiness();

  const bandRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sectionARef = useRef<HTMLDivElement | null>(null);
  const sectionBRef = useRef<HTMLDivElement | null>(null);
  const sectionCRef = useRef<HTMLDivElement | null>(null);
  const dashWrapRef = useRef<HTMLDivElement | null>(null);
  const dashCardRef = useRef<HTMLDivElement | null>(null);
  const hudStageIdxRef = useRef<number>(0);
  const continuumRangeRef = useRef(continuumRange);
  continuumRangeRef.current = continuumRange;
  const [webglOk, setWebglOk] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [beatIndex, setBeatIndex] = useState(0);
  const [hudVisible, setHudVisible] = useState(false);
  const [gates, setGates] = useState({
    passThrough: true,
    inquiryInteractive: false,
    bActive: false,
    cActive: false,
    dashInteractive: false,
    dashMaterialized: false,
  });
  const workspaceTabs = useRef<HTMLDivElement>(null);

  const activeDashView = activeModule;
  const setActiveDashView = setActiveModule;

  const scrollToFibresProgress = useCallback(
    (localP: number) => {
      const measureEl = continuumBandRef?.current ?? bandRef.current;
      if (!measureEl) return;
      const rect = measureEl.getBoundingClientRect();
      const topDoc = window.scrollY + rect.top;
      const scrollable = Math.max(1, measureEl.offsetHeight - window.innerHeight);
      const range = continuumRangeRef.current;
      const clamped = Math.max(0, Math.min(1, localP));
      const globalP =
        continuumBandRef?.current && range
          ? range[0] + clamped * (range[1] - range[0])
          : clamped;
      window.scrollTo({
        top: Math.round(topDoc + scrollable * globalP),
        behavior: "smooth",
      });
    },
    [continuumBandRef],
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMq = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onMq);

    const band = bandRef.current;
    const canvas = canvasRef.current;
    if (!band || !canvas || mq.matches || naturalFlow ||
      (continuumBandRef && window.matchMedia(NATURAL_FLOW_QUERY).matches)) {
      return () => mq.removeEventListener("change", onMq);
    }

    const isContinuum = Boolean(continuumBandRef);
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        depth: false,
        stencil: false,
        alpha: isContinuum,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglOk(false);
      onWebGLUnavailable?.();
      return () => mq.removeEventListener("change", onMq);
    }

    const gl = renderer.getContext();
    if (!gl) {
      renderer.dispose();
      setWebglOk(false);
      onWebGLUnavailable?.();
      return () => mq.removeEventListener("change", onMq);
    }

    renderer.autoClear = false;
    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglOk(false);
      onWebGLUnavailable?.();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 45);
    const scene = new THREE.Scene();

    // 16-point Ambrel Catmull-Rom 3D looping trajectory centered cleanly across the viewport
    const tubeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.55, -1.05, -0.8),
      new THREE.Vector3(-1.85, 0.05, -0.15),
      new THREE.Vector3(-0.95, 1.05, 0.45),
      new THREE.Vector3(0.05, 1.25, 1.05),
      new THREE.Vector3(0.92, 0.85, 1.55),
      new THREE.Vector3(1.22, -0.05, 1.88),
      new THREE.Vector3(0.88, -0.78, 2.02),
      new THREE.Vector3(0.08, -0.88, 1.85),
      new THREE.Vector3(-0.72, -0.45, 1.38),
      new THREE.Vector3(-0.95, 0.25, 0.72),
      new THREE.Vector3(-0.38, 0.72, 0.05),
      new THREE.Vector3(0.42, 0.62, -0.42),
      new THREE.Vector3(1.12, 0.18, -0.75),
      new THREE.Vector3(1.68, -0.12, -1.05),
      new THREE.Vector3(2.15, -0.05, -1.35),
      new THREE.Vector3(2.65, 0.12, -1.65),
    ]);
    const pathSamples = tubeCurve.getSpacedPoints(127);
    const pathData = new Float32Array(128 * 4);
    pathSamples.forEach((v, i) => {
      pathData[i * 4] = v.x;
      pathData[i * 4 + 1] = v.y;
      pathData[i * 4 + 2] = v.z;
      pathData[i * 4 + 3] = 1;
    });
    const pathTex = new THREE.DataTexture(
      pathData,
      128,
      1,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    pathTex.minFilter = THREE.NearestFilter;
    pathTex.magFilter = THREE.NearestFilter;
    pathTex.needsUpdate = true;

    let rngSeed = 42197;
    const rnd = () => {
      rngSeed = (rngSeed * 16807) % 2147483647;
      return (rngSeed - 1) / 2147483646;
    };
    const seedA = Float32Array.from({ length: STRAND_COUNT * 4 }, rnd);
    const seedB = Float32Array.from({ length: STRAND_COUNT * 4 }, rnd);
    const makeRibbons = (segments: number, strands: number) => {
      const geometry = new THREE.InstancedBufferGeometry();
      const positions = new Float32Array((segments + 1) * 2 * 3);
      const length = new Float32Array((segments + 1) * 2);
      const sides = new Float32Array(length.length);
      const indices = new Uint16Array(segments * 6);
      for (let i = 0; i <= segments; i++) {
        const vertex = i * 2;
        length[vertex] = length[vertex + 1] = i / segments;
        sides[vertex] = -1;
        sides[vertex + 1] = 1;
        if (i < segments) indices.set([vertex, vertex + 1, vertex + 2, vertex + 1, vertex + 3, vertex + 2], i * 6);
      }
      const strandIndices = Float32Array.from({ length: strands }, (_, i) => Math.floor(i * STRAND_COUNT / strands));
      const sampleSeeds = (seeds: Float32Array) => {
        const sample = new Float32Array(strands * 4);
        strandIndices.forEach((index, i) => sample.set(seeds.subarray(index * 4, index * 4 + 4), i * 4));
        return new THREE.InstancedBufferAttribute(sample, 4);
      };
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute("aT", new THREE.BufferAttribute(length, 1));
      geometry.setAttribute("aSide", new THREE.BufferAttribute(sides, 1));
      geometry.setAttribute("aSeedA", sampleSeeds(seedA));
      geometry.setAttribute("aSeedB", sampleSeeds(seedB));
      geometry.setAttribute("aIdxNorm", new THREE.InstancedBufferAttribute(strandIndices.map(index => index / STRAND_COUNT), 1));
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      geometry.instanceCount = strands;
      return geometry;
    };
    // Sample across the whole ribbon field so the lower tier keeps the same
    // formation, spectral ordering and depth instead of cutting off its edge.
    const ribbonGeometry = {
      high: makeRibbons(SEGMENTS, STRAND_COUNT),
      med: makeRibbons(64, STRAND_COUNT),
      low: makeRibbons(44, Math.round(STRAND_COUNT * .76)),
    };

    const sharedUniforms = {
      uTime: { value: 0 },
      uPortrait: { value: 0 },
      uGrowth: { value: 1 },
      uFan: { value: 1 },
      uBrush: { value: 0 },
      uBeam: { value: 0 },
      uHourglass: { value: 0 },
      uTube: { value: 0 },
      uIris: { value: 0 },
      uWallX: { value: 0.38 },
      uBrushLift: { value: 0 },
      uTwist: { value: 0 },
      uIrisOpen: { value: 0 },
      uTubeScale: { value: 0.72 },
      uOpening: { value: 1 },
      uWidth: { value: 0.0082 },
      uFocus: { value: 6.0 },
      uIntensity: { value: 0.44 },
      uStageBand: { value: 0.08 },
      uTargetScale: { value: 1 },
      uWallVisibility: { value: 0 },
      uBokeh: { value: 0 },
      uNode: { value: 0 },
      uPixelRatio: { value: 1 },
      uPointer: { value: new THREE.Vector2(9, 9) },
      uPath: { value: pathTex },
    };

    const fibreMat = new THREE.ShaderMaterial({
      vertexShader: FIBRE_VERT_SHADER,
      fragmentShader: FIBRE_FRAG_SHADER,
      uniforms: sharedUniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const fibresMesh = new THREE.Mesh(ribbonGeometry.high, fibreMat);
    fibresMesh.frustumCulled = false;
    scene.add(fibresMesh);

    // 300 glowing particle wall beads + convergence focal node
    const beadGeom = new THREE.BufferGeometry();
    beadGeom.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BEAD_COUNT * 3), 3));
    beadGeom.setAttribute("aSeedA", new THREE.BufferAttribute(seedA.slice(0, BEAD_COUNT * 4), 4));
    beadGeom.setAttribute("aSeedB", new THREE.BufferAttribute(seedB.slice(0, BEAD_COUNT * 4), 4));
    beadGeom.setAttribute(
      "aIdxNorm",
      new THREE.BufferAttribute(
        Float32Array.from({ length: BEAD_COUNT }, (_, i) => i / BEAD_COUNT),
        1,
      ),
    );
    const beadMat = new THREE.ShaderMaterial({
      vertexShader: BEAD_VERT_SHADER,
      fragmentShader: BEAD_FRAG_SHADER,
      uniforms: sharedUniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beadPoints = new THREE.Points(beadGeom, beadMat);
    beadPoints.frustumCulled = false;
    scene.add(beadPoints);

    // 30 defocused warm gold bokeh circles
    const bokehGeom = new THREE.BufferGeometry();
    bokehGeom.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BOKEH_COUNT * 3), 3));
    bokehGeom.setAttribute(
      "aBokehSeed",
      new THREE.BufferAttribute(Float32Array.from({ length: BOKEH_COUNT * 4 }, rnd), 4),
    );
    const bokehUniforms = {
      uTime: sharedUniforms.uTime,
      uBokehAlpha: { value: 0.42 },
      uPixelRatio: sharedUniforms.uPixelRatio,
      uScrollParallax: { value: 0 },
      uTargetScale: sharedUniforms.uTargetScale,
    };
    const bokehMat = new THREE.ShaderMaterial({
      vertexShader: BOKEH_VERT_SHADER,
      fragmentShader: BOKEH_FRAG_SHADER,
      uniforms: bokehUniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bokehPoints = new THREE.Points(bokehGeom, bokehMat);
    bokehPoints.frustumCulled = false;
    scene.add(bokehPoints);

    // Multi-pass bloom & composite pipeline (1/4 & 1/8 separable 9-tap blur)
    const canHalfFloat =
      renderer.capabilities.isWebGL2 &&
      (renderer.extensions.has("EXT_color_buffer_float") ||
        renderer.extensions.has("EXT_color_buffer_half_float"));
    const targetOpts: THREE.RenderTargetOptions = {
      type: canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };

    sharedUniforms.uTargetScale.value = canHalfFloat ? 1 : .22;
    const sceneTarget = new THREE.WebGLRenderTarget(16, 16, targetOpts);
    const bloom4A = new THREE.WebGLRenderTarget(8, 8, targetOpts);
    const bloom4B = new THREE.WebGLRenderTarget(8, 8, targetOpts);
    const bloom8A = new THREE.WebGLRenderTarget(4, 4, targetOpts);
    const bloom8B = new THREE.WebGLRenderTarget(4, 4, targetOpts);

    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const postGeom = new THREE.PlaneGeometry(2, 2);

    const blurUniforms = {
      tDiffuse: { value: null as THREE.Texture | null },
      uDir: { value: new THREE.Vector2(0.01, 0) },
    };
    const blurMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT_SHADER,
      fragmentShader: BLUR_FRAG_SHADER,
      uniforms: blurUniforms,
      depthTest: false,
      depthWrite: false,
    });
    const blurScene = new THREE.Scene();
    blurScene.add(new THREE.Mesh(postGeom, blurMat));

    const compUniforms = {
      tScene: { value: sceneTarget.texture },
      tBloom4: { value: bloom4B.texture },
      tBloom8: { value: bloom8B.texture },
      uEntryBlend: { value: 1.0 },
      uUseBloom: { value: 1.0 },
      uIsContinuum: { value: isContinuum ? 1.0 : 0.0 },
      uTargetScale: sharedUniforms.uTargetScale,
    };
    const compMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT_SHADER,
      fragmentShader: COMPOSITE_FRAG_SHADER,
      uniforms: compUniforms,
      depthTest: false,
      depthWrite: false,
    });
    const compScene = new THREE.Scene();
    compScene.add(new THREE.Mesh(postGeom, compMat));

    let canvasVisState: "visible" | "hidden" = isContinuum ? "hidden" : "visible";
    if (isContinuum) {
      canvas.style.visibility = "hidden";
    }

    const runtimeQuality = createAdaptiveRuntimeQualityMonitor(navigator.hardwareConcurrency <= 4 ? "med" : "high", {
      downgradeFrames: 5,
      cooldownMs: 720,
    });
    canvas.dataset.renderTier = runtimeQuality.level;
    let viewportHeight = window.innerHeight;
    let viewportWidth = window.innerWidth;
    let trackTop = 0;
    let trackTravel = 1;
    let appliedBudget = "";
    const measureTrack = () => {
      const track = continuumBandRef?.current ?? band;
      const box = track.getBoundingClientRect();
      trackTop = box.top + window.scrollY;
      viewportHeight = window.innerHeight;
      trackTravel = Math.max(1, track.offsetHeight - viewportHeight);
    };
    const applyRenderBudget = () => {
      if (!renderer) return;
      const cssW = Math.max(16, viewportWidth);
      const cssH = Math.max(16, viewportHeight);
      const pixelBudget = runtimeQuality.level === "low" ? 490_000 : runtimeQuality.level === "med" ? 785_000 : 1_060_000;
      const dpr = Math.min(window.devicePixelRatio || 1, runtimeQuality.dprCap, Math.sqrt(pixelBudget / (cssW * cssH)));
      const budget = `${cssW}:${cssH}:${dpr}`;
      if (budget === appliedBudget) return;
      appliedBudget = budget;
      const pxW = Math.max(16, Math.floor(cssW * dpr));
      const pxH = Math.max(16, Math.floor(cssH * dpr));
      const aspect = cssW / cssH;

      renderer.setDrawingBufferSize(cssW, cssH, dpr);
      fibresMesh.geometry = ribbonGeometry[runtimeQuality.level];
      camera.fov = isPortraitSpatialMode(cssW, cssH) ? 33 : aspect > 2.05 ? 28 : aspect < 1.38 ? 33 : 30;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      sharedUniforms.uPixelRatio.value = dpr;

      sceneTarget.setSize(pxW, pxH);
      bloom4A.setSize(Math.max(4, pxW >> 2), Math.max(4, pxH >> 2));
      bloom4B.setSize(Math.max(4, pxW >> 2), Math.max(4, pxH >> 2));
      bloom8A.setSize(Math.max(2, pxW >> 3), Math.max(2, pxH >> 3));
      bloom8B.setSize(Math.max(2, pxW >> 3), Math.max(2, pxH >> 3));
    };
    measureTrack();
    viewportWidth = Math.round(band.getBoundingClientRect().width);
    applyRenderBudget();

    let px = 9;
    let py = 9;
    let cpx = 9;
    let cpy = 9;
    const onMove = (e: PointerEvent) => {
      px = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      py = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    let visible = true;
    const io = new IntersectionObserver(
      (entries) => {
        visible = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.01 },
    );
    io.observe(continuumBandRef?.current ?? band);

    const t0 = performance.now();
    let prevMs = t0;
    let smoothP = 0;
    let lastDomProgress = -1;
    let lastDomUpdate = 0;
    let lastSubmission = 0;
    let monitoredPreviousFrame = false;
    let lastHud = false;
    let lastGateKey = "";

    const syncDomAndGates = (p: number) => {
      const a = isContinuum
        ? Math.max(0, Math.min((p - 0.03) / 0.024, 1 - (p - 0.207) / 0.04))
        : Math.max(0, Math.min(1, 1 - (p - 0.18) / 0.08));
      const b = Math.max(0, Math.min((p - 0.247) / 0.03, 1 - (p - 0.43) / 0.06));
      const c = Math.max(0, Math.min((p - 0.49) / 0.055, 1 - (p - 0.62) / 0.055));
      const cp = Math.max(0, Math.min(1, (p - 0.77) / 0.145));
      const ce = cp * cp * (3 - 2 * cp);
      const dashOp = Math.min(1, cp * 1.55);
      const nextDashInt = dashOp >= 0.4;
      const nextInquiryInteractive = a >= 0.98;

      if (sectionARef.current) {
        sectionARef.current.style.opacity = a.toFixed(3);
        sectionARef.current.style.pointerEvents = nextInquiryInteractive ? "auto" : "none";
      }
      if (sectionBRef.current) {
        sectionBRef.current.style.opacity = b.toFixed(3);
        sectionBRef.current.style.pointerEvents = b > 0.2 ? "auto" : "none";
      }
      if (sectionCRef.current) {
        sectionCRef.current.style.opacity = c.toFixed(3);
        sectionCRef.current.style.pointerEvents = c > 0.2 ? "auto" : "none";
      }
      if (dashWrapRef.current) {
        dashWrapRef.current.style.opacity = dashOp.toFixed(3);
        dashWrapRef.current.style.pointerEvents = nextDashInt ? "auto" : "none";
      }
      if (dashCardRef.current) {
        dashCardRef.current.style.transform = `translate3d(0, ${((1 - ce) * 44).toFixed(1)}px, ${((1 - ce) * -96).toFixed(1)}px) rotateX(${((1 - ce) * 18).toFixed(2)}deg) scale(${(0.92 + ce * 0.08).toFixed(4)})`;
        dashCardRef.current.style.setProperty("--dash-sheen", `${Math.round(ce * 120)}%`);
      }

      const nextBeat = FIBRES_STAGE_BEATS.findIndex((beat) => p >= beat.range[0] && p < beat.range[1]);
      const resolvedBeat = nextBeat >= 0 ? nextBeat : FIBRES_STAGE_BEATS.length - 1;
      if (resolvedBeat !== hudStageIdxRef.current) {
        hudStageIdxRef.current = resolvedBeat;
        setBeatIndex(resolvedBeat);
      }

      const nextHud = p >= 0.04 && !nextDashInt;
      if (lastHud !== nextHud) {
        lastHud = nextHud;
        setHudVisible(nextHud);
      }

      const nextPass = isContinuum && p < 0.03;
      const nextBActive = b > 0.25;
      const nextCActive = c > 0.25;
      const nextMat = cp > 0.65;
      const gateKey = `${nextPass}:${nextInquiryInteractive}:${nextBActive}:${nextCActive}:${nextDashInt}:${nextMat}`;
      if (lastGateKey !== gateKey) {
        lastGateKey = gateKey;
        setGates({ passThrough: nextPass, inquiryInteractive: nextInquiryInteractive, bActive: nextBActive, cActive: nextCActive, dashInteractive: nextDashInt, dashMaterialized: nextMat });
      }
    };

    const readGlobalAndLocalP = () => {
      const rawGlobal = Math.min(1, Math.max(0, (window.scrollY - trackTop) / trackTravel));
      const range = continuumRangeRef.current;
      if (continuumBandRef?.current && range) {
        const [start, end] = range;
        return {
          rawGlobal,
          rawP: Math.min(1, Math.max(0, (rawGlobal - start) / Math.max(0.001, end - start))),
        };
      }
      return { rawGlobal, rawP: rawGlobal };
    };

    let position = readGlobalAndLocalP();
    const onScroll = () => { position = readGlobalAndLocalP(); };
    window.addEventListener("scroll", onScroll, { passive: true });
    const readResize = () => {
      measureTrack();
      viewportWidth = Math.round(band.getBoundingClientRect().width);
      applyRenderBudget();
      onScroll();
    };
    window.addEventListener("resize", readResize, { passive: true });
    const bandObserver = new ResizeObserver(readResize);
    bandObserver.observe(continuumBandRef?.current ?? band);

    let raf = 0;
    const renderBlur = (
      src: THREE.WebGLRenderTarget,
      mid: THREE.WebGLRenderTarget,
      dst: THREE.WebGLRenderTarget,
      spread: number,
    ) => {
      if (!renderer) return;
      blurUniforms.tDiffuse.value = src.texture;
      blurUniforms.uDir.value.set(spread / mid.width, 0);
      renderer.setRenderTarget(mid);
      renderer.render(blurScene, postCam);

      blurUniforms.tDiffuse.value = mid.texture;
      blurUniforms.uDir.value.set(0, spread / dst.height);
      renderer.setRenderTarget(dst);
      renderer.render(blurScene, postCam);
    };

    // Submit one preparation step at a time during idle periods before the
    // handoff. Rapid navigation can still render immediately on the live path.
    let preparation = 0;
    let preparationId = 0;
    let preparationClosed = false;
    const parallelCompile = gl.getExtension("KHR_parallel_shader_compile");
    const preparePrograms = (stage: THREE.Scene, view: THREE.Camera) => () => {
      if (parallelCompile) void renderer.compileAsync(stage, view).catch(() => {});
    };
    const preparationSteps = [
      preparePrograms(scene, camera),
      preparePrograms(compScene, postCam),
      preparePrograms(blurScene, postCam),
      () => renderer.initTexture(pathTex),
      ...[sceneTarget, bloom4A, bloom4B, bloom8A, bloom8B].map(target => () => renderer.initRenderTarget(target)),
    ];
    const schedulePreparation = () => {
      if (!window.requestIdleCallback || preparationClosed || preparationId || preparation >= preparationSteps.length) return;
      preparationId = window.requestIdleCallback(deadline => {
        preparationId = 0;
        if (!visible || document.hidden || gl.isContextLost() || canvasVisState === "visible" && isContinuum) return;
        if (deadline.timeRemaining() >= 4) preparationSteps[preparation++]();
      });
    };
    const warmup = window.requestIdleCallback?.(() => {
      const preImg = new Image();
      preImg.src = WORKSPACE_CAPTURES.overview.image;
      preImg.decode?.().catch(() => {});
    });

    const frame = (now: number) => {
      const rawDtMs = now - prevMs;
      const dt = Math.min(0.1, Math.max(0.008, rawDtMs * 0.001));
      prevMs = now;

      const { rawGlobal, rawP } = position;
      const range = continuumRangeRef.current;
      const shouldRenderContinuum =
        !isContinuum || !range || rawGlobal >= range[0] - 0.015;
      const shouldPrepare = !isContinuum || !range || rawGlobal >= Math.min(0.16, range[0] * 0.35);
      if ((!shouldRenderContinuum || !isContinuum) && shouldPrepare) schedulePreparation();
      const nextVis = visible && shouldRenderContinuum ? "visible" : "hidden";
      if (nextVis !== canvasVisState) {
        canvasVisState = nextVis;
        canvas.style.visibility = nextVis;
      }

      const shouldDraw = visible && !document.hidden && shouldRenderContinuum;
      const monitor = visible && !document.hidden && (shouldRenderContinuum || (range && rawGlobal >= range[0] - .10));
      if (monitor && monitoredPreviousFrame && runtimeQuality.recordFrameMs(rawDtMs, now)) {
        canvas.dataset.renderTier = runtimeQuality.level;
        applyRenderBudget();
      }
      monitoredPreviousFrame = Boolean(monitor);
      if (shouldDraw && renderer) {
        const k = 1 - Math.exp(-14 * Math.min(.33, rawDtMs * .001));
        const diff = rawP - smoothP;
        smoothP = Math.abs(diff) <= .0003 ? rawP : smoothP + diff * k;
        if ((now - lastDomUpdate > 30 && Math.abs(smoothP - lastDomProgress) >= .00035) ||
          (smoothP === rawP && lastDomProgress !== smoothP)) {
          lastDomProgress = smoothP;
          lastDomUpdate = now;
          syncDomAndGates(smoothP);
        }
        // The settled workspace only needs an ambient iris update. Follow the
        // available frame opportunities through moving formations at every tier.
        const settledWorkspace = smoothP > .94 && Math.abs(diff) < .002;
        if (settledWorkspace && now - lastSubmission < 30) {
          raf = window.requestAnimationFrame(frame);
          return;
        }
        lastSubmission = now;

        const isPortrait = isPortraitSpatialMode(viewportWidth, viewportHeight);
        const st = evaluateEnergyFibres(smoothP, isPortrait);
        const tSec = (now - t0) * 0.001;

        cpx += (px - cpx) * (1 - Math.exp(-8 * dt));
        cpy += (py - cpy) * (1 - Math.exp(-8 * dt));

        // Synchronize Three.js camera trajectory + banking with narrow/tablet viewport adaptation
        const aspectRatio = viewportWidth / Math.max(300, viewportHeight);
        const zoomAdapt = isPortrait ? Math.max(1, 0.54 / Math.max(0.4, aspectRatio)) : aspectRatio < 1.4 ? 1.12 : 1.0;
        camera.position.set(st.camera[0], st.camera[1], st.camera[2] * zoomAdapt);
        camera.lookAt(
          cpx * (isPortrait ? 0.06 : 0.14),
          cpy * (isPortrait ? 0.04 : 0.10),
          0,
        );
        camera.rotateZ(st.bank);

        sharedUniforms.uTime.value = tSec;
        sharedUniforms.uPortrait.value = isPortrait ? 1 : 0;
        sharedUniforms.uGrowth.value = Math.min(1, 0.56 + smoothP * 2.2);
        sharedUniforms.uFan.value = st.fan;
        sharedUniforms.uBrush.value = st.brush;
        sharedUniforms.uBeam.value = st.beam;
        sharedUniforms.uHourglass.value = st.hourglass;
        sharedUniforms.uTube.value = st.tube;
        sharedUniforms.uIris.value = st.iris;
        sharedUniforms.uWallX.value = st.wallX;
        sharedUniforms.uBrushLift.value = st.brushLift;
        sharedUniforms.uTwist.value = st.twist;
        sharedUniforms.uIrisOpen.value = st.irisOpen;
        sharedUniforms.uOpening.value = st.opening;
        sharedUniforms.uTubeScale.value = 0.72 + Math.max(0, Math.min(1, (smoothP - 0.58) / 0.18)) * 0.92;
        sharedUniforms.uWidth.value =
          (isPortrait ? 0.0084 : 0.0068) +
          st.hourglass * 0.0020 +
          st.tube * 0.0018;
        sharedUniforms.uFocus.value =
          st.camera[2] + (1 - st.brush) * 0.4 + st.hourglass * 1.1;
        sharedUniforms.uIntensity.value =
          0.32 + st.hourglass * 0.04 + st.tube * 0.04 + st.iris * 0.06;
        sharedUniforms.uStageBand.value = smoothP < .16 ? .14 : smoothP < .36 ? .54 : smoothP < .55 ? .16 : smoothP < .74 ? .56 : .14;
        sharedUniforms.uWallVisibility.value = Math.min(1, st.wall * 1.15);
        sharedUniforms.uBokeh.value = Math.max(0, 1 - smoothP * 2.5);
        sharedUniforms.uNode.value = st.node;
        sharedUniforms.uPointer.value.set(cpx, cpy);

        bokehUniforms.uBokehAlpha.value = Math.max(0.06, 0.36 * (1 - smoothP * 2.1));
        bokehUniforms.uScrollParallax.value = smoothP;
        beadPoints.visible = Math.max(st.wall, sharedUniforms.uBokeh.value, st.node) > .01;
        compUniforms.uUseBloom.value = Number(runtimeQuality.allowPostBlur);
        compUniforms.uEntryBlend.value = isContinuum
          ? Math.min(1, smoothP / 0.14)
          : Math.min(1, 0.72 + smoothP * 3.5);

        renderer.setRenderTarget(sceneTarget);
        renderer.setClearColor(STAGE_LINEAR, 0);
        renderer.clear(true, false, false);
        renderer.render(scene, camera);

        if (runtimeQuality.allowPostBlur) {
          renderBlur(sceneTarget, bloom4A, bloom4B, 1.25 * runtimeQuality.bloomScale);
          renderBlur(bloom4B, bloom8A, bloom8B, 1.60 * runtimeQuality.bloomScale);
        }

        renderer.setRenderTarget(null);
        renderer.render(compScene, postCam);

      }

      if (!shouldRenderContinuum && smoothP !== 0) {
        smoothP = 0;
        syncDomAndGates(0);
      }
      raf = window.requestAnimationFrame(frame);
    };

    raf = window.requestAnimationFrame(frame);

    return () => {
      io.disconnect();
      bandObserver.disconnect();
      preparationClosed = true;
      if (preparationId) window.cancelIdleCallback(preparationId);
      if (warmup !== undefined) window.cancelIdleCallback(warmup);
      window.removeEventListener("resize", readResize);
      mq.removeEventListener("change", onMq);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      window.cancelAnimationFrame(raf);

      [sceneTarget, bloom4A, bloom4B, bloom8A, bloom8B].forEach((rt) => rt.dispose());
      pathTex.dispose();
      Object.values(ribbonGeometry).forEach(geometry => geometry.dispose());
      fibreMat.dispose();
      beadGeom.dispose();
      beadMat.dispose();
      bokehGeom.dispose();
      bokehMat.dispose();
      postGeom.dispose();
      blurMat.dispose();
      compMat.dispose();
      renderer?.dispose();
    };
  }, [continuumBandRef, reducedMotion, naturalFlow, onWebGLUnavailable]);

  const showFallback = naturalFlow || reducedMotion || !webglOk;
  const isContinuum = Boolean(continuumBandRef);

  const currentStageBeat =
    FIBRES_STAGE_BEATS[beatIndex] ?? FIBRES_STAGE_BEATS[FIBRES_STAGE_BEATS.length - 1];
  const currentPanel = WORKSPACE_CAPTURES[activeDashView];

  const channelMeta = formatChannelMeta(channel);
  const availableSlot = scenario.calendarSlots.find((slot) => slot.status === "Open");
  const slotLabel = availableSlot?.label ?? "No open sample slot";
  const handleTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    const count = WORKSPACE_MODULES.length;
    const positions: Record<string, number> = {
      ArrowDown: (index + 1) % count, ArrowRight: (index + 1) % count,
      ArrowUp: (index + count - 1) % count, ArrowLeft: (index + count - 1) % count,
      Home: 0, End: count - 1,
    };
    const next = positions[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActiveDashView(WORKSPACE_MODULES[next]);
    workspaceTabs.current?.querySelectorAll("button")[next]?.focus();
  };

  return (
    <section
      ref={bandRef}
      id="scene-flow"
      className="bp-ambrel-band"
      data-continuum={isContinuum ? "true" : "false"}
      data-fallback={showFallback ? "true" : "false"}
      style={
        showFallback
          ? { height: "auto", minHeight: "100vh" }
          : gates.passThrough
            ? { pointerEvents: "none" }
            : undefined
      }
      aria-label="Continuous spatial orchestration flow"
    >
      <div
        className="bp-ambrel-sticky"
        data-continuum={isContinuum ? "true" : "false"}
        style={
          showFallback
            ? {
                position: "relative",
                height: "auto",
                padding: "96px 0 80px",
                background:
                  "radial-gradient(ellipse at 68% 36%, rgba(0, 245, 160, 0.14), rgba(103, 232, 249, 0.08) 38%, rgba(192, 132, 252, 0.06) 62%), #06070B",
              }
            : undefined
        }
      >
        {!showFallback && (
          <canvas ref={canvasRef} className="bp-ambrel-canvas" aria-hidden="true" />
        )}

        <div className="bp-ambrel-layer" style={showFallback ? { position: "relative" } : undefined}>
          {/* Section A: Initial Optical Grid + Connected Live Scenario Inquiry */}
          <div
            ref={sectionARef}
            inert={!showFallback && !gates.inquiryInteractive}
            className="bp-ambrel-copy bp-ambrel-copy-a"
            style={
              showFallback
                ? { position: "relative", left: "auto", top: "auto", margin: "0 auto 48px" }
                : { opacity: isContinuum ? 0 : 1, pointerEvents: isContinuum ? "none" : "auto" }
            }
          >
            <p className="bp-ambrel-eyebrow">
              <span className="bp-ambrel-ring-icon" aria-hidden="true" />
              Customer signals converge
            </p>
            <h2 className="bp-ambrel-h2">
              Turn a customer inquiry into coordinated work.
            </h2>
            <p className="bp-ambrel-p">
              {scenario.sampleCustomerName} on {channelMeta.label}: &ldquo;{scenario.inquiryMessage}&rdquo;
            </p>
            <div className="bp-ambrel-scenario-pills" role="group" aria-label="Switch sample industry inquiry">
              {FEATURED_CONFIG_INDUSTRIES.map((item) => {
                const isSelected = industryId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-selected={isSelected ? "true" : "false"}
                    aria-pressed={isSelected}
                    onClick={() => setIndustryId(item.id)}
                    className="bp-ambrel-scenario-pill"
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="bp-ambrel-btns">
              <Link prefetch={false} href="/product" className="bp-ambrel-btn-light">
                <span className="bp-ambrel-btn-plus" aria-hidden="true">+</span>
                <span>Explore StarX Flow</span>
              </Link>
              <Link prefetch={false} href="/demo" className="bp-ambrel-btn-dark">
                Book a demo
              </Link>
            </div>
          </div>

          {/* Section B: Brush & Wall W2 Coordination */}
          {!showFallback && (
            <div
              ref={sectionBRef}
              className="bp-ambrel-copy bp-ambrel-copy-b"
              style={{ opacity: 0, pointerEvents: "none" }}
              aria-hidden={!gates.bActive}
            >
              <p className="bp-ambrel-eyebrow">
                <span className="bp-ambrel-ring-icon" aria-hidden="true" />
                <ScrambleText
                  text="Grounded industry intelligence"
                  active={gates.bActive}
                  immediate={reducedMotion}
                />
              </p>
              <h2 className="bp-ambrel-h2">
                <ScrambleText
                  text="Shaped by 19 categories and 153 business types."
                  active={gates.bActive}
                  immediate={reducedMotion}
                  delayMs={80}
                />
              </h2>
              <p className="bp-ambrel-p">
                The assistant can refer to approved {scenario.shortLabel} knowledge and hand the thread over to staff when needed.
              </p>
            </div>
          )}

          {/* Section C: Hourglass Aperture */}
          {!showFallback && (
            <div
              ref={sectionCRef}
              className="bp-ambrel-copy bp-ambrel-copy-c"
              style={{ opacity: 0, pointerEvents: "none" }}
              aria-hidden={!gates.cActive}
            >
              <p className="bp-ambrel-eyebrow">
                <span className="bp-ambrel-ring-icon" aria-hidden="true" />
                <ScrambleText
                  text="Coordinated workspace action"
                  active={gates.cActive}
                  immediate={reducedMotion}
                />
              </p>
              <h2 className="bp-ambrel-h2">
                <ScrambleText
                  text="From first message to booking options and a CRM record."
                  active={gates.cActive}
                  immediate={reducedMotion}
                  delayMs={80}
                />
              </h2>
            </div>
          )}

          {/* Non-blocking Floating 8-Formation Stage HUD + Inspect Step Drawer */}
          {!showFallback && hudVisible && (
            <div className="bp-fibres-hud" data-inspecting={inspectOpen}>
              {inspectOpen && (
                <div className="bp-fibres-drawer" id="bp-fibre-inspector" role="region" aria-label="Energy Fibres stage inspector">
                  <div className="bp-fibres-drawer-steps">
                    {FIBRES_STAGE_BEATS.map((beat) => {
                      const active = beat.index === currentStageBeat.index;
                      return (
                        <button
                          key={beat.index}
                          type="button"
                          data-active={active ? "true" : "false"}
                          onClick={() => scrollToFibresProgress(beat.targetP)}
                          className="bp-fibres-step-pill"
                        >
                          {beat.index} · {beat.formation}
                        </button>
                      );
                    })}
                  </div>
                  <p className="bp-fibres-drawer-body">
                    {currentStageBeat.summaryFor(
                      scenario.sampleBusinessName,
                      scenario.sampleCustomerName,
                      channelMeta.label,
                      slotLabel,
                      scenario.automationRule.action,
                    )}
                  </p>
                </div>
              )}
              <div className="bp-fibres-hud-bar">
                <div className="bp-fibres-hud-stage">
                  <p>{currentStageBeat.index}/08 · {currentStageBeat.formation}</p>
                  <strong>{currentStageBeat.label}</strong>
                  <progress max={8} value={Number(currentStageBeat.index)} aria-label="Inquiry workflow progress" />
                </div>
                <button
                  type="button"
                  aria-controls={inspectOpen ? "bp-fibre-inspector" : undefined}
                  onClick={() => setInspectOpen((v) => !v)}
                  className="bp-fibres-inspect-btn"
                  aria-expanded={inspectOpen}
                >
                  {inspectOpen ? "Hide step" : "Inspect step"}
                </button>
              </div>
            </div>
          )}
        </div>

        {showFallback && (
          <details className="bp-static-flow">
            <summary>Explore the sample inquiry workflow</summary>
            <ol>{scenario.workflowSteps.map(step => (
              <li key={step.id}><strong>{step.stage}</strong> · {step.actionSummary} {step.guardNote}</li>
            ))}</ol>
          </details>
        )}

        {/* Scene 05 Command Centre Materialization (settles upright across 0.86..1.00) */}
        <div
          id="scene-workspace"
          ref={dashWrapRef}
          inert={!showFallback && !gates.dashInteractive}
          className="bp-ambrel-dash-wrap"
          data-materialized={gates.dashMaterialized ? "true" : "false"}
          style={
            showFallback
              ? { position: "relative", paddingTop: "12px" }
              : {
                  opacity: 0,
                  pointerEvents: "none",
                }
          }
          aria-hidden={!showFallback && !gates.dashInteractive}
        >
          <div
            ref={dashCardRef}
            className="bp-ambrel-dash"
            style={
              showFallback
                ? undefined
                : ({
                    transform: "translate3d(0, 44px, -96px) rotateX(18deg) scale(0.92)",
                    "--dash-sheen": "0%",
                  } as React.CSSProperties)
            }
          >
            <div ref={workspaceTabs} className="bp-ambrel-dash-side" role="tablist" aria-label="Command Centre modules">
              {WORKSPACE_MODULES.map((viewKey, idx) => {
                const isSelected = activeDashView === viewKey;
                return (
                  <button
                    key={viewKey}
                    type="button"
                    role="tab"
                    id={`bp-workspace-tab-${viewKey}`}
                    aria-controls="bp-workspace-panel"
                    tabIndex={isSelected ? 0 : -1}
                    aria-selected={isSelected}
                    className={`bp-ambrel-dash-nav-item ${isSelected ? "bp-ambrel-dash-nav-active" : ""}`}
                    onClick={() => setActiveDashView(viewKey)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  >
                    {WORKSPACE_CAPTURES[viewKey].label}
                  </button>
                );
              })}
            </div>

            <div className="bp-ambrel-dash-main" role="tabpanel" id="bp-workspace-panel" aria-labelledby={`bp-workspace-tab-${activeDashView}`}>
              <div className="bp-ambrel-dash-topbar">
                <div className="bp-ambrel-dash-brand">
                  <span>THE STARX FLOW WORKSPACE</span>
                  <h2>One place to run your operations.</h2>
                  <span>{scenario.sampleBusinessName}</span>
                </div>
                <div className="bp-ambrel-dash-actions">
                  <span className="bp-ambrel-sample-pill">
                    Interactive product preview · Sample data
                  </span>
                  <button
                    type="button"
                    onClick={resetDemo}
                    className="bp-ambrel-reset-btn"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <p className="bp-command-summary">Manage conversations, customers, appointments, AI workers and daily work from one connected workspace.</p>
              <div className="bp-ambrel-dash-lower bp-ambrel-authentic">
                <ProductCapture capture={currentPanel} />
                <div className="bp-ambrel-sample-panel">
                  <p className="bp-sample-eyebrow">Sample interaction</p>
                  <h3>{currentPanel.label}</h3>
                  <p className="bp-command-context">{scenario.sampleBusinessName} · {channelMeta.label}</p>
                  <WorkspaceSampleInteraction key={`${scenario.id}-${activeDashView}`} module={activeDashView} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
