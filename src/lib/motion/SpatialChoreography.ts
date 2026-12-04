"use client";

import { useScroll, useSpring, useTransform } from "motion/react";
import type { RefObject } from "react";
import { MOTION_DURATIONS, MOTION_EASINGS, MOTION_SPRINGS } from "./MotionConfig";
import { useMotionSystem } from "./MotionProvider";

export const spatialMotion = {
  hover: { duration: MOTION_DURATIONS.iconHover, ease: MOTION_EASINGS.premium },
  press: { duration: MOTION_DURATIONS.press, ease: MOTION_EASINGS.snappy },
  reveal: { duration: MOTION_DURATIONS.sectionReveal, ease: MOTION_EASINGS.premium },
  panel: MOTION_SPRINGS.modal,
  indicator: MOTION_SPRINGS.navPill,
  optics: MOTION_SPRINGS.liquid,
  gesture: { power: 0.18, timeConstant: 260, bounceStiffness: 420, bounceDamping: 34 },
} as const;

export function useSpatialChoreography({
  container, target, travel = 36, stiffness = 160, damping = 26,
}: {
  container?: RefObject<HTMLElement | null>;
  target?: RefObject<HTMLElement | null>;
  travel?: number;
  stiffness?: number;
  damping?: number;
} = {}) {
  const { isReducedMotion } = useMotionSystem();
  const { scrollYProgress } = useScroll({ container, target, trackContentSize: true });
  const settled = useSpring(scrollYProgress, { stiffness, damping, mass: 0.8 });
  const parallax = useTransform(settled, [0, 1], [0, isReducedMotion ? 0 : travel]);
  const reveal = useTransform(settled, [0, 0.26], [isReducedMotion ? 1 : 0.62, 1]);
  return { progress: scrollYProgress, settled, parallax, reveal };
}
