'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Monitor, Smartphone, Tablet, Tv, Watch } from 'lucide-react';
import type { ShowcaseDeviceKey } from '@/lib/releases/platformCatalog';
import { detectOpticalBudget, type OpticalBudget } from '@/lib/redesign/qualityTier';
import {
  createStarxPrismGeometry,
  createStarxPrismMaterial,
  installProgressiveStudioIBL,
} from '@/lib/redesign/starxPrismGeometry';

const DEVICE_META: ReadonlyArray<{
  key: ShowcaseDeviceKey;
  label: string;
  caption: string;
  icon: typeof Monitor;
  fallbackImg?: string;
}> = [
  { key: 'desktop', label: 'Windows', caption: 'Native Action Center alerts & liquid shell', icon: Monitor },
  { key: 'phone', label: 'Android', caption: 'FCM push, Crashlytics & offline outbox', icon: Smartphone, fallbackImg: '/android-dashboard.webp' },
  { key: 'tablet', label: 'Web / PWA', caption: 'Instant browser OS with FCM Web Push', icon: Tablet, fallbackImg: '/android-calendar.webp' },
  { key: 'tv', label: 'Android TV', caption: '10-foot read-only mission control (Beta)', icon: Tv },
  { key: 'watch', label: 'Wear OS', caption: 'Glanceable OLED wrist companion (Beta)', icon: Watch },
];

const CAMERA_TARGETS: Record<ShowcaseDeviceKey, { pos: [number, number, number]; look: [number, number, number] }> = {
  desktop: { pos: [-1.45, 0.72, 6.2], look: [-0.85, 0.18, -0.25] },
  phone: { pos: [1.55, 0.55, 5.45], look: [1.05, 0.18, 0.25] },
  tablet: { pos: [0.08, 0.68, 6.05], look: [0.05, 0.22, -0.05] },
  tv: { pos: [0.0, 1.05, 8.2], look: [0.15, 0.45, -1.6] },
  watch: { pos: [2.55, 0.48, 5.4], look: [2.15, 0.08, 0.35] },
};

