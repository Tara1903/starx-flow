'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronLeft, ChevronRight, ArrowUpRight, Sparkles } from 'lucide-react';
import { CONNECTED_CAPABILITIES, type CapabilityModule } from '@/lib/redesign/capabilityCatalog';
import { CapabilityDrawer } from '@/components/public/CapabilityDrawer';
import {
  BEAD_FRAG,
  BEAD_VERT,
  BLOOM_COMPOSITE_FRAG,
  BLUR9_FRAG,
  BLUR9_VERT,
  LENS_CARD_FRAG,
  LENS_CARD_VERT,
  PROTO_FIBRE_FRAG,
  PROTO_FIBRE_VERT,
} from '@/lib/motionPrototype/shaders';
import {
  MOTION_BEATS,
  TRACKS,
  clamp01,
  easeInOutCubic,
  sampleTrack,
  springStep,
} from '@/lib/motionPrototype/math';
import {
  createRisingWorkstationRig,
  createStarxAssemblyRig,
} from '@/lib/motionPrototype/starxAssembly';

interface PrototypeBudget {
  tier: 'high' | 'med' | 'low' | 'static';
  dpr: number;
  strands: number;
  segments: number;
  beads: number;
  enableBloom: boolean;
  enableDispersion: boolean;
}

let cachedProtoBudget: PrototypeBudget | null = null;

function getPrototypeBudget(): PrototypeBudget {
  if (typeof window === 'undefined') {
    return { tier: 'static', dpr: 1, strands: 0, segments: 0, beads: 0, enableBloom: false, enableDispersion: false };
  }
  if (cachedProtoBudget) return cachedProtoBudget;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (reduced || conn?.saveData) {
    cachedProtoBudget = { tier: 'static', dpr: 1, strands: 0, segments: 0, beads: 0, enableBloom: false, enableDispersion: false };
    return cachedProtoBudget;
  }

  let hasWebGL = false;
  try {
    const c = document.createElement('canvas');
    hasWebGL = Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    hasWebGL = false;
  }

  if (!hasWebGL) {
    cachedProtoBudget = { tier: 'static', dpr: 1, strands: 0, segments: 0, beads: 0, enableBloom: false, enableDispersion: false };
    return cachedProtoBudget;
  }

  const isMob = window.innerWidth <= 768;
  const cores = navigator.hardwareConcurrency ?? 4;
  const dprRaw = window.devicePixelRatio || 1;

  if (isMob || cores <= 4) {
    cachedProtoBudget = {
      tier: 'low',
      dpr: Math.min(dprRaw, 1.25),
      strands: 140,
      segments: 32,
      beads: 120,
      enableBloom: true,
      enableDispersion: false,
    };
  } else if (cores <= 6 || window.innerWidth < 1180) {
    cachedProtoBudget = {
      tier: 'med',
      dpr: Math.min(dprRaw, 1.35),
      strands: 240,
      segments: 48,
      beads: 180,
      enableBloom: true,
      enableDispersion: false,
    };
  } else {
    cachedProtoBudget = {
      tier: 'high',
      dpr: Math.min(dprRaw, 1.5),
      strands: 320,
      segments: 64,
      beads: 240,
      enableBloom: true,
      enableDispersion: true,
    };
  }
  return cachedProtoBudget;
}

function paintLensCardTexture(cap: CapabilityModule): THREE.CanvasTexture {
  const cvs = document.createElement('canvas');
  cvs.width = 512;
  cvs.height = 660;
  const ctx = cvs.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#07120E';
    ctx.fillRect(0, 0, 512, 660);

    const rad = ctx.createRadialGradient(256, 180, 20, 256, 220, 310);
    rad.addColorStop(0, `${cap.accentHex}44`);
    rad.addColorStop(1, 'rgba(5,9,8,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 512, 660);

    ctx.strokeStyle = 'rgba(165, 232, 207, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 476, 624);

    ctx.fillStyle = cap.accentHex;
    ctx.font = '600 20px monospace';
    ctx.fillText(cap.code, 40, 74);

    ctx.fillStyle = '#9CB3A8';
    ctx.font = '500 16px sans-serif';
    ctx.fillText(cap.category.toUpperCase(), 40, 108);

    // Compass optic emblem inside card
    ctx.save();
    ctx.translate(256, 274);
    ctx.fillStyle = cap.accentHex;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(15, -15);
    ctx.lineTo(76, 0);
    ctx.lineTo(15, 15);
    ctx.lineTo(0, 82);
    ctx.lineTo(-15, 15);
    ctx.lineTo(-76, 0);
    ctx.lineTo(-15, -15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#EFF8F3';
    ctx.font = '600 36px sans-serif';
    const words = cap.title.split(' ');
    let line = '';
    let y = 415;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 426 && line) {
        ctx.fillText(line, 40, y);
        line = w;
        y += 42;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 40, y);

    ctx.fillStyle = '#DCE8E2';
    ctx.font = '400 22px sans-serif';
    line = '';
    y += 44;
    for (const w of cap.summary.split(' ')) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 426 && line) {
        ctx.fillText(line, 40, y);
        line = w;
        y += 30;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 40, y);
  }
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

