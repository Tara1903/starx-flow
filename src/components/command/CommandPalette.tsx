"use client";

import React, { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, X, Shield, Layers, Globe, Users, Zap, AlertTriangle } from "lucide-react";
import { commandFetch } from "./CommandContext";

interface SearchItem {
  type: string;
  id: string;
  title: string;
  subtitle?: string;
  href: string;
}

const TYPE_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  division: Layers,
  customer: Users,
  workspace: Shield,
  incident: AlertTriangle,
  website: Globe,
  fleet_job: Zap,
};

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
      setActiveIdx(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(async () => {
      setLoading(true);
      const res = await commandFetch<{ results: SearchItem[] }>(
        `/api/command/search?q=${encodeURIComponent(query)}`
      );
      setLoading(false);
      if (res.ok && Array.isArray(res.data?.results)) {
        setItems(res.data.results);
        setActiveIdx(0);
      } else {
        setItems([]);
      }
    }, 120);
    return () => clearTimeout(t);
  }, [open, query]);

  if (!open) return null;

  const navigate = (item: SearchItem) => {
    onClose();
    setQuery("");
    router.push(item.href);
  };

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/55 flex items-start justify-center pt-[12vh] px-4"
      style={{ backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="StarX Command Palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-overlay border border-divider-strong overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-divider">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && items[activeIdx]) {
                e.preventDefault();
                navigate(items[activeIdx]);
              }
            }}
            placeholder="Search divisions, customers, workspaces, incidents, website, jobs…"
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-raised cursor-pointer"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {loading && items.length === 0 && (
            <p className="text-xs text-ink-muted px-3 py-6 text-center">Searching authorized records…</p>
          )}
          {!loading && items.length === 0 && (
            <p className="text-xs text-ink-muted px-3 py-6 text-center">No authorized results found.</p>
          )}
          {items.map((item, idx) => {
            const Icon = TYPE_ICON[item.type] || ArrowRight;
            const selected = idx === activeIdx;
            return (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => navigate(item)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                  selected ? "bg-selected-surface text-ink" : "text-ink-secondary hover:bg-raised"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 text-selected shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink truncate">{item.title}</p>
                    {item.subtitle && (
                      <p className="text-[11px] text-ink-muted truncate">{item.subtitle}</p>
                    )}
                  </div>
                </div>
                <span className="text-[10px] font-[family-name:var(--font-sx-mono)] uppercase tracking-wider text-ink-muted shrink-0">
                  {item.type}
                </span>
              </button>
            );
          })}
        </div>
        <div className="px-4 py-2 border-t border-divider flex items-center justify-between text-[10px] text-ink-muted font-[family-name:var(--font-sx-mono)]">
          <span>↑↓ Navigate · ↵ Open · Esc Close</span>
          <span>Permission-scoped search</span>
        </div>
      </div>
    </div>
  );
}
