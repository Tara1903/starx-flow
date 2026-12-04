"use client";

import { createContext, useContext, useEffect, useRef, type RefObject } from "react";
import type { OpticalBackdropSource } from "@/lib/optical/domBackdrop";
import type { OpticalSurfaceOptions } from "@/lib/optical/materials";

export interface OpticalRegistration {
  update(options: OpticalSurfaceOptions): void;
  remove(): void;
}

export interface OpticalRegistry {
  register(node: HTMLElement, options: OpticalSurfaceOptions): OpticalRegistration;
  background(source: OpticalBackdropSource): () => void;
  invalidate(): void;
}

export const OpticalContext = createContext<OpticalRegistry | null>(null);

export function useOpticalScene() {
  return useContext(OpticalContext);
}

/** Register a semantic DOM element while leaving its event handlers and focus in the DOM. */
export function useOpticalSurface<T extends HTMLElement>(ref: RefObject<T | null>, options: OpticalSurfaceOptions | null) {
  const scene = useOpticalScene();
  const active = options !== null;
  const optionsRef = useRef(options);
  const registration = useRef<OpticalRegistration | null>(null);

  useEffect(() => {
    optionsRef.current = options;
    if (options) registration.current?.update(options);
  }, [options]);

  useEffect(() => {
    if (!scene || !active || !ref.current || !optionsRef.current) return;
    const handle = scene.register(ref.current, optionsRef.current);
    registration.current = handle;
    return () => {
      handle.remove();
      registration.current = null;
    };
  }, [scene, active, ref]);

  return Boolean(scene && active);
}
