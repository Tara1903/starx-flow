'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-react';
import {
  CONNECTED_CAPABILITIES,
  type CapabilityModule,
} from '@/lib/redesign/capabilityCatalog';
import { detectOpticalBudget, type OpticalBudget } from '@/lib/redesign/qualityTier';
import { CapabilityDrawer } from './CapabilityDrawer';

const CARD_VERT = /* glsl */ `
  uniform float uX;
  uniform vec2 uRes;
  uniform float uScale;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    float W = uRes.x;
    float H = uRes.y;
    float isMobile = step(W, 760.0);

    float cardW = mix(W * 0.21, W * 0.62, isMobile);
    float cx = (0.5 + uX) * W;
    float dxn = clamp((cx + (uv.x - 0.5) * cardW - W * 0.5) / W, -0.7, 0.7);

    // Subtle "smile" optical curvature along top and stepped bottom edge
    float topBase = mix(0.18, 0.20, isMobile);
    float botBase = mix(0.76, 0.74, isMobile);
    float topY = H * (topBase - 0.03 * smoothstep(0.26, 0.48, abs(dxn)));
    float botY = H * (botBase - 0.12 * smoothstep(0.10, 0.42, abs(uX)));

    float midY = (topY + botY) * 0.5;
    float cardH = (botY - topY) * uScale;
    float px = cx + (uv.x - 0.5) * cardW * uScale;
    float py = H - (midY + (0.5 - uv.y) * cardH);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(px, py, 0.0, 1.0);
  }
`;

const CARD_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHover;
  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    // Rounded-rect SDF clip cleanly in UV space
    vec2 p = abs(vUv - 0.5) - vec2(0.465, 0.465);
    float d = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - 0.032;
    float mask = 1.0 - smoothstep(-0.008, 0.008, d);
    vec3 col = tex.rgb * (1.0 + uHover * 0.12);
    gl_FragColor = vec4(col, tex.a * mask);
  }
