"use client";
import React, { forwardRef } from 'react';
import { cn } from '../../lib/utils';
import { motion, HTMLMotionProps } from 'motion/react';

export interface GlassChipProps extends HTMLMotionProps<"span"> {
  selected?: boolean;
  tone?: 'default' | 'emerald' | 'blue' | 'red' | 'amber';
}

export const GlassChip = forwardRef<HTMLSpanElement, GlassChipProps>(({
  selected = false,
  tone = 'default',
  className,
  children,
  ...props
}, ref) => {
  const tones = {
    default: selected
      ? "bg-raised border-control-border text-ink shadow-[var(--sx-surface-shadow)]"
      : "bg-surface/80 border-divider text-ink-secondary hover:bg-raised hover:text-ink",
    emerald: selected
      ? "bg-selected-surface border-action/40 text-selected"
      : "bg-selected-surface/45 border-action/20 text-selected/85 hover:bg-selected-surface",
    blue: selected
      ? "bg-state-info/15 border-state-info/40 text-state-info-ink"
      : "bg-state-info/8 border-state-info/20 text-state-info-ink/85 hover:bg-state-info/15",
    red: selected
      ? "bg-state-error/15 border-state-error/40 text-state-error-ink"
      : "bg-state-error/8 border-state-error/20 text-state-error-ink/85 hover:bg-state-error/15",
    amber: selected
      ? "bg-state-warning/15 border-state-warning/40 text-state-warning-ink"
      : "bg-state-warning/8 border-state-warning/20 text-state-warning-ink/85 hover:bg-state-warning/15",
  };

  return (
    <motion.span
      ref={ref}
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border backdrop-blur-md transition-all duration-300",
        tones[tone],
        className
      )}
      {...props}
    >
      {children}
    </motion.span>
  );
});

GlassChip.displayName = 'GlassChip';
