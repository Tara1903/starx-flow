import { sampleTrack, smoothstep, clamp01 } from './math';

export interface CommercialActSpec {
  id: string;
  at: number;
  index: string;
  eyebrow: string;
  name: string;
  stageHex: string;
  lightStage?: boolean;
}

export const COMMERCIAL_ACTS: readonly CommercialActSpec[] = [
  {
    id: 'act-origin',
    at: 0,
    index: '01',
    eyebrow: 'StarX Flow · AI Business OS',
    name: 'Origin Constellation',
    stageHex: '#040c09',
  },
  {
    id: 'act-unify',
    at: 0.16,
    index: '02',
    eyebrow: 'Fragmentation to Unification',
    name: 'One Connected Core',
    stageHex: '#071822',
  },
  {
    id: 'act-intelligence',
    at: 0.33,
    index: '03',
    eyebrow: 'Grounded AI Intelligence',
    name: 'Industry & Knowledge Engine',
    stageHex: '#10192b',
  },
  {
    id: 'act-takeover',
    at: 0.50,
    index: '04',
    eyebrow: 'Human-in-the-Loop Orchestration',
    name: 'Staff Control & Handoff',
    stageHex: '#2c1f14',
  },
  {
    id: 'act-workspace',
    at: 0.67,
    index: '05',
    eyebrow: 'Inside StarX Flow',
    name: 'Web & Android Workspace',
    stageHex: '#dde8e1',
    lightStage: true,
  },
  {
    id: 'act-ecosystem',
    at: 0.84,
    index: '06',
    eyebrow: 'Industries, CRM & Integrations',
    name: 'Verified Readiness',
    stageHex: '#081b21',
  },
  {
    id: 'act-conversion',
    at: 1.0,
    index: '07',
    eyebrow: 'Security & Plans',
    name: 'Ready for Production',
    stageHex: '#040a08',
  },
] as const;

export const rampV3 = smoothstep;

export const pulseV3 = (a: number, b: number, c: number, d: number, p: number) =>
  rampV3(a, b, p) * (1 - rampV3(c, d, p));

const trackV3 = (pairs: readonly (readonly [number, number])[], p: number) =>
  sampleTrack(
    pairs.map(([t, v]) => ({ t, v })),
    p
  );

export interface CommercialV3State {
  p: number;
  actIndex: number;
  stageBlend: number;
  camera: readonly [number, number, number];
  target: readonly [number, number, number];
  bank: number;
  // 4-blade optical crystal
  logo: number;
  logoX: number;
  logoY: number;
  logoYaw: number;
  explode: number;
  // Orbital metallic portal rings
  portalWeight: number;
  portalX: number;
  portalY: number;
  portalScale: number;
  portalTilt: number;
  // Fibre morph stream weights
  fan: number;
  brush: number;
  beam: number;
  hourglass: number;
  tube: number;
  iris: number;
  // Secondary optical effects
  causticIntensity: number;
  champagne: number;
  twist: number;
  lightStage: number;
  terrainHorizon: number;
  nodePulse: number;
  // Act 5 Dual-Device product reveal
  workstation: number;
  workstationReveal: number;
  workstationExit: number;
}

/**
 * Deterministic 7-Act commercial motion curve. Every optical transform, camera
 * coordinate, environmental lighting mood and dual-device reveal is derived solely
 * from normalized scroll progress p in [0, 1] and viewport orientation.
 */
