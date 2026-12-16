import * as THREE from "three";
import { decodeAnatomicalBrainSamples } from "./anatomicalBrainData";
import { ALIEN_NEURON_HUBS, decodeAlienNeuronSamples } from "./alienNeuronData";
import { STARX_BRAND_TOKENS, STARX_REGION_COLORS } from "@/lib/brand/tokens";

export interface ClusterNode {
  id: string;
  index: number;
  label: string;
  tier: "core" | "primary" | "secondary";
  parentId?: string;
  group: "core" | "comms" | "intel" | "ops";
  priority: number; // 1 = initial internal reveal & explorer, 2 = explorer primary, 3 = contextual secondary
  desktopPos: [number, number, number];
  desktopExpand: [number, number, number];
  mobilePos: [number, number, number];
  mobileExpand: [number, number, number];
  colorHex: string;
}

export interface NeuralConnection {
  id: string;
  from: string;
  to: string;
  tier: "primary" | "cross" | "secondary";
  filaments: number;
  radiusStart: number;
  radiusEnd: number;
  archHeight: number;
  archPlane: [number, number, number];
  signalSequence: number; // 0=ambient, 1=comms->conv->ai, 2=ai->know->wf, 3=conv->crm->cal, 4=ai->human, 5=orders->analytics
  signalOrder: number;
}

const ALIEN_HUB_MAP = new Map(ALIEN_NEURON_HUBS.map((h) => [h.id, h]));
const EXPLORER_DESKTOP_SCALE = 1.11;
const EXPLORER_MOBILE_SCALE = 0.72;

function hubExpandDesktop(id: string, fallback: [number, number, number]): [number, number, number] {
  const h = ALIEN_HUB_MAP.get(id)?.hub;
  return h ? [h[0], h[1], h[2]] : fallback;
}

function hubInternalDesktop(expand: [number, number, number]): [number, number, number] {
  const r = Math.hypot(expand[0], expand[1], expand[2]);
  const t = Math.min(1, r / 2.75);
  const fold = 0.84 + (0.56 - 0.84) * t;
  return [
    +(expand[0] * fold).toFixed(4),
    +(expand[1] * fold).toFixed(4),
    +(expand[2] * fold).toFixed(4),
  ];
}

function scaleVec3(v: [number, number, number], s: number): [number, number, number] {
  return [+(v[0] * s).toFixed(4), +(v[1] * s).toFixed(4), +(v[2] * s).toFixed(4)];
}

export const NEURAL_NODES: ClusterNode[] = [
  // Biological Soma Core at center [0, 0, 0] of the sampled Alien Neuron Network Core mesh
  {
    id: "core",
    index: 0,
    label: "StarX Intelligence Core",
    tier: "core",
    group: "core",
    priority: 1,
    desktopPos: [0, 0, 0.04],
    desktopExpand: [0, 0, 0.06],
    mobilePos: [0, 0, 0.03],
    mobileExpand: [0, 0, 0.04],
    colorHex: STARX_REGION_COLORS.core.hex,
  },
  ...(
    [
      { id: "ai-workforce", index: 1, label: "AI Workforce", group: "intel", priority: 1, colorHex: STARX_REGION_COLORS["ai-workforce"].hex, fb: [0.1, 1.37, 0.78] },
      { id: "channels", index: 2, label: "Communication Channels", group: "comms", priority: 2, colorHex: STARX_REGION_COLORS.channels.hex, fb: [1.44, -0.05, -0.81] },
      { id: "conversations", index: 3, label: "Customer Conversations", group: "comms", priority: 1, colorHex: STARX_REGION_COLORS.conversations.hex, fb: [1.28, 1.13, 0.31] },
      { id: "crm-leads", index: 4, label: "CRM & Leads", group: "ops", priority: 1, colorHex: STARX_REGION_COLORS["crm-leads"].hex, fb: [0.23, -1.59, -0.08] },
      { id: "calendar", index: 5, label: "Calendar & Bookings", group: "ops", priority: 2, colorHex: STARX_REGION_COLORS.calendar.hex, fb: [-1.0, -0.86, -0.44] },
      { id: "orders-tasks", index: 6, label: "Orders & Tasks", group: "ops", priority: 2, colorHex: STARX_REGION_COLORS["orders-tasks"].hex, fb: [0.49, -0.55, 0.84] },
      { id: "workflows", index: 7, label: "Workflow Automation", group: "ops", priority: 1, colorHex: STARX_REGION_COLORS.workflows.hex, fb: [-0.68, 1.28, -0.28] },
      { id: "human-team", index: 8, label: "Human Team", group: "comms", priority: 2, colorHex: STARX_REGION_COLORS["human-team"].hex, fb: [-1.41, 0.26, -0.32] },
      { id: "knowledge", index: 9, label: "Knowledge & Intelligence", group: "intel", priority: 2, colorHex: STARX_REGION_COLORS.knowledge.hex, fb: [-1.65, 1.22, 0.9] },
      { id: "analytics", index: 10, label: "Analytics", group: "intel", priority: 2, colorHex: STARX_REGION_COLORS.analytics.hex, fb: [0.71, 0.6, -1.12] },
    ] as const
  ).map((spec): ClusterNode => {
    const rawExp = hubExpandDesktop(spec.id, [...spec.fb]);
    const dPos = hubInternalDesktop(rawExp);
    const dExp = scaleVec3(rawExp, EXPLORER_DESKTOP_SCALE);
    return {
      id: spec.id,
      index: spec.index,
      label: spec.label,
      tier: "primary",
      group: spec.group,
      priority: spec.priority,
      desktopPos: dPos,
      desktopExpand: dExp,
      mobilePos: scaleVec3(rawExp, 0.66),
      mobileExpand: scaleVec3(rawExp, EXPLORER_MOBILE_SCALE),
      colorHex: spec.colorHex,
    };
  }),
];

