"use client";

import React, { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type PublicThemeChoice = "dark" | "light" | "system";
export type ResolvedPublicTheme = "dark" | "light";

const STORAGE_KEY = "starx_public_surface_theme";

export function usePublicSurfaceTheme(): {
  choice: PublicThemeChoice;
  resolvedTheme: ResolvedPublicTheme;
  setChoice: (next: PublicThemeChoice) => void;
} {
  const [choice, setChoiceState] = useState<PublicThemeChoice>("dark");
  const [systemPref, setSystemPref] = useState<ResolvedPublicTheme>("dark");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as PublicThemeChoice | null;
      if (saved === "dark" || saved === "light" || saved === "system") {
        setChoiceState(saved);
      }
    } catch {
      // Ignore storage access restrictions
    }

    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const sync = () => setSystemPref(mq.matches ? "light" : "dark");
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const setChoice = (next: PublicThemeChoice) => {
    setChoiceState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const resolvedTheme: ResolvedPublicTheme = choice === "system" ? systemPref : choice;
  return { choice, resolvedTheme, setChoice };
}

export function PublicThemeSelector({
  choice,
  onChange,
}: {
  choice: PublicThemeChoice;
  onChange: (next: PublicThemeChoice) => void;
}) {
  const options: { id: PublicThemeChoice; label: string; icon: React.ReactNode }[] = [
    { id: "dark", label: "Dark", icon: <Moon className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: "light", label: "Light", icon: <Sun className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: "system", label: "Auto", icon: <Monitor className="w-3.5 h-3.5" aria-hidden="true" /> },
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Display theme"
      className="inline-flex items-center p-1 rounded-xl bg-[var(--pub-elevated)] border border-[var(--pub-border)] gap-0.5"
    >
      {options.map((opt) => {
        const active = choice === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.id)}
            className={
              active
                ? "inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[30px] rounded-lg text-xs font-medium bg-[var(--pub-surface)] text-[var(--pub-text)] border border-[var(--pub-border)] shadow-sm cursor-pointer transition-colors"
                : "inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[30px] rounded-lg text-xs font-medium text-[var(--pub-muted)] hover:text-[var(--pub-text)] cursor-pointer transition-colors"
            }
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
