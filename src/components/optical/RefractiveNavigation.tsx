"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { GlassButton } from "@/components/ui/GlassButton";
import { MOTION_SPRINGS } from "@/lib/motion/MotionConfig";
import { useRef } from "react";
import { OpticalSurface } from "./OpticalSurface";
import { useOpticalScene, useOpticalSurface } from "./OpticalContext";
import { opticalMaterials, type OpticalMaterial } from "@/lib/optical/materials";

export interface RefractiveNavItem {
  id: string;
  label: string;
  content?: ReactNode;
}

interface RefractiveNavigationProps {
  label: string;
  items: RefractiveNavItem[];
  active: string;
  onSelect: (id: string) => void;
  placement?: "top" | "bottom";
  material?: OpticalMaterial;
  children?: ReactNode;
}

export const navigationMaterial: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"], thickness: 42, curvature: 0.54, density: 0.21,
  roughness: 0.08, transmission: 0.87, refraction: 2.25,
};

export function ActiveIndicator({ id }: { id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const scene = useOpticalScene();
  const optical = useOpticalSurface(ref, { material: "Optical Mist", shape: "capsule", layer: 4, elevation: 38 });
  return <motion.span ref={ref} aria-hidden="true" className="refractive-nav-indicator" layoutId={id}
    data-optical-surface={optical ? "" : undefined} transition={MOTION_SPRINGS.navPill}
    onUpdate={scene?.invalidate} onLayoutAnimationStart={scene?.invalidate} />;
}

export function RefractiveNavigation({ label, items, active, onSelect, placement = "top", material = navigationMaterial, children }: RefractiveNavigationProps) {
  return (
    <div className={`refractive-nav-rail refractive-nav-${placement}`}>
      <OpticalSurface as="nav" aria-label={label} className="refractive-nav" optics={{ material, layer: 2, elevation: 32, clearCenter: true }}>
        {items.map((item) => (
          <GlassButton key={item.id} variant="ghost" size="sm" type="button" magneticStrength="low"
            aria-current={active === item.id ? "page" : undefined}
            className="refractive-nav-item" onClick={() => onSelect(item.id)}>
            {active === item.id && (
              <ActiveIndicator id={`${label}-indicator`} />
            )}
            <span className="refractive-nav-label">{item.content ?? item.label}</span>
          </GlassButton>
        ))}
        {children}
      </OpticalSurface>
    </div>
  );
}
