export interface TrackPoint {
  t: number;
  v: number;
}

export const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
};

export const easeInOutCubic = (x: number): number => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

/**
 * Evaluates a monotone / zero-overshoot piecewise Hermite track (Fritsch-Carlson inspired)
 * with flat endpoint tangents so forward and reverse scrubbing settle smoothly.
 */
export function sampleTrack(points: readonly TrackPoint[], tau: number): number {
  const n = points.length;
  if (n === 0) return 0;
  if (tau <= points[0].t) return points[0].v;
  if (tau >= points[n - 1].t) return points[n - 1].v;

  let lo = 0;
  for (let i = 0; i < n - 1; i++) {
    if (tau >= points[i].t && tau <= points[i + 1].t) {
      lo = i;
      break;
    }
  }

  const p0 = points[lo];
  const p1 = points[lo + 1];
  const h = Math.max(1e-5, p1.t - p0.t);
  const delta = (p1.v - p0.v) / h;

  const slope = (idx: number): number => {
    if (idx <= 0 || idx >= n - 1) return 0;
    const prev = points[idx - 1];
    const curr = points[idx];
    const next = points[idx + 1];
    const d0 = (curr.v - prev.v) / Math.max(1e-5, curr.t - prev.t);
    const d1 = (next.v - curr.v) / Math.max(1e-5, next.t - curr.t);
    if (d0 * d1 <= 0) return 0;
    return (2 * d0 * d1) / (d0 + d1);
  };

  let m0 = slope(lo);
  let m1 = slope(lo + 1);
  if (Math.abs(delta) < 1e-6) {
    m0 = 0;
    m1 = 0;
  } else {
    const a = m0 / delta;
    const b = m1 / delta;
    const mag = a * a + b * b;
    if (mag > 9) {
      const k = 3 / Math.sqrt(mag);
      m0 = k * a * delta;
      m1 = k * b * delta;
    }
  }

  const u = (tau - p0.t) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * p0.v + h10 * h * m0 + h01 * p1.v + h11 * h * m1;
}

/** Spring step for 21st #44872 curved optical gallery inertia */
export function springStep(
  pos: number,
  vel: number,
  target: number,
  dt: number,
  omega = 11
): [number, number] {
  const a = (target - pos) * omega * omega - vel * 2 * omega;
  const nextVel = vel + a * dt;
  return [pos + nextVel * dt, nextVel];
}

export interface MotionBeat {
  id: string;
  index: string;
  label: string;
  scrollFraction: number;
  tauRange: readonly [number, number];
  summary: string;
}

/**
 * Story beats mapped over continuous story-time tau in [0, 16]:
 *  0..2.2   Beat 00: Hero Fan + Wall 1 + Persistent StarX Prism
 *  2.2..4.4 Beat 01: Camera Dolly Push -> Particle Wall + Prism Disassembly
 *  4.4..6.6 Beat 02: Ignition Node + Drooping Trumpet Brush + Recovery
 *  6.6..8.8 Beat 03: Prism Assembly Lock + Focused Emerald Waveguide Beam
 *  8.8..11.2 Beat 04: Camera Roll (-pi) -> Ruled 72-Strand Twisted Hourglass + Champagne Seam
 * 11.2..12.8 Beat 05: Hourglass Collapse -> Braided Satin Catmull-Rom Tube Fly-By
 * 12.8..14.8 Beat 06: Radial Iris Bloom + Rising 48->0 Tilted Workstation
 * 14.8..16.0 Beat 07: Interactive Curved Optical Capability Lens (VEKTOR x 21st)
 */
