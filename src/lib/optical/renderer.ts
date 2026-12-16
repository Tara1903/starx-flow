import {
  AlwaysDepth, BufferGeometry, Camera, Color, Data3DTexture, DepthTexture, DynamicDrawUsage, GLSL3, HalfFloatType, LinearFilter,
  InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NoBlending, NoColorSpace,
  PlaneGeometry, RedFormat, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, UnsignedByteType, UnsignedIntType,
  Vector2, Vector4, WebGLRenderTarget,
} from "three";
import {
  defaultOpticalLighting, opticalMaterials, opticalQuality, paletteTokens,
  type OpticalMaterial, type OpticalEnvironment, type OpticalLighting, type OpticalQuality, type OpticalShape,
  type OpticalStats, type OpticalSurfaceOptions, type OpticalView, type OpticalVolume,
} from "./materials";
import { backdropFragment, fullScreenVertex, opticalFragment, opticalVertex, presentFragment } from "./shaders";
import { createSpatialRenderer } from "./webgl";
import { createDomBackdrop, type OpticalBackdropSource } from "./domBackdrop";
import { stepSpring, type OpticalMotionValue } from "@/lib/motion/spatial";

export interface OpticalSceneSettings {
  quality: OpticalQuality;
  environment: OpticalEnvironment;
  lighting: OpticalLighting;
  view: OpticalView;
  reducedMotion: boolean;
  animate: boolean;
  backdropImage?: string;
  meshVolume?: OpticalVolume;
  layerLimit?: number;
  lightMotion?: OpticalMotionValue;
  solid?: boolean;
  onStats?: (stats: OpticalStats) => void;
}

export const defaultOpticalSettings: OpticalSceneSettings = {
  quality: "Balanced", environment: "atelier", lighting: defaultOpticalLighting,
  view: "material", reducedMotion: false, animate: false,
};

interface Surface {
  node: HTMLElement;
  options: OpticalSurfaceOptions;
  pressure: number;
  velocity: number;
  x: number;
  y: number;
  morph: number;
  unsubscribe?: () => void;
}

interface TimerQuerySupport {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

const shapeIds: Record<OpticalShape, number> = { slab: 0, lens: 1, capsule: 2, sphere: 3, sculpture: 4, mesh: 5 };
const environments: OpticalEnvironment[] = ["atelier", "grid", "horizon", "image"];
const views: OpticalView[] = ["material", "normals", "depth", "thickness", "refraction", "fresnel", "scene-colour", "scene-depth", "layers"];
const fields = ["aRect", "aClip", "aShape", "aOptics", "aMaterial", "aMotion", "aAbsorption", "aLighting"] as const;
const maxSurfaces = 64;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// All scenes share one compositor tick. Publish DOM state only after every
// visible scene has measured its geometry for the current tick.
type SceneFrame = (now: number) => void;
const scheduled = new Set<SceneFrame>();
const afterMeasurements: Array<() => void> = [];
let frameRequest = 0;
function schedule(draw: SceneFrame) {
  scheduled.add(draw);
  if (frameRequest) return;
  frameRequest = requestAnimationFrame(now => {
    frameRequest = 0;
    const batch = Array.from(scheduled);
    scheduled.clear();
    for (const render of batch) render(now);
    for (const publish of afterMeasurements) publish();
    afterMeasurements.length = 0;
  });
}

function readPalette(element: HTMLElement) {
  const style = getComputedStyle(element);
  return paletteTokens.map((token) => {
    const value = style.getPropertyValue(`--${token}`).trim();
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`Missing optical palette token --${token}`);
    return new Color().setStyle(value, SRGBColorSpace);
  });
}

function makeMaterial(vertexShader: string, fragmentShader: string) {
  return new ShaderMaterial({ vertexShader, fragmentShader, glslVersion: GLSL3, toneMapped: false });
}

function makeScene(geometry: BufferGeometry, material: ShaderMaterial) {
  const scene = new Scene();
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return scene;
}

