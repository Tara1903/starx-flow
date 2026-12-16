export type CompositionProfile =
  | "ultrawide"
  | "large-desktop"
  | "standard-desktop"
  | "compact-laptop"
  | "tablet-landscape"
  | "tablet-portrait"
  | "mobile-landscape"
  | "mobile-portrait";

export type RuntimeQualityLevel = "high" | "med" | "low";

export interface AdaptiveViewportSnapshot {
  width: number;
  height: number;
  aspect: number;
  orientation: "portrait" | "landscape";
  profile: CompositionProfile;
  portraitSpatial: boolean;
  shortViewport: boolean;
  coarsePointer: boolean;
  reducedMotion: boolean;
  dpr: number;
  navBottom: number;
  dockHeight: number;
  dockClearance: number;
  lowerClearance: number;
  usableHeight: number;
}

export interface AdaptiveCameraPose {
  fov: number;
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
}

export interface AdaptiveRuntimeQualityState {
  level: RuntimeQualityLevel;
  dprCap: number;
  bloomScale: number;
  particleDensity: number;
  allowPostBlur: boolean;
  recordFrameMs: (dtMs: number, nowMs: number) => boolean;
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t, 0, 1);

export function resolveCompositionProfile(width: number, height: number): CompositionProfile {
  const safeW = Math.max(240, width);
  const safeH = Math.max(240, height);
  const landscape = safeW >= safeH;

  if (!landscape) {
    return safeW >= 720 ? "tablet-portrait" : "mobile-portrait";
  }

  if (safeH <= 520 && safeW < 960) {
    return "mobile-landscape";
  }
  if (safeW >= 2048 && safeH >= 820) {
    return "ultrawide";
  }
  if (safeW >= 1520 && safeH >= 860) {
    return "large-desktop";
  }
  if (safeW < 1180 && safeH >= 640 && safeW >= 880) {
    return "tablet-landscape";
  }
  if (safeH < 765 || safeW < 1260) {
    return "compact-laptop";
  }
  return "standard-desktop";
}

export function isPortraitSpatialMode(width: number, height: number): boolean {
  return width < 768 || (width <= 960 && height > width);
}

export const NATURAL_FLOW_QUERY = "(max-height: 550px) and (orientation: landscape), (max-height: 500px)";

export interface HeroStageGeometry {
  gutter: number;
  stageMax: number;
  stageWidth: number;
  stageLeft: number;
  stageRight: number;
  contentWidth: number;
  brainLeft: number;
  brainRight: number;
  safeTop: number;
  safeBottom: number;
  usableMidY: number;
}

export function resolveHeroStageGeometry(
  vw: number,
  vh: number,
  navBottom = 68,
  lowerClear = clamp(Math.round(vh * 0.028), 20, 32),
): HeroStageGeometry {
  const safeW = Math.max(280, vw);
  const safeH = Math.max(320, vh);
  const baseGutter = clamp(safeW * 0.048, 24, 72);
  const stageMax = 1480;
  const stageWidth = Math.min(stageMax, safeW - baseGutter * 2);
  const stageLeft = (safeW - stageWidth) / 2;
  const stageRight = stageLeft + stageWidth;
  const gutter = stageLeft;
  const contentShare = safeW <= 1100 ? 0.445 : 0.435;
  const contentWidth = stageWidth * contentShare;
  const brainLeft = stageLeft + stageWidth * 0.475;
  const brainRight = stageRight - Math.min(18, stageWidth * 0.012);
  const activeNavB = navBottom > 0 ? navBottom : 0;
  const safeTop = activeNavB + clamp(Math.round(safeH * 0.022), 16, 26);
  const safeBottom = safeH - Math.max(lowerClear, 22);
  const usableMidY = (safeTop + safeBottom) / 2;
  return {
    gutter,
    stageMax,
    stageWidth,
    stageLeft,
    stageRight,
    contentWidth,
    brainLeft,
    brainRight,
    safeTop,
    safeBottom,
    usableMidY,
  };
}

