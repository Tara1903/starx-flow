"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export interface GlassSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  id?: string;
}

export function GlassSwitch({
  checked,
  onCheckedChange,
  disabled = false,
  label,
  description,
  size = "md",
  className,
  id,
}: GlassSwitchProps) {
  const prefersReduced = useReducedMotion();

  const sizeClasses = {
    sm: {
      track: "w-9 h-5 p-0.5",
      thumb: "w-4 h-4",
      travel: 16,
    },
    md: {
      track: "w-12 h-6.5 p-0.5",
      thumb: "w-5.5 h-5.5",
      travel: 22,
    },
    lg: {
      track: "w-14 h-8 p-1",
      thumb: "w-6 h-6",
      travel: 24,
    },
  }[size];

  return (
    <label
      htmlFor={id}
      className={cn(
        "inline-flex items-center gap-3 select-none",
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
        className
      )}
    >
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onCheckedChange(!checked)}
        className={cn(
          "relative inline-flex items-center rounded-full border transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-selected/80",
          sizeClasses.track,
          checked
            ? "bg-action border-selected"
            : "bg-raised border-control-border"
        )}
      >
        <motion.span
          animate={{
            x: checked ? sizeClasses.travel : 0,
          }}
          transition={
            prefersReduced
              ? { duration: 0.1 }
              : { type: "spring", stiffness: 500, damping: 30 }
          }
          className={cn(
            "rounded-full pointer-events-none transition-shadow shadow-sm",
            sizeClasses.thumb,
            checked
              ? "bg-on-action border border-action-hover/20"
              : "bg-ink-secondary border border-divider"
          )}
        />
      </button>

      {(label || description) && (
        <div className="flex flex-col">
          {label && (
            <span className="text-sm font-medium text-ink">{label}</span>
          )}
          {description && (
            <span className="text-xs text-ink-muted">{description}</span>
          )}
        </div>
      )}
    </label>
  );
}