interface AncestorClip {
  opacity: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function intersectClip(node: HTMLElement, root: HTMLElement, rect: DOMRect, clip: number[], cache: Map<Element, AncestorClip>) {
  let opacity = 1;
  for (let parent = node.parentElement; parent && parent !== root; parent = parent.parentElement) {
    let bounds = cache.get(parent);
    if (!bounds) {
      const style = getComputedStyle(parent);
      const x = style.overflowX !== "visible";
      const y = style.overflowY !== "visible";
      const box = x || y ? parent.getBoundingClientRect() : undefined;
      const left = x && box ? box.left + parent.clientLeft - rect.left : -Infinity;
      const top = y && box ? rect.bottom - box.top - parent.clientTop : Infinity;
      bounds = { opacity: Number(style.opacity), left, right: x ? left + parent.clientWidth : Infinity,
        top, bottom: y ? top - parent.clientHeight : -Infinity };
      cache.set(parent, bounds);
    }
    opacity *= bounds.opacity;
    clip[0] = Math.max(clip[0], bounds.left);
    clip[1] = Math.max(clip[1], bounds.bottom);
    clip[2] = Math.min(clip[2], bounds.right);
    clip[3] = Math.min(clip[3], bounds.top);
  }
  return opacity;
}

export function mountOpticalRenderer(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  initial: OpticalSceneSettings,
  setStatus: (status: "ready" | "fallback" | "recovering") => void,
) {
  const spatial = createSpatialRenderer(canvas, {
    alpha: true, antialias: false, depth: false, powerPreference: "low-power",
  });
  if (!spatial) throw new Error("WebGL 2 is unavailable.");
  const { renderer, context: gl } = spatial;

  let palette: Color[];
  try {
    palette = readPalette(root);
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  renderer.autoClear = false;
  renderer.info.autoReset = false;
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  let timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as TimerQuerySupport | null;
  const makeTarget = () => new WebGLRenderTarget(1, 1, {
    type: gl.getExtension("EXT_color_buffer_float") ? HalfFloatType : UnsignedByteType,
    depthBuffer: true,
    depthTexture: new DepthTexture(1, 1, UnsignedIntType),
    colorSpace: NoColorSpace,
  });
  const target = makeTarget();
  let pair: [WebGLRenderTarget, WebGLRenderTarget] | null = null;
  let dom: ReturnType<typeof createDomBackdrop> = null;
  const quad = new PlaneGeometry(2, 2);
  const backdrop = makeMaterial(fullScreenVertex, backdropFragment);
  const present = makeMaterial(fullScreenVertex, presentFragment);
  const optical = makeMaterial(opticalVertex, opticalFragment);
  function makeBatch() {
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(quad.index);
    geometry.setAttribute("position", quad.attributes.position);
    const attributes = fields.map((field) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(maxSurfaces * 4), 4);
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(field, attribute);
      return attribute;
    });
    geometry.instanceCount = 0;
    return { geometry, attributes, scene: makeScene(geometry, optical) };
  }
  const batches = [makeBatch()];
  const camera = new Camera();
  const environmentScene = makeScene(quad, backdrop);
  const presentScene = makeScene(quad, present);
  backdrop.depthFunc = AlwaysDepth;
  backdrop.blending = NoBlending;
  present.depthTest = present.depthWrite = false;
  present.blending = NoBlending;
  present.depthFunc = optical.depthFunc = AlwaysDepth;
  optical.depthTest = optical.depthWrite = false;
  optical.transparent = true;

  const size = new Vector2();
  const direction = new Vector2();
  const light = new Vector4();
  const common = {
    uPalette: { value: palette }, uSize: { value: size }, uLight: { value: light },
    uDirection: { value: direction }, uEnvironment: { value: 0 },
    uCaustics: { value: 0 }, uTime: { value: 0 },
  };
  backdrop.uniforms = { ...common, uImage: { value: null }, uHasImage: { value: false }, uImageAspect: { value: 1 } };
  Object.assign(backdrop.uniforms, {
    uDom: { value: null }, uHasDom: { value: false }, uDomRect: { value: new Vector4() },
    uDomClip: { value: new Vector4() }, uTransparent: { value: false },
  });
  present.uniforms = {
    uBackdrop: { value: target.texture }, uDepth: { value: target.depthTexture },
    uLinear: { value: false }, uView: { value: 0 },
  };
  // Keep a complete texture bound even when no custom volume is selected.
  const emptyVolume = new Data3DTexture(new Uint8Array([255]), 1, 1, 1);
  emptyVolume.format = RedFormat;
  emptyVolume.needsUpdate = true;
  optical.uniforms = {
    ...common, uBackdrop: { value: target.texture }, uDepth: { value: target.depthTexture },
    uSteps: { value: 28 }, uTaps: { value: 5 }, uBounce: { value: false }, uDispersion: { value: true },
    uView: { value: 0 }, uLayered: { value: false }, uLayerIndex: { value: 0 }, uVolume: { value: emptyVolume }, uHasVolume: { value: false }, uVolumeRange: { value: 0.45 },
  };

