"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "../../lib/utils";
import { navPillSpring } from "../../lib/motionVariants";

export interface GlassToggleProps {
  checked: boolean;
  onChange: (nextChecked: boolean) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
  id?: string;
  className?: string;
}

export function GlassToggle({
  checked,
  onChange,
  disabled = false,
  label,
  description,
  id,
  className,
}: GlassToggleProps) {
  const prefersReduced = useReducedMotion();

  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      {(label || description) && (
        <div className="min-w-0 flex-1">
          {label && (
            <label
              htmlFor={id}
              className={cn(
                "text-xs sm:text-sm font-semibold block",
                disabled ? "text-ink-disabled cursor-not-allowed" : "text-ink cursor-pointer"
              )}
            >
              {label}
            </label>
          )}
          {description && (
            <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      )}

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
        className={cn(
          "relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-selected/80",
          disabled
            ? "opacity-50 cursor-not-allowed bg-raised border-divider"
            : checked
            ? "bg-action border-selected cursor-pointer"
            : "bg-raised border-control-border hover:border-selected/60 cursor-pointer"
        )}
      >
        <motion.span
          layout
          transition={prefersReduced ? { duration: 0.01 } : navPillSpring}
          className={cn(
            "inline-block h-5 w-5 rounded-full shadow-sm",
            checked ? "ml-auto bg-on-action" : "mr-auto bg-ink-secondary"
          )}
        />
      </button>
    </div>
  );
}
