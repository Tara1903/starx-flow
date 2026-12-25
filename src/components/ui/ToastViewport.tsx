"use client";

import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CheckCircle2, AlertTriangle, Info, AlertCircle, X } from "lucide-react";
import { useToastStore, type ToastTone } from "../../store/toastStore";
import { springTransition } from "../../lib/motionVariants";
import { cn } from "../../lib/utils";

const TONE_STYLES: Record<ToastTone, { icon: React.ReactNode; border: string; badge: string }> = {
  success: {
    icon: <CheckCircle2 className="w-4 h-4 text-state-success-ink" />,
    border: "border-state-success/35 shadow-[var(--sx-overlay-shadow)]",
    badge: "bg-state-success/15 border-state-success/30",
  },
  error: {
    icon: <AlertCircle className="w-4 h-4 text-state-error-ink" />,
    border: "border-state-error/40 shadow-[var(--sx-overlay-shadow)]",
    badge: "bg-state-error/15 border-state-error/30",
  },
  warning: {
    icon: <AlertTriangle className="w-4 h-4 text-state-warning-ink" />,
    border: "border-state-warning/35 shadow-[var(--sx-overlay-shadow)]",
    badge: "bg-state-warning/15 border-state-warning/30",
  },
  info: {
    icon: <Info className="w-4 h-4 text-state-info-ink" />,
    border: "border-state-info/30 shadow-[var(--sx-overlay-shadow)]",
    badge: "bg-state-info/15 border-state-info/30",
  },
};

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);
  const prefersReduced = useReducedMotion();

  return (
    <div
      aria-live="polite"
      aria-relevant="additions text"
      className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] sm:bottom-6 right-4 sm:right-6 z-[9995] flex flex-col gap-2.5 w-[calc(100vw-2rem)] sm:w-[360px] pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const style = TONE_STYLES[toast.tone];
          return (
            <motion.div
              key={toast.id}
              layout={!prefersReduced}
              role={toast.tone === "error" ? "alert" : "status"}
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 24, scale: 0.96 }}
              transition={prefersReduced ? { duration: 0.12 } : springTransition}
              className={cn(
                "pointer-events-auto rounded-2xl bg-overlay/95 backdrop-blur-xl border p-3.5 flex items-start gap-3",
                style.border
              )}
              style={{ WebkitBackdropFilter: "blur(12px)", backdropFilter: "blur(12px)" }}
            >
              <div
                className={cn(
                  "w-8 h-8 rounded-xl border flex items-center justify-center flex-shrink-0 mt-0.5",
                  style.badge
                )}
              >
                {style.icon}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-ink leading-snug">
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="text-[11px] sm:text-xs text-ink-secondary mt-0.5 leading-relaxed">
                    {toast.description}
                  </p>
                )}
                {toast.actionLabel && toast.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.onAction?.();
                      dismissToast(toast.id);
                    }}
                    className="mt-2 text-[11px] font-bold text-selected hover:underline underline-offset-2 cursor-pointer"
                  >
                    {toast.actionLabel}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-raised transition-colors flex-shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
