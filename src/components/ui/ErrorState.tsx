"use client";

import React from "react";
import { AlertTriangle } from "lucide-react";
import { cn } from "../../lib/utils";
import { CONSOLE_BTN_SECONDARY } from "../../lib/consoleSurface";

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  retryLabel = "Try again",
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-2xl p-6 sm:p-8 bg-state-error/10 border border-state-error/25 text-center flex flex-col items-center justify-center",
        className
      )}
    >
      <div className="w-11 h-11 rounded-xl bg-state-error/15 border border-state-error/30 flex items-center justify-center text-state-error-ink mb-3.5">
        <AlertTriangle className="w-5 h-5" strokeWidth={1.65} />
      </div>
      <h3 className="text-sm font-medium text-ink">{title}</h3>
      <p className="text-xs text-state-error-ink max-w-md mt-1.5 leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={cn(CONSOLE_BTN_SECONDARY, "mt-4")}
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}
