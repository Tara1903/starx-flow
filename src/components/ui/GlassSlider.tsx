"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface GlassSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  label?: string;
  formatValue?: (value: number) => string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

export function GlassSlider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  label,
  formatValue = (v) => `${v}`,
  disabled = false,
  className,
  id,
}: GlassSliderProps) {
  const percentage = Math.min(
    100,
    Math.max(0, ((value - min) / (max - min)) * 100)
  );

  return (
    <div className={cn("w-full space-y-2 select-none", className)}>
      {(label || value !== undefined) && (
        <div className="flex items-center justify-between text-xs">
          {label && (
            <label htmlFor={id} className="font-medium text-ink-secondary">
              {label}
            </label>
          )}
          <span className="font-mono font-semibold text-selected tabular-nums">
            {formatValue(value)}
          </span>
        </div>
      )}

      <div className="relative flex items-center w-full h-6 group">
        {/* Track Background */}
        <div className="absolute inset-x-0 h-2 rounded-full bg-canvas-alt border border-divider-strong overflow-hidden">
          {/* Progress Fill (composited scaleX, zero layout recalc) */}
          <div
            className="w-full h-full origin-left bg-action rounded-full"
            style={{ transform: `scaleX(${percentage / 100})` }}
          />
        </div>

        {/* Real Native Range Input layered on top for accessibility and touch/pointer handling */}
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={!id ? label : undefined}
          onChange={(e) => onChange(Number(e.target.value))}
          className={cn(
            "absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10",
            disabled && "cursor-not-allowed"
          )}
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
        />

        {/* Thumb Indicator (composited translate3d, zero layout recalc) */}
        <div
          className="absolute inset-0 flex items-center pointer-events-none"
          style={{ transform: `translate3d(${percentage}%, 0, 0)` }}
        >
          <div
            className={cn(
              "w-5 h-5 -ml-2.5 rounded-full transition-transform duration-100 motion-reduce:transition-none",
              "bg-surface border-2 border-selected shadow-[var(--sx-surface-shadow)]",
              "group-hover:scale-110 group-active:scale-95 group-focus-within:ring-2 group-focus-within:ring-selected/70",
              disabled && "opacity-40"
            )}
          />
        </div>
      </div>
    </div>
  );
}