export function evaluateCommercialV3(pInput: number, portrait = false): CommercialV3State {
  const p = clamp01(pInput);
  const actIndex = COMMERCIAL_ACTS.reduce((acc, act, i) => (p >= act.at - 0.04 ? i : acc), 0);

  // Smooth camera journey through spatial depth (no static jumps, fully reversible)
  const rawCamX = trackV3(
    [
      [0.0, 0.0],
      [0.14, -0.45],
      [0.24, -1.35],
      [0.34, 1.15],
      [0.48, -0.55],
      [0.58, 1.05],
      [0.67, 0.0],
      [0.77, -0.75],
      [0.88, 0.45],
      [1.0, 0.0],
    ],
    p
  );
  const rawCamY = trackV3(
    [
      [0.0, 0.18],
      [0.16, 0.42],
      [0.33, 0.85],
      [0.50, -0.15],
      [0.67, 0.24],
      [0.84, 0.52],
      [1.0, 0.22],
    ],
    p
  );
  const rawCamZ = trackV3(
    [
      [0.0, 6.4],
      [0.16, 4.7],
      [0.25, 4.15],
      [0.34, 5.1],
      [0.50, 4.45],
      [0.60, 5.9],
      [0.67, 6.75],
      [0.78, 5.6],
      [0.88, 6.2],
      [1.0, 7.1],
    ],
    p
  );

  const rawTargetX = trackV3(
    [
      [0.0, 0.35],
      [0.16, 0.0],
      [0.33, -0.25],
      [0.50, 0.12],
      [0.67, 0.0],
      [0.84, -0.18],
      [1.0, 0.0],
    ],
    p
  );

  const bank =
    trackV3(
      [
        [0.0, 0.0],
        [0.18, -0.06],
        [0.34, 0.08],
        [0.50, -0.11],
        [0.67, 0.0],
        [0.84, 0.05],
        [1.0, 0.0],
      ],
      p
    ) * (portrait ? 0.35 : 1);

  // StarX Crystal appears prominently in Acts 1-4, yields to Workstation in Act 5, returns gently in Act 6-7 horizon
  const crystalHeroPresence = 1 - rampV3(0.55, 0.63, p);
  const crystalFinalePresence = rampV3(0.84, 0.94, p) * 0.72;
  const logo = Math.max(crystalHeroPresence, crystalFinalePresence);

  // Blades disassemble dynamically in Act 2 fragmentation -> lock back cleanly into Act 3
  const explode = pulseV3(0.10, 0.175, 0.215, 0.295, p);

  const logoX = portrait
    ? 0
    : trackV3(
        [
          [0.0, 1.32],
          [0.16, 1.08],
          [0.26, 0.92],
          [0.36, -1.25],
          [0.50, 1.12],
          [0.60, 0.0],
          [0.84, 0.0],
          [1.0, 0.0],
        ],
        p
      );

  const logoY = portrait
    ? trackV3(
        [
          [0.0, 1.14],
          [0.25, 0.88],
          [0.50, 0.72],
          [0.88, 0.92],
          [1.0, 0.98],
        ],
        p
      )
    : trackV3(
        [
          [0.0, 0.14],
          [0.20, 0.22],
          [0.42, 0.10],
          [0.58, 0.45],
          [0.84, 0.78],
          [1.0, 1.04],
        ],
        p
      );

  const logoYaw = trackV3(
    [
      [0.0, -0.28],
      [0.16, 0.45],
      [0.28, -0.18],
      [0.44, 0.72],
      [0.58, 0.12],
      [0.90, -0.35],
      [1.0, 0.15],
    ],
    p
  );

  // Portal orbital rings clear completely before Act 5 Daylight Dual-Device Stage
  const portalWeight = (1 - rampV3(0.54, 0.605, p)) + rampV3(0.88, 0.96, p) * 0.42;
  const portalScale = (portrait ? 0.56 : 0.84) * (1 - 0.18 * rampV3(0.53, 0.605, p));

  // Continuous geometric optical-fibre morphs across acts
  const fan = 1 - rampV3(0.14, 0.22, p);
  const brush = pulseV3(0.13, 0.21, 0.25, 0.33, p);
  const beam = pulseV3(0.24, 0.32, 0.38, 0.45, p);
  const hourglass = pulseV3(0.36, 0.43, 0.49, 0.56, p);
  const tube = pulseV3(0.47, 0.54, 0.60, 0.66, p);
  const iris = pulseV3(0.60, 0.66, 0.74, 0.81, p) + rampV3(0.84, 0.94, p) * 0.38;

  // Environmental lighting moods
  const champagne = pulseV3(0.43, 0.50, 0.58, 0.64, p);
  const lightStage = pulseV3(0.59, 0.65, 0.74, 0.80, p);
  const causticIntensity =
    (1 - rampV3(0.28, 0.42, p)) * 0.95 + pulseV3(0.44, 0.51, 0.57, 0.63, p) * 0.45;
  const terrainHorizon = pulseV3(0.75, 0.82, 0.90, 0.97, p);

  // Act 5 workstation reveal & exit into Act 6
  const workstationReveal = rampV3(0.60, 0.675, p);
  const workstationExit = rampV3(0.745, 0.81, p);
  const workstation = workstationReveal * (1 - workstationExit);

  return {
    p,
    actIndex,
    stageBlend: actIndex,
    camera: [
      rawCamX * (portrait ? 0.30 : 1),
      rawCamY + (portrait ? 0.36 : 0),
      rawCamZ * (portrait ? 1.18 : 1),
    ],
    target: [portrait ? 0 : rawTargetX, portrait ? 0.42 : 0.1, 0],
    bank,
    logo,
    logoX,
    logoY,
    logoYaw,
    explode,
    portalWeight,
    portalX: portrait ? 0 : logoX * 0.92,
    portalY: portrait ? 1.12 : 0.14,
    portalScale,
    portalTilt: trackV3(
      [
        [0, 0.1],
        [0.33, 0.45],
        [0.50, 0.95],
        [0.64, 0.25],
        [1, 0.15],
      ],
      p
    ),
    fan,
    brush,
    beam,
    hourglass,
    tube,
    iris,
    causticIntensity,
    champagne,
    twist: 1.55 + rampV3(0.36, 0.54, p) * 1.65,
    lightStage,
    terrainHorizon,
    nodePulse: pulseV3(0.30, 0.36, 0.56, 0.62, p),
    workstation,
    workstationReveal,
    workstationExit,
  };
}
