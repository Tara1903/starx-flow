"use client";

import { useEffect, useMemo, useRef, type HTMLAttributes, type ReactNode } from "react";
import { useMotionSystem } from "@/lib/motion/MotionProvider";
import { defaultOpticalLighting } from "@/lib/optical/materials";
import type { OpticalBackdropSource } from "@/lib/optical/domBackdrop";
import type { OpticalRenderer, OpticalSceneSettings } from "@/lib/optical/renderer";
import { OpticalContext, type OpticalRegistration, type OpticalRegistry } from "./OpticalContext";
import "./optical.css";

interface Registration {
  options: Parameters<OpticalRegistry["register"]>[1];
  live?: OpticalRegistration;
}

interface OpticalSceneProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  backdrop?: ReactNode;
  settings?: Partial<OpticalSceneSettings>;
  onOpticalStatus?: (status: "ready" | "fallback" | "recovering") => void;
}

/** One renderer is shared by the interactive surfaces inside the scene. */
export function OpticalScene({ children, backdrop, settings, onOpticalStatus, className, ...props }: OpticalSceneProps) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<OpticalRenderer | null>(null);
  const source = useRef<OpticalBackdropSource | undefined>(undefined);
  const pending = useRef(new Map<HTMLElement, Registration>());
  const { isReducedMotion, performanceTier } = useMotionSystem();
  const latest = useRef<OpticalSceneSettings | null>(null);
  const statusListener = useRef(onOpticalStatus);

  const registry = useMemo<OpticalRegistry>(() => ({
    register(node, options) {
      const entry: Registration = { options, live: renderer.current?.register(node, options) };
      pending.current.set(node, entry);
      return {
        update(value) {
          entry.options = value;
          entry.live?.update(value);
        },
        remove() {
          entry.live?.remove();
          if (pending.current.get(node) === entry) pending.current.delete(node);
        },
      };
    },
    background(value) {
      source.current = value;
      renderer.current?.background(value);
      return () => {
        if (source.current !== value) return;
        source.current = undefined;
        renderer.current?.background();
      };
    },
    invalidate() {
      renderer.current?.invalidate();
    },
  }), []);

  useEffect(() => {
    latest.current = {
      quality: performanceTier === "LOW" ? "Performance" : "Balanced", environment: "atelier", animate: false, view: "material",
      lighting: defaultOpticalLighting, ...settings, reducedMotion: isReducedMotion || Boolean(settings?.reducedMotion),
    };
    statusListener.current = onOpticalStatus;
    renderer.current?.update(latest.current);
  }, [settings, isReducedMotion, performanceTier, onOpticalStatus]);

  useEffect(() => {
    let disposed = false;
    const registrations = pending.current;
    const element = root.current;
    if (!element) return;
    const visibility = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      visibility.disconnect();
      void import("@/lib/optical/renderer").then(({ mountOpticalRenderer }) => {
        if (disposed || !root.current || !canvas.current || !latest.current) return;
        const handle = mountOpticalRenderer(root.current, canvas.current, latest.current, (status) => statusListener.current?.(status));
        renderer.current = handle;
        handle.background(source.current);
        for (const [node, entry] of registrations) entry.live = handle.register(node, entry.options);
      }).catch(() => {
        if (!disposed && root.current) {
          root.current.dataset.opticalStatus = "fallback";
          statusListener.current?.("fallback");
        }
      });
    }, { rootMargin: "200px" });
    visibility.observe(element);
    return () => {
      disposed = true;
      visibility.disconnect();
      renderer.current?.dispose();
      renderer.current = null;
      for (const entry of registrations.values()) entry.live = undefined;
    };
  }, []);

  return (
    <OpticalContext.Provider value={registry}>
      <div {...props} ref={root} className={`optical-scene ${backdrop ? "optical-scene-overlay" : ""} ${className ?? ""}`} data-optical-status="fallback">
        {backdrop}
        <canvas ref={canvas} className="optical-canvas" aria-hidden="true" />
        <div className="optical-foreground">{children}</div>
      </div>
    </OpticalContext.Provider>
  );
}