// Secondary Branches (28 authored items extending outward toward tapered terminals)
const SECONDARY_SPECS: ReadonlyArray<{
  id: string;
  label: string;
  parentId: string;
  dir: [number, number, number];
  len: number;
  group: "comms" | "intel" | "ops";
  colorHex: string;
}> = [
  // Communication Channels (5) — Electric Cyan & Turquoise family + Channel accents
  { id: "sec-whatsapp", label: "WhatsApp", parentId: "channels", dir: [0.65, 0.72, 0.25], len: 1.05, group: "comms", colorHex: "#34D399" },
  { id: "sec-instagram", label: "Instagram", parentId: "channels", dir: [0.92, 0.28, -0.20], len: 1.02, group: "comms", colorHex: "#E879F9" },
  { id: "sec-messenger", label: "Messenger", parentId: "channels", dir: [0.85, -0.18, -0.42], len: 0.94, group: "comms", colorHex: "#38BDF8" },
  { id: "sec-email", label: "Email", parentId: "channels", dir: [0.18, 0.92, -0.35], len: 0.98, group: "comms", colorHex: "#67E8F9" },
  { id: "sec-webchat", label: "Web Chat", parentId: "channels", dir: [-0.32, 0.82, 0.45], len: 0.92, group: "comms", colorHex: "#00F5A0" },

  // AI Workforce (4) — Optical Violet & Magenta family
  { id: "sec-receptionist", label: "AI Receptionist", parentId: "ai-workforce", dir: [-0.15, 0.92, 0.35], len: 1.02, group: "intel", colorHex: "#C084FC" },
  { id: "sec-retrieval", label: "Knowledge Retrieval", parentId: "ai-workforce", dir: [-0.82, 0.52, -0.25], len: 1.04, group: "intel", colorHex: "#A8B5F5" },
  { id: "sec-intent", label: "Intent Recognition", parentId: "ai-workforce", dir: [0.58, 0.74, 0.18], len: 0.96, group: "intel", colorHex: "#E879F9" },
  { id: "sec-action", label: "Action Execution", parentId: "ai-workforce", dir: [0.22, 0.65, 0.72], len: 0.90, group: "intel", colorHex: "#818CF8" },

  // Customer Conversations (3) — Sky Blue & Cyan family
  { id: "sec-inquiries", label: "Customer Inquiries", parentId: "conversations", dir: [0.88, 0.45, 0.22], len: 1.04, group: "comms", colorHex: "#38BDF8" },
  { id: "sec-followups", label: "Follow-ups", parentId: "conversations", dir: [0.92, -0.25, 0.32], len: 0.98, group: "comms", colorHex: "#F2D6A0" },
  { id: "sec-inbox", label: "Unified Inbox", parentId: "conversations", dir: [0.45, 0.25, 0.85], len: 0.92, group: "comms", colorHex: "#67E8F9" },

  // CRM & Leads (4) — Amber & Champagne Gold family
  { id: "sec-contacts", label: "Contacts", parentId: "crm-leads", dir: [0.86, -0.18, 0.42], len: 0.96, group: "ops", colorHex: "#FBBF24" },
  { id: "sec-leads", label: "Leads", parentId: "crm-leads", dir: [0.68, -0.64, 0.35], len: 0.95, group: "ops", colorHex: "#F2D6A0" },
  { id: "sec-context", label: "Customer Context", parentId: "crm-leads", dir: [0.35, -0.22, 0.88], len: 0.90, group: "ops", colorHex: "#F8FAFC" },
  { id: "sec-pipeline", label: "Pipeline", parentId: "crm-leads", dir: [0.92, 0.32, 0.14], len: 0.90, group: "ops", colorHex: "#34D399" },

  // Calendar & Bookings (3) — Champagne Gold & Amber family
  { id: "sec-appointments", label: "Appointments", parentId: "calendar", dir: [0.62, -0.74, -0.22], len: 0.96, group: "ops", colorHex: "#F2D6A0" },
  { id: "sec-bookings", label: "Bookings", parentId: "calendar", dir: [0.18, -0.92, 0.30], len: 0.94, group: "ops", colorHex: "#FBBF24" },
  { id: "sec-reminders", label: "Reminders", parentId: "calendar", dir: [0.84, -0.35, -0.42], len: 0.90, group: "ops", colorHex: "#A5E8CF" },

  // Human Team (3) — Coral & Radiant Pink family
  { id: "sec-takeover", label: "Human Takeover", parentId: "human-team", dir: [-0.88, 0.35, 0.28], len: 0.98, group: "comms", colorHex: "#FB7185" },
  { id: "sec-assignment", label: "Staff Assignment", parentId: "human-team", dir: [-0.74, -0.48, 0.45], len: 0.92, group: "comms", colorHex: "#F472B6" },
  { id: "sec-approvals", label: "Approvals", parentId: "human-team", dir: [-0.52, 0.72, 0.45], len: 0.88, group: "comms", colorHex: "#F8FAFC" },

  // Workflow Automation (3) — Indigo & Violet family
  { id: "sec-triggers", label: "Triggers", parentId: "workflows", dir: [-0.84, -0.42, -0.28], len: 0.94, group: "ops", colorHex: "#818CF8" },
  { id: "sec-conditions", label: "Conditions", parentId: "workflows", dir: [-0.45, -0.82, 0.22], len: 0.90, group: "ops", colorHex: "#C084FC" },
  { id: "sec-actions", label: "Actions", parentId: "workflows", dir: [-0.92, 0.14, -0.35], len: 0.88, group: "ops", colorHex: "#34D399" },

  // Analytics (3) — Cyan & Royal Blue family
  { id: "sec-performance", label: "Performance", parentId: "analytics", dir: [0.45, 0.58, -0.68], len: 0.92, group: "intel", colorHex: "#67E8F9" },
  { id: "sec-insights", label: "Customer Insights", parentId: "analytics", dir: [-0.32, 0.55, -0.76], len: 0.88, group: "intel", colorHex: "#6366F1" },
  { id: "sec-reports", label: "Operational Reports", parentId: "analytics", dir: [0.74, -0.15, -0.64], len: 0.88, group: "intel", colorHex: "#A8B5F5" },
];

