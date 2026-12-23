"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

export interface GlassSegmentedControlProps<T extends string = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  ariaLabel?: string;
}

export function GlassSegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  layoutId = "glass-segment-pill",
  size = "md",
  className,
  ariaLabel = "Segmented control",
}: GlassSegmentedControlProps<T>) {
  const prefersReduced = useReducedMotion();

  const sizeClasses = {
    sm: "p-1 text-xs gap-1",
    md: "p-1.5 text-sm gap-1.5",
    lg: "p-2 text-base gap-2",
  }[size];

  const itemPadding = {
    sm: "px-3 py-1.5",
    md: "px-4 py-2",
    lg: "px-5 py-2.5",
  }[size];

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center rounded-full bg-canvas-alt border border-divider-strong shadow-[var(--sx-surface-shadow)] select-none",
        sizeClasses,
        className
      )}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            role="tab"
            type="button"
            aria-selected={isSelected}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors duration-200 z-10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-selected/70",
              itemPadding,
              isSelected
                ? "text-ink font-semibold"
                : "text-ink-secondary hover:text-ink hover:bg-raised/60"
            )}
          >
            {isSelected && (
              <motion.div
                layoutId={prefersReduced ? undefined : layoutId}
                transition={{
                  type: "spring",
                  stiffness: 450,
                  damping: 32,
                }}
                className="absolute inset-0 rounded-full bg-surface border border-control-border shadow-[var(--sx-surface-shadow)] -z-10"
              />
            )}
            {option.icon && (
              <span
                className={cn(
                  "transition-colors",
                  isSelected ? "text-selected" : "text-ink-muted"
                )}
              >
                {option.icon}
              </span>
            )}
            <span>{option.label}</span>
            {option.badge !== undefined && (
              <span
                className={cn(
                  "px-1.5 py-0.5 text-[10px] rounded-full font-mono font-bold leading-none border",
                  isSelected
                    ? "bg-selected-surface text-selected border-action/35"
                    : "bg-raised text-ink-secondary border-divider"
                )}
              >
                {option.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
