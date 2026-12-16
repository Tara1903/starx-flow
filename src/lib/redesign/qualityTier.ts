export type OpticalQualityTier = 'high' | 'med' | 'low' | 'static';

export interface OpticalBudget {
  tier: OpticalQualityTier;
  dpr: number;
  strandCount: number;
  strandSegments: number;
  enableBloom: boolean;
  enableDispersion: boolean;
  reducedMotion: boolean;
}

/**
 * Evaluates device hardware concurrency, memory, reduced motion preference,
 * data-saver hint, and WebGL2 availability to pick a safe adaptive tier.
 */
export function detectOpticalBudget(): OpticalBudget {
  if (typeof window === 'undefined') {
    return {
      tier: 'static',
      dpr: 1,
      strandCount: 0,
      strandSegments: 0,
      enableBloom: false,
      enableDispersion: false,
      reducedMotion: false,
    };
  }

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const saveData = Boolean(conn?.saveData);

  if (reducedMotion || saveData) {
    return {
      tier: 'static',
      dpr: 1,
      strandCount: 0,
      strandSegments: 0,
      enableBloom: false,
      enableDispersion: false,
      reducedMotion,
    };
  }

  let hasWebGL2 = false;
  try {
    const probe = document.createElement('canvas');
    hasWebGL2 = Boolean(probe.getContext('webgl2'));
  } catch {
    hasWebGL2 = false;
  }

  if (!hasWebGL2) {
    return {
      tier: 'static',
      dpr: 1,
      strandCount: 0,
      strandSegments: 0,
      enableBloom: false,
      enableDispersion: false,
      reducedMotion: false,
    };
  }

  const rawDpr = window.devicePixelRatio || 1;
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;

  // Judge hardware capability rather than assuming small screens have weak GPUs or large displays have strong GPUs
  if (cores <= 2 || memory <= 2) {
    return {
      tier: 'low',
      dpr: Math.min(rawDpr, 1.2),
      strandCount: 140,
      strandSegments: 28,
      enableBloom: false,
      enableDispersion: false,
      reducedMotion: false,
    };
  }

  if (cores <= 4 || memory <= 4) {
    return {
      tier: 'med',
      dpr: Math.min(rawDpr, 1.35),
      strandCount: 240,
      strandSegments: 52,
      enableBloom: true,
      enableDispersion: false,
      reducedMotion: false,
    };
  }

  return {
    tier: 'high',
    dpr: Math.min(rawDpr, 1.5),
    strandCount: 380,
    strandSegments: 64,
    enableBloom: true,
    enableDispersion: true,
    reducedMotion: false,
  };
}