export const MOTION_BEATS: readonly MotionBeat[] = [
  {
    id: 'beat-hero',
    index: '00',
    label: 'Arrival & Fan Curtain',
    scrollFraction: 0.0,
    tauRange: [0, 2.2],
    summary: 'Instanced optical fan grows from right horizon into a suspended bead particle wall.',
  },
  {
    id: 'beat-wall',
    index: '01',
    label: 'Dolly & Prism Disassembly',
    scrollFraction: 0.21,
    tauRange: [2.2, 4.4],
    summary: 'Camera dollies through glowing wall bokeh as the 4-blade crystal separates in 3D space.',
  },
  {
    id: 'beat-brush',
    index: '02',
    label: 'Node Ignition & Brush Flow',
    scrollFraction: 0.34,
    tauRange: [4.4, 6.6],
    summary: 'Focused ray pierces the wall node and fans into a drooping optical ribbon brush.',
  },
  {
    id: 'beat-unify',
    index: '03',
    label: 'Assembly & Unification Beam',
    scrollFraction: 0.48,
    tauRange: [6.6, 8.8],
    summary: 'Crystal blades snap cleanly into one optical prism focusing chaotic lanes into a coherent horn.',
  },
  {
    id: 'beat-hourglass',
    index: '04',
    label: 'Roll, Hourglass & Human Warmth',
    scrollFraction: 0.62,
    tauRange: [8.8, 11.2],
    summary: 'Camera rolls 180° around a 72-strand twisted ruled hourglass transitioning toward #F2D6A0 champagne.',
  },
  {
    id: 'beat-tube',
    index: '05',
    label: 'Braided Tube Fly-Past',
    scrollFraction: 0.74,
    tauRange: [11.2, 12.8],
    summary: 'Hourglass pinches into a satin-shaded Catmull-Rom braided cable sweeping directly past the lens.',
  },
  {
    id: 'beat-iris-stage',
    index: '06',
    label: 'Radial Iris & 48°->0° Reveal',
    scrollFraction: 0.86,
    tauRange: [12.8, 14.8],
    summary: 'Filaments fan into a radial aperture revealing a 3D workstation tilting upright from 48° to 0°.',
  },
  {
    id: 'beat-curved-lens',
    index: '07',
    label: 'Curved Optical Gallery',
    scrollFraction: 0.98,
    tauRange: [14.8, 16.0],
    summary: 'Interactive cylindrical refraction strip with RGB edge dispersion & 5x7 block-reveal inspection.',
  },
];

