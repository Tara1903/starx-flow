"use client";

import React, { useRef, type ReactNode } from "react";
import Link, { type LinkProps } from "next/link";
import { motion } from "motion/react";
import { useMagneticPull } from "@/cursor/MagneticElement";
import { useMotionSystem } from "@/lib/motion/MotionProvider";
import { MOTION_EASINGS } from "@/lib/motion/MotionConfig";

export function usePublicReducedMotion() {
  const { isReducedMotion } = useMotionSystem();
  return isReducedMotion;
}

/**
 * Magnetic link wrapper anchored directly onto the existing Cursor / Magnetic
 * system (`useMagneticPull`), automatically disabled on touch or reduced motion.
 */
export function MagneticAction({
  children,
  className = "",
  strength = "medium",
  href,
  ...linkProps
}: LinkProps & {
  children: ReactNode;
  className?: string;
  strength?: "low" | "medium" | "high";
}) {
  const ref = useRef<HTMLAnchorElement>(null);
  const isReducedMotion = usePublicReducedMotion();
  useMagneticPull(ref, {
    enabled: !isReducedMotion,
    strength,
    disabled: isReducedMotion,
  });

  return (
    <Link ref={ref} href={href} className={className} {...linkProps}>
      {children}
    </Link>
  );
}

/**
 * Editorial scroll-settle reveal using GPU compositor properties (`opacity`, `y`)
 * while remaining legible by default (`initial` never hides critical content at 0 opacity).
 */
export function EditorialReveal({
  children,
  className = "",
  delay = 0,
  y = 14,
  immediate = false,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  immediate?: boolean;
}) {
  const reduced = usePublicReducedMotion();
  const disabled = reduced || immediate;

  return (
    <motion.div
      initial={disabled ? false : { opacity: 0.86, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={
        disabled
          ? { duration: 0 }
          : {
              duration: 0.52,
              delay,
              ease: MOTION_EASINGS.premium,
            }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Precision top hairline divider that illuminates cleanly when entering viewport.
 */
export function ArchitecturalRule({ className = "" }: { className?: string }) {
  const disabled = usePublicReducedMotion();

  return (
    <motion.div
      aria-hidden="true"
      initial={disabled ? false : { scaleX: 0.25, opacity: 0.5 }}
      whileInView={{ scaleX: 1, opacity: 1 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={
        disabled
          ? { duration: 0 }
          : { duration: 0.65, ease: MOTION_EASINGS.premium }
      }
      style={{ transformOrigin: "0% 50%" }}
      className={`h-px bg-[#1E623D] ${className}`}
    />
  );
}
