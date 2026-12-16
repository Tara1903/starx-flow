"use client";

import React, { useEffect, useRef, useState } from "react";
import { Compass, X } from "lucide-react";

export interface ExperienceChapter {
  readonly id: string;
  readonly label: string;
  readonly continuumFraction?: number;
  readonly sectionId?: string;
  readonly fallbackId?: string;
}

export const EXPERIENCE_CHAPTERS: readonly ExperienceChapter[] = [
  { id: "intelligence", label: "Intelligence", continuumFraction: 0, fallbackId: "scene-intelligence" },
  { id: "network", label: "Network", continuumFraction: 0.34, fallbackId: "scene-network" },
  { id: "flow", label: "Flow", continuumFraction: 0.62, fallbackId: "scene-flow" },
  { id: "workspace", label: "Workspace", continuumFraction: 0.92, fallbackId: "scene-workspace" },
  { id: "your-business", label: "Your business", sectionId: "scene-configurator" },
  { id: "product", label: "Product", sectionId: "scene-product-lab" },
  { id: "industries", label: "Industries", sectionId: "scene-industries" },
  { id: "mobile", label: "Mobile", sectionId: "scene-mobile" },
] as const;

export function ExperienceNavigator() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [suppressed, setSuppressed] = useState(false);
  const [inRegion, setInRegion] = useState(true);
  const chapterToggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const observeDialogs = () => setSuppressed(Boolean(document.querySelector(
      'dialog[open], [role="dialog"][aria-modal="true"], .bp-detail-inline, #consent-banner, #site-links, .bp-fibres-hud[data-inspecting="true"]',
    )));
    let docH = 1;
    let viewport = window.innerHeight;
    let regionEnd = Infinity;
    let continuum: { top: number; travel: number } | null = null;
    let chapterTops: { index: number; top: number }[] = [];
    const computeProgress = () => {
      const y = window.scrollY;
      setInRegion(y + viewport * .43 < regionEnd);
      setProgressPct(Math.round(Math.max(0, Math.min(100, (y / docH) * 100))));

      if (continuum && y <= continuum.top + continuum.travel * .99) {
        const frac = Math.max(0, Math.min(1, (y - continuum.top) / continuum.travel));
        if (frac < 0.23) setActiveIndex(0);
        else if (frac < 0.50) setActiveIndex(1);
        else if (frac < 0.85) setActiveIndex(2);
        else setActiveIndex(3);
        return;
      }

      const midY = y + viewport * .42;
      let chosen = 0;
      for (const { top, index } of chapterTops) {
        if (midY >= top - 80) chosen = index;
      }
      setActiveIndex(chosen);
    };
    const measure = () => {
      const y = window.scrollY;
      viewport = window.innerHeight;
      docH = Math.max(1, document.documentElement.scrollHeight - viewport);
      const edge = document.getElementById("scene-mobile")?.getBoundingClientRect().bottom;
      regionEnd = edge === undefined ? Infinity : edge + y;
      const track = document.querySelector<HTMLElement>(".bp-continuum-band");
      continuum = track && track.dataset.fallback !== "true"
        ? { top: track.getBoundingClientRect().top + y, travel: Math.max(1, track.offsetHeight - viewport) }
        : null;
      chapterTops = [];
      EXPERIENCE_CHAPTERS.forEach((chapter, index) => {
        const id = chapter.sectionId ?? (continuum ? undefined : chapter.fallbackId);
        const node = id ? document.getElementById(id) : null;
        if (node) chapterTops.push({ index, top: node.getBoundingClientRect().top + y });
      });
      computeProgress();
    };

    measure();
    observeDialogs();
    const resize = new ResizeObserver(measure);
    resize.observe(document.body);
    window.addEventListener("scroll", computeProgress, { passive: true });
    window.addEventListener("resize", measure, { passive: true });
    const mo = new MutationObserver(observeDialogs);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["role", "aria-modal", "open", "data-phase", "data-inspecting"] });
    return () => {
      window.removeEventListener("scroll", computeProgress);
      window.removeEventListener("resize", measure);
      resize.disconnect();
      mo.disconnect();
    };
  }, []);

  const navigateToChapter = (chapter: ExperienceChapter) => {
    setMobileMenuOpen(false);
    setExpanded(false);
    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = mqReduce ? "auto" : "smooth";

    if (chapter.sectionId) {
      const target = document.getElementById(chapter.sectionId);
      if (target) {
        target.scrollIntoView({ behavior, block: "start" });
      }
      return;
    }

    const continuumEl = document.querySelector<HTMLElement>(".bp-continuum-band");
    if (continuumEl?.dataset.fallback === "true" && chapter.fallbackId) {
      document.getElementById(chapter.fallbackId)?.scrollIntoView({ behavior, block: "start" });
      return;
    }
    if (continuumEl && chapter.continuumFraction !== undefined) {
      const top = continuumEl.getBoundingClientRect().top + window.scrollY;
      const scrollable = Math.max(1, continuumEl.offsetHeight - window.innerHeight);
      window.scrollTo({
        top: Math.round(top + scrollable * chapter.continuumFraction),
        behavior,
      });
    }
  };

  if (suppressed || !inRegion) return null;

  const activeChapter = EXPERIENCE_CHAPTERS[activeIndex] ?? EXPERIENCE_CHAPTERS[0];

  return (
    <>
      {/* Desktop quiet right-edge experience rail (hidden below 1180px & inside dialogs) */}
      <nav
        aria-label="Homepage chapters"
        className="bp-exp-nav"
        data-expanded={expanded ? "true" : "false"}
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocusCapture={() => setExpanded(true)}
        onBlurCapture={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
            setExpanded(false);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setExpanded(false);
            (document.activeElement as HTMLElement | null)?.blur?.();
          }
        }}
      >
        <div className="bp-exp-nav-head">
          <span className="bp-exp-nav-chapter">{activeChapter.label}</span>
          <span className="bp-exp-nav-pct">{Math.round(progressPct)}%</span>
        </div>

        <div className="bp-exp-nav-track" aria-hidden="true">
          <span className="bp-exp-nav-fill" style={{ height: `${progressPct.toFixed(1)}%` }} />
        </div>

        <ul className="bp-exp-nav-list">
          {EXPERIENCE_CHAPTERS.map((chapter, idx) => {
            const isActive = idx === activeIndex;
            return (
              <li key={chapter.id}>
                <button
                  type="button"
                  onClick={() => navigateToChapter(chapter)}
                  className="bp-exp-nav-btn"
                  data-active={isActive ? "true" : "false"}
                  aria-current={isActive ? "location" : undefined}
                >
                  <span className="bp-exp-nav-label">{chapter.label}</span>
                  <span className="bp-exp-nav-dot" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Compact optional chapter menu on narrow desktop / tablet / mobile */}
      <div className="bp-exp-mobile-wrap" onKeyDown={(event) => {
        if (event.key === "Escape" && mobileMenuOpen) {
          setMobileMenuOpen(false);
          chapterToggle.current?.focus();
        }
      }}>
        <button
          type="button"
          ref={chapterToggle}
          className="bp-exp-mobile-pill"
          aria-controls="bp-chapter-menu"
          aria-expanded={mobileMenuOpen}
          aria-label="Open homepage chapters menu"
          onClick={() => setMobileMenuOpen((v) => !v)}
        >
          <Compass size={13} aria-hidden="true" />
          <span>{activeChapter.label}</span>
        </button>

        {mobileMenuOpen && (
          <nav id="bp-chapter-menu" className="bp-exp-mobile-popover" aria-label="Chapter quick navigation">
            <div className="bp-exp-mobile-head">
              <span>Jump to section</span>
              <button
                type="button"
                aria-label="Close chapters menu"
                onClick={() => { setMobileMenuOpen(false); chapterToggle.current?.focus(); }}
                className="bp-exp-mobile-close"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <div className="bp-exp-mobile-grid">
              {EXPERIENCE_CHAPTERS.map((chapter, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    data-active={isActive ? "true" : "false"}
                    onClick={() => navigateToChapter(chapter)}
                    className="bp-exp-mobile-item"
                  >
                    <span>0{idx + 1}</span>
                    <strong>{chapter.label}</strong>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </>
  );
}
