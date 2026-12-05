"use client";

import { memo, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { ArrowDownToLine, ArrowUpRight, ChevronDown, RotateCcw } from "lucide-react";
import { GlassButton } from "@/components/ui/GlassButton";
import { OpticalScene } from "@/components/optical/OpticalScene";
import { OpticalSurface } from "@/components/optical/OpticalSurface";
import {
  defaultOpticalLighting, opticalMaterials, opticalQuality, paletteTokens,
  type OpticalEnvironment, type OpticalLighting, type OpticalMaterial, type OpticalPreset,
  type OpticalQuality, type OpticalShape, type OpticalStats, type OpticalView, type OpticalVolume,
} from "@/lib/optical/materials";
import styles from "./studio.module.css";

const defaultPreset: OpticalPreset = "Signature Liquid";
const shapes: OpticalShape[] = ["slab", "lens", "capsule", "sphere", "sculpture", "mesh"];
const diagnostics: OpticalView[] = ["material", "normals", "depth", "thickness", "refraction", "fresnel"];
const environmentLabels: Record<OpticalEnvironment, string> = {
  atelier: "Atelier", grid: "Calibration grid", horizon: "Jade horizon", image: "StarX environment image",
};

type NumericProperty = Exclude<keyof OpticalMaterial, "absorption">;
const opticalControls: Array<[NumericProperty, string, number, number, number]> = [
  ["refraction", "Refraction intensity", 0, 2.6, 0.01],
  ["ior", "Refractive index", 1.03, 2.1, 0.01],
  ["thickness", "Optical thickness (px)", 4, 116, 1],
  ["transmission", "Transmission", 0, 1, 0.01],
  ["roughness", "Roughness", 0.035, 1, 0.005],
  ["density", "Absorption density", 0, 2.5, 0.01],
  ["reflection", "Reflection intensity", 0, 2, 0.01],
  ["curvature", "Surface curvature", 0, 1, 0.01],
  ["dispersion", "Chromatic dispersion", 0, 0.045, 0.001],
  ["deformation", "Surface deformation", 0, 1, 0.01],
  ["lighting", "Lighting response", 0, 2, 0.01],
  ["environment", "Environment reflection", 0, 2, 0.01],
];

const lightControls: Array<[keyof OpticalLighting, string, number, number]> = [
  ["key", "Key light", 0, 2],
  ["rim", "Silver-mint rim", 0, 2],
  ["bounce", "Emerald bounce", 0, 2],
  ["ambient", "Ambient", 0, 1],
  ["azimuth", "Key direction", -1, 1],
  ["caustics", "Projected caustic", 0, 0.4],
];

function Select({ label, value, change, children }: {
  label: string; value: string; change: (value: string) => void; children: ReactNode;
}) {
  const id = useId();
  return (
    <div className={styles.select}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => change(event.target.value)}>{children}</select>
    </div>
  );
}

function Slider({ label, value, min, max, step = 0.01, change }: {
  label: string; value: number; min: number; max: number; step?: number; change: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className={styles.slider}>
      <label htmlFor={id}>{label}</label>
      <span aria-hidden="true">{step === 1 ? value : value.toFixed(step < 0.01 ? 3 : 2)}</span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => change(event.target.valueAsNumber)} />
    </div>
  );
}

interface PreviewProps {
  material: OpticalMaterial;
  shape: OpticalShape;
  morph: number;
}

