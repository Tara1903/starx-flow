'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, X } from 'lucide-react';
import type { CapabilityModule } from '@/lib/redesign/capabilityCatalog';

interface CapabilityDrawerProps {
  capability: CapabilityModule | null;
  onClose: () => void;
  restoreFocusTo: HTMLElement | null;
}

const BLOCK_COUNT = 35; // 5x7 optical reveal grid

/**
 * Accessible detail overlay featuring a staggered 5x7 block-reveal entrance,
 * Escape close handler, and automatic focus restoration.
 */
export function CapabilityDrawer({
  capability,
  onClose,
  restoreFocusTo,
}: CapabilityDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!capability) return;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      restoreFocusTo?.focus?.();
    };
  }, [capability, onClose, restoreFocusTo]);

  if (!capability) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="capability-drawer-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8"
      style={{
        backgroundColor: 'rgba(5, 9, 8, 0.86)',
        WebkitBackdropFilter: 'blur(20px)',
        backdropFilter: 'blur(20px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative w-full max-w-4xl rounded-3xl border border-[rgba(165,232,207,0.22)] bg-[#0B1511] p-6 sm:p-10 shadow-2xl overflow-hidden"
        style={{
          WebkitBackdropFilter: 'blur(18px)',
          backdropFilter: 'blur(18px)',
        }}
      >
        <div className="flex items-start justify-between gap-4 pb-6 border-b border-[rgba(165,232,207,0.14)]">
          <div className="space-y-1.5">
            <span className="sx-chapter-index block">
              {capability.code} // {capability.category}
            </span>
            <h3
              id="capability-drawer-title"
              className="text-2xl sm:text-3xl font-medium text-[#EFF8F3] tracking-tight"
            >
              {capability.title}
            </h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close capability details"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-[rgba(165,232,207,0.22)] bg-[#14231E] text-[#EFF8F3] hover:border-[#34D399] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 pt-6 items-center">
          {/* Left: Optical Poster Card with 5x7 Block-Reveal Grid */}
          <div className="md:col-span-5 relative aspect-[4/5] rounded-2xl overflow-hidden border border-[rgba(165,232,207,0.2)] bg-[#050908] p-6 flex flex-col justify-between">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(circle at 50% 25%, ${capability.accentHex}28, transparent 70%)`,
              }}
            />
            <div className="relative z-10 flex items-center justify-between text-xs">
              <span className="sx-mono text-[#A5E8CF]">{capability.code}</span>
              <span
                className="sx-mono px-2.5 py-0.5 rounded-full text-[11px]"
                style={{
                  backgroundColor: `${capability.accentHex}20`,
                  color: capability.accentHex,
                }}
              >
                {capability.availability}
              </span>
            </div>
            <div className="relative z-10 space-y-2">
              <div className="text-2xl font-medium text-[#EFF8F3]">{capability.title}</div>
              <p className="text-sm text-[#9CB3A8] leading-relaxed">{capability.summary}</p>
            </div>

            {/* 5x7 Staggered Dark-Tile Optical Reveal */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 grid grid-cols-5 grid-rows-7"
            >
              {Array.from({ length: BLOCK_COUNT }).map((_, i) => {
                const delayMs = ((i * 73) % 520) + 40;
                return (
                  <div
                    key={i}
                    className="bg-[#050908] sx-block-tile-revealed"
                    style={{ animationDelay: `${delayMs}ms` }}
                  />
                );
              })}
            </div>
          </div>

          {/* Right: Structured Truthful Detail */}
          <div className="md:col-span-7 space-y-5">
            <p className="text-base sm:text-lg text-[#E8F0EC] leading-relaxed">
              {capability.detail}
            </p>
            <ul className="space-y-3 pt-1">
              {capability.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-[#9CB3A8]">
                  <CheckCircle2
                    size={16}
                    className="shrink-0 mt-0.5"
                    style={{ color: capability.accentHex }}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-4 flex flex-wrap items-center gap-4">
              <Link href={capability.href} className="sx-cta-primary" onClick={onClose}>
                <span>{capability.hrefLabel}</span>
                <ArrowUpRight size={16} />
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="sx-cta-secondary cursor-pointer"
              >
                Back to overview
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