function drawDesktopScreenCanvas(ctx: CanvasRenderingContext2D) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#040907');
  bg.addColorStop(1, '#0b1913');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Ambient emerald glow
  const rad = ctx.createRadialGradient(W * 0.72, H * 0.18, 20, W * 0.72, H * 0.18, 420);
  rad.addColorStop(0, 'rgba(52,211,153,0.22)');
  rad.addColorStop(1, 'rgba(5,9,8,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(20,35,30,0.92)';
  ctx.fillRect(0, 0, W, 52);
  ctx.strokeStyle = 'rgba(165,232,207,0.18)';
  ctx.beginPath();
  ctx.moveTo(0, 52);
  ctx.lineTo(W, 52);
  ctx.stroke();

  ctx.fillStyle = '#34D399';
  ctx.beginPath();
  ctx.arc(28, 26, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#EFF8F3';
  ctx.font = '600 18px sans-serif';
  ctx.fillText('StarX Flow  —  Desktop Business OS', 48, 32);

  // KPI strip
  const cards = [
    ['LIVE WORKSPACE', '25s feed sync'],
    ['NOTIFICATIONS', 'Action Center'],
    ['SIGN-IN', 'Browser PKCE'],
  ];
  cards.forEach(([k, v], i) => {
    const x = 36 + i * 316;
    ctx.fillStyle = 'rgba(11,21,17,0.88)';
    ctx.fillRect(x, 82, 292, 108);
    ctx.strokeStyle = 'rgba(165,232,207,0.18)';
    ctx.strokeRect(x, 82, 292, 108);
    ctx.fillStyle = '#34D399';
    ctx.font = '600 12px monospace';
    ctx.fillText(k, x + 22, 118);
    ctx.fillStyle = '#EFF8F3';
    ctx.font = '600 26px sans-serif';
    ctx.fillText(v, x + 22, 160);
  });

  // Graph wave
  ctx.strokeStyle = '#34D399';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const px = 42 + (i / 40) * (W - 84);
    const py = 460 - Math.sin(i * 0.25) * 48 - i * 3.1;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Toast overlay
  ctx.fillStyle = 'rgba(16,38,29,0.96)';
  ctx.fillRect(W - 360, 224, 324, 96);
  ctx.strokeStyle = 'rgba(52,211,153,0.55)';
  ctx.strokeRect(W - 360, 224, 324, 96);
  ctx.fillStyle = '#34D399';
  ctx.font = '600 12px monospace';
  ctx.fillText('ACTION CENTER ALERT', W - 336, 256);
  ctx.fillStyle = '#EFF8F3';
  ctx.font = '500 18px sans-serif';
  ctx.fillText('New booking confirmed', W - 336, 286);
}

function drawTvCanvas(ctx: CanvasRenderingContext2D) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = '#030706';
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.45, 420);
  g.addColorStop(0, 'rgba(25,181,131,0.20)');
  g.addColorStop(1, 'rgba(3,7,6,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#34D399';
  ctx.font = '600 16px monospace';
  ctx.fillText('STARX FLOW TV · READ-ONLY MISSION CONTROL', 44, 56);
  ctx.fillStyle = '#EFF8F3';
  ctx.font = '500 54px sans-serif';
  ctx.fillText('142 Leads · 28 Bookings', 44, 150);
  ctx.strokeStyle = 'rgba(52,211,153,0.8)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i <= 30; i++) {
    const x = 44 + (i / 30) * (W - 88);
    const y = 340 - Math.sin(i * 0.35) * 42 - i * 2.2;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawWatchCanvas(ctx: CanvasRenderingContext2D) {
  const S = ctx.canvas.width;
  ctx.fillStyle = '#020605';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#34D399';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.4, -Math.PI / 2, Math.PI * 1.15);
  ctx.stroke();
  ctx.fillStyle = '#EFF8F3';
  ctx.font = '600 68px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('3', S / 2, S / 2 + 10);
  ctx.fillStyle = '#9CB3A8';
  ctx.font = '500 24px monospace';
  ctx.fillText('OPEN TASKS', S / 2, S / 2 + 54);
}

export function SpatialDownloadStage3D({
  activeDevice,
  onSelectDevice,
}: {
  activeDevice: ShowcaseDeviceKey;
  onSelectDevice: (device: ShowcaseDeviceKey) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<ShowcaseDeviceKey>(activeDevice);
  activeRef.current = activeDevice;

  const [budget, setBudget] = useState<OpticalBudget>({
    tier: 'static',
    dpr: 1,
    strandCount: 0,
    strandSegments: 0,
    enableBloom: false,
    enableDispersion: false,
    reducedMotion: false,
  });
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    setBudget(detectOpticalBudget());
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || budget.tier === 'static' || contextLost) return;

    let rafId = 0;
    let disposed = false;
    let isVisible = true;
    let isTabVisible = !document.hidden;

    const renderer = new THREE.WebGLRenderer({
      antialias: budget.tier !== 'low',
      powerPreference: 'high-performance',
      alpha: true,
    });
    renderer.setPixelRatio(Math.min(budget.dpr, 1.75));
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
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

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      40,
    );
    camera.position.set(-1.45, 0.72, 6.2);

    const cleanupIBL = installProgressiveStudioIBL(renderer, scene, budget.tier === 'high');

    const keyLight = new THREE.DirectionalLight('#EFF8F3', 2.4);
    keyLight.position.set(3.2, 5.2, 4.4);
    scene.add(keyLight);

    const emeraldRim = new THREE.PointLight('#34D399', 5.2, 16, 1.35);
    emeraldRim.position.set(-3.4, 2.2, 2.5);
    scene.add(emeraldRim);

    const mintFill = new THREE.PointLight('#A5E8CF', 2.6, 14, 1.5);
    mintFill.position.set(3.4, -1.2, 3.0);
    scene.add(mintFill);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTex: THREE.Texture[] = [];

    const track = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeos.push(g);
      return g;
    };
    const trackM = <T extends THREE.Material>(m: T): T => {
      disposableMats.push(m);
      return m;
    };
    const trackT = <T extends THREE.Texture>(t: T): T => {
      disposableTex.push(t);
      return t;
    };

    const obsidianBody = trackM(
      new THREE.MeshStandardMaterial({
        color: '#0A1410',
        metalness: 0.72,
        roughness: 0.24,
      }),
    );
    const liquidGlassEdge = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#34D399',
        metalness: 0.05,
        roughness: 0.08,
        transmission: budget.tier === 'low' ? 0.4 : 0.85,
        thickness: 0.4,
        ior: 1.52,
        clearcoat: 1,
        transparent: true,
        opacity: 0.9,
      }),
    );

    // Floating StarX compass prism above the ensemble
    const prismGeo = track(createStarxPrismGeometry());
    const prismMat = trackM(createStarxPrismMaterial(budget.enableDispersion));
    const prismMesh = new THREE.Mesh(prismGeo, prismMat);
    prismMesh.scale.setScalar(0.42);
    prismMesh.position.set(-1.35, 1.72, -1.1);
    stageGroup.add(prismMesh);

    // Reflective obsidian pedestal halo
    const ringGeo = track(new THREE.TorusGeometry(3.1, 0.014, 16, 120));
    const ringMat = trackM(
      new THREE.MeshStandardMaterial({
        color: '#19B583',
        emissive: '#19B583',
        emissiveIntensity: 0.75,
        metalness: 0.5,
        roughness: 0.2,
      }),
    );
    const orbitRing = new THREE.Mesh(ringGeo, ringMat);
    orbitRing.rotation.x = Math.PI / 2;
    orbitRing.position.set(0, -1.08, -0.2);
    stageGroup.add(orbitRing);

    // 1. Desktop Workstation
    const desktopGroup = new THREE.Group();
    desktopGroup.position.set(-1.75, -0.04, 0.05);
    desktopGroup.rotation.y = 0.26;
    stageGroup.add(desktopGroup);

    const dCanvas = document.createElement('canvas');
    dCanvas.width = 1024;
    dCanvas.height = 640;
    const dCtx = dCanvas.getContext('2d');
    if (dCtx) drawDesktopScreenCanvas(dCtx);
    const dTex = trackT(new THREE.CanvasTexture(dCanvas));
    dTex.colorSpace = THREE.SRGBColorSpace;

    desktopGroup.add(new THREE.Mesh(track(new THREE.BoxGeometry(2.38, 1.48, 0.08)), obsidianBody));
    const dGlassRim = new THREE.Mesh(track(new THREE.BoxGeometry(2.46, 1.56, 0.03)), liquidGlassEdge);
    dGlassRim.position.z = -0.02;
    desktopGroup.add(dGlassRim);
    const dScreen = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2.24, 1.36)),
      trackM(new THREE.MeshBasicMaterial({ map: dTex })),
    );
    dScreen.position.z = 0.044;
    desktopGroup.add(dScreen);
    const dBase = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.06, 1.45)), obsidianBody);
    dBase.position.set(0, -0.78, 0.62);
    dBase.rotation.x = 0.14;
    desktopGroup.add(dBase);

    // 2. Tablet / PWA Centerpiece
    const tabletGroup = new THREE.Group();
    tabletGroup.position.set(0.16, -0.1, 0.28);
    stageGroup.add(tabletGroup);

    const texLoader = new THREE.TextureLoader();
    const phoneTex = trackT(texLoader.load('/android-dashboard.webp'));
    phoneTex.colorSpace = THREE.SRGBColorSpace;
    const tabletTex = trackT(texLoader.load('/android-calendar.webp'));
    tabletTex.colorSpace = THREE.SRGBColorSpace;

    tabletGroup.add(new THREE.Mesh(track(new THREE.BoxGeometry(1.12, 1.48, 0.06)), obsidianBody));
    const tScreen = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.02, 1.38)),
      trackM(new THREE.MeshBasicMaterial({ map: tabletTex })),
    );
    tScreen.position.z = 0.035;
    tabletGroup.add(tScreen);

    // 3. Android Phone
    const phoneGroup = new THREE.Group();
    phoneGroup.position.set(1.48, -0.05, 0.48);
    phoneGroup.rotation.y = -0.22;
    stageGroup.add(phoneGroup);

    phoneGroup.add(new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 1.56, 0.075)), obsidianBody));
    const pGlassEdge = new THREE.Mesh(track(new THREE.BoxGeometry(0.81, 1.61, 0.025)), liquidGlassEdge);
    pGlassEdge.position.z = -0.02;
    phoneGroup.add(pGlassEdge);
    const pScreen = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.68, 1.46)),
      trackM(new THREE.MeshBasicMaterial({ map: phoneTex })),
    );
    pScreen.position.z = 0.042;
    phoneGroup.add(pScreen);

    // 4. Android TV Panel
    const tvGroup = new THREE.Group();
    tvGroup.position.set(-0.05, 0.52, -2.15);
    stageGroup.add(tvGroup);

    const tvCanvas = document.createElement('canvas');
    tvCanvas.width = 960;
    tvCanvas.height = 540;
    const tvCtx = tvCanvas.getContext('2d');
    if (tvCtx) drawTvCanvas(tvCtx);
    const tvTex = trackT(new THREE.CanvasTexture(tvCanvas));
    tvTex.colorSpace = THREE.SRGBColorSpace;

    tvGroup.add(new THREE.Mesh(track(new THREE.BoxGeometry(3.45, 1.92, 0.07)), obsidianBody));
    const tvScreen = new THREE.Mesh(
      track(new THREE.PlaneGeometry(3.32, 1.79)),
      trackM(new THREE.MeshBasicMaterial({ map: tvTex })),
    );
    tvScreen.position.z = 0.04;
    tvGroup.add(tvScreen);

    // 5. Wear OS Watch
    const watchGroup = new THREE.Group();
    watchGroup.position.set(2.58, -0.14, 0.58);
    watchGroup.rotation.y = -0.32;
    stageGroup.add(watchGroup);

    const wCanvas = document.createElement('canvas');
    wCanvas.width = 320;
    wCanvas.height = 320;
    const wCtx = wCanvas.getContext('2d');
    if (wCtx) drawWatchCanvas(wCtx);
    const wTex = trackT(new THREE.CanvasTexture(wCanvas));
    wTex.colorSpace = THREE.SRGBColorSpace;

    const watchRing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 48)),
      obsidianBody,
    );
    watchRing.rotation.x = Math.PI / 2;
    watchGroup.add(watchRing);
    const watchFace = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.4, 48)),
      trackM(new THREE.MeshBasicMaterial({ map: wTex })),
    );
    watchFace.position.z = 0.074;
    watchGroup.add(watchFace);
    const watchCrystal = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.41, 32, 16, 0, Math.PI * 2, 0, 0.35)),
      liquidGlassEdge,
    );
    watchCrystal.rotation.x = Math.PI / 2;
    watchCrystal.position.z = -0.3;
    watchGroup.add(watchCrystal);

    // Subtle emerald particles
    const starCount = budget.tier === 'high' ? 80 : 32;
    const posArr = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      posArr[i * 3] = (Math.random() - 0.5) * 9;
      posArr[i * 3 + 1] = (Math.random() - 0.5) * 5;
      posArr[i * 3 + 2] = (Math.random() - 0.5) * 5 - 1;
    }
    const ptsGeo = track(new THREE.BufferGeometry());
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const ptsMat = trackM(
      new THREE.PointsMaterial({
        color: '#34D399',
        size: 0.032,
        transparent: true,
        opacity: 0.45,
      }),
    );
    const pts = new THREE.Points(ptsGeo, ptsMat);
    scene.add(pts);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointer = (e: PointerEvent) => {
      const r = container.getBoundingClientRect();
      if (!r.width || !r.height) return;
      pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 0.42;
      pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 0.22;
    };
    container.addEventListener('pointermove', onPointer, { passive: true });

    const resizeObs = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObs.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    io.observe(container);

    const onVis = () => {
      isTabVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVis);

    const currentLook = new THREE.Vector3(-0.85, 0.18, -0.25);
    const desiredLook = new THREE.Vector3();
    const desiredPos = new THREE.Vector3();
    let lastNow = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      if (isVisible && isTabVisible) {
        const t = now * 0.001;
        const spec = CAMERA_TARGETS[activeRef.current];
        const scrollRatio = Math.min(1, Math.max(0, window.scrollY / 900));

        pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt * 4));
        pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt * 4));

        desiredPos.set(
          spec.pos[0] + pointer.x * 0.85,
          spec.pos[1] - pointer.y * 0.45 + scrollRatio * 0.4,
          spec.pos[2] + scrollRatio * 0.75,
        );
        desiredLook.set(spec.look[0], spec.look[1], spec.look[2]);

        const lerpFactor = budget.reducedMotion ? 1 : 1 - Math.exp(-dt * 3.8);
        camera.position.lerp(desiredPos, lerpFactor);
        currentLook.lerp(desiredLook, lerpFactor);
        camera.lookAt(currentLook);

        if (!budget.reducedMotion) {
          prismMesh.rotation.y = t * 0.42;
          prismMesh.position.y = 1.72 + Math.sin(t * 1.1) * 0.05;
          orbitRing.rotation.z = t * 0.08;
          phoneGroup.position.y = -0.05 + Math.sin(t * 0.9 + 1.2) * 0.03;
          watchGroup.position.y = -0.14 + Math.sin(t * 1.05 + 2.1) * 0.03;
          tabletGroup.position.y = -0.1 + Math.sin(t * 0.85) * 0.025;
        }

        renderer.render(scene, camera);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      container.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVis);
      resizeObs.disconnect();
      io.disconnect();
      cleanupIBL();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTex.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [budget.dpr, budget.enableDispersion, budget.reducedMotion, budget.tier, contextLost]);

  const activeMeta = DEVICE_META.find((d) => d.key === activeDevice) ?? DEVICE_META[0];
  const useFallback = budget.tier === 'static' || contextLost;

  return (
    <div className="relative rounded-[28px] border border-[rgba(165,232,207,0.18)] bg-[radial-gradient(ellipse_at_55%_25%,rgba(25,181,131,0.16),rgba(5,9,8,0.96)_62%)] p-3 sm:p-4 shadow-[0_36px_120px_rgba(0,0,0,0.65)]">
      {useFallback ? (
        <div className="flex h-[330px] sm:h-[420px] flex-col items-center justify-center gap-5 rounded-[22px] border border-[rgba(165,232,207,0.12)] bg-[#07100C] p-6 text-center">
          {activeMeta.fallbackImg ? (
            <img
              src={activeMeta.fallbackImg}
              alt={`${activeMeta.label} preview`}
              width={180}
              height={360}
              className="max-h-[260px] w-auto rounded-[22px] border border-[rgba(165,232,207,0.28)] shadow-[0_24px_80px_rgba(25,181,131,0.18)]"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-3xl border border-[#34D399]/40 bg-[#0B1511] text-[#34D399] shadow-[0_0_50px_rgba(52,211,153,0.22)]">
              <activeMeta.icon size={42} />
            </div>
          )}
          <div className="space-y-1">
            <p className="text-base font-medium text-[#EFF8F3]">StarX Flow for {activeMeta.label}</p>
            <p className="text-xs text-[#9CB3A8]">{activeMeta.caption}</p>
          </div>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="h-[340px] sm:h-[430px] lg:h-[470px] w-full overflow-hidden rounded-[22px] bg-[radial-gradient(ellipse_at_50%_0%,rgba(52,211,153,0.12),rgba(5,9,8,0.88)_70%)]"
        />
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Select 3D device showcase">
          {DEVICE_META.map(({ key, label, icon: Icon }) => {
            const active = activeDevice === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectDevice(key)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#19B583] text-[#050908] font-semibold'
                    : 'border border-[rgba(165,232,207,0.16)] bg-[#0B1511]/90 text-[#EFF8F3] hover:border-[#34D399]'
                }`}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <span className="sx-mono text-[11px] text-[#9CB3A8]">{activeMeta.caption}</span>
      </div>
    </div>
  );
}
