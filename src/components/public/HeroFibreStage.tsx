'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { detectOpticalBudget, type OpticalBudget } from '@/lib/redesign/qualityTier';
import {
  createStarxPrismGeometry,
  createStarxPrismMaterial,
  installProgressiveStudioIBL,
} from '@/lib/redesign/starxPrismGeometry';
import { StarXBrandMark } from './StarXBrandMark';

interface HeroFibreStageProps {
  /** Normalized scroll progress s in [0, 1] across the homepage narrative */
  progressRef: React.MutableRefObject<number>;
}

const FIBRE_VERT = /* glsl */ `
  attribute float aT;
  attribute float aSide;
  attribute vec4 aSeedA;
  attribute vec4 aSeedB;

  uniform float uTime;
  uniform float uScroll;
  uniform float uFrag;
  uniform float uUnify;
  uniform float uChampagne;
  uniform float uWidth;
  uniform vec2 uPointer;

  varying float vU;
  varying float vSide;
  varying float vRand;
  varying float vLayerMix;
  varying float vChampagneMix;

  vec2 evalStrand(float u, vec4 sa, vec4 sb) {
    // Spread vertically across the right-hand inflow band -> StarX Prism focus at origin
    float lane = (floor(sa.x * 4.0) - 1.5) * 0.62;
    float spreadY = (sa.y - 0.5) * 2.35;
    float baseAngle = mix(spreadY, lane, uFrag * 0.85);

    // Fragmentation introduces multi-lane phase divergence; Unification locks onto the crystal core
    float fragNoise = sin(u * (3.2 + sb.x * 2.8) + sa.z * 6.283 - uTime * (0.9 + sb.y * 0.7));
    float calmWave = sin(u * (1.8 + sb.x * 1.4) + sa.z * 6.283 - uTime * (0.65 + sb.y * 0.45));
    float waveAmp = mix(0.11, 0.34, uFrag) * (1.0 - 0.52 * uUnify);
    float wave = mix(calmWave, fragNoise, uFrag) * waveAmp * smoothstep(0.0, 0.35, u);

    // Parametric arc from right/left inflow into the StarX central focus then outward
    float spanX = mix(4.8, 5.6, uUnify);
    float x = mix(-spanX, spanX, u);

    // Converge gently through prism aperture around u = 0.54 without collapsing into a flat sheet
    float pinch = exp(-pow((u - 0.54) / mix(0.48, 0.22, uUnify), 2.0));
    float yScattered = baseAngle * (1.0 - 0.48 * pinch * uUnify) + wave;
    float yConverged = baseAngle * mix(1.05, 0.34, pinch) + wave * 0.65;

    // Slight vertical iris arch in Chapter 5 takeover
    float irisLift = uChampagne * sin(u * 3.14159) * (sb.z - 0.45) * 0.68;
    float y = mix(yScattered, yConverged, uUnify) + irisLift + uPointer.y * 0.14 * (u - 0.5);
    return vec2(x, y);
  }

  void main() {
    float du = 0.015;
    vec2 p0 = evalStrand(aT, aSeedA, aSeedB);
    vec2 p1 = evalStrand(min(1.0, aT + du), aSeedA, aSeedB);
    vec2 dir = normalize(p1 - p0 + vec2(0.0001, 0.0));
    vec2 nrm = vec2(-dir.y, dir.x);

    float zDepth = (aSeedA.w - 0.5) * mix(2.2, 0.75, uUnify);
    float ribbonScale = uWidth * (0.45 + 0.75 * aSeedB.w) * mix(1.0, 1.22, uChampagne);
    vec3 worldPos = vec3(p0 + nrm * (aSide * ribbonScale), zDepth - 1.15);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
    vU = aT;
    vSide = aSide;
    vRand = aSeedB.w;
    vLayerMix = aSeedA.w;
    vChampagneMix = uChampagne * smoothstep(0.46, 0.78, aT + (aSeedA.x - 0.5) * 0.12);
  }
`;