/**
 * Solves exact right-side hero or centered portrait camera pose from live
 * viewport width, height, and mesh scale without stretching 3D geometry.
 */
export function resolveAdaptiveHeroPose(
  vw: number,
  vh: number,
  meshScaleFactor = 1,
  navBottom = 68,
): AdaptiveCameraPose {
  const safeW = Math.max(280, vw);
  const safeH = Math.max(320, vh);
  const aspect = clamp(safeW / safeH, 0.38, 2.8);
  const portrait = isPortraitSpatialMode(safeW, safeH);

  if (portrait) {
    const fov = aspect > 0.64 ? 40 : 42;
    const tanY = Math.tan((fov * Math.PI) / 360);
    const brainWorldWidth = 4.54 * meshScaleFactor;
    const requiredZ = brainWorldWidth / (2 * tanY * aspect * 0.88);
    const camZ = clamp(Math.max(10.8 * meshScaleFactor, requiredZ), 10.6, 15.8);
    const verticalOffset = clamp(-2.05 * meshScaleFactor * (fov === 40 ? 0.92 : 1), -2.4, -1.65);
    return {
      fov,
      camX: 0.04 * meshScaleFactor,
      camY: verticalOffset,
      camZ,
      lookX: 0,
      lookY: verticalOffset + 0.04,
    };
  }

  const stage = resolveHeroStageGeometry(safeW, safeH, navBottom);
  const fov = aspect < 1.38 ? 36 : 35;
  const tanHalfY = Math.tan((fov * Math.PI) / 360);
  const tanHalfX = tanHalfY * aspect;

  // Optical vertical center accounts for top cerebral mass vs lower tapered brainstem
  const optWorldY = 0.175 * meshScaleFactor;
  const optWorldX = 0.01 * meshScaleFactor;
  const halfWWorld = 2.275 * meshScaleFactor * 1.18;
  const topExtWorld = (2.093 - 0.175) * meshScaleFactor * 1.16;
  const botExtWorld = (0.175 + 1.884) * meshScaleFactor * 1.11;

  const brainCenterPx = (stage.brainLeft + stage.brainRight) / 2;
  const brainWidthPx = Math.max(220, stage.brainRight - stage.brainLeft);
  const ndcX = 2 * (brainCenterPx / safeW) - 1;
  const ndcY = 1 - 2 * (stage.usableMidY / safeH);

  const halfNdcX = brainWidthPx / safeW;
  const availTopNdc = Math.max(0.36, (stage.usableMidY - stage.safeTop) / (safeH * 0.5));
  const availBotNdc = Math.max(0.36, (stage.safeBottom - stage.usableMidY) / (safeH * 0.5));

  const reqZx = halfWWorld / (halfNdcX * tanHalfX);
  const reqZy = Math.max(
    topExtWorld / (availTopNdc * tanHalfY),
    botExtWorld / (availBotNdc * tanHalfY),
  );
  const camZ = clamp(Math.max(reqZx, reqZy, 8.2 * meshScaleFactor), 8.2, 13.8);
  const camX = optWorldX - ndcX * camZ * tanHalfX;
  const camY = optWorldY - ndcY * camZ * tanHalfY;

  return {
    fov,
    camX,
    camY,
    camZ,
    lookX: camX,
    lookY: camY,
  };
}

/**
 * Calibrates Explorer and Scatter camera frames across ultrawide, laptop, and portrait layouts.
 */
export function resolveAdaptiveExplorerCamZ(
  vw: number,
  vh: number,
  baseCamZ: number,
  portrait: boolean,
): number {
  const aspect = clamp(vw / Math.max(300, vh), 0.38, 2.8);
  if (portrait) {
    const tTall = clamp((0.55 - aspect) / 0.16, 0, 1);
    return baseCamZ + tTall * 1.65;
  }
  const tNarrow = clamp((1.48 - aspect) / 0.22, 0, 1);
  const tShort = clamp((760 - vh) / 150, 0, 1);
  return baseCamZ + tNarrow * 1.1 + tShort * 0.55;
}

/**
 * Hysteresis-stabilized quality controller decoupling runtime frame cadence from screen resolution.
 */