`;

const RIM_PASS_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const RIM_PASS_FRAG = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec2 uRes;
  uniform float uTime;
  varying vec2 vUv;

  float viewportSdf(vec2 px, vec2 halfSize, float radius) {
    vec2 d = abs(px - halfSize) - (halfSize - vec2(radius));
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - radius;
  }

  void main() {
    vec2 px = vUv * uRes;
    vec2 halfSize = uRes * 0.5;
    float mDim = min(uRes.x, uRes.y);
    float rad = 0.18 * mDim;
    float inside = -viewportSdf(px, halfSize, rad);
    float rim = 0.15 * mDim * (1.0 + 0.25 * smoothstep(0.28, 0.0, vUv.y));
    float t = clamp(1.0 - inside / max(1.0, rim), 0.0, 1.0);

    vec2 eps = vec2(2.0, 0.0);
    float ddx = viewportSdf(px + eps.xy, halfSize, rad) - viewportSdf(px - eps.xy, halfSize, rad);
    float ddy = viewportSdf(px + eps.yx, halfSize, rad) - viewportSdf(px - eps.yx, halfSize, rad);
    vec2 nrm = normalize(vec2(ddx, ddy) + vec2(0.0001));

    // Optical refraction & 3-band RGB emerald dispersion along outer rim
    vec2 refrUv = (px - nrm * (t * t * rim * 0.34)) / uRes;
    float spread = t * t * t * 0.0045;
    vec2 tanDir = vec2(-nrm.y, nrm.x);

    float r = texture2D(uScene, clamp(refrUv + tanDir * spread * 1.06, 0.001, 0.999)).r;
    float g = texture2D(uScene, clamp(refrUv, 0.001, 0.999)).g;
    float b = texture2D(uScene, clamp(refrUv - tanDir * spread * 0.94, 0.001, 0.999)).b;
    vec3 col = vec3(r, g, b);

    // Subtle drifting StarX emerald/mint optical rim lights (obsidian-matched)
    float ang = atan(vUv.y - 0.5, vUv.x - 0.5);
    float glowG = 0.5 + 0.5 * sin(2.0 * ang + uTime * 0.45);
    float glowMint = 0.5 + 0.5 * cos(3.0 * ang - uTime * 0.36 + 1.4);
    vec3 rimCol = vec3(0.098, 0.710, 0.514) * glowG * 0.28
                + vec3(0.647, 0.910, 0.812) * glowMint * 0.18;
    col += rimCol * pow(t, 1.65);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function paintCapabilityTexture(cap: CapabilityModule): THREE.CanvasTexture {
  const cvs = document.createElement('canvas');
  cvs.width = 512;
  cvs.height = 680;
  const ctx = cvs.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0B1511';
    ctx.fillRect(0, 0, 512, 680);

    // Atmospheric emerald top aura
    const grad = ctx.createRadialGradient(256, 150, 20, 256, 170, 320);
    grad.addColorStop(0, `${cap.accentHex}38`);
    grad.addColorStop(1, 'rgba(5, 9, 8, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 680);

    // Hairline card rim
    ctx.strokeStyle = 'rgba(165, 232, 207, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 476, 644);

    // Eyebrow index & status pill
    ctx.fillStyle = cap.accentHex;
    ctx.font = '600 20px monospace';
    ctx.fillText(cap.code, 40, 74);

    ctx.fillStyle = '#9CB3A8';
    ctx.font = '500 16px sans-serif';
    ctx.fillText(cap.category.toUpperCase(), 40, 108);

    // Subtle StarX geometric prism emblem in center band
    ctx.save();
    ctx.translate(256, 272);
    ctx.fillStyle = cap.accentHex;
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.moveTo(0, -90);
    ctx.lineTo(16, -16);
    ctx.lineTo(84, 0);
    ctx.lineTo(16, 16);
    ctx.lineTo(0, 90);
    ctx.lineTo(-16, 16);
    ctx.lineTo(-84, 0);
    ctx.lineTo(-16, -16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;

    // Headline + Summary wrapped manually with sharper legibility
    ctx.fillStyle = '#EFF8F3';
    ctx.font = '600 36px sans-serif';
    const titleWords = cap.title.split(' ');
    let line = '';
    let y = 425;
    for (const w of titleWords) {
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

    ctx.fillStyle = '#E8F0EC';
    ctx.font = '400 22px sans-serif';
    const sumWords = cap.summary.split(' ');
    line = '';
    y += 42;
    for (const w of sumWords) {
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

    ctx.fillStyle = cap.accentHex;
    ctx.font = '600 16px monospace';
    ctx.fillText(`STATUS · ${cap.availability.toUpperCase()}`, 40, 632);
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

export function CurvedOpticalExplorer() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  const [selectedCapability, setSelectedCapability] = useState<CapabilityModule | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const targetOffsetRef = useRef(0);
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

  const count = CONNECTED_CAPABILITIES.length;

  useEffect(() => {
    setBudget(detectOpticalBudget());
  }, []);

  const stepToIndex = useCallback(
    (nextIdx: number) => {
      const clamped = ((nextIdx % count) + count) % count;
      activeIndexRef.current = clamped;
      setActiveIndex(clamped);
      const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 760;
      const pitch = isNarrow ? 0.68 : 0.224;
      targetOffsetRef.current = clamped * pitch;
    },
    [count]
  );

  const openCapability = useCallback(
    (cap: CapabilityModule, trigger?: HTMLElement | null) => {
      lastTriggerRef.current = trigger ?? null;
      setSelectedCapability(cap);
    },
    []
  );

  useEffect(() => {
    const container = stageRef.current;
    if (!container || budget.tier === 'static' || contextLost) return;

    let rafId = 0;
    let isVisible = true;
    let isTabVisible = !document.hidden;
    let disposed = false;

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(budget.dpr, 1.5));
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
      setContextLost(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, container.clientWidth * Math.min(budget.dpr, 1.5)),
      Math.max(1, container.clientHeight * Math.min(budget.dpr, 1.5)),
      { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }
    );

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050908');
    const orthoCam = new THREE.OrthographicCamera(
      0,
      Math.max(1, container.clientWidth),
      Math.max(1, container.clientHeight),
      0,
      -10,
      10
    );

    const postScene = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const postGeo = new THREE.PlaneGeometry(2, 2);
    const postUniforms = {
      uScene: { value: rt.texture },
      uRes: { value: new THREE.Vector2(container.clientWidth, container.clientHeight) },
      uTime: { value: 0 },
    };
    const postMat = new THREE.ShaderMaterial({
      vertexShader: RIM_PASS_VERT,
      fragmentShader: RIM_PASS_FRAG,
      uniforms: postUniforms,
    });
    postScene.add(new THREE.Mesh(postGeo, postMat));

    const cardGeo = new THREE.PlaneGeometry(1, 1, 24, 1);
    const textures = CONNECTED_CAPABILITIES.map(paintCapabilityTexture);
    const meshes: THREE.Mesh[] = [];
    const mats: THREE.ShaderMaterial[] = [];

    for (let i = 0; i < count; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: CARD_VERT,
        fragmentShader: CARD_FRAG,
        uniforms: {
          uMap: { value: textures[i] },
          uX: { value: i * 0.224 },
          uRes: { value: new THREE.Vector2(container.clientWidth, container.clientHeight) },
          uScale: { value: 1 },
          uHover: { value: 0 },
        },
        transparent: true,
      });
      mats.push(mat);
      const mesh = new THREE.Mesh(cardGeo, mat);
      mesh.frustumCulled = false;
      meshes.push(mesh);
      scene.add(mesh);
    }

    let currentOffset = targetOffsetRef.current;
    let dragging = false;
    let dragStartX = 0;
    let dragStartOffset = 0;
    let movedDist = 0;

    const getPitch = () => (container.clientWidth <= 760 ? 0.68 : 0.224);

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      dragStartX = e.clientX;
      dragStartOffset = targetOffsetRef.current;
      movedDist = 0;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - dragStartX;
      movedDist = Math.max(movedDist, Math.abs(dx));
      const pitch = getPitch();
      const maxOff = (count - 1) * pitch;
      targetOffsetRef.current = THREE.MathUtils.clamp(
        dragStartOffset - (dx / Math.max(1, container.clientWidth)) * 1.15,
        0,
        maxOff
      );
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (movedDist < 6) {
        const rect = container.getBoundingClientRect();
        const clickNx = (e.clientX - rect.left) / rect.width - 0.5;
        const pitch = getPitch();
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < count; i++) {
          const d = Math.abs(i * pitch - currentOffset - clickNx);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        if (bestDist < (container.clientWidth <= 760 ? 0.34 : 0.14)) {
          openCapability(CONNECTED_CAPABILITIES[bestIdx], container);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      // Only handle horizontal gesture cleanly so vertical page scrolling stays native
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
        e.preventDefault();
        const pitch = getPitch();
        const maxOff = (count - 1) * pitch;
        targetOffsetRef.current = THREE.MathUtils.clamp(
          targetOffsetRef.current + e.deltaX * 0.0005,
          0,
          maxOff
        );
      }
    };

    const el = renderer.domElement;
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    container.addEventListener('wheel', onWheel, { passive: false });

    const resizeObs = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const d = Math.min(budget.dpr, 1.5);
      orthoCam.right = w;
      orthoCam.top = h;
      orthoCam.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      rt.setSize(Math.max(1, Math.floor(w * d)), Math.max(1, Math.floor(h * d)));
      postUniforms.uRes.value.set(w, h);
      mats.forEach((m) => m.uniforms.uRes.value.set(w, h));
    });
    resizeObs.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const onVis = () => {
      isTabVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVis);

    let lastNow = performance.now();
    let lastReportedIdx = activeIndexRef.current;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      if (isVisible && isTabVisible) {
        const pitch = getPitch();
        const follow = 1 - Math.exp(-dt / 0.11);
        currentOffset += (targetOffsetRef.current - currentOffset) * follow;

        let nearestIdx = 0;
        let nearestDist = Infinity;

        for (let i = 0; i < count; i++) {
          const x = i * pitch - currentOffset;
          const dist = Math.abs(x);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearestIdx = i;
          }
          const m = mats[i];
          m.uniforms.uX.value = x;
          m.uniforms.uScale.value = 1 - Math.min(0.14, dist * 0.22);
          m.uniforms.uHover.value = dist < 0.09 ? 1.0 : 0.0;
        }

        if (nearestIdx !== lastReportedIdx) {
          lastReportedIdx = nearestIdx;
          activeIndexRef.current = nearestIdx;
          setActiveIndex(nearestIdx);
        }

        postUniforms.uTime.value = now * 0.001;

        renderer.setRenderTarget(rt);
        renderer.render(scene, orthoCam);
        renderer.setRenderTarget(null);
        renderer.render(postScene, postCam);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      el.removeEventListener('webglcontextlost', onContextLost);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('wheel', onWheel);
      document.removeEventListener('visibilitychange', onVis);
      resizeObs.disconnect();
      io.disconnect();
      rt.dispose();
      postGeo.dispose();
      postMat.dispose();
      cardGeo.dispose();
      mats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      if (el.parentNode === container) container.removeChild(el);
    };
  }, [budget.dpr, budget.tier, contextLost, count, openCapability]);

  const activeCap = CONNECTED_CAPABILITIES[activeIndex];
  const showStatic = budget.tier === 'static' || contextLost;

  return (
    <div
      className="sx-stage-frame p-4 sm:p-6 space-y-5"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') stepToIndex(activeIndex + 1);
        if (e.key === 'ArrowLeft') stepToIndex(activeIndex - 1);
      }}
    >
      {/* Top Optical Strip Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="sx-chapter-index block">{activeCap.code}</span>
          <h3 className="text-xl sm:text-2xl font-medium text-[#EFF8F3] pt-0.5">
            {activeCap.title}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => stepToIndex(activeIndex - 1)}
            aria-label="Previous capability"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-[rgba(165,232,207,0.2)] bg-[#14231E] text-[#EFF8F3] hover:border-[#34D399] transition-colors cursor-pointer"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => stepToIndex(activeIndex + 1)}
            aria-label="Next capability"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-[rgba(165,232,207,0.2)] bg-[#14231E] text-[#EFF8F3] hover:border-[#34D399] transition-colors cursor-pointer"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* Main Curved WebGL2 Stage OR Accessible Card Rail */}
      {showStatic ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CONNECTED_CAPABILITIES.map((cap, idx) => (
            <button
              key={cap.id}
              type="button"
              onClick={(e) => {
                stepToIndex(idx);
                openCapability(cap, e.currentTarget);
              }}
              className="text-left rounded-2xl border border-[rgba(165,232,207,0.16)] bg-[#0B1511] p-5 hover:border-[#34D399] transition-colors space-y-2 cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="sx-mono text-[#34D399]">{cap.code}</span>
                <span className="sx-mono text-[#9CB3A8]">{cap.availability}</span>
              </div>
              <div className="text-lg font-medium text-[#EFF8F3]">{cap.title}</div>
              <p className="text-xs text-[#9CB3A8] leading-relaxed">{cap.summary}</p>
            </button>
          ))}
        </div>
      ) : (
        <div
          ref={stageRef}
          aria-label="Interactive curved capability gallery"
          className="relative w-full h-[360px] sm:h-[430px] rounded-2xl overflow-hidden border border-[rgba(165,232,207,0.14)] cursor-grab active:cursor-grabbing"
        />
      )}

      {/* Accessible Pill Selector + Inspect Action Row (Keyboard & Touch Parity) */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[rgba(165,232,207,0.12)]">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Select capability module"
        >
          {CONNECTED_CAPABILITIES.map((cap, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={cap.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => stepToIndex(idx)}
                className={`sx-mono text-[11px] min-h-[34px] px-2.5 rounded-full transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#19B583] text-[#050908] font-semibold'
                    : 'bg-[#14231E] text-[#9CB3A8] hover:text-[#EFF8F3]'
                }`}
              >
                {String(idx + 1).padStart(2, '0')}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={(e) => openCapability(activeCap, e.currentTarget)}
          className="sx-cta-primary cursor-pointer"
        >
          <span>Inspect {activeCap.title}</span>
          <ArrowUpRight size={16} />
        </button>
      </div>

      <p className="sr-only" aria-live="polite">
        Showing capability {activeIndex + 1} of {count}: {activeCap.title}. {activeCap.summary}
      </p>

      <CapabilityDrawer
        capability={selectedCapability}
        onClose={() => setSelectedCapability(null)}
        restoreFocusTo={lastTriggerRef.current}
      />
    </div>
  );
}