const Preview = memo(function Preview({ material, shape, morph }: PreviewProps) {
  const [menu, setMenu] = useState(false);
  const [pressed, setPressed] = useState(false);

  return (
    <div className={styles.preview}>
      <OpticalSurface as="nav" className={styles.previewNav} aria-label="Sample glass navigation"
        optics={{ material: "Architectural Glass", shape: "capsule", radius: 22 }}>
        <span className={styles.previewName} data-optical-label="">StarX Flow</span>
        <div className={styles.menuContainer}>
          <GlassButton size="sm" opticalMaterial="Metallic Optical Glass"
            aria-expanded={menu} aria-controls="optical-preview-menu" onClick={() => setMenu(!menu)}>
            Preview <ChevronDown size={14} />
          </GlassButton>
          {menu && (
            <OpticalSurface as="section" id="optical-preview-menu" className={styles.previewMenu}
              aria-label="Preview menu" optics={{ material: "Frosted Liquid", layer: 5, elevation: 26 }}>
              <button type="button" onClick={() => setMenu(false)}>Close preview</button>
            </OpticalSurface>
          )}
        </div>
      </OpticalSurface>

      <div className={styles.display}>
        <OpticalSurface as="article" className={styles.previewCard} optics={{ material, shape: "slab", elevation: 12 }}>
          <div data-optical-label="" className={styles.cardLabel}>
            <h2>Surface sample</h2>
            <p>Move the pointer or press to deform the glass.</p>
          </div>
          <GlassButton size="sm" magneticStrength="low" opticalMaterial="Crystal Glass" aria-pressed={pressed}
            onClick={() => setPressed(!pressed)}>
            {pressed ? "Active" : "Try the glass button"} <ArrowUpRight size={14} />
          </GlassButton>
        </OpticalSurface>
        <div className={styles.objectWrap}>
          <OpticalSurface as="figure" aria-label={`Volumetric ${shape} sample`} className={styles.object}
            optics={{ material, shape, morphTo: shape === "sculpture" ? "sphere" : "sculpture", morph, radius: 42, elevation: 18 }} />
          <span data-optical-label="" className={styles.shapeLabel}>{shape}</span>
        </div>
      </div>

      <section aria-label="Absorption by thickness" className={styles.thickness}>
        {[12, 36, 70].map((thickness) => (
          <OpticalSurface key={thickness} className={styles.tile} optics={{ material: { ...material, thickness }, radius: 14 }}>
            <span data-optical-label="">{thickness} px</span>
          </OpticalSurface>
        ))}
      </section>

      <OpticalSurface as="aside" aria-label="Sample floating glass panel" className={styles.floatPanel}
        optics={{ material: "Frosted Liquid", shape: "capsule", layer: 2, elevation: 20 }}>
        <span data-optical-label="">Frosted panel</span>
      </OpticalSurface>
    </div>
  );
});

function PerformanceReadout({ stats, live }: { stats: OpticalStats | null; live: boolean }) {
  return (
    <dl className={styles.stats} aria-label="Rendering performance">
      <div><dt>Render resolution</dt><dd>{stats ? `${stats.width} × ${stats.height}` : "—"}</dd></div>
      <div><dt>Surfaces / draw calls</dt><dd>{stats ? `${stats.surfaces} / ${stats.drawCalls}` : "—"}</dd></div>
      <div><dt>CPU submission</dt><dd>{stats ? `${stats.cpuMs.toFixed(1)} ms` : "—"}</dd></div>
      <div><dt>GPU time</dt><dd>{stats?.gpuMs != null ? `${stats.gpuMs.toFixed(1)} ms` : "Unavailable"}</dd></div>
      <div><dt>{live ? "Frame interval" : "Last frame interval"}</dt><dd>{stats?.frameMs != null ? `${stats.frameMs.toFixed(1)} ms` : "—"}</dd></div>
    </dl>
  );
}

