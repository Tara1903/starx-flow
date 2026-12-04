export const typeRoles = [
  "display", "editorial", "section", "feature", "body", "support",
  "navigation", "label", "metric", "caption", "technical",
] as const;

export const elevation = {
  background: 0,
  recessed: 2,
  surface: 8,
  interactive: 16,
  floating: 24,
  navigation: 34,
  overlay: 45,
  showcase: 54,
} as const;

export const lightingPresets = {
  "Editorial soft": { key: 0.78, rim: 0.59, bounce: 0.43, ambient: 0.66, azimuth: -0.5, caustics: 0.03 },
  "Silver rim": { key: 0.80, rim: 1.06, bounce: 0.38, ambient: 0.48, azimuth: -0.68, caustics: 0.05 },
  "Jade atmosphere": { key: 0.67, rim: 0.76, bounce: 0.78, ambient: 0.58, azimuth: 0.34, caustics: 0.22 },
} as const satisfies Record<string, import("../optical/materials").OpticalLighting>;

export const signatureGradients = ["liquid-emerald", "aurora-flow", "metallic-glass", "midnight-atmosphere", "crystal-glow"] as const;
export const semanticColours = ["success", "warning", "error", "information"] as const;