export function createAdaptiveRuntimeQualityMonitor(
  initialLevel: RuntimeQualityLevel,
  options: { downgradeFrames?: number; cooldownMs?: number } = {},
): AdaptiveRuntimeQualityState {
  const { downgradeFrames = 12, cooldownMs = 3600 } = options;
  let level: RuntimeQualityLevel = initialLevel;
  let lastSwitchMs = 0;
  let slowStreak = 0;
  let fastStreak = 0;
  let emaMs = 16.6;

  const state: AdaptiveRuntimeQualityState = {
    level,
    dprCap: level === "high" ? 1.55 : level === "med" ? 1.3 : 1.0,
    bloomScale: level === "high" ? 1.0 : level === "med" ? 0.88 : 0.72,
    particleDensity: level === "high" ? 1.0 : level === "med" ? 0.92 : 0.76,
    allowPostBlur: level !== "low",
    recordFrameMs(dtMs: number, nowMs: number): boolean {
      if (dtMs <= 0) return false;
      // The renderer only submits visible frames. Bound the impact of a single late frame.
      emaMs = emaMs * 0.85 + Math.min(90, dtMs) * 0.15;
      if (nowMs - lastSwitchMs < cooldownMs) return false;

      if (emaMs > 29.5) {
        slowStreak += 1;
        fastStreak = 0;
        if (slowStreak >= downgradeFrames && level !== "low") {
          level = level === "high" ? "med" : "low";
          lastSwitchMs = nowMs;
          slowStreak = 0;
          syncValues();
          return true;
        }
      } else if (emaMs < 18.5) {
        fastStreak += 1;
        slowStreak = 0;
        if (fastStreak >= 180 && level !== initialLevel) {
          level = level === "low" ? "med" : initialLevel;
          lastSwitchMs = nowMs;
          fastStreak = 0;
          syncValues();
          return true;
        }
      } else {
        slowStreak = Math.max(0, slowStreak - 1);
        fastStreak = Math.max(0, fastStreak - 1);
      }
      return false;
    },
  };

  function syncValues() {
    state.level = level;
    state.dprCap = level === "high" ? 1.55 : level === "med" ? 1.3 : 1.0;
    state.bloomScale = level === "high" ? 1.0 : level === "med" ? 0.88 : 0.72;
    state.particleDensity = level === "high" ? 1.0 : level === "med" ? 0.92 : 0.76;
    state.allowPostBlur = level !== "low";
  }

  return state;
}

export function measureAdaptiveViewport(): AdaptiveViewportSnapshot {
  if (typeof window === "undefined") {
    return {
      width: 1440,
      height: 900,
      aspect: 1.6,
      orientation: "landscape",
      profile: "standard-desktop",
      portraitSpatial: false,
      shortViewport: false,
      coarsePointer: false,
      reducedMotion: false,
      dpr: 1,
      navBottom: 68,
      dockHeight: 0,
      dockClearance: 0,
      lowerClearance: 24,
      usableHeight: 798,
    };
  }

  const visual = window.visualViewport;
  // Pinch zoom pans an enlarged layout. Responsive reflow follows the CSS layout viewport.
  const width = Math.round(window.innerWidth);
  const height = Math.round(visual && visual.scale === 1 ? visual.height : window.innerHeight);
  const navBar = document.querySelector<HTMLElement>(".sx-nav-bar");
  const dock = document.querySelector<HTMLElement>(".sx-nav-mobile");
  const dockHeight = dock?.offsetHeight ?? 0;
  const navBottom = !dockHeight && navBar?.offsetHeight ? Math.ceil(navBar.getBoundingClientRect().bottom) : 0;
  const dockClearance = dockHeight && dock ? Math.max(0, Math.ceil(height - dock.getBoundingClientRect().top)) + 8 : 0;
  const lowerClearance = Math.max(dockClearance, clamp(Math.round(height * 0.028), 20, 32));
  const usableHeight = Math.max(0, height - navBottom - 10 - lowerClearance);

  return {
    width,
    height,
    aspect: Number((width / Math.max(1, height)).toFixed(3)),
    orientation: height > width ? "portrait" : "landscape",
    profile: resolveCompositionProfile(width, height),
    portraitSpatial: isPortraitSpatialMode(width, height),
    shortViewport: width >= height && height <= 760,
    coarsePointer: window.matchMedia?.("(pointer: coarse)")?.matches ?? false,
    reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    navBottom,
    dockHeight,
    dockClearance,
    lowerClearance,
    usableHeight,
  };
}

