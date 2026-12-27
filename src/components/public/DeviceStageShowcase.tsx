'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import Link from 'next/link';
import { ArrowUpRight, Bot, CalendarCheck, Database, Inbox, ShieldCheck } from 'lucide-react';
import { detectOpticalBudget, type OpticalBudget } from '@/lib/redesign/qualityTier';
import { installProgressiveStudioIBL } from '@/lib/redesign/starxPrismGeometry';

type ModuleKey = 'inbox' | 'knowledge' | 'calendar' | 'crm';

interface WorkspaceViewSpec {
  id: ModuleKey;
  index: string;
  label: string;
  headline: string;
  description: string;
  channelBadge: string;
  mobileImage: string;
  mobileAlt: string;
  rows: readonly { title: string; meta: string; status: string; accent?: 'emerald' | 'champagne' }[];
}

const WORKSPACE_VIEWS: readonly WorkspaceViewSpec[] = [
  {
    id: 'inbox',
    index: '01',
    label: 'Unified Inbox',
    headline: 'Web Chat & Email routed with grounded AI',
    description:
      'Every thread preserves full customer context. Staff can inspect sources or click Take Over to pause AI replies immediately.',
    channelBadge: 'Web Chat · Email · WhatsApp · IG · Messenger',
    mobileImage: '/android-dashboard.webp',
    mobileAlt: 'StarX Flow Android app unified dashboard view',
    rows: [
      { title: 'Priya Nair · Appointment follow-up', meta: 'Web Chat · 2m ago', status: 'AI Grounded', accent: 'emerald' },
      { title: 'Hannah Lin · Reschedule request', meta: 'Business Email · 9m ago', status: 'Take Over Paused', accent: 'champagne' },
      { title: 'Marco Silva · Service brochure enquiry', meta: 'Web Chat · 18m ago', status: 'Replied from KB', accent: 'emerald' },
    ],
  },
  {
    id: 'knowledge',
    index: '02',
    label: 'AI Knowledge & Gaps',
    headline: 'Website extraction + honest policy boundaries',
    description:
      'Index your pages and policies once. Unanswered customer questions surface as knowledge gaps instead of fabricated responses.',
    channelBadge: 'Website Extractor · Gap Alerts',
    mobileImage: '/android-dashboard.webp',
    mobileAlt: 'StarX Flow Android workspace overview',
    rows: [
      { title: 'Services & pricing extract', meta: 'Synced from workspace docs', status: 'Indexed', accent: 'emerald' },
      { title: 'After-hours cancellation window', meta: 'Detected from 2 enquiries', status: 'Gap Alert', accent: 'champagne' },
      { title: 'Industry preset guardrails', meta: 'Layered system composition', status: 'Active', accent: 'emerald' },
    ],
  },
  {
    id: 'calendar',
    index: '03',
    label: 'Live Calendar Sync',
    headline: 'Double-booking prevention via live sync',
    description:
      'Connected with approved Google Calendar and Outlook availability checks plus database overlap protection.',
    channelBadge: 'Google Calendar · Outlook Sync',
    mobileImage: '/android-calendar.webp',
    mobileAlt: 'StarX Flow Android live calendar screen',
    rows: [
      { title: '10:30 · Initial Consultation (30m)', meta: 'Google Calendar verified', status: 'Confirmed', accent: 'emerald' },
      { title: '13:00 · Operator Review Window', meta: 'Exclusion constraint active', status: 'Reserved', accent: 'emerald' },
      { title: '15:15 · Client Onboarding Call', meta: 'Auto-confirmation sent', status: 'Synced', accent: 'emerald' },
    ],
  },
  {
    id: 'crm',
    index: '04',
    label: 'CRM & Lead Pipeline',
    headline: 'Duplicate detection & stale-lead monitoring',
    description:
      'Saved filters, lifecycle stages, and duplicate warnings keep customer records clean across shared workspaces.',
    channelBadge: 'Saved Filters · Duplicate Check',
    mobileImage: '/android-leads.webp',
    mobileAlt: 'StarX Flow Android CRM leads pipeline screen',
    rows: [
      { title: 'Saved View: High-intent follow-ups', meta: 'Filter active in CRM', status: 'Live Filter', accent: 'emerald' },
      { title: 'Potential duplicate phone detected', meta: 'Merge prompt in lead drawer', status: 'Flagged', accent: 'champagne' },
      { title: 'Stale enquiry threshold alert', meta: 'No outbound follow-up > 48h', status: 'Needs Action', accent: 'champagne' },
    ],
  },
];