const FIBRE_FRAG = /* glsl */ `
  varying float vU;
  varying float vSide;
  varying float vRand;
  varying float vLayerMix;
  varying float vChampagneMix;

  uniform float uIntensity;
  uniform float uFrag;
  uniform float uUnify;

  vec3 toLinear(vec3 srgb) {
    return srgb * srgb;
  }

  void main() {
    float x = abs(vSide);
    // Razor-thin optical filament profile so 360-720 strands weave delicate silk without whiteout
    float body = 0.45 * exp(-x * x * 4.5) + 0.55 * exp(-x * x * 22.0);
    float ends = smoothstep(0.0, 0.12, vU) * smoothstep(1.0, 0.88, vU);

    vec3 deepForest = toLinear(vec3(0.078, 0.490, 0.357));   // #147D5B
    vec3 emeraldCore = toLinear(vec3(0.098, 0.710, 0.514));  // #19B583
    vec3 emeraldBright = toLinear(vec3(0.204, 0.827, 0.600)); // #34D399
    vec3 mintCore = toLinear(vec3(0.647, 0.910, 0.812));     // #A5E8CF
    vec3 sageMuted = toLinear(vec3(0.373, 0.478, 0.431));    // #5F7A6E
    vec3 champagne = toLinear(vec3(0.949, 0.839, 0.627));    // #F2D6A0

    vec3 baseCol = mix(deepForest, emeraldCore, 0.35 + 0.65 * vRand);
    baseCol = mix(baseCol, sageMuted, uFrag * 0.45 * (1.0 - vLayerMix));
    baseCol = mix(baseCol, emeraldBright, uUnify * 0.45 * vRand);
    baseCol = mix(baseCol, mintCore, exp(-x * x * 28.0) * 0.32 * uUnify);
    baseCol = mix(baseCol, champagne, vChampagneMix * 0.92);

    float filamentEnergy = body * ends * uIntensity * (0.24 + 0.34 * vRand);
    // Soft rolloff prevents multi-strand additive blowout while lighting individual filaments clearly
    vec3 colOut = baseCol * filamentEnergy;
    gl_FragColor = vec4(colOut, clamp(filamentEnergy * 1.35, 0.0, 1.0));
  }
`;

