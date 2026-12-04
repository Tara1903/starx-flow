"use client";

import { useEffect, useRef, type HTMLAttributes, type RefObject } from "react";
import { useOpticalScene } from "./OpticalContext";

interface OpticalBackdropProps extends HTMLAttributes<HTMLDivElement> {
  viewportRef?: RefObject<HTMLDivElement | null>;
  label: string;
}

/** Native scroll viewport whose explicitly marked descendants can be sampled by WebGL. */
export function OpticalBackdrop({ viewportRef, label, children, className, ...props }: OpticalBackdropProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const viewport = viewportRef ?? localRef;
  const content = useRef<HTMLDivElement>(null);
  const scene = useOpticalScene();
  useEffect(() => {
    if (scene && content.current && viewport.current) {
      return scene.background({ content: content.current, viewport: viewport.current });
    }
  }, [scene, viewport]);

  return (
    <div {...props} ref={viewport} className={`optical-backdrop ${className ?? ""}`}
      role="region" aria-label={label} tabIndex={0}>
      <div ref={content} className="optical-backdrop-content" data-optical-capture="box">{children}</div>
    </div>
  );
}