export function MotionPrototypeStage() {
  const trackRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const [budget, setBudget] = useState<PrototypeBudget>(() => ({
    tier: 'static',
    dpr: 1,
    strands: 0,
    segments: 0,
    beads: 0,
    enableBloom: false,
    enableDispersion: false,
  }));
  const [contextLost, setContextLost] = useState(false);
  const [activeBeatIdx, setActiveBeatIdx] = useState(0);
  const [tauDisplay, setTauDisplay] = useState(0);
  const [fpsDisplay, setFpsDisplay] = useState(0);
  const [galleryActiveIdx, setGalleryActiveIdx] = useState(0);
  const [selectedCap, setSelectedCap] = useState<CapabilityModule | null>(null);

  // Refs shared directly with rAF loop without per-frame React re-renders
  const targetScrollRef = useRef(0);
  const galleryTargetRef = useRef(0);
  const galleryIdxRef = useRef(0);

  useEffect(() => {
    setBudget(getPrototypeBudget());
  }, []);

  const jumpToBeat = useCallback((idx: number) => {
    const beat = MOTION_BEATS[idx];
    if (!beat || !trackRef.current) return;
    const maxScroll = Math.max(1, trackRef.current.scrollHeight - window.innerHeight);
    window.scrollTo({
      top: Math.round(maxScroll * beat.scrollFraction),
      behavior: budget.tier === 'static' ? 'auto' : 'smooth',
    });
    setActiveBeatIdx(idx);
  }, [budget.tier]);

  const stepGallery = useCallback((delta: number) => {
    const n = CONNECTED_CAPABILITIES.length;
    const next = ((galleryIdxRef.current + delta) % n + n) % n;
    galleryIdxRef.current = next;
    galleryTargetRef.current += delta;
    setGalleryActiveIdx(next);
  }, []);

  // Keyboard ArrowLeft/ArrowRight navigation for Beat 7 curved optical lens gallery
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (selectedCap || activeBeatIdx !== MOTION_BEATS.length - 1) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepGallery(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepGallery(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeBeatIdx, selectedCap, stepGallery]);

  // Native passive scroll tracker
  useEffect(() => {
    const onScroll = () => {
      const el = trackRef.current;
      if (!el) return;
      const total = Math.max(1, el.scrollHeight - window.innerHeight);
      const frac = clamp01(window.scrollY / total);
      targetScrollRef.current = frac;

      const tau = frac * 16.0;
      let idx = 0;
      for (let i = 0; i < MOTION_BEATS.length; i++) {
        if (tau >= MOTION_BEATS[i].tauRange[0]) idx = i;
      }
      setActiveBeatIdx(idx);
      setTauDisplay(Number(tau.toFixed(1)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Main Single-Context WebGL2 Pipeline
  useEffect(() => {
    const container = canvasHostRef.current;
    if (!container || budget.tier === 'static' || contextLost) return;

    let rafId = 0;
    let disposed = false;
    let isTabVisible = !document.hidden;

    const renderer = new THREE.WebGLRenderer({
      antialias: budget.tier !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(budget.dpr);
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    renderer.setClearColor('#000000', 1);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
      setContextLost(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    // Offscreen Bloom Render Targets (HalfFloat when supported for clean linear glow)
    const supportsHalf =
      renderer.capabilities.isWebGL2 ||
      Boolean(renderer.getContext().getExtension('OES_texture_half_float'));
    const rtType = supportsHalf ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const mkRT = (w: number, h: number) =>
      new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), {
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
      });

    let cw = Math.max(1, container.clientWidth);
    let ch = Math.max(1, container.clientHeight);
    let rtSharp = mkRT(Math.floor(cw * budget.dpr), Math.floor(ch * budget.dpr));
    let rtQ1 = mkRT(Math.floor((cw * budget.dpr) / 4), Math.floor((ch * budget.dpr) / 4));
    let rtQ2 = mkRT(Math.floor((cw * budget.dpr) / 4), Math.floor((ch * budget.dpr) / 4));
    let rtE1 = mkRT(Math.floor((cw * budget.dpr) / 8), Math.floor((ch * budget.dpr) / 8));
    let rtE2 = mkRT(Math.floor((cw * budget.dpr) / 8), Math.floor((ch * budget.dpr) / 8));

    // Main 3D Scene
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, cw / ch, 0.1, 100);
    camera.position.set(0, 0, 6.4);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = envTarget.texture;

    const keyLight = new THREE.DirectionalLight('#EFF8F3', 2.2);
    keyLight.position.set(3.2, 4.2, 5.2);
    scene.add(keyLight);

    const emeraldLight = new THREE.PointLight('#34D399', 6.5, 16, 1.3);
    emeraldLight.position.set(-2.4, 1.2, 2.8);
    scene.add(emeraldLight);

    const champagneLight = new THREE.PointLight('#F2D6A0', 0.0, 16, 1.3);
    champagneLight.position.set(2.8, -0.6, 2.6);
    scene.add(champagneLight);

    // 1. Multi-Blade Assembling/Disassembling StarX Crystal
    const assemblyRig = createStarxAssemblyRig(budget.enableDispersion);
    scene.add(assemblyRig.group);

    // 2. Rising 48->0 Workstation
    const workstationRig = createRisingWorkstationRig();
    scene.add(workstationRig.group);

    // 3. Instanced Optical Fibre Ribbon System
    const segs = budget.segments;
    const strands = budget.strands;
    const vertsPerStrand = (segs + 1) * 2;
    const posBuf = new Float32Array(vertsPerStrand * 3);
    const tBuf = new Float32Array(vertsPerStrand);
    const sideBuf = new Float32Array(vertsPerStrand);
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const vi = i * 2;
      tBuf[vi] = t;
      tBuf[vi + 1] = t;
      sideBuf[vi] = -1;
      sideBuf[vi + 1] = 1;
      if (i < segs) {
        indices.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
      }
    }

    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.setAttribute('position', new THREE.BufferAttribute(posBuf, 3));
    instGeo.setAttribute('aT', new THREE.BufferAttribute(tBuf, 1));
    instGeo.setAttribute('aSide', new THREE.BufferAttribute(sideBuf, 1));
    instGeo.setIndex(indices);
    instGeo.instanceCount = strands;

    const seedA = new Float32Array(strands * 4);
    const seedB = new Float32Array(strands * 4);
    const idxArr = new Float32Array(strands);
    let prng = 42197;
    const rnd = () => {
      prng = (prng * 16807) % 2147483647;
      return (prng - 1) / 2147483646;
    };
    for (let i = 0; i < strands; i++) {
      idxArr[i] = i / strands;
      seedA[i * 4 + 0] = rnd();
      seedA[i * 4 + 1] = rnd();
      seedA[i * 4 + 2] = rnd();
      seedA[i * 4 + 3] = rnd();
      seedB[i * 4 + 0] = rnd();
      seedB[i * 4 + 1] = rnd();
      seedB[i * 4 + 2] = rnd();
      seedB[i * 4 + 3] = rnd();
    }
    instGeo.setAttribute('aIdxNorm', new THREE.InstancedBufferAttribute(idxArr, 1));
    instGeo.setAttribute('aSeedA', new THREE.InstancedBufferAttribute(seedA, 4));
    instGeo.setAttribute('aSeedB', new THREE.InstancedBufferAttribute(seedB, 4));

    const fibreUniforms = {
      uTime: { value: 0 },
      uSpeedUp: { value: 0 },
      uIntroGrow: { value: 0 },
      uWallX: { value: -0.25 },
      uRibbonWidth: { value: budget.tier === 'low' ? 0.018 : 0.015 },
      uPortrait: { value: cw < ch ? 1 : 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uWFan: { value: 1 },
      uWBrush: { value: 0 },
      uWBeam: { value: 0 },
      uWHourglass: { value: 0 },
      uWTube: { value: 0 },
      uWIris: { value: 0 },
      uChampagne: { value: 0 },
      uTwist: { value: 2.35 },
      uIntensity: { value: 0.80 },
    };

    const fibreMat = new THREE.ShaderMaterial({
      vertexShader: PROTO_FIBRE_VERT,
      fragmentShader: PROTO_FIBRE_FRAG,
      uniforms: fibreUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const fibreMesh = new THREE.Mesh(instGeo, fibreMat);
    fibreMesh.frustumCulled = false;
    fibreMesh.renderOrder = 1;
    scene.add(fibreMesh);

    // 4. Particle Wall Beads + Defocused Bokeh Discs
    const beadCount = budget.beads;
    const beadGeo = new THREE.BufferGeometry();
    const beadPos = new Float32Array(beadCount * 3);
    const beadSeed = new Float32Array(beadCount * 4);
    for (let i = 0; i < beadCount; i++) {
      beadSeed[i * 4 + 0] = rnd();
      beadSeed[i * 4 + 1] = rnd();
      beadSeed[i * 4 + 2] = rnd();
      beadSeed[i * 4 + 3] = rnd();
    }
    beadGeo.setAttribute('position', new THREE.BufferAttribute(beadPos, 3));
    beadGeo.setAttribute('aSeed', new THREE.BufferAttribute(beadSeed, 4));

    const beadUniforms = {
      uTime: { value: 0 },
      uWallX: { value: -0.25 },
      uBeadVisibility: { value: 1 },
      uBokehMode: { value: 1 },
      uPortrait: { value: cw < ch ? 1 : 0 },
      uDpr: { value: budget.dpr },
    };
    const beadMat = new THREE.ShaderMaterial({
      vertexShader: BEAD_VERT,
      fragmentShader: BEAD_FRAG,
      uniforms: beadUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beadPoints = new THREE.Points(beadGeo, beadMat);
    beadPoints.frustumCulled = false;
    scene.add(beadPoints);

    // 5. Post-Process Blur & Composite Scenes
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const postQuadGeo = new THREE.PlaneGeometry(2, 2);

    const blurScene = new THREE.Scene();
    const blurUniforms = {
      uTex: { value: rtSharp.texture },
      uDir: { value: new THREE.Vector2(1 / Math.max(1, rtQ1.width), 0) },
    };
    const blurMat = new THREE.ShaderMaterial({
      vertexShader: BLUR9_VERT,
      fragmentShader: BLUR9_FRAG,
      uniforms: blurUniforms,
      depthTest: false,
      depthWrite: false,
    });
    blurScene.add(new THREE.Mesh(postQuadGeo, blurMat));

    const compScene = new THREE.Scene();
    const compUniforms = {
      uSharp: { value: rtSharp.texture },
      uBlurQuarter: { value: rtQ2.texture },
      uBlurEighth: { value: rtE2.texture },
      uTime: { value: 0 },
      uChampagneTint: { value: 0 },
    };
    const compMat = new THREE.ShaderMaterial({
      vertexShader: BLUR9_VERT,
      fragmentShader: BLOOM_COMPOSITE_FRAG,
      uniforms: compUniforms,
      depthTest: false,
      depthWrite: false,
    });
    compScene.add(new THREE.Mesh(postQuadGeo, compMat));

    // 6. Beat 7 Curved Lens Carousel Pass (rendered on same WebGLRenderer when tau >= 14.6)
    const lensScene = new THREE.Scene();
    const lensCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    const lensCardGeo = new THREE.PlaneGeometry(1, 1, 20, 1);
    const lensTextures = CONNECTED_CAPABILITIES.map(paintLensCardTexture);
    const lensMats: THREE.ShaderMaterial[] = [];
    for (let i = 0; i < CONNECTED_CAPABILITIES.length; i++) {
      const m = new THREE.ShaderMaterial({
        vertexShader: LENS_CARD_VERT,
        fragmentShader: LENS_CARD_FRAG,
        uniforms: {
          uMap: { value: lensTextures[i] },
          uX: { value: i * 0.25 },
          uBend: { value: 0.52 },
          uVel: { value: 0 },
          uScale: { value: 1 },
          uIntro: { value: 0 },
          uRes: { value: new THREE.Vector2(cw, ch) },
          uHover: { value: 0 },
          uAlpha: { value: 0 },
        },
        transparent: true,
        depthTest: false,
      });
      lensMats.push(m);
      const cardMesh = new THREE.Mesh(lensCardGeo, m);
      cardMesh.frustumCulled = false;
      lensScene.add(cardMesh);
    }

    // Pointer & Lens Carousel Interaction Listeners
    const pointerTarget = new THREE.Vector2(0, 0);
    const pointerSmooth = new THREE.Vector2(0, 0);
    let dragging = false;
    let dragStartX = 0;
    let dragStartGal = 0;
    let movedPx = 0;

    const onPointerMove = (e: PointerEvent) => {
      pointerTarget.set(
        (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2,
        -(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2
      );
      if (dragging) {
        const dx = e.clientX - dragStartX;
        movedPx = Math.max(movedPx, Math.abs(dx));
        galleryTargetRef.current = dragStartGal - (dx / Math.max(1, cw)) * 3.5;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (targetScrollRef.current < 0.88) return;
      dragging = true;
      dragStartX = e.clientX;
      dragStartGal = galleryTargetRef.current;
      movedPx = 0;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (movedPx < 6 && targetScrollRef.current >= 0.88) {
        const clickX = e.clientX / Math.max(1, cw) - 0.5;
        if (Math.abs(clickX) < 0.14) {
          setSelectedCap(CONNECTED_CAPABILITIES[galleryIdxRef.current]);
        } else {
          stepGallery(clickX > 0 ? 1 : -1);
        }
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (targetScrollRef.current >= 0.88 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        galleryTargetRef.current += e.deltaX * 0.003;
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: false });

    const onVis = () => {
      isTabVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVis);

    const resizeObs = new ResizeObserver(() => {
      if (disposed || !container) return;
      cw = Math.max(1, container.clientWidth);
      ch = Math.max(1, container.clientHeight);
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch, false);

      const pw = Math.floor(cw * budget.dpr);
      const ph = Math.floor(ch * budget.dpr);
      rtSharp.setSize(Math.max(2, pw), Math.max(2, ph));
      rtQ1.setSize(Math.max(2, Math.floor(pw / 4)), Math.max(2, Math.floor(ph / 4)));
      rtQ2.setSize(Math.max(2, Math.floor(pw / 4)), Math.max(2, Math.floor(ph / 4)));
      rtE1.setSize(Math.max(2, Math.floor(pw / 8)), Math.max(2, Math.floor(ph / 8)));
      rtE2.setSize(Math.max(2, Math.floor(pw / 8)), Math.max(2, Math.floor(ph / 8)));

      const isP = cw < ch ? 1 : 0;
      fibreUniforms.uPortrait.value = isP;
      beadUniforms.uPortrait.value = isP;
      lensMats.forEach((m) => m.uniforms.uRes.value.set(cw, ch));
    });
    resizeObs.observe(container);

    // Simulation State
    let smoothScroll = targetScrollRef.current;
    let simTime = 0;
    let introElapsed = 0;
    let lastNow = performance.now();
    let galPos = 0;
    let galVel = 0;
    let speedUp = 0;
    let fpsFrames = 0;
    let fpsClock = 0;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      if (isTabVisible) {
        introElapsed += dt;
        const target = targetScrollRef.current;
        const prevSmooth = smoothScroll;
        const follow = 1 - Math.exp(-dt / 0.14);
        smoothScroll += (target - smoothScroll) * follow;

        // Track scroll velocity dynamically for Nectarline-style motion coupling
        const scrollVel = Math.abs(smoothScroll - prevSmooth) / Math.max(0.001, dt);
        const targetSpeedUp = Math.min(scrollVel * 3.8, 1.4);
        speedUp += (targetSpeedUp - speedUp) * 0.15;
        simTime += dt * (1 + speedUp);

        pointerSmooth.lerp(pointerTarget, 1 - Math.exp(-dt / 0.12));

        // Sample monotonic track story time tau in [0..16]
        const tau = smoothScroll * 16.0;

        // Intro growth 0 -> 1 over 1.8 seconds (instant if already scrolled)
        const introGrow = Math.max(
          easeInOutCubic(Math.min(1, introElapsed / 1.8)),
          clamp01(smoothScroll * 4)
        );

        fibreUniforms.uTime.value = simTime;
        fibreUniforms.uSpeedUp.value = speedUp;
        fibreUniforms.uIntroGrow.value = introGrow;
        fibreUniforms.uPointer.value.copy(pointerSmooth);
        fibreUniforms.uWFan.value = sampleTrack(TRACKS.fanWeight, tau);
        fibreUniforms.uWBrush.value = sampleTrack(TRACKS.brushWeight, tau);
        fibreUniforms.uWBeam.value = sampleTrack(TRACKS.beamWeight, tau);
        fibreUniforms.uWHourglass.value = sampleTrack(TRACKS.hourglassWeight, tau);
        fibreUniforms.uWTube.value = sampleTrack(TRACKS.tubeWeight, tau);
        fibreUniforms.uWIris.value = sampleTrack(TRACKS.irisWeight, tau);

        const champMix = sampleTrack(TRACKS.champagneMix, tau);
        fibreUniforms.uChampagne.value = champMix;
        fibreUniforms.uTwist.value = 1.65 + clamp01((tau - 9.0) / 2.4) * 1.45;
        fibreUniforms.uWallX.value = -0.25 + clamp01(tau / 4.2) * 0.45;

        compUniforms.uTime.value = simTime;
        compUniforms.uChampagneTint.value = champMix;

        // Beads & Bokeh active smoothly across Beat 0..2
        beadUniforms.uTime.value = simTime;
        beadUniforms.uWallX.value = fibreUniforms.uWallX.value;
        beadUniforms.uBeadVisibility.value = clamp01(1 - (tau - 4.0) / 2.5) * introGrow;
        beadUniforms.uBokehMode.value = clamp01(1 - (tau - 2.6) / 2.2);

        // Lighting shift emerald -> champagne
        champagneLight.intensity = champMix * 6.5;
        emeraldLight.intensity = 6.5 * (1 - 0.55 * champMix);

        // Multi-Blade StarX Crystal Disassembly & Assembly Pose
        const explode = sampleTrack(TRACKS.prismExplode, tau);
        const prismVis = sampleTrack(TRACKS.prismOpacity, tau);
        assemblyRig.group.visible = prismVis > 0.01;
        if (assemblyRig.group.visible) {
          const isMob = cw < ch;
          const baseScale = isMob ? 0.54 : THREE.MathUtils.lerp(1.06, 0.85, clamp01(tau / 8));
          const xPos = isMob ? 0 : THREE.MathUtils.lerp(1.28, 0.0, clamp01((tau - 1.2) / 3.6));
          const yPos = isMob ? THREE.MathUtils.lerp(0.85, 0.2, clamp01(tau / 4.2)) : 0.06;

          assemblyRig.group.position.set(xPos, yPos, 0.5);
          assemblyRig.group.scale.setScalar(baseScale);
          assemblyRig.group.rotation.y = simTime * 0.28 + tau * 0.24 + pointerSmooth.x * 0.16;
          assemblyRig.group.rotation.x = Math.sin(simTime * 0.45) * 0.08 - pointerSmooth.y * 0.12;
          assemblyRig.group.rotation.z = sampleTrack(TRACKS.camRoll, tau) * 0.25;

          assemblyRig.material.opacity = prismVis;
          assemblyRig.coreMaterial.opacity = prismVis * (1 - Math.min(0.65, explode * 0.4));

          const spread = isMob ? 0.36 : 0.56;
          assemblyRig.blades.forEach((b) => {
            b.mesh.position.copy(b.axisDir).multiplyScalar(explode * spread);
            b.mesh.rotation.set(
              b.spinOffset.x * explode,
              b.spinOffset.y * explode,
              b.spinOffset.z * explode
            );
          });
        }

        // Beat 6 Rising 48 deg -> 0 deg Workstation (renderOrder above Beat 6 iris halo)
        workstationRig.group.renderOrder = 5;
        workstationRig.setReveal(sampleTrack(TRACKS.workstationReveal, tau), simTime, cw < ch);

        // Camera Pose & Roll
        camera.position.set(
          sampleTrack(TRACKS.camX, tau) + pointerSmooth.x * 0.14,
          sampleTrack(TRACKS.camY, tau) + pointerSmooth.y * 0.09,
          sampleTrack(TRACKS.camZ, tau)
        );
        camera.lookAt(0, 0, 0);
        camera.rotation.z += sampleTrack(TRACKS.camRoll, tau);
        camera.rotation.y += sampleTrack(TRACKS.camYaw, tau) - pointerSmooth.x * 0.018;

        // Pass 1: Render 3D World into Sharp HDR RenderTarget
        renderer.setRenderTarget(rtSharp);
        renderer.clear();
        renderer.render(scene, camera);

        if (budget.enableBloom) {
          // Pass 2: 1/4 Resolution Separable Bloom (H then V)
          blurUniforms.uTex.value = rtSharp.texture;
          blurUniforms.uDir.value.set(1.25 / rtQ1.width, 0);
          renderer.setRenderTarget(rtQ1);
          renderer.render(blurScene, postCam);

          blurUniforms.uTex.value = rtQ1.texture;
          blurUniforms.uDir.value.set(0, 1.25 / rtQ1.height);
          renderer.setRenderTarget(rtQ2);
          renderer.render(blurScene, postCam);

          // Pass 3: 1/8 Resolution Wide Atmospheric Bloom (H then V)
          blurUniforms.uTex.value = rtQ2.texture;
          blurUniforms.uDir.value.set(1.5 / rtE1.width, 0);
          renderer.setRenderTarget(rtE1);
          renderer.render(blurScene, postCam);

          blurUniforms.uTex.value = rtE1.texture;
          blurUniforms.uDir.value.set(0, 1.5 / rtE1.height);
          renderer.setRenderTarget(rtE2);
          renderer.render(blurScene, postCam);
        }

        // Pass 4: Composite Bloom + Film Tone Mapping to Screen
        renderer.setRenderTarget(null);
        renderer.render(compScene, postCam);

        // Pass 5 (Beat 7 only): Render Interactive Curved Lens Carousel cleanly over foreground
        const galVis = sampleTrack(TRACKS.galleryReveal, tau);
        if (galVis > 0.01) {
          const [nextGalPos, nextGalVel] = springStep(galPos, galVel, galleryTargetRef.current, dt, 11);
          galPos = nextGalPos;
          galVel = nextGalVel;

          const n = CONNECTED_CAPABILITIES.length;
          const isMob = cw <= 760;
          const pitch = isMob ? 0.58 : 0.245;

          let bestIdx = 0;
          let bestAbs = Infinity;

          for (let i = 0; i < n; i++) {
            // Wrapped shortest angular offset on ring of n cards (21st #44872)
            const wrapped = (((i - galPos + n / 2) % n) + n) % n - n / 2;
            if (Math.abs(wrapped) < bestAbs) {
              bestAbs = Math.abs(wrapped);
              bestIdx = i;
            }
            const m = lensMats[i];
            m.uniforms.uX.value = wrapped * pitch;
            m.uniforms.uVel.value = THREE.MathUtils.clamp(galVel * 0.25, -1, 1);
            m.uniforms.uIntro.value = galVis;
            m.uniforms.uAlpha.value = galVis;
            m.uniforms.uScale.value = 1 - Math.min(0.18, Math.abs(wrapped) * 0.08);
            m.uniforms.uHover.value = Math.abs(wrapped) < 0.35 ? 1 : 0;
          }

          if (bestIdx !== galleryIdxRef.current) {
            galleryIdxRef.current = bestIdx;
            setGalleryActiveIdx(bestIdx);
          }

          renderer.autoClear = false;
          renderer.render(lensScene, lensCam);
          renderer.autoClear = true;
        }

        // Telemetry FPS counter updated every 500ms
        fpsFrames++;
        fpsClock += dt;
        if (fpsClock >= 0.5) {
          setFpsDisplay(Math.round(fpsFrames / fpsClock));
          fpsFrames = 0;
          fpsClock = 0;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('wheel', onWheel);
      document.removeEventListener('visibilitychange', onVis);
      resizeObs.disconnect();

      rtSharp.dispose();
      rtQ1.dispose();
      rtQ2.dispose();
      rtE1.dispose();
      rtE2.dispose();
      envTarget.dispose();
      pmrem.dispose();

      assemblyRig.dispose();
      workstationRig.dispose();
      instGeo.dispose();
      fibreMat.dispose();
      beadGeo.dispose();
      beadMat.dispose();
      postQuadGeo.dispose();
      blurMat.dispose();
      compMat.dispose();
      lensCardGeo.dispose();
      lensMats.forEach((m) => m.dispose());
      lensTextures.forEach((t) => t.dispose());

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [budget, contextLost, stepGallery]);

  const currentBeat = MOTION_BEATS[activeBeatIdx] ?? MOTION_BEATS[0];
  const currentCap = CONNECTED_CAPABILITIES[galleryActiveIdx] ?? CONNECTED_CAPABILITIES[0];
  const showStaticFallback = budget.tier === 'static' || contextLost;
  const inLensBeat = activeBeatIdx === MOTION_BEATS.length - 1;

  return (
    <div
      ref={trackRef}
      data-testid="motion-prototype-track"
      className="relative bg-[#050908] text-[#EFF8F3] select-none"
      style={{ height: showStaticFallback ? 'auto' : '820vh' }}
    >
      {/* Fixed / Pinned Full-Viewport Stage */}
      <div
        className={showStaticFallback ? 'relative min-h-screen' : 'fixed inset-0 overflow-hidden'}
      >
        {/* Unified Single-Context WebGL2 Stage */}
        {!showStaticFallback && (
          <div
            ref={canvasHostRef}
            className="absolute inset-0"
            style={{ cursor: inLensBeat ? 'grab' : 'default' }}
          />
        )}

        {/* Top-Left Retained Original Brand Lockup + Telemetry Strip */}
        <header className="relative z-20 flex items-center justify-between px-5 sm:px-10 pt-5 sm:pt-7 pointer-events-none">
          <div className="flex items-center gap-3 pointer-events-auto">
            <img src="/logo.svg" width={28} height={28} alt="StarX Flow" />
            <div>
              <div className="text-sm font-medium tracking-tight text-[#EFF8F3]">
                StarX Flow
              </div>
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#34D399]">
                Motion-First Prototype · Isolated Stage
              </div>
            </div>
          </div>

          <div
            className="hidden sm:flex items-center gap-4 px-4 py-2 rounded-full border border-[rgba(165,232,207,0.18)] text-xs font-mono text-[#9CB3A8]"
            style={{
              backgroundColor: 'rgba(11, 21, 17, 0.72)',
              WebkitBackdropFilter: 'blur(14px)',
              backdropFilter: 'blur(14px)',
            }}
          >
            <span>τ = {tauDisplay.toFixed(1)} / 16.0</span>
            <span>TIER · {budget.tier.toUpperCase()}</span>
            {!showStaticFallback && <span className="text-[#34D399]">{fpsDisplay} FPS</span>}
          </div>
        </header>

        {/* Subtle edge-less bottom luminance scrim for WCAG contrast over bright optical strands */}
        {!showStaticFallback && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-0 h-64 z-10"
            style={{
              background:
                'linear-gradient(to top, rgba(5, 9, 8, 0.9) 0%, rgba(5, 9, 8, 0.46) 55%, rgba(5, 9, 8, 0) 100%)',
            }}
          />
        )}

        {/* Active Narrative Beat Sparse Typographic Overlay (normal-flow in static fallback) */}
        <div
          className={
            showStaticFallback
              ? 'relative z-10 px-5 sm:px-10 pt-10 max-w-6xl mx-auto space-y-2.5'
              : `pointer-events-none fixed left-5 right-5 sm:left-10 sm:right-auto ${
                  inLensBeat ? 'bottom-44 sm:bottom-30 max-w-lg' : 'bottom-20 sm:bottom-22 max-w-xl'
                } z-20 space-y-2`
          }
        >
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#34D399]">
            <Sparkles size={13} />
            <span>
              Beat {currentBeat.index} / 07 · {currentBeat.label}
            </span>
          </div>
          <h1
            className={`${
              inLensBeat ? 'text-lg sm:text-2xl' : 'text-xl sm:text-3xl'
            } font-medium tracking-tight text-[#EFF8F3] leading-tight`}
          >
            {currentBeat.summary}
          </h1>
        </div>

        {/* Beat 7 Interactive Lens Controls Overlay */}
        {!showStaticFallback && inLensBeat && (
          <div className="fixed left-5 right-5 sm:left-10 sm:right-10 bottom-16 sm:bottom-14 z-30 flex flex-wrap items-center justify-between gap-2.5 pointer-events-auto">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous optical card"
                onClick={() => stepGallery(-1)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-[rgba(165,232,207,0.22)] bg-[#14231E] text-[#EFF8F3] hover:border-[#34D399] cursor-pointer"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                aria-label="Next optical card"
                onClick={() => stepGallery(1)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-[rgba(165,232,207,0.22)] bg-[#14231E] text-[#EFF8F3] hover:border-[#34D399] cursor-pointer"
              >
                <ChevronRight size={18} />
              </button>
              <span className="text-xs font-mono text-[#DCE8E2] pl-1">
                {currentCap.code} · {currentCap.title}
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                lastTriggerRef.current = e.currentTarget;
                setSelectedCap(currentCap);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-full bg-[#A5E8CF] text-[#050908] font-semibold text-sm hover:bg-[#34D399] transition-colors cursor-pointer"
            >
              <span>Inspect {currentCap.title}</span>
              <ArrowUpRight size={16} />
            </button>
          </div>
        )}

        {/* Static / Reduced-Motion Accessible Gallery Grid */}
        {showStaticFallback && (
          <div className="relative z-10 px-5 sm:px-10 py-8 pb-20 max-w-6xl mx-auto space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {CONNECTED_CAPABILITIES.map((cap) => (
                <button
                  key={cap.id}
                  type="button"
                  onClick={(e) => {
                    lastTriggerRef.current = e.currentTarget;
                    setSelectedCap(cap);
                  }}
                  className="text-left rounded-2xl border border-[rgba(165,232,207,0.18)] bg-[#0B1511] p-5 space-y-2 hover:border-[#34D399] cursor-pointer"
                >
                  <div className="text-xs font-mono text-[#34D399]">{cap.code}</div>
                  <div className="text-lg font-medium text-[#EFF8F3]">{cap.title}</div>
                  <p className="text-xs text-[#9CB3A8]">{cap.summary}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Accessible Beat Scrubbing Pill Bar (Keyboard + Touch + Native Scroll Parity) */}
        {!showStaticFallback && (
          <nav
            aria-label="Motion sequence chapters"
            className="fixed left-5 right-5 bottom-3 z-30 flex items-center justify-center pointer-events-none"
          >
            <div
              className="flex flex-wrap items-center justify-center gap-1 p-1.5 rounded-full border border-[rgba(165,232,207,0.18)] pointer-events-auto"
              style={{
                backgroundColor: 'rgba(5, 9, 8, 0.84)',
                WebkitBackdropFilter: 'blur(16px)',
                backdropFilter: 'blur(16px)',
              }}
            >
              {MOTION_BEATS.map((beat, idx) => {
                const active = idx === activeBeatIdx;
                return (
                  <button
                    key={beat.id}
                    type="button"
                    aria-current={active ? 'step' : undefined}
                    onClick={() => jumpToBeat(idx)}
                    className={`min-h-[32px] px-3 rounded-full text-[11px] font-mono transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#34D399] text-[#050908] font-bold'
                        : 'text-[#9CB3A8] hover:text-[#EFF8F3]'
                    }`}
                  >
                    {beat.index}
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        <CapabilityDrawer
          capability={selectedCap}
          onClose={() => setSelectedCap(null)}
          restoreFocusTo={lastTriggerRef.current}
        />
      </div>
    </div>
  );
}