export function OpticalStudio() {
  const [preset, setPreset] = useState(defaultPreset);
  const [material, setMaterial] = useState<OpticalMaterial>(opticalMaterials[defaultPreset]);
  const [quality, setQuality] = useState<OpticalQuality>("Balanced");
  const [environment, setEnvironment] = useState<OpticalEnvironment>("atelier");
  const [shape, setShape] = useState<OpticalShape>("sphere");
  const [view, setView] = useState<OpticalView>("material");
  const [morph, setMorph] = useState(0);
  const [meshVolume, setMeshVolume] = useState<OpticalVolume>();
  const [lighting, setLighting] = useState(defaultOpticalLighting);
  const [stats, setStats] = useState<OpticalStats | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [status, setStatus] = useState<"ready" | "fallback" | "recovering" | "starting">("starting");

  const sceneSettings = useMemo(() => ({
    quality, environment, view, lighting, animate: measuring, onStats: setStats,
    backdropImage: environment === "image" ? "/assets/starx_clean_env.webp" : undefined,
    meshVolume,
  }), [quality, environment, view, lighting, measuring, meshVolume]);

  useEffect(() => {
    if (shape !== "mesh" || meshVolume) return;
    let cancelled = false;
    void Promise.all([import("three"), import("@/lib/optical/meshVolume")]).then(([three, { bakeOpticalVolume }]) => {
      if (cancelled) return;
      const gem = new three.IcosahedronGeometry(1, 0);
      try {
        setMeshVolume(bakeOpticalVolume(gem));
      } finally {
        gem.dispose();
      }
    }).catch(() => setShape((current) => current === "mesh" ? "sphere" : current));
    return () => { cancelled = true; };
  }, [shape, meshVolume]);

  useEffect(() => {
    if (!measuring) return;
    const timeout = window.setTimeout(() => setMeasuring(false), 5000);
    return () => window.clearTimeout(timeout);
  }, [measuring]);

  function choosePreset(value: OpticalPreset) {
    setPreset(value);
    setMaterial(opticalMaterials[value]);
  }

  function reset() {
    choosePreset(defaultPreset);
    setQuality("Balanced");
    setEnvironment("atelier");
    setShape("sphere");
    setView("material");
    setMorph(0);
    setLighting(defaultOpticalLighting);
    setMeasuring(false);
  }

  function exportPreset() {
    const file = new Blob([JSON.stringify({ name: preset, material, environment, lighting, shape, morph, quality }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "starx-optical-material.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className={styles.studio}>
      <header className={styles.header}>
        <div>
          <p>Development lab</p>
          <h2>StarX Optical Studio</h2>
        </div>
        <div className={styles.headerActions}>
          <button type="button" onClick={reset}><RotateCcw size={16} /> Restore defaults</button>
          <button type="button" onClick={exportPreset}><ArrowDownToLine size={16} /> Export preset</button>
        </div>
      </header>

      <div className={styles.workspace}>
        <section className={styles.stage} aria-label="Optical material preview">
          <div className={styles.stageHeader}>
            <p role="status">{{
              starting: "Initializing WebGL 2", ready: "WebGL 2 · Live optics",
              fallback: "Solid surfaces · WebGL 2 unavailable", recovering: "Solid surfaces · Restoring WebGL 2",
            }[status]}</p>
            <button type="button" disabled={status !== "ready" || measuring} onClick={() => setMeasuring(true)}>
              {measuring ? "Measuring…" : "Measure for 5 seconds"}
            </button>
          </div>
          <OpticalScene aria-label="Shared optical canvas and samples" className={styles.scene}
            settings={sceneSettings} onOpticalStatus={setStatus}>
            <Preview material={material} shape={shape} morph={morph} />
          </OpticalScene>
          <PerformanceReadout stats={stats} live={measuring} />
        </section>

        <aside className={styles.controls} aria-label="Optical material controls">
          <fieldset>
            <legend>Scene</legend>
            <Select label="Material preset" value={preset} change={(value) => choosePreset(value as OpticalPreset)}>
              {Object.keys(opticalMaterials).map((key) => <option key={key}>{key}</option>)}
            </Select>
            <Select label="Environment" value={environment} change={(value) => setEnvironment(value as OpticalEnvironment)}>
              {Object.entries(environmentLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </Select>
            <Select label="Geometry" value={shape} change={(value) => setShape(value as OpticalShape)}>
              {shapes.map((key) => <option key={key}>{key}</option>)}
            </Select>
            <Select label="Diagnostic view" value={view} change={(value) => setView(value as OpticalView)}>
              {diagnostics.map((key) => <option key={key}>{key}</option>)}
            </Select>
            <Select label="Render quality" value={quality} change={(value) => setQuality(value as OpticalQuality)}>
              {Object.keys(opticalQuality).map((key) => <option key={key}>{key}</option>)}
            </Select>
            <Slider label="Shape morph" value={morph} min={0} max={1} change={setMorph} />
          </fieldset>
          <fieldset>
            <legend>Material</legend>
            <Select label="Absorption colour" value={material.absorption}
              change={(value) => setMaterial((current) => ({ ...current, absorption: value as OpticalMaterial["absorption"] }))}>
              {paletteTokens.map((colour) => <option key={colour}>{colour}</option>)}
            </Select>
            {opticalControls.map(([key, label, min, max, step]) => (
              <Slider key={key} label={label} value={material[key] ?? 1} min={min} max={max} step={step}
                change={(value) => setMaterial((current) => ({ ...current, [key]: value }))} />
            ))}
          </fieldset>
          <fieldset>
            <legend>Lighting</legend>
            {lightControls.map(([key, label, min, max]) => (
              <Slider key={key} label={label} value={lighting[key]} min={min} max={max}
                change={(value) => setLighting((current) => ({ ...current, [key]: value }))} />
            ))}
          </fieldset>
        </aside>
      </div>
    </div>
  );
}
