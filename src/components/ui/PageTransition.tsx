"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";

export interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * StarX Flow PageTransition wrapper.
 * Uses GPU-composited opacity settle without layout shift or timer re-renders,
 * and eliminates motion immediately when `prefers-reduced-motion` is enabled.
 */
export function PageTransition({ children, className = "" }: PageTransitionProps) {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      key={pathname}
      initial={prefersReduced ? false : { opacity: 0.94 }}
      animate={{ opacity: 1 }}
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: 0.16, ease: [0.16, 1, 0.3, 1] }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}