  const surfaces = new Map<HTMLElement, Surface>();
  const active = new Set<Surface>();
  const listeners = new AbortController();
  const eventOptions = { passive: true, signal: listeners.signal };
  const forcedColours = matchMedia("(forced-colors: active)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const reducedTransparency = matchMedia("(prefers-reduced-transparency: reduce)");
  const cancellations = { lost: false, failed: false, disposed: false };
  let settings = initial;
  let releaseLight: (() => void) | undefined;
  let inView = false;
  let ready = false;
  let lastSubmission = 0;
  let interactionQuality = initial.quality;
  let settlesUntil = 0;
  let dirtyBackdrop = true;
  let adaptiveScale = 1;
  let renderWidth = 0;
  let renderHeight = 0;
  let buttonDown = false;
  let pointerX = -1;
  let pointerY = -1;
  let pointerInside = false;
  let previous = 0;
  let frameCount = 0;
  let measuredFrames = 0;
  let previousStats = 0;
  let runtimeMs = 0;
  let imageLoad = 0;
  let pendingQuery: WebGLQuery | null = null;
  let gpuMs: number | null = null;
  let cpuMs = 0;
  let cadence: number | null = null;
  let slowFrames = 0;
  let fastFrames = 0;

  renderer.debug.onShaderError = (_context, program, vertex, fragment) => {
    cancellations.failed = true;
    console.error("StarX optical shader failed", gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment));
  };

  function updateImage(url?: string) {
    const generation = ++imageLoad;
    backdrop.uniforms.uImage.value?.dispose();
    backdrop.uniforms.uImage.value = null;
    backdrop.uniforms.uHasImage.value = false;
    if (!url) return;
    const source = new URL(url, window.location.href);
    if (source.origin !== window.location.origin) return;
    new TextureLoader().load(source.href, (texture) => {
      if (generation !== imageLoad || cancellations.disposed) {
        texture.dispose();
        return;
      }
      texture.colorSpace = SRGBColorSpace;
      backdrop.uniforms.uImage.value = texture;
      backdrop.uniforms.uImageAspect.value = texture.image.width / texture.image.height;
      backdrop.uniforms.uHasImage.value = true;
      dirtyBackdrop = true;
      invalidate();
    }, undefined, () => { /* The studio keeps its procedural backdrop if the image is unavailable. */ });
  }

  function updateVolume(volume?: OpticalVolume) {
    const current = optical.uniforms.uVolume.value;
    if (current !== emptyVolume) current.dispose();
    if (!volume || volume.resolution < 16 || volume.resolution > 32
      || volume.data.length !== volume.resolution ** 3 || volume.distanceRange <= 0) {
      optical.uniforms.uVolume.value = emptyVolume;
      optical.uniforms.uHasVolume.value = false;
      return;
    }
    const { data, resolution, distanceRange } = volume;
    const texture = new Data3DTexture(data, resolution, resolution, resolution);
    texture.format = RedFormat;
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    optical.uniforms.uVolume.value = texture;
    optical.uniforms.uHasVolume.value = true;
    optical.uniforms.uVolumeRange.value = distanceRange;
  }

  function useSolid() {
    return forcedColours.matches || reducedTransparency.matches || settings.solid;
  }

  function invalidate() {
    if (!inView || document.hidden || useSolid() ||  cancellations.lost || cancellations.failed || cancellations.disposed) return;
    schedule(draw);
  }

