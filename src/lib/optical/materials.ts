export const paletteTokens = [
  "obsidian-black", "midnight-forest", "deep-emerald", "forest-glass",
  "liquid-forest", "dark-jade", "royal-jade", "metallic-emerald", "silver-mint",
  "crystal-mint", "frosted-silver", "polar-white", "signature-emerald", "liquid-mint",
  "aurora-green", "electric-jade", "aurora-lime", "liquid-teal",
] as const;

export type OpticalColour = (typeof paletteTokens)[number];
export type OpticalShape = "slab" | "lens" | "capsule" | "sphere" | "sculpture" | "mesh";
export type OpticalEnvironment = "atelier" | "grid" | "horizon" | "image";
export type OpticalView = "material" | "normals" | "depth" | "thickness" | "refraction" | "fresnel" | "scene-colour" | "scene-depth" | "layers";

export interface OpticalMaterial {
  ior: number;
  thickness: number;
  density: number;
  absorption: OpticalColour;
  transmission: number;
  roughness: number;
  reflection: number;
  curvature: number;
  dispersion: number;
  deformation: number;
  lighting: number;
  environment: number;
  /** Screen-space travel multiplier. The two material interfaces still obey Snell refraction. */
  refraction?: number;
}

const signature = {
  ior: 1.48, thickness: 30, density: 0.62, absorption: "royal-jade",
  transmission: 0.91, roughness: 0.17, reflection: 0.75, curvature: 0.36,
  dispersion: 0.009, deformation: 0.55, lighting: 1, environment: 0.8,
} satisfies OpticalMaterial;

export const opticalMaterials = {
  "Optical Mist": { ...signature, thickness: 12, density: 0.2, reflection: 0.4, curvature: 0.14, dispersion: 0 },
  "Frosted Liquid": { ...signature, thickness: 23, density: 0.55, roughness: 0.72, transmission: 0.83, dispersion: 0 },
  "Signature Liquid": signature,
  "Crystal Glass": { ...signature, ior: 1.54, thickness: 35, density: 0.19, roughness: 0.07, reflection: 1.05, curvature: 0.5, dispersion: 0.013 },
  "Volumetric Emerald": { ...signature, ior: 1.52, thickness: 67, density: 0.91, absorption: "forest-glass", curvature: 0.57, reflection: 0.88 },
  "Architectural Glass": { ...signature, thickness: 22, density: 0.38, roughness: 0.24, reflection: 0.5, curvature: 0.1, deformation: 0.14, dispersion: 0 },
  "Metallic Optical Glass": { ...signature, thickness: 33, density: 0.8, roughness: 0.3, reflection: 1.2, environment: 1.25, curvature: 0.45 },
} satisfies Record<string, OpticalMaterial>;

export type OpticalPreset = keyof typeof opticalMaterials;

export const opticalQuality = {
  Ultra: { layers: 5, dpr: 1.5, pixels: 980_000, steps: 34, taps: 7, dispersion: 1, bounce: 1, motion: 1 },
  Balanced: { layers: 4, dpr: 1.3, pixels: 780_000, steps: 29, taps: 5, dispersion: 1, bounce: 0, motion: 0.8 },
  Performance: { layers: 3, dpr: 0.95, pixels: 440_000, steps: 22, taps: 3, dispersion: 0, bounce: 0, motion: 0.45 },
} as const;

export type OpticalQuality = keyof typeof opticalQuality;

export interface OpticalLighting {
  key: number;
  rim: number;
  bounce: number;
  ambient: number;
  azimuth: number;
  caustics: number;
}

export const defaultOpticalLighting: OpticalLighting = {
  key: 0.85, rim: 0.68, bounce: 0.54, ambient: 0.6, azimuth: -0.65, caustics: 0.13,
};

export interface OpticalVolume {
  data: Uint8Array;
  resolution: number;
  distanceRange: number;
}

export interface OpticalSurfaceOptions {
  material?: OpticalPreset | OpticalMaterial;
  shape?: OpticalShape;
  morphTo?: OpticalShape;
  morph?: number;
  radius?: number;
  clearCenter?: boolean;
  elevation?: number;
  layer?: number;
  motion?: import("@/lib/motion/spatial").OpticalMotionChannels;
  /** Enable pointer-driven optical deformation for this surface. */
  interactive?: boolean;
}

export interface OpticalStats {
  surfaces: number;
  drawCalls: number;
  layers: number;
  backdropUploads: number;
  width: number;
  height: number;
  cpuMs: number;
  gpuMs: number | null;
  frameMs: number | null;
  frames: number;
}
