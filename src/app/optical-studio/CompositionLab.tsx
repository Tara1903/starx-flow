"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "motion/react";
import { ChevronDown, Layers3, RotateCcw, X } from "lucide-react";
import { GlassButton } from "@/components/ui/GlassButton";
import { GlassModal } from "@/components/ui/GlassModal";
import { OpticalBackdrop } from "@/components/optical/OpticalBackdrop";
import { OpticalScene } from "@/components/optical/OpticalScene";
import { OpticalSurface } from "@/components/optical/OpticalSurface";
import { RefractiveNavigation } from "@/components/optical/RefractiveNavigation";
import { elevation, lightingPresets } from "@/lib/design/foundation";
import { spatialMotion, useSpatialChoreography } from "@/lib/motion/SpatialChoreography";
import { useOpticalScene } from "@/components/optical/OpticalContext";
import {
  opticalMaterials, opticalQuality, type OpticalMaterial, type OpticalQuality, type OpticalStats, type OpticalView,
} from "@/lib/optical/materials";
import styles from "./designStudio.module.css";

const entries = [
  { id: "overview", label: "Overview" },
  { id: "workflow", label: "Workflows" },
  { id: "inbox", label: "Inbox" },
];
const displays: Record<OpticalView, string> = {
  material: "Material", normals: "Surface normals", depth: "Surface depth", thickness: "Optical thickness",
  refraction: "Refraction vectors", fresnel: "Fresnel", "scene-colour": "Scene colour", "scene-depth": "Scene depth", layers: "Layer compositing",
};
const mainMaterial: OpticalMaterial = { ...opticalMaterials["Architectural Glass"], thickness: 26, density: 0.38, refraction: 1.85, curvature: 0.6 };
const middleMaterial: OpticalMaterial = { ...opticalMaterials["Volumetric Emerald"], refraction: 1.3, roughness: 0.15, thickness: 53 };
const topMaterial: OpticalMaterial = { ...opticalMaterials["Crystal Glass"], refraction: 0.9, density: 0.14, thickness: 29 };

