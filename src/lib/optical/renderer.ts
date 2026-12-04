import {
  AlwaysDepth, BufferGeometry, Camera, Color, Data3DTexture, DepthTexture, DynamicDrawUsage, GLSL3, HalfFloatType, LinearFilter,
  InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NoBlending, NoColorSpace,
  PlaneGeometry, RedFormat, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, UnsignedByteType, UnsignedIntType,
  Vector2, Vector4, WebGLRenderTarget,
} from "three";
import {
  defaultOpticalLighting, opticalMaterials, opticalQuality, paletteTokens,
  type OpticalEnvironment, type OpticalLighting, type OpticalQuality, type OpticalShape,
  type OpticalStats, type OpticalSurfaceOptions, type OpticalView, type OpticalVolume,
} from "./materials";
import { backdropFragment, fullScreenVertex, opticalFragment, opticalVertex, presentFragment } from "./shaders";
import { createSpatialRenderer } from "./webgl";

export interface OpticalSceneSettings {
  quality: OpticalQuality;
  environment: OpticalEnvironment;
  lighting: OpticalLighting;
  view: OpticalView;
  reducedMotion: boolean;
  animate: boolean;
  backdropImage?: string;
  meshVolume?: OpticalVolume;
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
}

interface TimerQuerySupport {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

const shapeIds: Record<OpticalShape, number> = { slab: 0, lens: 1, capsule: 2, sphere: 3, sculpture: 4, mesh: 5 };
const environments: OpticalEnvironment[] = ["atelier", "grid", "horizon", "image"];
const views: OpticalView[] = ["material", "normals", "depth", "thickness", "refraction", "fresnel"];
const fields = ["aRect", "aClip", "aShape", "aOptics", "aMaterial", "aMotion", "aAbsorption", "aLighting"] as const;
const maxSurfaces = 64;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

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

function intersectClip(node: HTMLElement, root: HTMLElement, rect: DOMRect, clip: number[]) {
  let opacity = 1;
  for (let parent = node.parentElement; parent && parent !== root; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    opacity *= Number(style.opacity);
    const x = style.overflowX !== "visible";
    const y = style.overflowY !== "visible";
    if (!x && !y) continue;
    const box = parent.getBoundingClientRect();
    // Use the inner client box to exclude scrollbars and the border.
    const left = box.left + parent.clientLeft;
    const top = box.top + parent.clientTop;
    if (x) {
      clip[0] = Math.max(clip[0], left - rect.left);
      clip[2] = Math.min(clip[2], left + parent.clientWidth - rect.left);
    }
    if (y) {
      clip[1] = Math.max(clip[1], rect.bottom - (top + parent.clientHeight));
      clip[3] = Math.min(clip[3], rect.bottom - top);
    }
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
    alpha: false, antialias: false, depth: false, powerPreference: "low-power",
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
  let timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as TimerQuerySupport | null;
  const target = new WebGLRenderTarget(1, 1, {
    type: gl.getExtension("EXT_color_buffer_float") ? HalfFloatType : UnsignedByteType,
    depthBuffer: true,
    depthTexture: new DepthTexture(1, 1, UnsignedIntType),
    colorSpace: NoColorSpace,
  });
  const quad = new PlaneGeometry(2, 2);
  const backdrop = makeMaterial(fullScreenVertex, backdropFragment);
  const present = makeMaterial(fullScreenVertex, presentFragment);
  const optical = makeMaterial(opticalVertex, opticalFragment);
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
  const camera = new Camera();
  const environmentScene = makeScene(quad, backdrop);
  const presentScene = makeScene(quad, present);
  const glassScene = makeScene(geometry, optical);
  backdrop.depthFunc = AlwaysDepth;
  backdrop.blending = NoBlending;
  present.depthTest = present.depthWrite = false;
  present.blending = NoBlending;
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
  present.uniforms = { uBackdrop: { value: target.texture } };
  // Keep a complete texture bound even when no custom volume is selected.
  const emptyVolume = new Data3DTexture(new Uint8Array([255]), 1, 1, 1);
  emptyVolume.format = RedFormat;
  emptyVolume.needsUpdate = true;
  optical.uniforms = {
    ...common, uBackdrop: { value: target.texture }, uDepth: { value: target.depthTexture },
    uSteps: { value: 28 }, uTaps: { value: 5 }, uBounce: { value: false }, uDispersion: { value: true },
    uView: { value: 0 }, uVolume: { value: emptyVolume }, uHasVolume: { value: false }, uVolumeRange: { value: 0.45 },
  };

  const surfaces = new Map<HTMLElement, Surface>();
  const active = new Set<Surface>();
  const listeners = new AbortController();
  const eventOptions = { passive: true, signal: listeners.signal };
  const forcedColours = matchMedia("(forced-colors: active)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const cancellations = { lost: false, failed: false, disposed: false };
  let settings = initial;
  let inView = true;
  let ready = false;
  let raf = 0;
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

  function invalidate() {
    if (!inView || document.hidden || forcedColours.matches || raf || cancellations.lost || cancellations.failed || cancellations.disposed) return;
    raf = requestAnimationFrame(draw);
  }

  function updateBuffers(rect: DOMRect, scale: number) {
    const quality = opticalQuality[settings.quality];
    const ratio = Math.min(devicePixelRatio || 1, quality.dpr, Math.sqrt(quality.pixels / (rect.width * rect.height)));
    const w = Math.max(1, Math.floor(rect.width * ratio * scale));
    const h = Math.max(1, Math.floor(rect.height * ratio * scale));
    size.set(rect.width, rect.height);
    if (w === renderWidth && h === renderHeight) return;
    renderWidth = w;
    renderHeight = h;
    renderer.setSize(w, h, false);
    target.setSize(w, h);
    dirtyBackdrop = true;
  }

  function fillSurfaces(rect: DOMRect, dt: number, allowMotion: boolean) {
    const quality = opticalQuality[settings.quality];
    const clipRoot = [
      Math.max(0, -rect.left), Math.max(0, rect.bottom - window.innerHeight),
      Math.min(rect.width, window.innerWidth - rect.left), Math.min(rect.height, rect.bottom),
    ];
    const visible = [...surfaces.values()].sort((a, b) => (a.options.layer ?? 0) - (b.options.layer ?? 0));
    active.clear();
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
      const ancestorOpacity = intersectClip(node, root, rect, clip);
      if (clip[0] >= clip[2] || clip[1] >= clip[3]
        || cx + box.width / 2 <= clip[0] || cx - box.width / 2 >= clip[2]
        || cy + box.height / 2 <= clip[1] || cy - box.height / 2 >= clip[3]) continue;
      const style = getComputedStyle(node);
      const opacity = Number(style.opacity) * ancestorOpacity;
      if (style.visibility !== "visible" || opacity <= 0.001) continue;
      const material = typeof options.material === "string" ? opticalMaterials[options.material]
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
        surface.velocity += ((desired - surface.pressure) * 145 - surface.velocity * 22) * dt;
        surface.pressure = clamp(surface.pressure + surface.velocity * dt, 0, 1);
      } else {
        surface.pressure = 0;
        surface.velocity = 0;
      }
      moving ||= Math.abs(desired - surface.pressure) > 0.008 || Math.abs(surface.velocity) > 0.025;

      const desiredMorph = clamp(options.morph ?? 0, 0, 1);
      if (allowMotion) surface.morph += (desiredMorph - surface.morph) * (1 - Math.exp(-dt * 19));
      else surface.morph = desiredMorph;
      moving ||= Math.abs(desiredMorph - surface.morph) > 0.002;

      const smaller = Math.min(box.width, box.height);
      const radiusValue = Number.parseFloat(style.borderTopLeftRadius) || 0;
      const radius = options.radius ?? (style.borderTopLeftRadius.includes("%") ? smaller * radiusValue / 100 : radiusValue);
      const shape = shapeIds[options.shape ?? "slab"];
      const absorption = palette[paletteTokens.indexOf(material.absorption)] ?? palette[6];
      attributes[0].setXYZW(count, cx, cy, box.width, box.height);
      attributes[1].setXYZW(count, clip[0], clip[1], clip[2], clip[3]);
      attributes[2].setXYZW(count, shape, options.morphTo ? shapeIds[options.morphTo] : shape, surface.morph, clamp(radius, 1, smaller * 0.5));
      attributes[3].setXYZW(count, clamp(material.ior, 1.03, 2.1), clamp(material.thickness, 4, 116), clamp(material.density, 0, 2.5), clamp(material.dispersion, 0, 0.045));
      attributes[4].setXYZW(count, clamp(material.transmission, 0, 1), clamp(material.roughness, 0.035, 1), clamp(material.reflection, 0, 2), clamp(material.curvature, 0, 1));
      attributes[5].setXYZW(count, surface.x, surface.y, surface.pressure, clamp(material.deformation, 0, 1) * quality.motion);
      attributes[6].setXYZW(count, absorption.r, absorption.g, absorption.b, opacity);
      attributes[7].setXYZW(count, clamp(material.lighting, 0, 2), clamp(material.environment, 0, 2), 0, clamp(options.elevation ?? 0, -20, 64));
      active.add(surface);
      count++;
    }
    for (const attribute of attributes) {
      attribute.clearUpdateRanges();
      if (count) {
        attribute.addUpdateRange(0, count * 4);
        attribute.needsUpdate = true;
      }
    }
    geometry.instanceCount = count;
    return moving;
  }

  function updateStatus(status: "ready" | "fallback" | "recovering") {
    ready = status === "ready";
    root.dataset.opticalStatus = status;
    setStatus(status);
    if (!ready) for (const surface of surfaces.values()) delete surface.node.dataset.opticalDrawn;
  }

  function draw(now: number) {
    raf = 0;
    const rect = root.getBoundingClientRect();
    if (!inView || document.hidden || rect.width < 2 || rect.height < 2) return;
    const start = performance.now();
    const interval = previous ? now - previous : 16.67;
    previous = now;
    const dt = clamp(interval / 1000, 0.008, 0.032);
    const allowMotion = !settings.reducedMotion && !reducedMotion.matches;
    const animated = settings.animate && allowMotion;
    if (animated) runtimeMs += clamp(interval, 0, 50);
    const moving = fillSurfaces(rect, dt, allowMotion);
    const continuouslyRendering = animated || moving || now < settlesUntil;
    const quality = opticalQuality[settings.quality];
    // Keep the animation budget independent of the final, stationary image.
    // The last frame restores the preset's native target after interaction.
    updateBuffers(rect, continuouslyRendering ? adaptiveScale : 1);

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
    direction.set(lighting.azimuth, 0.0);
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
    renderer.setRenderTarget(null);
    renderer.render(presentScene, camera);
    if (geometry.instanceCount > 0) renderer.render(glassScene, camera);
    if (query && timer) {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      pendingQuery = query;
    }

    if (cancellations.failed) {
      updateStatus("fallback");
      return;
    }
    if (!ready) updateStatus("ready");
    for (const surface of surfaces.values()) {
      if (active.has(surface)) surface.node.dataset.opticalDrawn = "true";
      else delete surface.node.dataset.opticalDrawn;
    }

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
        surfaces: geometry.instanceCount, drawCalls: renderer.info.render.calls,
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
  window.addEventListener("scroll", invalidate, captureOptions);
  window.addEventListener("resize", invalidate, eventOptions);
  root.addEventListener("transitionrun", motionWindow, captureOptions);
  root.addEventListener("transitionend", invalidate, captureOptions);
  document.addEventListener("visibilitychange", invalidate, eventOptions);
  reducedMotion.addEventListener("change", invalidate, eventOptions);
  forcedColours.addEventListener("change", () => {
    updateStatus("fallback");
    invalidate();
  }, eventOptions);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    cancellations.lost = true;
    pendingQuery = null;
    cancelAnimationFrame(raf);
    raf = 0;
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

  updateImage(initial.backdropImage);
  updateVolume(initial.meshVolume);
  invalidate();
  if (forcedColours.matches) updateStatus("fallback");

  return {
    register(node: HTMLElement, options: OpticalSurfaceOptions) {
      const surface = { node, options, x: 0, y: 0, pressure: 0, velocity: 0, morph: options.morph ?? 0 };
      surfaces.set(node, surface);
      resize.observe(node);
      invalidate();
      return {
        update(value: OpticalSurfaceOptions) {
          surface.options = value;
          invalidate();
        },
        remove() {
          if (surfaces.get(node) !== surface) return;
          surfaces.delete(node);
          resize.unobserve(node);
          delete node.dataset.opticalDrawn;
          invalidate();
        },
      };
    },
    update(next: OpticalSceneSettings) {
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
      invalidate();
    },
    invalidate,
    dispose() {
      cancellations.disposed = true;
      listeners.abort();
      resize.disconnect();
      intersection.disconnect();
      cancelAnimationFrame(raf);
      if (pendingQuery && !cancellations.lost) gl.deleteQuery(pendingQuery);
      for (const node of surfaces.keys()) delete node.dataset.opticalDrawn;
      surfaces.clear();
      backdrop.uniforms.uImage.value?.dispose();
      if (optical.uniforms.uVolume.value !== emptyVolume) optical.uniforms.uVolume.value.dispose();
      emptyVolume.dispose();
      geometry.dispose();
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
