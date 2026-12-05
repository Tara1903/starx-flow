"use client";

import { useRef, type HTMLAttributes } from "react";
import type { OpticalSurfaceOptions } from "@/lib/optical/materials";
import { useOpticalSurface } from "./OpticalContext";

interface OpticalSurfaceProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "article" | "nav" | "section" | "aside" | "figure";
  optics?: OpticalSurfaceOptions;
}

/** Decorative material around real DOM children. Set an accessible name when using a landmark. */
export function OpticalSurface({ as: Component = "div", optics = {}, ...props }: OpticalSurfaceProps) {
  const ref = useRef<HTMLElement>(null);
  useOpticalSurface(ref, optics);

  // The union is expressed as a DOM intrinsic tag. React passes the same HTMLElement through the ref.
  const setNode = (element: HTMLElement | null) => { ref.current = element; };
  return <Component {...props} ref={setNode} data-optical-surface="" />;
}