function drawWorkspaceScreen(
  ctx: CanvasRenderingContext2D,
  view: WorkspaceViewSpec
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;

  // Obsidian Forest UI Canvas
  ctx.fillStyle = '#050908';
  ctx.fillRect(0, 0, W, H);

  // Subtle top bar
  ctx.fillStyle = '#0B1511';
  ctx.fillRect(0, 0, W, 64);
  ctx.strokeStyle = 'rgba(165,232,207,0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(W, 64);
  ctx.stroke();

  // Window chrome + StarX header
  const dots = ['#34D399', '#19B583', '#147D5B'];
  dots.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(34 + i * 20, 32, 5.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#EFF8F3';
  ctx.font = '600 18px sans-serif';
  ctx.fillText(`StarX Flow · ${view.label}`, 120, 38);

  ctx.fillStyle = '#9CB3A8';
  ctx.font = '500 13px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('REPRESENTATIVE PRODUCT UI', W - 28, 37);
  ctx.textAlign = 'left';

  // Left Sidebar Rail
  ctx.fillStyle = '#0B1511';
  ctx.fillRect(24, 92, 240, H - 116);
  ctx.strokeStyle = 'rgba(165,232,207,0.12)';
  ctx.strokeRect(24, 92, 240, H - 116);

  WORKSPACE_VIEWS.forEach((item, idx) => {
    const y = 118 + idx * 58;
    const isActive = item.id === view.id;
    ctx.fillStyle = isActive ? 'rgba(25, 181, 131, 0.16)' : 'transparent';
    ctx.fillRect(38, y, 212, 44);
    if (isActive) {
      ctx.strokeStyle = '#34D399';
      ctx.strokeRect(38, y, 212, 44);
    }
    ctx.fillStyle = isActive ? '#34D399' : '#5F7A6E';
    ctx.font = '600 12px monospace';
    ctx.fillText(item.index, 52, y + 27);
    ctx.fillStyle = isActive ? '#EFF8F3' : '#9CB3A8';
    ctx.font = '500 15px sans-serif';
    ctx.fillText(item.label, 84, y + 27);
  });

  // Main Panel Card
  const px = 290;
  const py = 92;
  const pw = W - px - 28;
  const ph = H - 116;
  ctx.fillStyle = '#0B1511';
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = 'rgba(165,232,207,0.16)';
  ctx.strokeRect(px, py, pw, ph);

  ctx.fillStyle = '#34D399';
  ctx.font = '600 13px monospace';
  ctx.fillText(`${view.index} // ${view.channelBadge.toUpperCase()}`, px + 28, py + 42);

  ctx.fillStyle = '#EFF8F3';
  ctx.font = '600 28px sans-serif';
  ctx.fillText(view.headline, px + 28, py + 84);

  // Active Rows
  view.rows.forEach((row, idx) => {
    const ry = py + 132 + idx * 124;
    ctx.fillStyle = '#14231E';
    ctx.fillRect(px + 28, ry, pw - 56, 98);
    ctx.strokeStyle =
      row.accent === 'champagne'
        ? 'rgba(242, 214, 160, 0.35)'
        : 'rgba(25, 181, 131, 0.28)';
    ctx.strokeRect(px + 28, ry, pw - 56, 98);

    ctx.fillStyle = '#EFF8F3';
    ctx.font = '600 19px sans-serif';
    ctx.fillText(row.title, px + 50, ry + 42);

    ctx.fillStyle = '#9CB3A8';
    ctx.font = '400 15px sans-serif';
    ctx.fillText(row.meta, px + 50, ry + 72);

    ctx.fillStyle = row.accent === 'champagne' ? '#F2D6A0' : '#34D399';
    ctx.font = '600 14px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(row.status, px + pw - 52, ry + 54);
    ctx.textAlign = 'left';
  });
}

export function DeviceStageShowcase() {
  const [activeId, setActiveId] = useState<ModuleKey>('inbox');
  const stageRef = useRef<HTMLDivElement>(null);
  const textureRef = useRef<THREE.CanvasTexture | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lidGroupRef = useRef<THREE.Group | null>(null);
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

  const activeView = WORKSPACE_VIEWS.find((v) => v.id === activeId) ?? WORKSPACE_VIEWS[0];

  useEffect(() => {
    setBudget(detectOpticalBudget());
  }, []);

  // Re-paint hi-res workspace screen texture when user selects a tab
  useEffect(() => {
    const cvs = drawCanvasRef.current;
    const tex = textureRef.current;
    if (!cvs || !tex) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    drawWorkspaceScreen(ctx, activeView);
    tex.needsUpdate = true;
  }, [activeView]);

  useEffect(() => {
    const container = stageRef.current;
    if (!container || budget.tier === 'static' || contextLost) return;

    let rafId = 0;
    let isVisible = true;
    let isTabVisible = !document.hidden;
    let disposed = false;

    const renderer = new THREE.WebGLRenderer({
      antialias: budget.tier !== 'low',
      powerPreference: 'high-performance',
      alpha: true,
    });
    renderer.setPixelRatio(Math.min(budget.dpr, 1.5));
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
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
      30
    );
    camera.position.set(0, 1.35, 5.1);
    camera.lookAt(0, 0.25, 0);

    const cleanupIBL = installProgressiveStudioIBL(renderer, scene, false);

    const key = new THREE.DirectionalLight('#EFF8F3', 2.2);
    key.position.set(2.5, 4.5, 3.8);
    scene.add(key);

    const emerald = new THREE.PointLight('#34D399', 3.4, 12, 1.5);
    emerald.position.set(-2.8, 1.8, 2.0);
    scene.add(emerald);

    // Procedural anodized dark-graphite chassis
    const chassisGroup = new THREE.Group();
    scene.add(chassisGroup);

    const graphiteMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0B1511'),
      metalness: 0.36,
      roughness: 0.38,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#14231E'),
      emissive: new THREE.Color('#19B583'),
      emissiveIntensity: 0.08,
      metalness: 0.25,
      roughness: 0.42,
    });

    const baseGeo = new THREE.BoxGeometry(3.2, 0.08, 2.05);
    const baseMesh = new THREE.Mesh(baseGeo, graphiteMat);
    baseMesh.position.set(0, -0.45, 0.35);
    chassisGroup.add(baseMesh);

    const keybedGeo = new THREE.BoxGeometry(2.75, 0.012, 1.05);
    const keybedMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#050908'),
      metalness: 0.15,
      roughness: 0.65,
    });
    const keybedMesh = new THREE.Mesh(keybedGeo, keybedMat);
    keybedMesh.position.set(0, -0.406, 0.02);
    chassisGroup.add(keybedMesh);

    const deckTrackpadGeo = new THREE.BoxGeometry(0.95, 0.014, 0.56);
    const trackpad = new THREE.Mesh(deckTrackpadGeo, trimMat);
    trackpad.position.set(0, -0.404, 0.94);
    chassisGroup.add(trackpad);

    // Hinged Display Group
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, -0.41, -0.66);
    lidGroupRef.current = lidGroup;
    chassisGroup.add(lidGroup);

    const lidBackGeo = new THREE.BoxGeometry(3.2, 2.02, 0.06);
    const lidBack = new THREE.Mesh(lidBackGeo, graphiteMat);
    lidBack.position.set(0, 1.01, 0);
    lidGroup.add(lidBack);

    const cvs = document.createElement('canvas');
    cvs.width = 1280;
    cvs.height = 800;
    drawCanvasRef.current = cvs;
    const ctx = cvs.getContext('2d');
    if (ctx) drawWorkspaceScreen(ctx, activeView);

    const screenTex = new THREE.CanvasTexture(cvs);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    textureRef.current = screenTex;

    const screenGeo = new THREE.PlaneGeometry(3.04, 1.88);
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 1.01, 0.036);
    lidGroup.add(screenMesh);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointer = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.tx = ((e.clientX - rect.left) / rect.width - 0.5) * 0.14;
      pointer.ty = ((e.clientY - rect.top) / rect.height - 0.5) * 0.08;
    };
    container.addEventListener('pointermove', onPointer, { passive: true });

    const resizeObs = new ResizeObserver(() => {
      if (!container || disposed) return;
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
      { threshold: 0.02 }
    );
    io.observe(container);

    const onVis = () => {
      isTabVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVis);

    let currentOpen = 0.35;
    let lastNow = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      if (isVisible && isTabVisible) {
        const rect = container.getBoundingClientRect();
        const vh = window.innerHeight || 900;
        const progress = Math.max(0, Math.min(1, 1 - rect.top / (vh * 0.88)));
        const targetOpen = THREE.MathUtils.lerp(1.15, -0.14, progress);
        currentOpen += (targetOpen - currentOpen) * (1 - Math.exp(-dt / 0.14));

        pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt / 0.12));
        pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt / 0.12));

        lidGroup.rotation.x = currentOpen;
        chassisGroup.rotation.y = pointer.x * 1.1;
        chassisGroup.rotation.x = 0.08 + pointer.y * 0.6;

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
      baseGeo.dispose();
      keybedGeo.dispose();
      keybedMat.dispose();
      deckTrackpadGeo.dispose();
      lidBackGeo.dispose();
      screenGeo.dispose();
      graphiteMat.dispose();
      trimMat.dispose();
      screenMat.dispose();
      screenTex.dispose();
      renderer.dispose();
      textureRef.current = null;
      drawCanvasRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [budget.dpr, budget.tier, contextLost]); // activeView updates canvas directly via ref

  const showStatic = budget.tier === 'static' || contextLost;
  const tabIcons: Record<ModuleKey, React.ReactNode> = {
    inbox: <Inbox size={15} />,
    knowledge: <Bot size={15} />,
    calendar: <CalendarCheck size={15} />,
    crm: <Database size={15} />,
  };

  return (
    <div className="sx-stage-frame p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[rgba(165,232,207,0.14)]">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Workspace module previews">
          {WORKSPACE_VIEWS.map((view) => {
            const active = view.id === activeView.id;
            return (
              <button
                key={view.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveId(view.id)}
                className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#19B583] text-[#050908] font-semibold'
                    : 'bg-[#14231E] text-[#EFF8F3] border border-[rgba(165,232,207,0.16)] hover:border-[#34D399]'
                }`}
              >
                {tabIcons[view.id]}
                <span>{view.label}</span>
              </button>
            );
          })}
        </div>
        <span className="sx-mono text-[11px] uppercase tracking-wider text-[#9CB3A8]">
          Representative Product UI
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-center">
        {/* Left: Procedural 3D Workstation OR Crisp Fallback UI Card */}
        <div className="lg:col-span-8 relative">
          {showStatic ? (
            <div className="rounded-2xl border border-[rgba(165,232,207,0.18)] bg-[#0B1511] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[#9CB3A8]">
                <span className="sx-mono uppercase text-[#34D399]">
                  {activeView.index} · {activeView.channelBadge}
                </span>
                <ShieldCheck size={16} className="text-[#34D399]" />
              </div>
              <h3 className="text-xl sm:text-2xl font-medium text-[#EFF8F3]">
                {activeView.headline}
              </h3>
              <p className="text-sm text-[#9CB3A8] leading-relaxed">{activeView.description}</p>
              <div className="space-y-2.5 pt-2">
                {activeView.rows.map((row) => (
                  <div
                    key={row.title}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[rgba(165,232,207,0.14)] bg-[#14231E] px-4 py-3"
                  >
                    <div>
                      <div className="text-sm font-medium text-[#EFF8F3]">{row.title}</div>
                      <div className="text-xs text-[#9CB3A8]">{row.meta}</div>
                    </div>
                    <span
                      className={`sx-mono text-xs px-2.5 py-1 rounded-full ${
                        row.accent === 'champagne'
                          ? 'bg-[rgba(242,214,160,0.12)] text-[#F2D6A0]'
                          : 'bg-[rgba(25,181,131,0.14)] text-[#34D399]'
                      }`}
                    >
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div
              ref={stageRef}
              className="w-full h-[290px] sm:h-[380px] lg:h-[430px] rounded-2xl overflow-hidden"
            />
          )}
        </div>

        {/* Right: Companion Verified Android Showcase + Context Summary */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-[rgba(165,232,207,0.16)] bg-[#0B1511] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="sx-mono uppercase tracking-wider text-[#34D399]">
                Android Companion
              </span>
              <span className="sx-mono text-[#9CB3A8]">{activeView.index} / 04</span>
            </div>
            <div className="mx-auto w-[190px] sm:w-[210px] rounded-[24px] border border-[rgba(165,232,207,0.22)] bg-[#050908] p-2 shadow-2xl">
              <img
                src={activeView.mobileImage}
                alt={activeView.mobileAlt}
                width={210}
                height={420}
                className="w-full h-auto rounded-[18px] object-cover"
              />
            </div>
            <p className="text-xs text-[#9CB3A8] leading-relaxed">{activeView.description}</p>
            <Link href="/app" className="sx-text-action text-xs pt-1">
              <span>Explore Android app status</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