function PreviewContent() {
  return (
    <div className={styles.source}>
      <section className={styles.sourceIntro} data-preview-section="overview">
        <p className="sx-type-technical" data-optical-capture="text">WORKSPACE PREVIEW</p>
        <h2 data-optical-capture="text">Every conversation, in one place.</h2>
        <p className={styles.sourceLead} data-optical-capture="text">Follow a booking from first message to confirmed appointment.</p>
      </section>
      <div className={styles.sourceCards} data-preview-section="workflow">
        <article data-optical-capture="box">
          <p data-optical-capture="text">OPERATIONS</p>
          <h3 data-optical-capture="text">24 appointments</h3>
          <p data-optical-capture="text">Confirmed this week</p>
        </article>
        <article data-optical-capture="box">
          <p data-optical-capture="text">INBOX</p>
          <h3 data-optical-capture="text">08 open threads</h3>
          <p data-optical-capture="text">Awaiting a reply</p>
        </article>
      </div>
      {/* This same-origin image also supplies the registered capture. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img data-optical-capture="image" className={styles.sourceImage} src="/assets/starx_clean_env.webp"
        alt="Emerald studio interior with a sculpted glass arch" />
      <section className={styles.sourceIntro} data-preview-section="inbox">
        <p className="sx-type-technical" data-optical-capture="text">RECENT ACTIVITY</p>
        <h2 data-optical-capture="text">The next step is clear.</h2>
        <div className={styles.sourceActivity} data-optical-capture="box">
          <p data-optical-capture="text">09:18 · Booking confirmed</p>
          <p data-optical-capture="text">09:14 · Customer replied</p>
          <p data-optical-capture="text">08:56 · Confirmation sent</p>
        </div>
      </section>
    </div>
  );
}

function MenuSample({ close, openDialog, duration }: { close: () => void; openDialog: () => void; duration: number }) {
  const scene = useOpticalScene();
  const reduced = useReducedMotion();
  return (
    <motion.div className={styles.menuMotion} initial={reduced ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ ...spatialMotion.reveal, duration: reduced ? 0 : duration }} onUpdate={scene?.invalidate}>
      <OpticalSurface as="section" aria-label="Workspace menu" className={styles.megaMenu + " refractive-menu"}
        optics={{ material: "Frosted Liquid", layer: 5, elevation: elevation.overlay }}>
        <div data-optical-label="">
          <strong>Workspace</strong>
          <p>Manage inboxes, appointments and automation.</p>
          <GlassButton size="sm" variant="secondary" onClick={openDialog}>Open optical dialog</GlassButton>
        </div>
        <GlassButton size="sm" variant="secondary" onClick={close} aria-label="Close workspace menu"><X size={16} /></GlassButton>
      </OpticalSurface>
    </motion.div>
  );
}

function LayerSample({ animated, stiffness, damping, placement }: {
  animated: boolean; stiffness: number; damping: number; placement: "top" | "bottom";
}) {
  const thickness = useSpring(22, { stiffness, damping, mass: 0.8 });
  const curvature = useTransform(thickness, [22, 74], [0.2, 0.9]);
  const shape = useTransform(thickness, [22, 74], [0, 0.85]);
  const lift = useTransform(thickness, [22, 74], [24, 54]);
  const roughness = useTransform(thickness, [22, 74], [0.08, 0.32]);
  const density = useTransform(thickness, [22, 74], [0.15, 0.85]);
  const refraction = useTransform(thickness, [22, 74], [0.85, 2.3]);
  const transmission = useTransform(thickness, [22, 74], [0.97, 0.83]);
  const reflection = useTransform(thickness, [22, 74], [0.5, 1.12]);
  useEffect(() => { thickness.set(animated ? 74 : 22); }, [animated, thickness]);
  const motionChannels = useMemo(() => ({ thickness, curvature, morph: shape, elevation: lift, roughness, density, refraction, transmission, reflection }),
    [thickness, curvature, shape, lift, roughness, density, refraction, transmission, reflection]);

  return (
    <div className={`${styles.layerStack} ${styles[placement]}`} aria-label="Three overlapping optical volumes">
      <OpticalSurface as="article" className={styles.layerBack}
        optics={{ material: mainMaterial, elevation: elevation.surface, layer: 0 }}>
        <span data-optical-label="">Architectural</span>
      </OpticalSurface>
      <OpticalSurface as="article" className={styles.layerMiddle}
        optics={{ material: middleMaterial, elevation: elevation.floating, layer: 1 }}>
        <span data-optical-label="">Volumetric</span>
      </OpticalSurface>
      <OpticalSurface as="article" className={styles.layerFront}
        optics={{ material: topMaterial, shape: "lens", morphTo: "sculpture", elevation: elevation.showcase, layer: 3, motion: motionChannels }}>
        <span data-optical-label="">Crystal</span>
      </OpticalSurface>
    </div>
  );
}

export function CompositionLab() {
  const viewport = useRef<HTMLDivElement>(null);
  const [profile, setProfile] = useState("desktop");
  const [placement, setPlacement] = useState<"top" | "bottom">("top");
  const [quality, setQuality] = useState<OpticalQuality>("Balanced");
  const [view, setView] = useState<OpticalView>("material");
  const [lighting, setLighting] = useState<keyof typeof lightingPresets>("Editorial soft");
  const [layers, setLayers] = useState(4);
  const [stats, setStats] = useState<OpticalStats | null>(null);
  const [active, setActive] = useState("overview");
  const [expanded, setExpanded] = useState(false);
  const [dialog, setDialog] = useState(false);
  const reduced = useReducedMotion();
  const [animated, setAnimated] = useState(false);
  const [solid, setSolid] = useState(false);
  const [stiffness, setStiffness] = useState(220);
  const [damping, setDamping] = useState(27);
  const [duration, setDuration] = useState(0.26);
  const [shownLayers, setShownLayers] = useState(true);
  const direction = useSpring(lightingPresets[lighting].azimuth, { stiffness, damping });
  useEffect(() => { direction.set(animated ? 0.76 : lightingPresets[lighting].azimuth); }, [animated, direction, lighting]);
  const { progress } = useSpatialChoreography({ container: viewport, stiffness, damping });
  const settings = useMemo(() => ({
    quality, view, layerLimit: layers, lighting: lightingPresets[lighting], lightMotion: direction, solid, onStats: setStats,
  }), [quality, view, layers, lighting, direction, solid]);

  function selectSection(id: string) {
    setActive(id);
    const scroll = viewport.current;
    const destination = scroll?.querySelector(`[data-preview-section="${id}"]`);
    if (!scroll || !destination) return;
    const local = scroll.scrollTop + destination.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
    scroll.scrollTo({ top: Math.max(0, local - 86), behavior: reduced ? "instant" : "smooth" });
  }

  function reset() {
    setProfile("desktop");
    setPlacement("top");
    setQuality("Balanced");
    setView("material");
    setLighting("Editorial soft");
    setLayers(4);
    setActive("overview");
    setExpanded(false);
    setDialog(false);
    setAnimated(false);
    setSolid(false);
    setShownLayers(true);
    setStiffness(220);
    setDamping(27);
    setDuration(0.26);
    if (viewport.current) viewport.current.scrollTop = 0;
  }

  return (
    <section className={styles.lab} aria-label="Live optical composition">
      <div className={styles.labStage}>
        <header className={styles.labHeader}>
          <div>
            <h2 className="sx-type-feature">Scroll-refracting navigation</h2>
            <p className="sx-type-support">Scroll the preview to move the text, image and cards through the lens.</p>
          </div>
          <button className="sx-control" onClick={reset} title="Reset composition"><RotateCcw size={17} aria-label="Reset composition" /></button>
        </header>
        <div className={styles.device} data-preview={profile}>
          <OpticalScene className={styles.composition} data-testid="composition-scene" settings={settings}
            backdrop={<OpticalBackdrop viewportRef={viewport} label="Scrollable product preview"><PreviewContent /></OpticalBackdrop>}>
            <motion.div className={styles.progress} style={{ scaleX: progress }} />
            <RefractiveNavigation items={entries} active={active} onSelect={selectSection} placement={placement} label="Refractive workspace navigation">
              <GlassButton size="sm" variant="ghost" aria-label="Workspace menu" aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}><ChevronDown size={16} /></GlassButton>
              {expanded && <MenuSample close={() => setExpanded(false)} openDialog={() => setDialog(true)} duration={duration} />}
            </RefractiveNavigation>
            <GlassModal open={dialog} onClose={() => setDialog(false)} title={<span data-optical-label="">Optical dialog</span>}
              optics={{ material: "Metallic Optical Glass", layer: 6, elevation: elevation.overlay }}>
              <div className="p-6">
                <p data-optical-label="">This dialog shares the navigation renderer and keeps keyboard focus in the DOM.</p>
              </div>
            </GlassModal>
            {shownLayers && <LayerSample animated={animated} stiffness={stiffness} damping={damping} placement={placement} />}
          </OpticalScene>
        </div>
        <dl className={styles.renderStats} aria-label="Composition performance">
          <div><dt>Target</dt><dd data-testid="composition-resolution">{stats ? `${stats.width} × ${stats.height}` : "—"}</dd></div>
          <div><dt>Surfaces / layers</dt><dd data-testid="composition-layers">{stats ? `${stats.surfaces} / ${stats.layers}` : "—"}</dd></div>
          <div><dt>Draw calls</dt><dd data-testid="composition-draws">{stats?.drawCalls ?? "—"}</dd></div>
          <div><dt>Capture uploads</dt><dd data-testid="capture-uploads">{stats?.backdropUploads ?? "—"}</dd></div>
          <div><dt>GPU time</dt><dd data-testid="composition-gpu">{stats?.gpuMs == null ? "—" : `${stats.gpuMs.toFixed(1)} ms`}</dd></div>
        </dl>
      </div>
      <div className={styles.labControls}>
        <h2 className="sx-type-feature"><Layers3 size={20} /> Composition</h2>
        <label>Preview viewport<select aria-label="Preview viewport" className="sx-control" value={profile} onChange={(event) => setProfile(event.target.value)}>
          <option value="desktop">Desktop</option><option value="tablet">Tablet</option><option value="phone">Phone</option>
        </select></label>
        <label>Navigation placement<select aria-label="Navigation placement" className="sx-control" value={placement} onChange={(event) => setPlacement(event.target.value as "top" | "bottom")}>
          <option value="top">Top</option><option value="bottom">Bottom</option>
        </select></label>
        <label>Composition quality<select aria-label="Composition quality" className="sx-control" value={quality} onChange={(event) => setQuality(event.target.value as OpticalQuality)}>
          {Object.keys(opticalQuality).map((name) => <option key={name}>{name}</option>)}
        </select></label>
        <label>Composition diagnostic<select aria-label="Composition diagnostic" className="sx-control" value={view} onChange={(event) => setView(event.target.value as OpticalView)}>
          {Object.entries(displays).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Lighting environment<select aria-label="Lighting environment" className="sx-control" value={lighting} onChange={(event) => setLighting(event.target.value as keyof typeof lightingPresets)}>
          {Object.keys(lightingPresets).map((key) => <option key={key}>{key}</option>)}
        </select></label>
        <label>Layer limit<input type="range" min={1} max={5} value={layers} onChange={(event) => setLayers(event.target.valueAsNumber)} /></label>
        <label>Spring stiffness<input type="range" min={100} max={430} value={stiffness} onChange={(event) => setStiffness(event.target.valueAsNumber)} /></label>
        <label>Spring damping<input type="range" min={16} max={52} value={damping} onChange={(event) => setDamping(event.target.valueAsNumber)} /></label>
        <label>Menu motion duration<input type="range" min={0.1} max={0.7} step={0.01} value={duration} onChange={(event) => setDuration(event.target.valueAsNumber)} /></label>
        <label className={styles.toggle}><input type="checkbox" checked={shownLayers} onChange={(event) => setShownLayers(event.target.checked)} /> Show overlapping samples</label>
        <label className={styles.toggle}><input type="checkbox" checked={solid} onChange={(event) => setSolid(event.target.checked)} /> Solid surfaces</label>
        <GlassButton size="sm" variant="primary" aria-pressed={animated} onClick={() => setAnimated(!animated)}>Morph crystal</GlassButton>
      </div>
    </section>
  );
}