  function updateBuffers(rect: DOMRect, scale: number, moving: boolean) {
    const quality = opticalQuality[interactionQuality];
    const ratio = Math.min(devicePixelRatio || 1, quality.dpr, Math.sqrt(quality.pixels / (rect.width * rect.height)));
    // Perspective transforms change projected bounds by fractions of a pixel.
    // Reuse attachments while their backing size is within a small margin.
    const w = Math.max(1, Math.ceil(rect.width * ratio * scale));
    const h = Math.max(1, Math.ceil(rect.height * ratio * scale));
    size.set(rect.width, rect.height);
    const desktop = window.innerWidth >= 1024;
    const margin = desktop ? 0.20 : 0.08;
    if ((moving || desktop) && renderWidth && renderHeight &&
        Math.abs(w - renderWidth) < Math.max(4, w * margin) &&
        Math.abs(h - renderHeight) < Math.max(3, h * margin)) return;
    if (w === renderWidth && h === renderHeight) return;
    renderWidth = w;
    renderHeight = h;
    renderer.setSize(w, h, false);
    target.setSize(w, h);
    pair?.forEach((buffer) => buffer.setSize(w, h));
    dirtyBackdrop = true;
  }

  function fillSurfaces(rect: DOMRect, dt: number, allowMotion: boolean) {
    const quality = opticalQuality[interactionQuality];
    const clipRoot = [
      Math.max(0, -rect.left), Math.max(0, rect.bottom - window.innerHeight),
      Math.min(rect.width, window.innerWidth - rect.left), Math.min(rect.height, rect.bottom),
    ];
    const ancestors = new Map<Element, AncestorClip>();
    const visible = [...surfaces.values()].sort((a, b) => (a.options.layer ?? 0) - (b.options.layer ?? 0));
    active.clear();
    for (const batch of batches) batch.geometry.instanceCount = 0;
    const limit = Math.max(1, Math.min(quality.layers, Math.floor(settings.layerLimit ?? 1)));
    let index = 0;
    let previousLayer: number | undefined;
    let count = 0;
    let moving = false;
    for (const surface of visible) {
      const { node, options } = surface;
      if (count >= maxSurfaces || !node.isConnected) continue;
      const box = node.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) continue;
      const cx = box.left - rect.left + box.width / 2;
      const cy = rect.bottom - box.bottom + box.height / 2;
      const clip = clipRoot.slice();
      const ancestorOpacity = intersectClip(node, root, rect, clip, ancestors);
      if (clip[0] >= clip[2] || clip[1] >= clip[3]
        || cx + box.width / 2 <= clip[0] || cx - box.width / 2 >= clip[2]
        || cy + box.height / 2 <= clip[1] || cy - box.height / 2 >= clip[3]) continue;
      const style = getComputedStyle(node);
      const opacity = Number(style.opacity) * ancestorOpacity;
      if (style.visibility !== "visible" || opacity <= 0.001) continue;
      const material: OpticalMaterial = typeof options.material === "string" ? opticalMaterials[options.material]
        : options.material ?? opticalMaterials["Signature Liquid"];
      const hit = allowMotion && options.interactive !== false && pointerInside
        && pointerX >= box.left && pointerX <= box.right && pointerY >= box.top && pointerY <= box.bottom;
      const desired = hit ? (buttonDown ? 1 : 0.38) : 0;
      if (hit) {
        const decay = 1 - Math.exp(-dt * 23);
        surface.x += (pointerX - box.left - box.width / 2 - surface.x) * decay;
        surface.y += (box.top + box.height / 2 - pointerY - surface.y) * decay;
      }
      if (allowMotion) {
        const next = stepSpring(surface.pressure, surface.velocity, desired, dt);
        surface.velocity = next.velocity;
        surface.pressure = clamp(next.position, 0, 1);
      } else {
        surface.pressure = 0;
        surface.velocity = 0;
      }
      moving ||= Math.abs(desired - surface.pressure) > 0.008 || Math.abs(surface.velocity) > 0.025;

      const value = (key: keyof NonNullable<OpticalSurfaceOptions["motion"]>, fallback: number) => {
        const animated = allowMotion ? options.motion?.[key]?.get() : undefined;
        return animated !== undefined && Number.isFinite(animated) ? animated : fallback;
      };
      const desiredMorph = clamp(value("morph", options.morph ?? 0), 0, 1);
      if (allowMotion) surface.morph += (desiredMorph - surface.morph) * (1 - Math.exp(-dt * 19));
      else surface.morph = desiredMorph;
      moving ||= Math.abs(desiredMorph - surface.morph) > 0.002;

      const smaller = Math.min(box.width, box.height);
      const radiusValue = Number.parseFloat(style.borderTopLeftRadius) || 0;
      const radius = options.radius ?? (style.borderTopLeftRadius.includes("%") ? smaller * radiusValue / 100 : radiusValue);
      const shape = shapeIds[options.shape ?? "slab"];
      const absorption = palette[paletteTokens.indexOf(material.absorption)] ?? palette[6];
      const layer = options.layer ?? 0;
      if (previousLayer !== undefined && layer !== previousLayer) index = Math.min(limit - 1, index + 1);
      previousLayer = layer;
      if (!batches[index]) batches[index] = makeBatch();
      const { attributes, geometry } = batches[index];
      const slot = geometry.instanceCount++;
      attributes[0].setXYZW(slot, cx, cy, box.width, box.height);
      attributes[1].setXYZW(slot, clip[0], clip[1], clip[2], clip[3]);
      attributes[2].setXYZW(slot, shape, options.morphTo ? shapeIds[options.morphTo] : shape, surface.morph, clamp(radius, 1, smaller * 0.5));
      attributes[3].setXYZW(slot, clamp(material.ior, 1.03, 2.1), clamp(value("thickness", material.thickness), 4, 116), clamp(value("density", material.density), 0, 2.5), clamp(material.dispersion, 0, 0.045));
      attributes[4].setXYZW(slot, clamp(value("transmission", material.transmission), 0, 1), clamp(value("roughness", material.roughness), 0.035, 1), clamp(value("reflection", material.reflection), 0, 2), clamp(value("curvature", material.curvature), 0, 1));
      attributes[5].setXYZW(slot, surface.x, surface.y, surface.pressure, clamp(value("deformation", material.deformation), 0, 1) * quality.motion);
      attributes[6].setXYZW(slot, absorption.r, absorption.g, absorption.b, opacity);
      attributes[7].setXYZW(slot, clamp(material.lighting, 0, 2), clamp(material.environment, 0, 2), clamp(value("refraction", material.refraction ?? 1), 0, 2.6) * (options.clearCenter ? -1 : 1), clamp(value("elevation", options.elevation ?? 0), -20, 64));
      active.add(surface);
      count++;
    }
    for (const batch of batches) {
      for (const attribute of batch.attributes) {
        attribute.clearUpdateRanges();
        if (!batch.geometry.instanceCount) continue;
        attribute.addUpdateRange(0, batch.geometry.instanceCount * 4);
        attribute.needsUpdate = true;
      }
    }
    return { moving, count, layers: count ? index + 1 : 0 };
  }

  function updateStatus(status: "ready" | "fallback" | "recovering") {
    ready = status === "ready";
    root.dataset.opticalStatus = status;
    setStatus(status);
    if (!ready) for (const surface of surfaces.values()) delete surface.node.dataset.opticalDrawn;
  }

  function draw(now: number) {
    if (cancellations.disposed || cancellations.lost || cancellations.failed) return;
    const interacting = now < settlesUntil;
    interactionQuality = interacting && settings.quality === "Balanced" && adaptiveScale < 0.85
      ? "Performance" : settings.quality;
    // Under sustained pressure, sample the optical field at half cadence.
    // Scrolling, DOM transforms, input and stage selection retain native cadence.
    if (interacting && adaptiveScale < 0.55 && now - lastSubmission < 30) {
      invalidate();
      return;
    }
    lastSubmission = now;
    const rect = root.getBoundingClientRect();
    if (!inView || document.hidden || useSolid() || rect.width < 2 || rect.height < 2) return;
    if (rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) return;
    const start = performance.now();
    const interval = previous ? now - previous : 16.67;
    previous = now;
    const dt = clamp(interval / 1000, 0.008, 0.032);
    const allowMotion = !settings.reducedMotion && !reducedMotion.matches;
    const animated = settings.animate && allowMotion;
    if (animated) runtimeMs += clamp(interval, 0, 50);
    const { moving, count, layers } = fillSurfaces(rect, dt, allowMotion);
    const continuouslyRendering = animated || moving || now < settlesUntil;
    dirtyBackdrop = (dom?.sync(rect) ?? false) || dirtyBackdrop;
    const quality = opticalQuality[interactionQuality];
    // Keep the animation budget independent of the final, stationary image.
    // The last frame restores the preset's native target after interaction.
    updateBuffers(rect, continuouslyRendering ? adaptiveScale : 1, continuouslyRendering);

    if (pendingQuery && timer && gl.getQueryParameter(pendingQuery, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        const elapsed = Number(gl.getQueryParameter(pendingQuery, gl.QUERY_RESULT)) / 1_000_000;
        gpuMs = gpuMs === null ? elapsed : gpuMs * 0.78 + elapsed * 0.22;
      }
      gl.deleteQuery(pendingQuery);
      pendingQuery = null;
    }
    const measure = timer && !pendingQuery && frameCount > 1 && measuredFrames++ % 4 === 0;
    const query = measure ? gl.createQuery() : null;
    if (query && timer) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);

    const { lighting } = settings;
    light.set(lighting.key, lighting.rim, lighting.bounce, lighting.ambient);
    const lightPosition = allowMotion ? settings.lightMotion?.get() : undefined;
    direction.set(lightPosition !== undefined && Number.isFinite(lightPosition) ? clamp(lightPosition, -1, 1) : lighting.azimuth, 0.0);
    common.uCaustics.value = lighting.caustics;
    common.uEnvironment.value = environments.indexOf(settings.environment);
    common.uTime.value = Math.sin(runtimeMs / 1700) * 0.23;
    optical.uniforms.uSteps.value = quality.steps;
    optical.uniforms.uTaps.value = quality.taps;
    optical.uniforms.uBounce.value = Boolean(quality.bounce);
    optical.uniforms.uDispersion.value = Boolean(quality.dispersion);
    optical.uniforms.uView.value = views.indexOf(settings.view);

    renderer.info.reset();
    if (dirtyBackdrop || animated) {
      renderer.setRenderTarget(target);
      renderer.clear(true, true, false);
      renderer.render(environmentScene, camera);
      dirtyBackdrop = false;
    }
    const inspectBackdrop = settings.view === "scene-colour" || settings.view === "scene-depth";
    // A transparent DOM backdrop is already painted by the browser. A single
    // glass layer can sample its colour/depth textures directly into the canvas.
    const directOverlay = Boolean(dom) && layers <= 1 && settings.view === "material";
    const compose = !inspectBackdrop && !directOverlay && (layers > 1 || Boolean(dom));
    const bind = (buffer: WebGLRenderTarget) => {
      present.uniforms.uBackdrop.value = optical.uniforms.uBackdrop.value = buffer.texture;
      present.uniforms.uDepth.value = optical.uniforms.uDepth.value = buffer.depthTexture;
    };
    let source = target;
    optical.uniforms.uLayered.value = compose;
    optical.depthTest = optical.depthWrite = compose;
    if (compose && layers > 0) {
      if (!pair) {
        pair = [makeTarget(), makeTarget()];
        pair.forEach((buffer) => buffer.setSize(renderWidth, renderHeight));
      }
      present.uniforms.uLinear.value = true;
      present.depthTest = present.depthWrite = true;
      for (let i = 0; i < layers; i++) {
        const destination = pair[i % 2];
        bind(source);
        renderer.setRenderTarget(destination);
        renderer.render(presentScene, camera);
        optical.uniforms.uLayerIndex.value = i + 1;
        renderer.render(batches[i].scene, camera);
        source = destination;
      }
    }
    bind(source);
    renderer.setRenderTarget(null);
    present.depthTest = present.depthWrite = false;
    present.uniforms.uLinear.value = false;
    present.uniforms.uView.value = optical.uniforms.uView.value;
    if (directOverlay) {
      renderer.setClearColor(0, 0);
      renderer.clear(true, false, false);
    } else renderer.render(presentScene, camera);
    if (!compose && !inspectBackdrop && count) renderer.render(batches[0].scene, camera);
    if (query && timer) {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      pendingQuery = query;
    }

    if (cancellations.failed) {
      updateStatus("fallback");
      return;
    }
    if (!ready) updateStatus("ready");
    afterMeasurements.push(() => {
      for (const surface of surfaces.values()) {
        const drawn = active.has(surface);
        if (drawn && !surface.node.hasAttribute("data-optical-drawn")) surface.node.dataset.opticalDrawn = "true";
        if (!drawn && surface.node.hasAttribute("data-optical-drawn")) delete surface.node.dataset.opticalDrawn;
      }
    });

    const submission = performance.now() - start;
    cpuMs = frameCount ? cpuMs * 0.78 + submission * 0.22 : submission;
    if (continuouslyRendering && interval < 250) cadence = cadence === null ? interval : cadence * 0.9 + interval * 0.1;
    frameCount++;
    const cost = Math.max(cpuMs, gpuMs ?? 0, cadence ?? 0);
    if (continuouslyRendering) {
      slowFrames = cost > 24 ? slowFrames + 1 : 0;
      fastFrames = cost < 18 ? fastFrames + 1 : 0;
      const minimumScale = settings.quality === "Ultra" ? 0.52 : 0.42;
      if (slowFrames >= 3 && adaptiveScale > minimumScale) {
        adaptiveScale = Math.max(minimumScale, adaptiveScale * clamp(Math.sqrt(20 / cost), 0.62, 0.87));
        slowFrames = 0;
        dirtyBackdrop = true;
      } else if (fastFrames >= 90 && adaptiveScale < 1) {
        adaptiveScale = Math.min(1, adaptiveScale + 0.06);
        fastFrames = 0;
        dirtyBackdrop = true;
      }
    }
    if (!continuouslyRendering || frameCount === 1 || now - previousStats > 320) {
      previousStats = now;
      settings.onStats?.({
        surfaces: count, drawCalls: renderer.info.render.calls, layers, backdropUploads: dom?.uploads ?? 0,
        width: renderWidth, height: renderHeight, cpuMs, gpuMs, frameMs: cadence, frames: frameCount,
      });
    }
    if (continuouslyRendering) invalidate();
  }

  const resize = new ResizeObserver(() => invalidate());
  resize.observe(root);
  const intersection = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) invalidate();
    else scheduled.delete(draw);
  });
  intersection.observe(root);
  const motionWindow = () => {
    if (!settings.reducedMotion && !reducedMotion.matches) settlesUntil = performance.now() + 170;
    invalidate();
  };
  const captureOptions = { ...eventOptions, capture: true };
  const pointer = (event: PointerEvent) => {
    pointerInside = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    motionWindow();
  };
  root.addEventListener("pointermove", pointer, eventOptions);
  root.addEventListener("pointerdown", (event) => {
    buttonDown = true;
    pointer(event);
  }, eventOptions);
  root.addEventListener("pointerleave", () => {
    pointerInside = false;
    motionWindow();
  }, eventOptions);
  const release = () => {
    buttonDown = false;
    motionWindow();
  };
  window.addEventListener("pointerup", release, eventOptions);
  window.addEventListener("pointercancel", release, eventOptions);
  window.addEventListener("scroll", motionWindow, captureOptions);
  window.addEventListener("resize", invalidate, eventOptions);
  root.addEventListener("transitionrun", motionWindow, captureOptions);
  root.addEventListener("transitionend", invalidate, captureOptions);
  document.addEventListener("visibilitychange", invalidate, eventOptions);
  reducedMotion.addEventListener("change", invalidate, eventOptions);
  const refreshPreferences = () => {
    if (useSolid()) updateStatus("fallback");
    else invalidate();
  };
  forcedColours.addEventListener("change", refreshPreferences, eventOptions);
  reducedTransparency.addEventListener("change", refreshPreferences, eventOptions);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    cancellations.lost = true;
    pendingQuery = null;
    scheduled.delete(draw);
    updateStatus("recovering");
  }, eventOptions);
  canvas.addEventListener("webglcontextrestored", () => {
    cancellations.lost = false;
    cancellations.failed = false;
    timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as TimerQuerySupport | null;
    gpuMs = null;
    renderWidth = renderHeight = 0;
    dirtyBackdrop = true;
    invalidate();
  }, eventOptions);

  releaseLight = initial.lightMotion?.on("change", invalidate);
  updateImage(initial.backdropImage);
  updateVolume(initial.meshVolume);
  invalidate();
  if (useSolid()) updateStatus("fallback");

  function subscribe(surface: Surface) {
    surface.unsubscribe?.();
    const subscriptions = Object.values(surface.options.motion ?? {}).map((channel) => channel.on("change", invalidate));
    surface.unsubscribe = () => subscriptions.forEach((dispose) => dispose());
  }

  return {
    background(source?: OpticalBackdropSource) {
      dom?.dispose();
      dom = source ? createDomBackdrop(source, () => { dirtyBackdrop = true; invalidate(); }) : null;
      backdrop.uniforms.uDom.value = dom?.texture ?? null;
      backdrop.uniforms.uHasDom.value = Boolean(dom);
      backdrop.uniforms.uTransparent.value = Boolean(dom);
      if (dom) {
        backdrop.uniforms.uDomRect.value = dom.rect;
        backdrop.uniforms.uDomClip.value = dom.clip;
      }
      dirtyBackdrop = true;
      invalidate();
    },
    register(node: HTMLElement, options: OpticalSurfaceOptions) {
      const surface: Surface = { node, options, x: 0, y: 0, pressure: 0, velocity: 0, morph: options.morph ?? 0 };
      surfaces.set(node, surface);
      subscribe(surface);
      resize.observe(node);
      invalidate();
      return {
        update(value: OpticalSurfaceOptions) {
          const oldMotion = surface.options.motion;
          surface.options = value;
          if (oldMotion !== value.motion) subscribe(surface);
          invalidate();
        },
        remove() {
          if (surfaces.get(node) !== surface) return;
          surfaces.delete(node);
          surface.unsubscribe?.();
          resize.unobserve(node);
          delete node.dataset.opticalDrawn;
          invalidate();
        },
      };
    },
    update(next: OpticalSceneSettings) {
      if (settings.lightMotion !== next.lightMotion) {
        releaseLight?.();
        releaseLight = next.lightMotion?.on("change", invalidate);
      }
      if (settings.backdropImage !== next.backdropImage) updateImage(next.backdropImage);
      if (settings.meshVolume !== next.meshVolume) updateVolume(next.meshVolume);
      if (settings.quality !== next.quality || settings.animate !== next.animate) {
        adaptiveScale = 1;
        cadence = null;
        cpuMs = 0;
        gpuMs = null;
        slowFrames = fastFrames = 0;
        measuredFrames = 0;
        previous = 0;
      }
      settings = next;
      dirtyBackdrop = true;
      refreshPreferences();
    },
    invalidate,
    dispose() {
      cancellations.disposed = true;
      listeners.abort();
      releaseLight?.();
      resize.disconnect();
      intersection.disconnect();
      scheduled.delete(draw);
      if (pendingQuery && !cancellations.lost) gl.deleteQuery(pendingQuery);
      for (const surface of surfaces.values()) {
        surface.unsubscribe?.();
        delete surface.node.dataset.opticalDrawn;
      }
      surfaces.clear();
      backdrop.uniforms.uImage.value?.dispose();
      if (optical.uniforms.uVolume.value !== emptyVolume) optical.uniforms.uVolume.value.dispose();
      emptyVolume.dispose();
      batches.forEach(({ geometry }) => geometry.dispose());
      pair?.forEach((buffer) => buffer.dispose());
      dom?.dispose();
      quad.dispose();
      optical.dispose();
      present.dispose();
      backdrop.dispose();
      target.dispose();
      renderer.dispose();
    },
  };
}

export type OpticalRenderer = ReturnType<typeof mountOpticalRenderer>;
