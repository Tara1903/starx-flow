"use client";
import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

let activeBodyScrollLocks = 0;
let previousBodyOverflow = '';

export function GlassSheet({
  open,
  onClose,
  title,
  children,
  side = 'right',
  className
}: GlassSheetProps) {
  const prefersReduced = useReducedMotion();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close on Escape and trap Tab focus within dialog while open
  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      if (closeButtonRef.current) {
        closeButtonRef.current.focus();
      } else {
        const firstFocusable = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
        (firstFocusable ?? panel).focus();
      }
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (!active || active === first || !panel.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    };
  }, [open, onClose]);

  // Ref-counted body scroll lock when open
  useEffect(() => {
    if (!open) return;
    if (activeBodyScrollLocks === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeBodyScrollLocks += 1;
    return () => {
      activeBodyScrollLocks = Math.max(0, activeBodyScrollLocks - 1);
      if (activeBodyScrollLocks === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }
    };
  }, [open]);

  const sideClasses = {
    left: 'left-0 top-0 bottom-0 w-full sm:w-[400px] pb-[env(safe-area-inset-bottom)]',
    right: 'right-0 top-0 bottom-0 w-full sm:w-[400px] pb-[env(safe-area-inset-bottom)]',
    bottom: 'bottom-0 left-0 right-0 w-full rounded-t-3xl h-[85vh] h-[85dvh] sm:h-[60dvh] max-h-[92dvh] pb-[env(safe-area-inset-bottom)]',
  };

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[9999] flex">
          <motion.div
            variants={prefersReduced ? undefined : overlayBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onClose}
            aria-hidden="true"
            className="absolute inset-0 bg-black/55 backdrop-blur-sm cursor-pointer"
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-label={title ? undefined : 'Panel'}
            tabIndex={-1}
            custom={side}
            variants={prefersReduced ? undefined : sheetEnter}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={cn(
              "!absolute bg-surface border-divider shadow-[var(--sx-overlay-shadow)] flex flex-col overflow-hidden focus:outline-none",
              side === 'left' && "border-r",
              side === 'right' && "border-l",
              side === 'bottom' && "border-t",
              sideClasses[side],
              className
            )}
          >
            {/* Top glass gradient edge */}
            {(side === 'left' || side === 'right') && (
              <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-action/35 to-transparent" />
            )}
            {side === 'bottom' && (
              <div className="absolute top-4 inset-x-0 flex justify-center">
                <div className="w-12 h-1.5 bg-divider-strong rounded-full" />
              </div>
            )}

            {(title || !!onClose) && (
              <div className={cn(
                "flex items-center justify-between gap-3 px-4 sm:px-6 py-4 sm:py-5 border-b border-divider",
                side === 'bottom' && "mt-5"
              )}>
                <div id={title ? titleId : undefined} className="min-w-0 flex-1 text-base sm:text-lg font-bold text-ink tracking-tight">{title}</div>
                <button
                  ref={closeButtonRef}
                  type="button"
                  aria-label="Close panel"
                  onClick={onClose}
                  className="w-11 h-11 sm:w-9 sm:h-9 flex-shrink-0 flex items-center justify-center rounded-full bg-raised hover:bg-divider text-ink-secondary hover:text-ink transition-colors border border-divider cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-selected"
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
    </AnimatePresence>,
    document.body
  );
}