/**
 * Synchronizes adaptive viewport CSS tokens and profile attributes onto documentElement
 * without triggering React component re-renders on resize or zoom.
 */
export function attachAdaptiveRootSync(): () => void {
  if (typeof window === "undefined") return () => {};
  const root = document.documentElement;
  let lastKey = "";
  let raf = 0;

  const apply = () => {
    raf = 0;
    const snap = measureAdaptiveViewport();
    const key = `${snap.width}x${snap.height}:${snap.navBottom}:${snap.dockClearance}:${snap.dockHeight}:${snap.profile}:${snap.coarsePointer}:${snap.reducedMotion}`;
    if (key === lastKey) return;
    lastKey = key;

    root.dataset.bpProfile = snap.profile;
    root.dataset.bpOrientation = snap.orientation;
    root.dataset.bpShort = snap.shortViewport ? "true" : "false";
    root.dataset.bpUltrawide = snap.profile === "ultrawide" ? "true" : "false";
    root.dataset.bpPointer = snap.coarsePointer ? "coarse" : "fine";

    const stage = resolveHeroStageGeometry(snap.width, snap.height, snap.navBottom, snap.lowerClearance);

    root.style.setProperty("--bp-vw", `${snap.width}px`);
    root.style.setProperty("--bp-vh", `${snap.height}px`);
    root.style.setProperty("--bp-nav-bottom", `${snap.navBottom}px`);
    root.style.setProperty("--bp-nav-clear", `${snap.navBottom + 10}px`);
    root.style.setProperty("--bp-dock-height", `${snap.dockHeight}px`);
    root.style.setProperty("--bp-dock-clearance", `${snap.dockClearance}px`);
    root.style.setProperty("--bp-lower-clear", `${snap.lowerClearance}px`);
    root.style.setProperty("--bp-usable-h", `${snap.usableHeight}px`);
    root.style.setProperty("--bp-stage-gutter", `${Math.round(stage.gutter)}px`);
    root.style.setProperty("--bp-hero-col-w", `${Math.round(stage.contentWidth)}px`);
    root.style.setProperty("--bp-safe-top", `${Math.round(stage.safeTop)}px`);
    root.style.setProperty("--bp-safe-bottom", `${Math.round(stage.safeBottom)}px`);
  };

  const schedule = () => {
    if (!raf) raf = window.requestAnimationFrame(apply);
  };

  apply();
  const vv = window.visualViewport;
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
  document.querySelectorAll(".sx-nav-bar, .sx-nav-mobile").forEach(el => ro?.observe(el));
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = window.matchMedia("(pointer: coarse)");
  motion.addEventListener("change", schedule);
  pointer.addEventListener("change", schedule);

  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("orientationchange", schedule, { passive: true });
  vv?.addEventListener("resize", schedule, { passive: true });

  return () => {
    if (raf) window.cancelAnimationFrame(raf);
    ro?.disconnect();
    window.removeEventListener("resize", schedule);
    window.removeEventListener("orientationchange", schedule);
    vv?.removeEventListener("resize", schedule);
    motion.removeEventListener("change", schedule);
    pointer.removeEventListener("change", schedule);
    for (const key of ["bpProfile", "bpOrientation", "bpShort", "bpUltrawide", "bpPointer"]) delete root.dataset[key];
    for (const name of ["vw", "vh", "nav-bottom", "nav-clear", "dock-height", "dock-clearance", "lower-clear", "usable-h", "stage-gutter", "hero-col-w", "safe-top", "safe-bottom"]) {
      root.style.removeProperty(`--bp-${name}`);
    }
  };
}
