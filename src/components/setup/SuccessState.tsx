"use client";
import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Sparkles } from 'lucide-react';
import { cn } from '../../lib/utils';

interface SuccessStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export function SuccessState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className
}: SuccessStateProps) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "glass-card-obsidian flex flex-col items-center text-center p-6 sm:p-8 rounded-2xl border border-emerald-500/25 relative overflow-hidden",
        !prefersReduced && "animate-[fade-in-up_0.35s_ease-out]",
        className
      )}
    >
      {/* Glow Effect */}
      <div
        aria-hidden="true"
        className="absolute top-0 w-40 h-40 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.14) 0%, transparent 70%)' }}
      />

      {/* Settled Checkmark Confirmation */}
      <motion.div
        initial={prefersReduced ? false : { scale: 0.75, opacity: 0.92 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={prefersReduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 26 }}
        className="relative mb-6"
      >
        <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/12 border border-emerald-500/35 text-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.28)]">
          <Check className="w-8 h-8 stroke-[2.5px]" />
        </div>
        <div className="absolute -top-1 -right-1 text-emerald-300">
          <Sparkles className="w-4 h-4" />
        </div>
      </motion.div>

      <h3 className="text-xl font-extrabold text-white tracking-tight mb-2">
        {title}
      </h3>
      
      <p className="text-zinc-400 text-xs sm:text-sm leading-relaxed mb-6 max-w-sm">
        {description}
      </p>

      {/* Reusable CTAs */}
      {(actionLabel || secondaryActionLabel) && (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full max-w-xs">
          {actionLabel && onAction && (
            <button
              onClick={onAction}
              className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-400 text-[#050505] font-extrabold text-xs rounded-xl transition-all duration-300 flex items-center justify-center gap-1.5 shadow-[0_0_20px_rgba(16,185,129,0.2)] hover:shadow-[0_0_25px_rgba(16,185,129,0.35)]"
            >
              {actionLabel}
            </button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <button
              onClick={onSecondaryAction}
              className="w-full py-3 px-4 bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.08] hover:border-white/[0.15] text-zinc-300 hover:text-white font-extrabold text-xs rounded-xl transition-all duration-300"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

