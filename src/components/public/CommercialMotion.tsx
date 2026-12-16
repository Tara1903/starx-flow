'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { evaluateCommercialV3, rampV3 } from '@/lib/motionPrototype/timelineV3Commercial';
import type { V2Scene } from '@/lib/motionPrototype/sceneV2';

export function CommercialMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const track = root.current;
    const surface = canvas.current;
    if (!track || !surface) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const chapters = [...track.querySelectorAll<HTMLElement>('[data-motion-at]')];
    const pointer = { x: 0, y: 0 };
    let anchors: { y: number; p: number }[] = [];
    let scene: V2Scene | undefined;
    let disposed = false;
    let version = 0;
    let frame = 0;
    let inView = true;
    let time = 0;
    let lastTime = 0;
    let target = 0;
    let progress = 0;
    let lastAct = -1;
    let lastLight = false;
    let lastDrawAt = 0;
    let startupTimer = 0;

    const readScroll = () => {
      const y = window.scrollY;
      const next = anchors.findIndex(anchor => anchor.y > y);
      if (next <= 0) target = next === 0 ? 0 : anchors.at(-1)?.p ?? 0;
      else {
        const a = anchors[next - 1];
        const b = anchors[next];
        target = a.p + ((b.p - a.p) * (y - a.y)) / Math.max(1, b.y - a.y);
      }
      const box = track.getBoundingClientRect();
      track.style.setProperty('--cm-exit-opacity', String(rampV3(0.02, 0.45, box.bottom / innerHeight)));
    };

    const measure = () => {
      anchors = chapters.map((chapter, i) => {
        const box = chapter.getBoundingClientRect();
        if (i === 0) return { y: 0, p: Number(chapter.dataset.motionAt) };
        if (i === chapters.length - 1) {
          const maxScroll = Math.max(1, box.top + scrollY + box.height - innerHeight);
          return { y: maxScroll, p: Number(chapter.dataset.motionAt) };
        }
        return {
          y: box.top + scrollY + box.height * 0.44 - innerHeight * 0.5,
          p: Number(chapter.dataset.motionAt),
        };
      });
      readScroll();
      scene?.resize();
    };

    const draw = (now: number) => {
      frame = 0;
      if (!scene || document.hidden || !inView) return;
      const elapsed = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;
      const effectiveTarget = pausedRef.current ? progress : target;
      const moving = Math.abs(effectiveTarget - progress) > 0.00015;
      const smoothing = 1 - Math.exp(-elapsed / 0.105);
      progress += (effectiveTarget - progress) * smoothing;
      if (!pausedRef.current) time += elapsed;

      const portrait = innerWidth < 769 && innerHeight > innerWidth;
      const state = evaluateCommercialV3(progress, portrait);
      if (state.actIndex !== lastAct) {
        lastAct = state.actIndex;
        track.dataset.act = String(state.actIndex);
      }
      const isLight = state.lightStage > 0.42;
      if (isLight !== lastLight) {
        lastLight = isLight;
        track.dataset.light = isLight ? 'true' : 'false';
      }

      if ((moving || now - lastDrawAt >= 33) && !pausedRef.current) {
        const telemetry = scene.render(
          progress,
          time,
          pointer as Parameters<V2Scene['render']>[2],
          0
        );
        surface.dataset.renderer = telemetry.renderer;
        surface.dataset.tier = telemetry.tier;
        surface.dataset.progress = progress.toFixed(4);
        surface.dataset.calls = String(telemetry.calls);
        surface.dataset.dpr = String(Number((telemetry.dpr * telemetry.qualityScale).toFixed(2)));
        lastDrawAt = now;
      } else if (moving && pausedRef.current) {
        scene.render(progress, time, pointer as Parameters<V2Scene['render']>[2], 0);
      }

      frame = requestAnimationFrame(draw);
    };

    const restartFrames = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
      if (scene && inView && !document.hidden) frame = requestAnimationFrame(draw);
    };

    const stop = () => {
      version++;
      window.clearTimeout(startupTimer);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      scene?.dispose();
      scene = undefined;
      track.dataset.graphics = 'static';
      track.dataset.light = 'false';
    };

    const start = () => {
      stop();
      if (preference.matches || connection?.saveData) return;
      const request = version;
      // Allow crisp initial DOM + typography first paint before shader compile.
      startupTimer = window.setTimeout(async () => {
        try {
          const { createV2Scene } = await import('@/lib/motionPrototype/sceneV2');
          if (disposed || request !== version) return;
          const instance = createV2Scene(
            surface,
            () => {
              if (version === request) stop();
            },
            { commercial: true, galleryImages: [] }
          );
          if (request !== version) {
            instance.dispose();
            return;
          }
          scene = instance;
          await scene.ready;
          if (disposed || request !== version) return;
          measure();
          progress = target;
          track.dataset.graphics = 'live';
          restartFrames();
        } catch {
          if (request === version) stop();
        }
      }, 280);
    };

    const pointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || pausedRef.current) return;
      pointer.x = (event.clientX / innerWidth) * 2 - 1;
      pointer.y = 1 - (event.clientY / innerHeight) * 2;
    };
    const pointerLeave = () => {
      pointer.x = 0;
      pointer.y = 0;
    };
    const onSelectModule = (event: Event) => {
      const idx = (event as CustomEvent<number>).detail;
      scene?.setWorkspaceModule?.(idx);
      if (scene && pausedRef.current) {
        scene.render(progress, time, pointer as Parameters<V2Scene['render']>[2], 0);
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      restartFrames();
    });
    const observerSize = new ResizeObserver(measure);
    observer.observe(track);
    observerSize.observe(track);
    measure();
    start();
    preference.addEventListener('change', start);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('pointermove', pointerMove, { passive: true });
    document.addEventListener('pointerleave', pointerLeave);
    document.addEventListener('visibilitychange', restartFrames);
    track.addEventListener('starx-workspace-module', onSelectModule);

    return () => {
      disposed = true;
      stop();
      observer.disconnect();
      observerSize.disconnect();
      preference.removeEventListener('change', start);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', readScroll);
      window.removeEventListener('pointermove', pointerMove);
      document.removeEventListener('pointerleave', pointerLeave);
      document.removeEventListener('visibilitychange', restartFrames);
      track.removeEventListener('starx-workspace-module', onSelectModule);
    };
  }, []);

  return (
    <div className="cm-motion" ref={root} data-graphics="static" data-light="false" data-act="0">
      <div className="cm-backdrop" aria-hidden="true">
        <canvas ref={canvas} />
      </div>
      <div className="cm-chapters">{children}</div>
      <button
        type="button"
        className="cm-motion-toggle"
        aria-pressed={paused}
        onClick={() => {
          pausedRef.current = !pausedRef.current;
          setPaused(pausedRef.current);
        }}
      >
        {paused ? 'Resume motion' : 'Pause motion'}
      </button>
    </div>
  );
}