// Monotone camera, beam, and prism tracks over tau in [0..16]
export const TRACKS = {
  // Camera dolly forward into wall -> pull back -> fly past hourglass -> iris workstation stage
  camZ: [
    { t: 0.0, v: 6.4 },
    { t: 2.0, v: 5.9 },
    { t: 3.4, v: 4.5 },
    { t: 5.2, v: 5.2 },
    { t: 7.4, v: 5.5 },
    { t: 9.8, v: 5.1 },
    { t: 11.8, v: 4.9 },
    { t: 12.8, v: 5.3 },
    { t: 13.8, v: 5.65 },
    { t: 16.0, v: 5.9 },
  ],
  camX: [
    { t: 0.0, v: 0.0 },
    { t: 2.8, v: -0.28 },
    { t: 5.0, v: 0.14 },
    { t: 7.2, v: 0.0 },
    { t: 10.0, v: -0.1 },
    { t: 12.0, v: 0.15 },
    { t: 13.4, v: 0.0 },
    { t: 16.0, v: 0.0 },
  ],
  camY: [
    { t: 0.0, v: 0.04 },
    { t: 3.4, v: -0.06 },
    { t: 6.2, v: 0.06 },
    { t: 9.8, v: 0.0 },
    { t: 12.0, v: 0.12 },
    { t: 13.6, v: 0.05 },
    { t: 16.0, v: 0.0 },
  ],
  // Camera yaw & roll for hourglass twist beat
  camYaw: [
    { t: 0.0, v: 0.0 },
    { t: 2.8, v: 0.12 },
    { t: 5.6, v: -0.08 },
    { t: 8.2, v: 0.0 },
    { t: 11.0, v: 0.1 },
    { t: 13.2, v: 0.0 },
  ],
  camRoll: [
    { t: 0.0, v: 0.0 },
    { t: 8.5, v: 0.0 },
    { t: 9.4, v: -0.55 },
    { t: 10.4, v: -1.9 },
    { t: 11.2, v: -Math.PI },
    { t: 12.1, v: -Math.PI },
    { t: 12.9, v: 0.0 },
  ],
  // Fibre morph weights
  fanWeight: [
    { t: 0.0, v: 1.0 },
    { t: 3.8, v: 1.0 },
    { t: 4.7, v: 0.0 },
    { t: 16.0, v: 0.0 },
  ],
  brushWeight: [
    { t: 0.0, v: 0.0 },
    { t: 3.8, v: 0.0 },
    { t: 4.8, v: 1.0 },
    { t: 6.3, v: 1.0 },
    { t: 7.2, v: 0.0 },
    { t: 16.0, v: 0.0 },
  ],
  beamWeight: [
    { t: 0.0, v: 0.0 },
    { t: 6.4, v: 0.0 },
    { t: 7.4, v: 1.0 },
    { t: 8.7, v: 1.0 },
    { t: 9.4, v: 0.0 },
    { t: 16.0, v: 0.0 },
  ],
  hourglassWeight: [
    { t: 0.0, v: 0.0 },
    { t: 8.7, v: 0.0 },
    { t: 9.5, v: 1.0 },
    { t: 10.9, v: 1.0 },
    { t: 11.6, v: 0.0 },
    { t: 16.0, v: 0.0 },
  ],
  tubeWeight: [
    { t: 0.0, v: 0.0 },
    { t: 11.0, v: 0.0 },
    { t: 11.6, v: 1.0 },
    { t: 12.4, v: 1.0 },
    { t: 13.0, v: 0.0 },
    { t: 16.0, v: 0.0 },
  ],
  irisWeight: [
    { t: 0.0, v: 0.0 },
    { t: 12.6, v: 0.0 },
    { t: 13.3, v: 1.0 },
    { t: 14.8, v: 1.0 },
    { t: 15.5, v: 0.16 },
    { t: 16.0, v: 0.12 },
  ],
  // 4-blade crystal radial explosion / disassembly (0 = tightly assembled prism, 1 = fractured apart)
  prismExplode: [
    { t: 0.0, v: 0.0 },
    { t: 1.6, v: 0.04 },
    { t: 3.4, v: 0.78 },
    { t: 5.2, v: 0.52 },
    { t: 6.7, v: 0.0 },
    { t: 9.0, v: 0.0 },
    { t: 10.2, v: 0.45 },
    { t: 12.2, v: 0.9 },
    { t: 13.2, v: 1.4 },
  ],
  prismOpacity: [
    { t: 0.0, v: 1.0 },
    { t: 9.8, v: 1.0 },
    { t: 10.9, v: 0.28 },
    { t: 12.2, v: 0.0 },
    { t: 16.0, v: 0.0 },
  ],
  champagneMix: [
    { t: 0.0, v: 0.0 },
    { t: 8.8, v: 0.0 },
    { t: 9.9, v: 0.95 },
    { t: 12.0, v: 0.48 },
    { t: 13.2, v: 0.0 },
    { t: 16.0, v: 0.0 },
  ],
  // Workstation 48 deg -> 0 deg rise from iris
  workstationReveal: [
    { t: 0.0, v: 0.0 },
    { t: 12.8, v: 0.0 },
    { t: 13.7, v: 1.0 },
    { t: 14.7, v: 1.0 },
    { t: 15.2, v: 0.0 },
    { t: 16.0, v: 0.0 },
  ],
  galleryReveal: [
    { t: 0.0, v: 0.0 },
    { t: 14.8, v: 0.0 },
    { t: 15.4, v: 1.0 },
    { t: 16.0, v: 1.0 },
  ],
} as const;
