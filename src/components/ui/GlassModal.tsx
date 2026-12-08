"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";
import { modalEnter, overlayBackdrop } from "../../lib/motionVariants";
import { useOpticalScene, useOpticalSurface } from "../optical/OpticalContext";
import type { OpticalSurfaceOptions } from "@/lib/optical/materials";

export interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl";
  disableClose?: boolean;
  optics?: OpticalSurfaceOptions;
  className?: string;
}

export function GlassModal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "md",
  disableClose = false,
  optics,
  className,
}: GlassModalProps) {
  const prefersReduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const scene = useOpticalScene();
  const optical = Boolean(scene && optics);
  useOpticalSurface(dialogRef, mounted && open && optics ? optics : null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (!open) return;
      if (e.key === "Escape" && !disableClose) {
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) {
          e.preventDefault();
          dialogRef.current.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose, disableClose]);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      document.body.style.overflow = "hidden";
      requestAnimationFrame(() => {
        if (!dialogRef.current) return;
        const firstFocusable = dialogRef.current.querySelector<HTMLElement>(
          '[autofocus], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href]'
        );
        if (firstFocusable) firstFocusable.focus();
        else dialogRef.current.focus();
      });
    } else {
      document.body.style.overflow = "";
      previousFocusRef.current?.focus();
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const maxWidths = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    "2xl": "max-w-2xl",
  };

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  const overlay = (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={prefersReduced ? undefined : overlayBackdrop}
          initial="hidden"
          animate="visible"
          exit="exit"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !disableClose) onClose();
          }}
          className={cn("inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-y-auto",
            optical ? "absolute pointer-events-auto" : "fixed bg-black/70 backdrop-blur-md")}
          style={optical ? undefined : { WebkitBackdropFilter: "blur(12px)" }}
          onUpdate={optical ? scene?.invalidate : undefined}
        >
          <motion.div
            ref={dialogRef}
            data-optical-surface={optical ? "" : undefined}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            variants={prefersReduced ? undefined : modalEnter}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={cn(
              "relative w-full rounded-t-2xl sm:rounded-2xl overflow-y-auto max-h-[90vh] max-h-[90dvh] pb-[env(safe-area-inset-bottom)] sm:my-auto focus:outline-none",
              !optical && "bg-surface/96 backdrop-blur-xl border border-divider/[0.12] shadow-[0_24px_80px_rgba(0,0,0,0.65)]",
              maxWidths[maxWidth],
              className
            )}
            style={optical ? undefined : { WebkitBackdropFilter: "blur(12px)", backdropFilter: "blur(12px)" }}
          >
            {(title || !disableClose) && (
              <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-divider">
                <div className="min-w-0 pr-4">
                  {title && (
                    <h2 id={titleId} className="text-base font-semibold text-ink leading-snug">
                      {title}
                    </h2>
                  )}
                  {subtitle && (
                    <p className="text-xs text-ink-muted mt-1">{subtitle}</p>
                  )}
                </div>
                {!disableClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close modal"
                    className="w-11 h-11 sm:w-9 sm:h-9 flex items-center justify-center rounded-lg bg-raised hover:bg-raised border border-divider text-ink-secondary hover:text-ink transition-colors flex-shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            <div className="relative z-10">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
  return optical ? overlay : createPortal(overlay, document.body);
}