const nodeLookup = new Map(NEURAL_NODES.map((n) => [n.id, n]));
const parentChildCounter = new Map<string, number>();
for (const sec of SECONDARY_SPECS) {
  const parent = nodeLookup.get(sec.parentId)!;
  const idx = NEURAL_NODES.length;
  const nth = parentChildCounter.get(sec.parentId) ?? 0;
  parentChildCounter.set(sec.parentId, nth + 1);
  const tips = ALIEN_HUB_MAP.get(sec.parentId)?.tips ?? [];
  const rawTip = tips.length > 0 ? tips[nth % tips.length] : null;
  const rawExp: [number, number, number] = rawTip
    ? [
        +(rawTip[0] + sec.dir[0] * 0.14).toFixed(4),
        +(rawTip[1] + sec.dir[1] * 0.14).toFixed(4),
        +(rawTip[2] + sec.dir[2] * 0.14).toFixed(4),
      ]
    : [
        parent.desktopExpand[0] / EXPLORER_DESKTOP_SCALE + sec.dir[0] * sec.len,
        parent.desktopExpand[1] / EXPLORER_DESKTOP_SCALE + sec.dir[1] * sec.len,
        parent.desktopExpand[2] / EXPLORER_DESKTOP_SCALE + sec.dir[2] * sec.len,
      ];
  const dPos = hubInternalDesktop(rawExp);
  const dExp = scaleVec3(rawExp, EXPLORER_DESKTOP_SCALE);
  const node: ClusterNode = {
    id: sec.id,
    index: idx,
    label: sec.label,
    tier: "secondary",
    parentId: sec.parentId,
    group: sec.group,
    priority: 3,
    desktopPos: dPos,
    desktopExpand: dExp,
    mobilePos: scaleVec3(dPos, 0.66),
    mobileExpand: scaleVec3(rawExp, EXPLORER_MOBILE_SCALE),
    colorHex: sec.colorHex,
  };
  NEURAL_NODES.push(node);
  nodeLookup.set(node.id, node);
}

// Curved volumetric internal neural corridors + cross-tracts wrapping organically in 3D space
const CONNECTION_SPECS: ReadonlyArray<Omit<NeuralConnection, "id">> = [
  // Primary Core white-matter tracts
  { from: "core", to: "ai-workforce", tier: "primary", filaments: 6, radiusStart: 0.18, radiusEnd: 0.10, archHeight: 0.72, archPlane: [0.45, 0.15, 0.85], signalSequence: 0, signalOrder: 0.0 },
  { from: "core", to: "channels", tier: "primary", filaments: 6, radiusStart: 0.17, radiusEnd: 0.095, archHeight: 0.78, archPlane: [-0.25, 0.65, 0.70], signalSequence: 0, signalOrder: 0.12 },
  { from: "core", to: "conversations", tier: "primary", filaments: 6, radiusStart: 0.18, radiusEnd: 0.105, archHeight: 0.84, archPlane: [0.22, 0.74, -0.55], signalSequence: 0, signalOrder: 0.24 },
  { from: "core", to: "crm-leads", tier: "primary", filaments: 5, radiusStart: 0.16, radiusEnd: 0.095, archHeight: 0.68, archPlane: [-0.32, 0.82, 0.35], signalSequence: 0, signalOrder: 0.36 },
  { from: "core", to: "calendar", tier: "primary", filaments: 5, radiusStart: 0.16, radiusEnd: 0.09, archHeight: 0.74, archPlane: [0.72, 0.22, 0.64], signalSequence: 0, signalOrder: 0.48 },
  { from: "core", to: "orders-tasks", tier: "primary", filaments: 5, radiusStart: 0.16, radiusEnd: 0.09, archHeight: 0.68, archPlane: [-0.72, 0.14, 0.66], signalSequence: 0, signalOrder: 0.60 },
  { from: "core", to: "workflows", tier: "primary", filaments: 6, radiusStart: 0.17, radiusEnd: 0.10, archHeight: 0.78, archPlane: [0.32, 0.74, 0.52], signalSequence: 0, signalOrder: 0.72 },
  { from: "core", to: "human-team", tier: "primary", filaments: 5, radiusStart: 0.16, radiusEnd: 0.095, archHeight: 0.74, archPlane: [0.14, 0.84, -0.52], signalSequence: 0, signalOrder: 0.82 },
  { from: "core", to: "knowledge", tier: "primary", filaments: 6, radiusStart: 0.17, radiusEnd: 0.095, archHeight: 0.70, archPlane: [0.54, 0.52, 0.62], signalSequence: 0, signalOrder: 0.90 },
  { from: "core", to: "analytics", tier: "primary", filaments: 5, radiusStart: 0.16, radiusEnd: 0.085, archHeight: 0.72, archPlane: [0.64, -0.58, 0.35], signalSequence: 0, signalOrder: 0.96 },

  // Sweeping associative cross-corridors across depths (creates rich organic brain-interior feel)
  { from: "channels", to: "conversations", tier: "cross", filaments: 5, radiusStart: 0.10, radiusEnd: 0.088, archHeight: 0.64, archPlane: [0.32, 0.44, 0.82], signalSequence: 1, signalOrder: 0.0 },
  { from: "conversations", to: "ai-workforce", tier: "cross", filaments: 5, radiusStart: 0.095, radiusEnd: 0.088, archHeight: 0.92, archPlane: [0.42, 0.54, 0.70], signalSequence: 1, signalOrder: 0.48 },

  { from: "ai-workforce", to: "knowledge", tier: "cross", filaments: 5, radiusStart: 0.092, radiusEnd: 0.086, archHeight: 0.68, archPlane: [0.24, 0.54, -0.82], signalSequence: 2, signalOrder: 0.0 },
  { from: "knowledge", to: "workflows", tier: "cross", filaments: 4, radiusStart: 0.086, radiusEnd: 0.082, archHeight: 0.94, archPlane: [-0.64, 0.24, 0.72], signalSequence: 2, signalOrder: 0.48 },

  { from: "conversations", to: "crm-leads", tier: "cross", filaments: 5, radiusStart: 0.095, radiusEnd: 0.088, archHeight: 0.58, archPlane: [0.52, 0.14, 0.82], signalSequence: 3, signalOrder: 0.0 },
  { from: "crm-leads", to: "calendar", tier: "cross", filaments: 5, radiusStart: 0.088, radiusEnd: 0.082, archHeight: 0.78, archPlane: [0.62, 0.32, 0.64], signalSequence: 3, signalOrder: 0.48 },

  { from: "ai-workforce", to: "human-team", tier: "cross", filaments: 5, radiusStart: 0.092, radiusEnd: 0.085, archHeight: 0.74, archPlane: [0.32, 0.44, 0.82], signalSequence: 4, signalOrder: 0.15 },
  { from: "conversations", to: "human-team", tier: "cross", filaments: 4, radiusStart: 0.082, radiusEnd: 0.074, archHeight: 1.18, archPlane: [0.05, 0.94, 0.35], signalSequence: 0, signalOrder: 0.25 },
  { from: "ai-workforce", to: "workflows", tier: "cross", filaments: 4, radiusStart: 0.086, radiusEnd: 0.078, archHeight: 0.96, archPlane: [-0.82, 0.24, 0.44], signalSequence: 0, signalOrder: 0.40 },

  { from: "workflows", to: "orders-tasks", tier: "cross", filaments: 5, radiusStart: 0.090, radiusEnd: 0.078, archHeight: 0.64, archPlane: [0.32, -0.52, 0.72], signalSequence: 0, signalOrder: 0.55 },
  { from: "orders-tasks", to: "analytics", tier: "cross", filaments: 4, radiusStart: 0.074, radiusEnd: 0.070, archHeight: 1.04, archPlane: [-0.54, 0.24, -0.82], signalSequence: 5, signalOrder: 0.2 },
  { from: "workflows", to: "calendar", tier: "cross", filaments: 4, radiusStart: 0.080, radiusEnd: 0.074, archHeight: 0.94, archPlane: [0.04, -0.64, 0.72], signalSequence: 0, signalOrder: 0.68 },
  { from: "crm-leads", to: "analytics", tier: "cross", filaments: 4, radiusStart: 0.076, radiusEnd: 0.070, archHeight: 0.82, archPlane: [0.72, 0.32, -0.54], signalSequence: 0, signalOrder: 0.80 },
  { from: "calendar", to: "analytics", tier: "cross", filaments: 4, radiusStart: 0.072, radiusEnd: 0.068, archHeight: 0.96, archPlane: [0.82, 0.14, -0.52], signalSequence: 0, signalOrder: 0.92 },
];