export function HeroFibreStage({ progressRef }: HeroFibreStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [budget, setBudget] = useState<OpticalBudget>(() => ({
    tier: 'static',
    dpr: 1,
    strandCount: 0,
    strandSegments: 0,
    enableBloom: false,
    enableDispersion: false,
    reducedMotion: false,
  }));
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    setBudget(detectOpticalBudget());
  }, []);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || budget.tier === 'static' || contextLost) return;

    let rafId = 0;
    let isVisible = true;
    let isTabVisible = typeof document === 'undefined' ? true : !document.hidden;
    let disposed = false;

    const renderer = new THREE.WebGLRenderer({
      antialias: budget.tier !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(budget.dpr);
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    renderer.setClearColor('#050908', 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
      setContextLost(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050908');
    scene.fog = new THREE.FogExp2('#050908', 0.065);

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      50
    );
    camera.position.set(0, 0.15, 6.1);

    const cleanupIBL = installProgressiveStudioIBL(
      renderer,
      scene,
      budget.tier === 'high'
    );

    // Studio key & emerald rim lights for the StarX Prism
    const keyLight = new THREE.DirectionalLight('#EFF8F3', 2.1);
    keyLight.position.set(3.2, 4.0, 4.5);
    scene.add(keyLight);

    const emeraldRim = new THREE.PointLight('#34D399', 4.4, 14, 1.4);
    emeraldRim.position.set(-2.6, 1.4, 2.2);
    scene.add(emeraldRim);

    const champagneRim = new THREE.PointLight('#F2D6A0', 0.0, 14, 1.4);
    champagneRim.position.set(2.8, -0.8, 2.4);
    scene.add(champagneRim);

    // Persistent 3D StarX Prism v2 Protagonist
    const prismGeo = createStarxPrismGeometry();
    const prismMat = createStarxPrismMaterial(budget.enableDispersion);
    const prismMesh = new THREE.Mesh(prismGeo, prismMat);
    const prismGroup = new THREE.Group();
    prismGroup.add(prismMesh);
    scene.add(prismGroup);

    // Instanced Ribbon Fibres
    const segs = Math.max(16, budget.strandSegments);
    const count = Math.max(60, budget.strandCount);
    const vertsPerStrand = (segs + 1) * 2;
    const basePos = new Float32Array(vertsPerStrand * 3);
    const baseT = new Float32Array(vertsPerStrand);
    const baseSide = new Float32Array(vertsPerStrand);
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const vIdx = i * 2;
      baseT[vIdx] = t;
      baseT[vIdx + 1] = t;
      baseSide[vIdx] = -1;
      baseSide[vIdx + 1] = 1;
      if (i < segs) {
        indices.push(vIdx, vIdx + 1, vIdx + 2);
        indices.push(vIdx + 1, vIdx + 3, vIdx + 2);
      }
    }

    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
    instGeo.setAttribute('aT', new THREE.BufferAttribute(baseT, 1));
    instGeo.setAttribute('aSide', new THREE.BufferAttribute(baseSide, 1));
    instGeo.setIndex(indices);
    instGeo.instanceCount = count;

    const seedA = new Float32Array(count * 4);
    const seedB = new Float32Array(count * 4);
    // Deterministic PRNG for clean repeatable visual silhouette
    let s = 13379;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      seedA[i * 4 + 0] = rand();
      seedA[i * 4 + 1] = rand();
      seedA[i * 4 + 2] = rand();
      seedA[i * 4 + 3] = rand();
      seedB[i * 4 + 0] = rand();
      seedB[i * 4 + 1] = rand();
      seedB[i * 4 + 2] = rand();
      seedB[i * 4 + 3] = rand();
    }
    instGeo.setAttribute('aSeedA', new THREE.InstancedBufferAttribute(seedA, 4));
    instGeo.setAttribute('aSeedB', new THREE.InstancedBufferAttribute(seedB, 4));

    const fibreUniforms = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uFrag: { value: 0 },
      uUnify: { value: 0.45 },
      uChampagne: { value: 0 },
      uWidth: { value: budget.tier === 'low' ? 0.015 : 0.013 },
      uIntensity: { value: budget.tier === 'low' ? 0.92 : 0.88 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    };

    const fibreMat = new THREE.ShaderMaterial({
      vertexShader: FIBRE_VERT,
      fragmentShader: FIBRE_FRAG,
      uniforms: fibreUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const fibreMesh = new THREE.Mesh(instGeo, fibreMat);
    fibreMesh.frustumCulled = false;
    scene.add(fibreMesh);

    const pointerTarget = new THREE.Vector2(0, 0);
    const pointerSmooth = new THREE.Vector2(0, 0);
    const onPointerMove = (e: PointerEvent) => {
      pointerTarget.set(
        (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2,
        -(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2
      );
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, budget.dpr));
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    let lastNow = performance.now();
    let smoothScroll = progressRef.current;
    let simTime = 0;

    const smoothStep = (edge0: number, edge1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      if (isVisible && isTabVisible) {
        simTime += dt;
        const targetS = progressRef.current;
        const follow = 1 - Math.exp(-dt / 0.14);
        smoothScroll += (targetS - smoothScroll) * follow;
        pointerSmooth.lerp(pointerTarget, follow * 0.6);

        // Chapter weights along normalized homepage scroll [0..1]
        const frag =
          smoothStep(0.06, 0.16, smoothScroll) *
          (1 - smoothStep(0.24, 0.34, smoothScroll));
        const unify =
          smoothStep(0.18, 0.32, smoothScroll) *
          (1 - smoothStep(0.75, 0.88, smoothScroll));
        const champagne =
          smoothStep(0.6, 0.72, smoothScroll) *
          (1 - smoothStep(0.84, 0.94, smoothScroll));
        const heroDrop = smoothStep(0.32, 0.44, smoothScroll);

        fibreUniforms.uTime.value = simTime;
        fibreUniforms.uScroll.value = smoothScroll;
        fibreUniforms.uFrag.value = frag;
        fibreUniforms.uUnify.value = Math.max(0.25, unify);
        fibreUniforms.uChampagne.value = champagne;
        fibreUniforms.uPointer.value.copy(pointerSmooth);
        fibreUniforms.uIntensity.value =
          (budget.tier === 'low' ? 0.92 : 0.88) * (1 - 0.35 * heroDrop);

        champagneRim.intensity = champagne * 4.8;
        emeraldRim.intensity = 5.6 * (1 - 0.45 * champagne);

        // Position persistent StarX Prism cleanly without blocking mobile copy
        const isNarrow = container.clientWidth < 768;
        const prismTargetX = isNarrow
          ? 0
          : THREE.MathUtils.lerp(1.42, 0.0, smoothStep(0.08, 0.3, smoothScroll));
        const prismTargetY = isNarrow
          ? THREE.MathUtils.lerp(1.55, 0.4, smoothStep(0.06, 0.32, smoothScroll))
          : THREE.MathUtils.lerp(0.06, 0.22, smoothStep(0.55, 0.85, smoothScroll));
        const prismScale = isNarrow
          ? THREE.MathUtils.lerp(0.48, 0.42, heroDrop)
          : THREE.MathUtils.lerp(1.06, 0.82, heroDrop);

        prismGroup.position.set(prismTargetX, prismTargetY, 0.4);
        prismGroup.scale.setScalar(prismScale);
        prismGroup.rotation.y = simTime * 0.22 + smoothScroll * 2.1 + pointerSmooth.x * 0.14;
        prismGroup.rotation.x = Math.sin(simTime * 0.45) * 0.08 + pointerSmooth.y * 0.09;
        prismGroup.rotation.z = smoothScroll * 0.28;

        camera.position.x = -0.35 * frag + pointerSmooth.x * 0.12;
        camera.position.y = 0.15 + 0.12 * frag - 0.15 * smoothStep(0.75, 1.0, smoothScroll);
        camera.position.z = THREE.MathUtils.lerp(6.1, 4.95, unify);
        camera.lookAt(0, 0, 0);

        renderer.render(scene, camera);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      io.disconnect();
      cleanupIBL();
      prismGeo.dispose();
      prismMat.dispose();
      instGeo.dispose();
      fibreMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [budget, contextLost, progressRef]);

  const showStaticFallback = budget.tier === 'static' || contextLost;

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      style={{ backgroundColor: 'var(--sx-obsidian, #050908)' }}
    >
      {showStaticFallback && (
        <div
          className="absolute inset-0 flex items-center justify-end pr-[8vw] opacity-35"
          style={{
            background:
              'radial-gradient(ellipse 68% 58% at 72% 38%, rgba(25, 181, 131, 0.22), rgba(5, 9, 8, 0.98) 72%)',
          }}
        >
          <StarXBrandMark size={320} className="opacity-70" />
        </div>
      )}
    </div>
  );
}
