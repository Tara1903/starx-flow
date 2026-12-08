"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

export interface LoadingStateProps {
  message?: string;
  compact?: boolean;
  className?: string;
}

export function LoadingState({
  message = "Loading workspace data...",
  compact = false,
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center text-center select-none",
        compact ? "py-8 px-4" : "py-16 px-6",
        className
      )}
    >
      <div className="w-11 h-11 rounded-xl bg-raised border border-divider flex items-center justify-center mb-3.5">
        <Loader2 className="w-5 h-5 text-action-hover animate-spin motion-reduce:animate-none" />
      </div>
      <p className="text-xs font-medium text-ink-secondary">
        {message}
      </p>
    </div>
  );
}