export const NEURAL_CONNECTIONS: NeuralConnection[] = CONNECTION_SPECS.map((c, idx) => ({
  ...c,
  id: `conn-${idx}-${c.from}-${c.to}`,
}));

export interface PersistentParticleBuffers {
  total: number;
  brainPositions: Float32Array;
  brainNormals: Float32Array;
  internalPositions: Float32Array;
  expandedPositions: Float32Array;
  burstVectors: Float32Array;
  streamPositions: Float32Array;
  brainColors: Float32Array;
  netColors: Float32Array;
  sizeMeta: Float32Array; // [brainSize, netSize, releaseDelay, isBrainShell]
  netMeta: Float32Array; // [clusterIdx, pathT, signalOrder, roleAndSeq]
  seeds: Float32Array;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Real Anatomical Human Brain Surface Pool (`mint.gg/free-3d-models/anatomical-human-brain`, CC0 1.0).
 * 18,000 deterministic area-weighted surface positions sampled directly via Three.js `MeshSurfaceSampler`
 * across cerebral lobes/gyri, cerebellum, and properly proportioned brainstem—with zero procedural geometry.
 * Uses unique without-replacement swap-pop nearest-target pairing plus interpolated normals and sulcal depth.
 */
interface BrainVertex {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  gyrus: number;
  region: 0 | 1 | 2;
  isRim: boolean;
  isShell: boolean;
}

function createRealAnatomicalBrainPool(isMobile: boolean) {
  const rand = seededRand(81297);
  const samples = decodeAnatomicalBrainSamples();
  const pool: BrainVertex[] = [];

  // Sculpt gyral fold density directly on real sampled points (denser raised gyri, thinner deep sulci, 19% subsurface volume)
  const poolTarget = isMobile ? Math.min(samples.length, 9000) : samples.length;
  for (let i = 0; i < poolTarget; i++) {
    const srcIdx = isMobile ? Math.floor((i * samples.length) / poolTarget) : i;
    const v = samples[srcIdx];
    const isSubsurface = v.region === 0 && (i % 10 === 0 || i % 10 === 5);

    // Thin sparse deep sulcus grooves deterministically on outer cerebral surface so folds carve crisp dark valleys
    if (!isSubsurface && v.region === 0 && v.gyrus < 0.32 && (i * 7) % 10 >= 4) {
      continue;
    }

    const inwardStep = isSubsurface ? 0.11 + ((i % 7) / 6) * 0.24 : 0;
    const vx = v.x - v.nx * inwardStep;
    const vy = v.y - v.ny * inwardStep;
    const vz = v.z - v.nz * inwardStep;
    const outerDist = Math.hypot(vx / 2.25, (vy - 0.12) / 1.92, vz / 1.84);
    const isRim =
      !isSubsurface &&
      (v.region === 1
        ? v.gyrus > 0.52 || outerDist > 0.82
        : v.region === 0 && (outerDist > 0.91 || (v.gyrus > 0.70 && outerDist > 0.81)));
    pool.push({
      x: vx,
      y: vy,
      z: vz,
      nx: v.nx,
      ny: v.ny,
      nz: v.nz,
      gyrus: isSubsurface ? 0.58 + v.gyrus * 0.34 : v.gyrus,
      region: v.region,
      isRim,
      isShell: !isSubsurface,
    });

    // Concentrate extra tangent-aligned samples on convex gyri ridges to sharpen cerebral folds optically
    if (!isSubsurface && v.region === 0 && v.gyrus > 0.62 && (i % 2 === 0 || v.gyrus > 0.78)) {
      const refX = Math.abs(v.ny) < 0.9 ? 0 : 1;
      const refY = Math.abs(v.ny) < 0.9 ? 1 : 0;
      let tx = v.ny * 0 - v.nz * refY;
      let ty = v.nz * refX - v.nx * 0;
      let tz = v.nx * refY - v.ny * refX;
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      const bx = v.ny * tz - v.nz * ty;
      const by = v.nz * tx - v.nx * tz;
      const bz = v.nx * ty - v.ny * tx;
      const ang = ((i * 1.6180339) % 1) * Math.PI * 2;
      const step = 0.015;
      pool.push({
        x: vx + (tx * Math.cos(ang) + bx * Math.sin(ang)) * step,
        y: vy + (ty * Math.cos(ang) + by * Math.sin(ang)) * step,
        z: vz + (tz * Math.cos(ang) + bz * Math.sin(ang)) * step,
        nx: v.nx,
        ny: v.ny,
        nz: v.nz,
        gyrus: Math.min(1, v.gyrus + 0.06),
        region: v.region,
        isRim,
        isShell: true,
      });
    }
  }

  // Track active remaining tail so each unique sampled surface point is allocated once without replacement
  let activeLen = pool.length;

  return {
    sample(randFn: () => number, scaleXY: number, targetHintX?: number, targetHintY?: number) {
      if (activeLen <= 0) {
        activeLen = pool.length;
      }
      let bestIdx = Math.floor(randFn() * activeLen);
      if (targetHintX !== undefined && targetHintY !== undefined && activeLen > 8) {
        let bestDist =
          Math.hypot(pool[bestIdx].x * scaleXY - targetHintX, pool[bestIdx].y * scaleXY - targetHintY);
        for (let k = 0; k < 5; k++) {
          const candIdx = Math.floor(randFn() * activeLen);
          const v = pool[candIdx];
          const dCand = Math.hypot(v.x * scaleXY - targetHintX, v.y * scaleXY - targetHintY);
          if (dCand < bestDist) {
            bestDist = dCand;
            bestIdx = candIdx;
          }
        }
      }
      const chosen = pool[bestIdx];
      // O(1) swap-pop keeps remaining unused vertices packed cleanly in [0 .. activeLen - 1]
      activeLen--;
      pool[bestIdx] = pool[activeLen];
      pool[activeLen] = chosen;

      const jitter = (rand() - 0.5) * 0.004;
      return {
        x: chosen.x * scaleXY + jitter,
        y: chosen.y * scaleXY + jitter,
        z: chosen.z * scaleXY,
        nx: chosen.nx,
        ny: chosen.ny,
        nz: chosen.nz,
        gyrus: chosen.gyrus,
        region: chosen.region,
        isRim: chosen.isRim,
        isShell: chosen.isShell,
      };
    },
  };
}

export function buildPersistentNeuralBuffers(isMobile: boolean): PersistentParticleBuffers {
  const rand = seededRand(19483);
  const brainSampler = createRealAnatomicalBrainPool(isMobile);

  // Total budget: 19,000 desktop / 9,500 mobile — 17,600/8,800 sampled real neuron points + 1,400/700 depth atmosphere
  const scale = isMobile ? 0.5 : 1.0;
  const neuralCount = Math.round(17600 * scale);
  const targetAtmos = Math.round(1400 * scale);
  const total = neuralCount + targetAtmos;

  const brainPositions = new Float32Array(total * 3);
  const brainNormals = new Float32Array(total * 3);
  const internalPositions = new Float32Array(total * 3);
  const expandedPositions = new Float32Array(total * 3);
  const burstVectors = new Float32Array(total * 3);
  const streamPositions = new Float32Array(total * 3);
  const brainColors = new Float32Array(total * 3);
  const netColors = new Float32Array(total * 3);
  const sizeMeta = new Float32Array(total * 4);
  const netMeta = new Float32Array(total * 4);
  const seeds = new Float32Array(total);

  // Chromatic Spatial Intelligence Palette:
  // Emerald & Mint (~40%), Cyan & Sky Blue (~15%), Indigo & Violet (~15%), Pink & Magenta (~10%), Champagne & Amber (~10%), Optical White (~10%)
  const colElectricEmerald = new THREE.Color(STARX_BRAND_TOKENS.brand.electricEmerald);
  const colEmerald = new THREE.Color(STARX_BRAND_TOKENS.brand.emerald);
  const colEmeraldDeep = new THREE.Color(STARX_BRAND_TOKENS.brand.emeraldDeep);
  const colMint = new THREE.Color(STARX_BRAND_TOKENS.brand.mint);
  const colCyan = new THREE.Color(STARX_BRAND_TOKENS.spectral.cyan);
  const colSky = new THREE.Color(STARX_BRAND_TOKENS.spectral.sky);
  const colIndigo = new THREE.Color(STARX_BRAND_TOKENS.spectral.indigo);
  const colViolet = new THREE.Color(STARX_BRAND_TOKENS.spectral.violet);
  const colMagenta = new THREE.Color(STARX_BRAND_TOKENS.spectral.magenta);
  const colPink = new THREE.Color(STARX_BRAND_TOKENS.spectral.pink);
  const colAmber = new THREE.Color(STARX_BRAND_TOKENS.spectral.amber);
  const colChampagne = new THREE.Color(STARX_BRAND_TOKENS.spectral.champagne);
  const colWhite = new THREE.Color(STARX_BRAND_TOKENS.spectral.white);
  const tmpCol = new THREE.Color();

  // Sampled coordinates are already normalized in Hero world bounds; apply only responsive mobile scale
  const brainScale = isMobile ? 0.78 : 1.0;

  const pickBrainColor = (
    isRim: boolean,
    region: 0 | 1 | 2 = 0,
    isShell = true,
    bx = 0,
    by = 0,
    bz = 0,
  ) => {
    const r = rand();
    // Smooth organic spatial lobe weighting so anatomical sulci glow with blended spectral depth
    const lobeFlow = Math.sin(bx * 1.45 + by * 0.95 + bz * 0.85) * 0.11 + (rand() - 0.5) * 0.16;
    const weighted = THREE.MathUtils.clamp(r + lobeFlow * 0.35, 0, 0.9999);

    if (!isShell) {
      // Subsurface internal cortical architecture: emerald/cyan/violet luminous strata
      if (weighted < 0.36) tmpCol.copy(r < 0.5 ? colEmerald : colElectricEmerald);
      else if (weighted < 0.58) tmpCol.copy(r < 0.6 ? colCyan : colSky);
      else if (weighted < 0.80) tmpCol.copy(r < 0.5 ? colViolet : colIndigo);
      else if (weighted < 0.92) tmpCol.copy(colMagenta);
      else tmpCol.copy(colChampagne);
      tmpCol.multiplyScalar(0.86);
      return tmpCol;
    }
    if (region === 2) {
      // Anatomical brainstem: optical white, mint, cyan & subtle indigo taper
      if (r < 0.36) tmpCol.copy(colWhite);
      else if (r < 0.66) tmpCol.copy(colMint);
      else if (r < 0.86) tmpCol.copy(colCyan);
      else tmpCol.copy(colIndigo);
      tmpCol.multiplyScalar(0.72);
      return tmpCol;
    }
    if (region === 1) {
      // Anatomical cerebellum: emerald deep/emerald, violet/indigo folia, magenta & champagne accents
      if (r < 0.40) tmpCol.copy(r < 0.22 ? colEmeraldDeep : colEmerald);
      else if (r < 0.65) tmpCol.copy(r < 0.52 ? colViolet : colIndigo);
      else if (r < 0.82) tmpCol.copy(colCyan);
      else if (r < 0.92) tmpCol.copy(colPink);
      else tmpCol.copy(colChampagne);
      return tmpCol;
    }
    if (isRim) {
      // Delicate spectral contour without turning shell solid white or monochrome green
      if (weighted < 0.40) tmpCol.copy(r < 0.35 ? colElectricEmerald : r < 0.72 ? colEmerald : colMint);
      else if (weighted < 0.56) tmpCol.copy(r < 0.6 ? colCyan : colSky);
      else if (weighted < 0.72) tmpCol.copy(r < 0.55 ? colViolet : colIndigo);
      else if (weighted < 0.82) tmpCol.copy(r < 0.5 ? colMagenta : colPink);
      else if (weighted < 0.91) tmpCol.copy(r < 0.5 ? colChampagne : colAmber);
      else tmpCol.copy(colWhite);
      return tmpCol;
    }
    // Primary Cerebral Gyri:
    // ~40% Emerald/Mint | ~15% Cyan/Blue | ~15% Indigo/Violet | ~10% Pink/Magenta | ~10% Champagne/Amber | ~10% Optical White
    if (weighted < 0.40) {
      if (r < 0.34) tmpCol.copy(colElectricEmerald);
      else if (r < 0.74) tmpCol.copy(colEmerald);
      else tmpCol.copy(colMint);
    } else if (weighted < 0.55) {
      tmpCol.copy(r < 0.62 ? colCyan : colSky);
    } else if (weighted < 0.70) {
      tmpCol.copy(r < 0.48 ? colIndigo : colViolet);
    } else if (weighted < 0.80) {
      tmpCol.copy(r < 0.52 ? colPink : colMagenta);
    } else if (weighted < 0.90) {
      tmpCol.copy(r < 0.64 ? colChampagne : colAmber);
    } else {
      tmpCol.copy(colWhite);
    }
    return tmpCol;
  };

  const writeScatterAndStream = (
    i: number,
    srcPosX: number,
    srcPosY: number,
    srcPosZ: number,
    laneHint: number,
    releaseDelay: number,
    isBrainShell: number,
    brainSize: number,
    netSize: number,
  ) => {
    // Outward 3D trajectory spreading across camera frustum (-6..+5 Z foreground/background triangles)
    const dir = new THREE.Vector3(srcPosX + (rand() - 0.5) * 0.6, srcPosY + (rand() - 0.5) * 0.6, srcPosZ + (rand() - 0.5) * 1.4).normalize();
    const mag = 3.2 + rand() * 8.5;
    burstVectors[i * 3] = dir.x * mag;
    burstVectors[i * 3 + 1] = dir.y * mag;
    burstVectors[i * 3 + 2] = dir.z * mag;

      // Organized laminar Energy Fibres inflow stream (matches Ambrel fanPos lanes for A06 seamless handoff)
    const u = rand();
    const x = THREE.MathUtils.lerp(-6.4, 6.4, u);
    const lane = (laneHint % 12) + (rand() - 0.5) * 0.42;
    const laneNorm = lane / 12 - 0.5;
    const fanWave =
      Math.sin(u * 4.5 + laneNorm * 3.1) * (0.38 + u * 0.22) +
      Math.cos(u * 2.1 - laneNorm * 2.4) * 0.19;
    streamPositions[i * 3] = x;
    streamPositions[i * 3 + 1] = laneNorm * 1.9 + fanWave - 0.14;
    streamPositions[i * 3 + 2] = (rand() - 0.5) * 1.15;

    sizeMeta[i * 4] = brainSize;
    sizeMeta[i * 4 + 1] = netSize;
    sizeMeta[i * 4 + 2] = THREE.MathUtils.clamp(releaseDelay, 0.0, 0.92);
    sizeMeta[i * 4 + 3] = isBrainShell;
  };

  let idx = 0;

  // =========================================================================
  // 1..4 REAL 3D ALIEN NEURON NETWORK CORE GEOMETRY (4 Biological Strata)
  // Sampled offline from CC-BY-4.0 model by 3dhdscan into triangular particles
  // Layers: 0 = nucleus & soma, 1 = dendritic trunks, 2 = synaptic boutons, 3 = tertiary filaments
  // =========================================================================
  const neuronSamples = decodeAlienNeuronSamples();
  const regionCols = NEURAL_NODES.slice(0, 11).map((n) => new THREE.Color(n.colorHex));
  const intScale = isMobile ? 0.66 : 1.0;
  const expScale = isMobile ? EXPLORER_MOBILE_SCALE : EXPLORER_DESKTOP_SCALE;

  for (let i = 0; i < neuralCount && idx < total; i++, idx++) {
    const s = neuronSamples[i % neuronSamples.length];
    const ex = s.x * expScale;
    const ey = s.y * expScale;
    const ez = s.z * expScale;
    const rWorld = Math.hypot(s.x, s.y, s.z);
    const rNorm = Math.min(1, rWorld / 2.75);
    const intFold = THREE.MathUtils.lerp(0.84, 0.56, rNorm);
    const ix = s.x * intScale * intFold;
    const iy = s.y * intScale * intFold;
    const iz = s.z * intScale * intFold;

    internalPositions[idx * 3] = ix;
    internalPositions[idx * 3 + 1] = iy;
    internalPositions[idx * 3 + 2] = iz;
    expandedPositions[idx * 3] = ex;
    expandedPositions[idx * 3 + 1] = ey;
    expandedPositions[idx * 3 + 2] = ez;

    const b = brainSampler.sample(rand, brainScale, ix * 1.15, iy * 1.15);
    brainPositions[idx * 3] = b.x;
    brainPositions[idx * 3 + 1] = b.y;
    brainPositions[idx * 3 + 2] = b.z;
    brainNormals[idx * 3] = b.nx;
    brainNormals[idx * 3 + 1] = b.ny;
    brainNormals[idx * 3 + 2] = b.nz;
    const bc = pickBrainColor(b.isRim, b.region, b.isShell, b.x, b.y, b.z);
    brainColors[idx * 3] = bc.r;
    brainColors[idx * 3 + 1] = bc.g;
    brainColors[idx * 3 + 2] = bc.b;
    const bIsShellGyrus = (b.isShell ? 1.0 : 0.0) + b.gyrus * 0.9;
    const bSize = (!b.isShell ? 90 : b.region === 2 ? 84 : b.isRim ? 102 : 106) + rand() * 52;

    const regCol = regionCols[s.region] || colEmerald;
    const crossCol = regionCols[s.crossRegion] || regCol;
    const isBridge = s.crossRegion !== s.region && s.crossRegion > 0;
    const depthShade = 0.80 + 0.24 * Math.max(-0.5, Math.min(1.0, s.nz * 0.65 + s.ny * 0.25));

    let netSize = 28;
    let releaseDelay = 0.5;
    let packedCluster = s.region;
    let sigOrder = 0;
    let roleDec = 1.0;

    if (s.layer === 0) {
      const isNucleus = rWorld < 0.24;
      const roll = rand();
      if (isNucleus) {
        tmpCol
          .copy(roll < 0.40 ? colElectricEmerald : roll < 0.78 ? colEmerald : colWhite)
          .multiplyScalar(0.56 * depthShade);
      } else {
        tmpCol.copy(roll < 0.48 ? colElectricEmerald : roll < 0.78 ? colMint : colWhite);
        if (s.pathT > 0.45) tmpCol.lerp(crossCol, 0.34);
        tmpCol.multiplyScalar(0.68 * depthShade);
      }
      netSize = (isNucleus ? 36 : 42) + s.branchHint * 18 + rand() * 18;
      releaseDelay = 0.70 + (1 - s.pathT) * 0.16 + rand() * 0.04;
      packedCluster = 0;
      roleDec = 0.0;
    } else if (s.layer === 1) {
      const proximalMix = Math.max(0, 1 - s.pathT / 0.22);
      // Distinct regional identity along dendritic trunk + emerald joining bridges
      tmpCol.copy(regCol);
      if (isBridge) tmpCol.lerp(crossCol, 0.38);
      if (proximalMix > 0) tmpCol.lerp(colEmerald, proximalMix * 0.38);
      tmpCol.multiplyScalar(depthShade * (0.96 + 0.18 * s.branchHint));

      netSize = (54 + s.branchHint * 34 + rand() * 24) * (isMobile ? 0.88 : 1.0);
      releaseDelay = 0.42 + (1 - s.pathT) * 0.26 + rand() * 0.05;
      // Proximal stems attach to core (0 -> region) while outer/cross branches respond to both bridged trunks
      packedCluster = s.pathT < 0.24 ? s.region : s.region * 100 + s.crossRegion;
      const waveSeq = ((s.region - 1 + 10) % 3) + 1;
      sigOrder = ((s.region * 7) % 10) * 0.075;
      roleDec = 1.0 + (isBridge ? 4 : waveSeq) * 0.1;
    } else if (s.layer === 2) {
      const isMajor = s.branchHint > 0.68;
      const roll = rand();
      tmpCol.copy(regCol).lerp(roll < 0.65 ? colWhite : colEmerald, isMajor ? 0.24 : 0.14);
      tmpCol.multiplyScalar((isMajor ? 1.04 : 0.94) * depthShade);

      netSize = ((isMajor ? 56 : 44) + rand() * (isMajor ? 28 : 20)) * (isMobile ? 0.90 : 1.0);
      releaseDelay = 0.28 + (1 - s.pathT) * 0.24 + rand() * 0.05;
      packedCluster = s.region;
      roleDec = 2.0;
    } else {
      // Unifying emerald + cross-region tendrils connecting the 11 spectral modules
      tmpCol.copy(regCol).lerp(crossCol, 0.44).lerp(isBridge ? colEmerald : colMint, 0.26);
      tmpCol.multiplyScalar((0.96 + (1.0 - s.pathT * 0.35) * 0.22) * depthShade);

      netSize = (40 + rand() * 20) * (isMobile ? 0.90 : 1.0);
      releaseDelay = 0.08 + (1 - s.pathT) * 0.24 + rand() * 0.05;
      packedCluster = isBridge ? s.region * 100 + s.crossRegion : s.region;
      sigOrder = (s.region % 5) * 0.14;
      roleDec = isBridge ? 3.1 : 3.0;
    }

    netColors[idx * 3] = tmpCol.r;
    netColors[idx * 3 + 1] = tmpCol.g;
    netColors[idx * 3 + 2] = tmpCol.b;

    writeScatterAndStream(idx, ex, ey, ez, s.region % 10, releaseDelay, bIsShellGyrus, bSize, netSize);
    seeds[idx] = rand();
    netMeta[idx * 4] = packedCluster;
    netMeta[idx * 4 + 1] = s.pathT;
    netMeta[idx * 4 + 2] = sigOrder;
    netMeta[idx * 4 + 3] = roleDec;
  }

  // =========================================================================
  // 5. MULTI-DEPTH ATMOSPHERIC FIELD (~1,000 tiny outlined triangles)
  // Foreground drift + midground field + distant stationary stars, leaving headline clear
  // =========================================================================
  for (; idx < total; idx++) {
    const stratumRoll = rand();
    // 26% foreground drift, 42% midground, 32% distant background
    const depthTier = stratumRoll < 0.26 ? 2 : stratumRoll < 0.68 ? 1 : 0;

    let ax = (rand() - 0.5) * (isMobile ? 7.2 : 13.8);
    let ay = (rand() - 0.5) * (isMobile ? 10.6 : 8.4);
    // Keep desktop left copy + CTA area serene and clear of busy foreground clutter
    if (!isMobile && depthTier >= 1 && ax < -0.55 && Math.abs(ay) < 2.3) {
      ax = Math.abs(ax) * 1.45 + 0.35;
    }

    const az =
      depthTier === 2
        ? 2.0 + rand() * 2.1
        : depthTier === 1
          ? -1.6 + rand() * 3.2
          : -6.0 + rand() * 3.8;

    brainPositions[idx * 3] = ax;
    brainPositions[idx * 3 + 1] = ay;
    brainPositions[idx * 3 + 2] = az;
    // Pack depth layer into normal.z [0.15 far, 0.55 mid, 1.0 near] for shader drift & alpha parallax
    brainNormals[idx * 3] = 0;
    brainNormals[idx * 3 + 1] = 0;
    brainNormals[idx * 3 + 2] = depthTier === 2 ? 1.0 : depthTier === 1 ? 0.55 : 0.15;
    internalPositions[idx * 3] = ax;
    internalPositions[idx * 3 + 1] = ay;
    internalPositions[idx * 3 + 2] = az;
    expandedPositions[idx * 3] = ax * 1.1;
    expandedPositions[idx * 3 + 1] = ay * 1.1;
    expandedPositions[idx * 3 + 2] = az * 1.1;

    const colPick = rand();
    const col =
      colPick < 0.40
        ? colMint
        : colPick < 0.60
          ? colCyan
          : colPick < 0.78
            ? colViolet
            : colPick < 0.90
              ? colMagenta
              : colChampagne;
    const ambScale = depthTier === 2 ? 0.54 : depthTier === 1 ? 0.36 : 0.22;
    brainColors[idx * 3] = col.r * ambScale;
    brainColors[idx * 3 + 1] = col.g * ambScale;
    brainColors[idx * 3 + 2] = col.b * ambScale;
    netColors[idx * 3] = col.r * 0.32;
    netColors[idx * 3 + 1] = col.g * 0.32;
    netColors[idx * 3 + 2] = col.b * 0.32;

    const atmosSize =
      depthTier === 2 ? 52 + rand() * 30 : depthTier === 1 ? 36 + rand() * 22 : 24 + rand() * 16;

    writeScatterAndStream(
      idx,
      ax,
      ay,
      az,
      idx % 10,
      rand() * 0.16,
      depthTier === 2 ? 0.9 : depthTier === 1 ? 0.5 : 0.15,
      atmosSize,
      26 + rand() * 22,
    );
    seeds[idx] = rand();
    netMeta[idx * 4] = -1;
    netMeta[idx * 4 + 1] = rand();
    netMeta[idx * 4 + 2] = 0;
    netMeta[idx * 4 + 3] = 4.0;
  }

  return {
    total,
    brainPositions,
    brainNormals,
    internalPositions,
    expandedPositions,
    burstVectors,
    streamPositions,
    brainColors,
    netColors,
    sizeMeta,
    netMeta,
    seeds,
  };
}
