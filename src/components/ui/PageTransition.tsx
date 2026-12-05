"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { MOTION_EASINGS } from "@/lib/motion/MotionConfig";

export interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
  enhanced?: boolean;
}

/**
 * StarX Flow PageTransition wrapper.
 * Initial page load renders immediately without transition delay or layout shift.
 * Subsequent public-route navigations settle smoothly on the GPU compositor.
 */
export function PageTransition({
  children,
  className = "",
  enhanced = false,
}: PageTransitionProps) {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();
  const previousPath = useRef(pathname);

  useEffect(() => {
    previousPath.current = pathname;
  }, [pathname]);

  const animateEntry = enhanced && previousPath.current !== pathname && !prefersReduced;

  return (
    <motion.div
      key={pathname}
      initial={animateEntry ? { opacity: 0.88, scale: 0.996 } : !enhanced && !prefersReduced ? { opacity: 0.94 } : false}
      animate={enhanced ? { opacity: 1, scale: 1 } : { opacity: 1 }}
      transition={
        prefersReduced
          ? { duration: 0 }
          : enhanced
            ? { duration: 0.24, ease: MOTION_EASINGS.premium }
            : { duration: 0.16, ease: [0.16, 1, 0.3, 1] }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}
