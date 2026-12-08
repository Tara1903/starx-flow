"use client";
import React, { useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { sheetEnter, overlayBackdrop } from '../../lib/motionVariants';

export interface GlassSheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  side?: 'left' | 'right' | 'bottom';
  className?: string;
}

export function GlassSheet({
  open,
  onClose,
  title,
  children,
  side = 'right',
  className
}: GlassSheetProps) {
  const prefersReduced = useReducedMotion();
  
  // Close on Escape
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  // Prevent background scroll when open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const sideClasses = {
    left: 'left-0 top-0 bottom-0 w-full sm:w-[400px] pb-[env(safe-area-inset-bottom)]',
    right: 'right-0 top-0 bottom-0 w-full sm:w-[400px] pb-[env(safe-area-inset-bottom)]',
    bottom: 'bottom-0 left-0 right-0 w-full rounded-t-3xl h-[85vh] h-[85dvh] sm:h-[60dvh] max-h-[92dvh] pb-[env(safe-area-inset-bottom)]',
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[9999] flex">
          <motion.div
            variants={prefersReduced ? undefined : overlayBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer"
          />
          <motion.div
            custom={side}
            variants={prefersReduced ? undefined : sheetEnter}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={cn(
              "!absolute glass-card-obsidian border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.5)] flex flex-col overflow-hidden",
              side === 'left' && "border-r",
              side === 'right' && "border-l",
              side === 'bottom' && "border-t",
              sideClasses[side],
              className
            )}
          >
            {/* Top glass gradient edge */}
            {(side === 'left' || side === 'right') && (
              <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-emerald-500/30 to-transparent" />
            )}
            {side === 'bottom' && (
              <div className="absolute top-4 inset-x-0 flex justify-center">
                <div className="w-12 h-1.5 bg-white/20 rounded-full" />
              </div>
            )}

            {(title || !!onClose) && (
              <div className={cn(
                "flex items-center justify-between gap-3 px-4 sm:px-6 py-4 sm:py-5 border-b border-white/5",
                side === 'bottom' && "mt-5"
              )}>
                <div className="min-w-0 flex-1 text-base sm:text-lg font-bold text-white tracking-tight">{title}</div>
                <button
                  type="button"
                  aria-label="Close panel"
                  onClick={onClose}
                  className="w-11 h-11 sm:w-9 sm:h-9 flex-shrink-0 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors border border-white/10 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            )}
            
            <div className="flex-1 overflow-y-auto glass-scrollbar p-4 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
