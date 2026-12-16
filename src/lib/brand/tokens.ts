/**
 * StarX Flow — Chromatic Spatial Intelligence Brand & Optical Tokens
 * Single shared source for Three.js WebGL buffers/uniforms, SVGs, and canvas renderers.
 * Strictly isolated from protected internal application themes and semantic status logic.
 */

export const STARX_BRAND_TOKENS = {
  brand: {
    electricEmerald: "#00F5A0",
    emerald: "#34D399",
    emeraldDeep: "#176B50",
    emeraldBright: "#6EE7B7",
    mint: "#A5E8CF",
  },
  spectral: {
    cyan: "#67E8F9",
    sky: "#38BDF8",
    royal: "#6366F1",
    indigo: "#818CF8",
    lavender: "#A8B5F5",
    knowledgeLavender: "#D3C5E8",
    violet: "#C084FC",
    magenta: "#E879F9",
    pink: "#F472B6",
    coral: "#FB7185",
    amber: "#FBBF24",
    champagne: "#F2D6A0",
    white: "#F8FAFC",
  },
  dark: {
    void: "#06070B",
    forest: "#0A0D14",
    surface: "#111520",
    surfaceElevated: "#181D2B",
    electricEmerald: "#00F5A0",
    emeraldDeep: "#176B50",
    emerald: "#34D399",
    emeraldBright: "#6EE7B7",
    mint: "#A5E8CF",
    white: "#F8FAFC",
    secondary: "#CBD5E1",
    muted: "#94A3B8",
    border: "#262D3D",
  },
  accents: {
    cyan: "#67E8F9",
    sky: "#38BDF8",
    royal: "#6366F1",
    indigo: "#818CF8",
    lavender: "#A8B5F5",
    knowledgeLavender: "#D3C5E8",
    violet: "#C084FC",
    magenta: "#E879F9",
    pink: "#F472B6",
    coral: "#FB7185",
    amber: "#FBBF24",
    champagne: "#F2D6A0",
    champagneDeep: "#B58A4A",
    warmMint: "#B8EBD4",
    deepEmeraldNode: "#249A74",
  },
  light: {
    paper: "#FAFAFA",
    paperWarm: "#FAF9F6",
    paperSurface: "#EEF2F6",
    ink: "#14231E",
    inkMuted: "#4B5B53",
    border: "#D2DCE0",
    accent: "#176B50",
    accentHover: "#11533E",
  },
  semantic: {
    successDark: "#34D399",
    successLight: "#176B50",
    pendingDark: "#F59E0B",
    pendingDarkInk: "#FCD34D",
    pendingLightInk: "#B45309",
    errorDark: "#EF4444",
    errorLight: "#DC2626",
  },
} as const;

export const STARX_REGION_COLORS = {
  core: { hex: "#00F5A0", secondary: "#F8FAFC", ink: "#EFF8F3" },
  channels: { hex: "#67E8F9", secondary: "#34D399", ink: "#67E8F9" },
  conversations: { hex: "#38BDF8", secondary: "#67E8F9", ink: "#7DD3FC" },
  "ai-workforce": { hex: "#C084FC", secondary: "#E879F9", ink: "#D8B4FE" },
  "human-team": { hex: "#FB7185", secondary: "#F472B6", ink: "#FDA4AF" },
  "crm-leads": { hex: "#FBBF24", secondary: "#F2D6A0", ink: "#FDE68A" },
  calendar: { hex: "#F2D6A0", secondary: "#FBBF24", ink: "#F2D6A0" },
  "orders-tasks": { hex: "#34D399", secondary: "#A5E8CF", ink: "#6EE7B7" },
  workflows: { hex: "#818CF8", secondary: "#C084FC", ink: "#A5B4FC" },
  knowledge: { hex: "#A8B5F5", secondary: "#D3C5E8", ink: "#C7D2FE" },
  analytics: { hex: "#67E8F9", secondary: "#6366F1", ink: "#67E8F9" },
} as const;

/**
 * Chromatic Spectral Energy Fibres distribution (~40% Emerald/Mint signature,
 * 20% Cyan/Blue, 15% Violet/Indigo, 10% Pink/Magenta, 10% Champagne/Amber, 5% White).
 */
export const ENERGY_FIBRES_SPECTRAL_BANDS = [
  { id: "emerald", weight: 0.40, colors: ["#00F5A0", "#34D399", "#A5E8CF", "#176B50"] },
  { id: "cyan-blue", weight: 0.20, colors: ["#67E8F9", "#38BDF8", "#6366F1"] },
  { id: "violet-indigo", weight: 0.15, colors: ["#C084FC", "#818CF8", "#A8B5F5"] },
  { id: "pink-magenta", weight: 0.10, colors: ["#E879F9", "#F472B6", "#FB7185"] },
  { id: "champagne-amber", weight: 0.10, colors: ["#F2D6A0", "#FBBF24"] },
  { id: "optical-white", weight: 0.05, colors: ["#F8FAFC"] },
] as const;

/**
 * Rich 10-band Chromatic Spatial Intelligence curtain spectrum for NimbusSpectrumFooter
 * (prominent ~30% Emerald alongside Cyan, Sky, Royal Blue, Indigo, Violet, Magenta, Pink, Amber, Champagne).
 */
export const STARX_SPECTRUM_RGB: Array<[number, [number, number, number]]> = [
  [0.0, [23, 107, 80]],    // Deep Emerald (#176B50)
  [0.09, [0, 245, 160]],   // Electric Emerald (#00F5A0)
  [0.19, [52, 211, 153]],  // Primary Emerald (#34D399)
  [0.29, [165, 232, 207]], // Liquid Mint (#A5E8CF)
  [0.39, [103, 232, 249]], // Electric Cyan (#67E8F9)
  [0.49, [56, 189, 248]],  // Sky Blue (#38BDF8)
  [0.58, [99, 102, 241]],  // Royal Blue (#6366F1)
  [0.67, [129, 140, 248]], // Indigo (#818CF8)
  [0.75, [192, 132, 252]], // Optical Violet (#C084FC)
  [0.83, [232, 121, 249]], // Magenta (#E879F9)
  [0.90, [244, 114, 182]], // Radiant Pink (#F472B6)
  [0.95, [251, 191, 36]],  // Amber (#FBBF24)
  [1.0, [242, 214, 160]],  // Champagne Gold (#F2D6A0)
];
