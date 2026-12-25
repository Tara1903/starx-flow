"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "../../lib/utils";
import { navPillSpring } from "../../lib/motionVariants";

export interface AnimatedTabOption<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

export interface AnimatedTabsProps<T extends string = string> {
  tabs: AnimatedTabOption<T>[];
  activeId: T;
  onChange: (id: T) => void;
  layoutId: string;
  size?: "sm" | "md";
  ariaLabel?: string;
  className?: string;
}

/**
 * Shared spring-capsule segmented control aligned with Navigation Tabs V10.
 * Uses GPU transforms via Motion layoutId with reduced-motion instant switches.
 */
export function AnimatedTabs<T extends string = string>({
  tabs,
  activeId,
  onChange,
  layoutId,
  size = "md",
  ariaLabel = "Section tabs",
  className,
}: AnimatedTabsProps<T>) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-full bg-raised/70 border border-divider p-1",
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-full font-medium transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-selected/75",
              size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-xs sm:text-sm",
              isActive ? "text-selected" : "text-ink-secondary hover:text-ink",
            )}
          >
            {isActive && (
              <motion.span
                layoutId={prefersReduced ? undefined : layoutId}
                transition={navPillSpring}
                className="absolute inset-0 rounded-full bg-selected-surface border border-action/40 -z-10"
              />
            )}
            {tab.icon && <span className="shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-full text-[10px] font-semibold leading-none tabular-nums",
                  isActive
                    ? "bg-action/20 text-selected"
                    : "bg-surface text-ink-secondary border border-divider",
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
