"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { cn } from "../../lib/utils";
import { springTransition } from "../../lib/motionVariants";

export interface SuccessStateProps {
  title: string;
  description?: string;
  compact?: boolean;
  className?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
}

export function SuccessState({
  title,
  description,
  compact = false,
  className,
  action,
  children,
}: SuccessStateProps) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "py-4" : "py-8 px-4",
        className
      )}
    >
      <motion.div
        initial={prefersReduced ? false : { scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={springTransition}
        className="relative mb-4"
      >
        <div className="w-14 h-14 rounded-full bg-selected/15 border-2 border-selected flex items-center justify-center">
          <Check className="w-7 h-7 text-selected stroke-[2.5]" />
        </div>
      </motion.div>
      <h3 className="text-base font-semibold text-ink tracking-tight">{title}</h3>
      {description && (
        <p className="text-xs text-ink-secondary max-w-sm mt-1.5 leading-relaxed">
          {description}
        </p>
      )}
      {children}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
