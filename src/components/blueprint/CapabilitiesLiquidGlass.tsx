"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { KNOWLEDGE_SOURCE_LABELS, KnowledgeExample, SampleThread } from "@/components/flagship/WorkspaceSampleInteraction";
import { useDemoBusiness } from "@/components/flagship/DemoBusinessContext";

export function CapabilitiesLiquidGlass() {
  const headingId = useId();
  const { scenario, humanTakeover } = useDemoBusiness();
  const [activeSource, setActiveSource] = useState(0);
  const refractIdA = `${headingId}-refract-a`;
  const refractIdB = `${headingId}-refract-b`;
  const row1Ref = useRef<HTMLElement | null>(null);
  const row2Ref = useRef<HTMLElement | null>(null);
  const [headerVisible, setHeaderVisible] = useState(false);
  const [row1Visible, setRow1Visible] = useState(false);
  const [row2Visible, setRow2Visible] = useState(false);

  const handleOpticalPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const px = ((e.clientX - r.left) / Math.max(1, r.width)) * 100;
    const py = ((e.clientY - r.top) / Math.max(1, r.height)) * 100;
    el.style.setProperty("--opt-x", `${px.toFixed(1)}%`);
    el.style.setProperty("--opt-y", `${py.toFixed(1)}%`);
    el.style.setProperty("--par-x", `${((px - 50) * -0.18).toFixed(1)}px`);
    el.style.setProperty("--par-y", `${((py - 50) * -0.18).toFixed(1)}px`);
  };

  const resetOpticalPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.style.setProperty("--opt-x", "62%");
    el.style.setProperty("--opt-y", "26%");
    el.style.setProperty("--par-x", "0px");
    el.style.setProperty("--par-y", "0px");
  };

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      setHeaderVisible(true);
      setRow1Visible(true);
      setRow2Visible(true);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === row1Ref.current) {
            setHeaderVisible(true);
            setRow1Visible(true);
          }
          if (entry.target === row2Ref.current) {
            setRow2Visible(true);
          }
        }
      },
      { threshold: 0.14 },
    );

    if (row1Ref.current) obs.observe(row1Ref.current);
    if (row2Ref.current) obs.observe(row2Ref.current);
    return () => obs.disconnect();
  }, []);

  return (
    <section
      id="scene-ai-workforce"
      className="bp-lgf-section"
      aria-labelledby={headingId}
    >
      {/* Hidden SVG optical displacement filters applied strictly behind sharp foreground text */}
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <filter id={refractIdA} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012 0.028" numOctaves="2" seed="7" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="22" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <filter id={refractIdB} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.016 0.016" numOctaves="2" seed="19" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="18" xChannelSelector="G" yChannelSelector="B" />
          </filter>
        </defs>
      </svg>

      <div className="bp-lgf-inner">
        <div className="bp-lgf-header">
          <span
            className="bp-lgf-glass bp-lgf-badge bp-lgf-reveal"
            data-visible={headerVisible ? "true" : "false"}
            style={{ transitionDelay: "0ms" }}
          >
            <span
              style={{
                width: "6px",
                height: "6px",
                borderRadius: "999px",
                background: "linear-gradient(135deg, #34D399, #67E8F9)",
              }}
              aria-hidden="true"
            />
            <span>AI Workforce</span>
          </span>

          <h2
            id={headingId}
            className="bp-lgf-h2 bp-lgf-reveal"
            data-visible={headerVisible ? "true" : "false"}
            style={{ transitionDelay: "80ms" }}
          >
            Give your AI workforce business context.
          </h2>
        </div>

        <div className="bp-lgf-rows">
          {/* Row 1: Text Left, Layered Sapphire Fluted Optical Glass Lens Right */}
          <article ref={row1Ref} className="bp-lgf-row">
            <div
              className="bp-lgf-text bp-lgf-reveal"
              data-visible={row1Visible ? "true" : "false"}
              style={{ transitionDelay: "160ms" }}
            >
              <h3 className="bp-lgf-h3">AI that learns your way of working.</h3>
              <p className="bp-lgf-p">
                See how approved services and policies can guide an illustrative reply to the sample inquiry.
              </p>
              <div className="bp-workforce-demo"><KnowledgeExample key={scenario.id} selectedSource={activeSource} /></div>
              <Link prefetch={false} href="/features" className="bp-lgf-glass bp-lgf-btn">
                <span>Explore capabilities</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>

            <div
              className="bp-lgf-shot bp-lgf-shot-sapphire bp-lgf-reveal"
              data-source={activeSource}
              data-visible={row1Visible ? "true" : "false"}
              style={{ transitionDelay: "240ms" }}
              onPointerMove={handleOpticalPointer}
              onPointerLeave={resetOpticalPointer}
              role="group"
              aria-label="Sample workspace knowledge layers"
            >
              {/* Layer 1 (Deep): Sapphire -> Sky -> Cyan -> Electric Emerald refractive caustics */}
              <div className="bp-lgf-optics-deep" aria-hidden="true">
                <svg
                  viewBox="0 0 702 500"
                  fill="none"
                  style={{ position: "absolute", inset: "-6%", width: "112%", height: "112%", filter: `url(#${refractIdA})` }}
                >
                  <defs>
                    <linearGradient id="bp-lumora-wave-a" x1="0%" y1="100%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.28" />
                      <stop offset="38%" stopColor="#38BDF8" stopOpacity="0.68" />
                      <stop offset="72%" stopColor="#67E8F9" stopOpacity="0.82" />
                      <stop offset="100%" stopColor="#34D399" stopOpacity="0.92" />
                    </linearGradient>
                    <linearGradient id="bp-lumora-wave-b" x1="12%" y1="90%" x2="96%" y2="10%">
                      <stop offset="0%" stopColor="#091536" stopOpacity="0.24" />
                      <stop offset="48%" stopColor="#00F5A0" stopOpacity="0.52" />
                      <stop offset="82%" stopColor="#A5E8CF" stopOpacity="0.72" />
                      <stop offset="100%" stopColor="#F8FAFC" stopOpacity="0.82" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M-30 445 C 145 315, 295 415, 445 235 C 565 90, 645 115, 735 30 L 735 505 L -30 505 Z"
                    fill="url(#bp-lumora-wave-a)"
                    opacity="0.54"
                  />
                  <path
                    d="M-20 495 C 175 375, 325 450, 488 282 C 598 168, 668 182, 742 122 L 742 505 L -20 505 Z"
                    fill="url(#bp-lumora-wave-b)"
                    opacity="0.42"
                  />
                  <path d="M-30 432 C 150 302, 300 402, 448 222 C 568 80, 648 106, 735 24" stroke="#67E8F9" strokeWidth="2.4" opacity="0.90" />
                  <path d="M-20 478 C 175 352, 325 436, 488 264 C 600 148, 672 168, 745 108" stroke="#00F5A0" strokeWidth="1.6" opacity="0.74" />
                </svg>
                {/* Cylindrical fluted glass vertical ribs */}
                <div className="bp-lgf-flutes" />
              </div>

              {/* Layer 2: Specular Fresnel light response */}
              <div className="bp-lgf-fresnel-glow bp-lgf-fresnel-sapphire" aria-hidden="true" />

              {/* Layer 3 (Foreground crisp UI): Inner beveled optical pane & sharp display typography */}
              <div className="bp-lgf-shot-inner bp-knowledge-architecture">
                <p className="bp-sample-eyebrow">Workspace sources · Sample view</p>
                <div className="bp-knowledge-stack" role="group" aria-label="Sample knowledge sources">
                  {KNOWLEDGE_SOURCE_LABELS.map((label, index) => <button key={label} type="button"
                    aria-pressed={activeSource === index} onClick={() => setActiveSource(index)}>
                    {label}
                  </button>)}
                </div>
                <svg viewBox="0 0 300 65" aria-hidden="true">
                  {KNOWLEDGE_SOURCE_LABELS.map((label, i) => <path key={label} pathLength="100"
                    data-active={activeSource === i}
                    d={`M${35 + i * 115} 0 C${35 + i * 115} 38 150 35 150 65`} />)}
                </svg>
                <div className="bp-knowledge-core"><span>AI Workforce</span><strong>Prepared from workspace knowledge</strong></div>
              </div>
            </div>
          </article>

          {/* Row 2: Layered Amethyst Optical Prism Frame Left, Text Right */}
          <article ref={row2Ref} className="bp-lgf-row bp-lgf-row-flip">
            <div
              className="bp-lgf-shot bp-lgf-shot-amethyst bp-lgf-reveal"
              data-staff={humanTakeover}
              data-visible={row2Visible ? "true" : "false"}
              style={{ transitionDelay: "0ms" }}
              onPointerMove={handleOpticalPointer}
              onPointerLeave={resetOpticalPointer}
              role="group"
              aria-label="Sample conversation control"
            >
              {/* Layer 1 (Deep): Optical Violet + Lavender + Magenta + White orbital dispersion with subtle emerald rim */}
              <div className="bp-lgf-optics-deep" aria-hidden="true">
                <svg
                  viewBox="0 0 702 500"
                  fill="none"
                  style={{ position: "absolute", inset: "-6%", width: "112%", height: "112%", filter: `url(#${refractIdB})` }}
                >
                  <defs>
                    <linearGradient id="bp-lumora-violet" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#F8FAFC" stopOpacity="0.78" />
                      <stop offset="38%" stopColor="#C084FC" stopOpacity="0.62" />
                      <stop offset="72%" stopColor="#E879F9" stopOpacity="0.46" />
                      <stop offset="100%" stopColor="#34D399" stopOpacity="0.34" />
                    </linearGradient>
                  </defs>
                  <ellipse cx="448" cy="216" rx="285" ry="188" stroke="url(#bp-lumora-violet)" strokeWidth="2.4" />
                  <ellipse cx="448" cy="216" rx="205" ry="132" stroke="#C084FC" strokeOpacity="0.54" strokeWidth="1.5" />
                  <ellipse cx="448" cy="216" rx="128" ry="82" stroke="#34D399" strokeOpacity="0.44" strokeDasharray="5 6" />
                </svg>
                <div className="bp-lgf-prism-ring" />
              </div>

              {/* Layer 2: Specular Fresnel light response */}
              <div className="bp-lgf-fresnel-glow bp-lgf-fresnel-amethyst" aria-hidden="true" />

              {/* Layer 3 (Foreground crisp UI) */}
              <div className="bp-lgf-shot-inner bp-takeover-architecture">
                <p className="bp-sample-eyebrow">Conversation control · Sample view</p>
                <div className="bp-takeover-path"><span>Incoming inquiry</span><span>{scenario.sampleCustomerName}</span></div>
                <svg viewBox="0 0 300 88" aria-hidden="true">
                  <path pathLength="100" data-active={!humanTakeover} d="M150 0 C150 38 60 29 60 88" />
                  <path pathLength="100" data-active={humanTakeover} d="M150 0 C150 38 240 29 240 88" />
                </svg>
                <div className="bp-takeover-routes">
                  <strong data-active={!humanTakeover}>AI assistance <small>{humanTakeover ? "Paused" : "Active"}</small></strong>
                  <strong data-active={humanTakeover}>Staff operator <small>{humanTakeover ? "In control" : "Standby"}</small></strong>
                </div>
                <p aria-live="polite">{humanTakeover ? "Staff receives the same thread and retains its history." : "The workspace prepares a draft while staff can review the conversation."}</p>
              </div>
            </div>

            <div
              className="bp-lgf-text bp-lgf-reveal"
              data-visible={row2Visible ? "true" : "false"}
              style={{ transitionDelay: "80ms" }}
            >
              <h3 className="bp-lgf-h3">Intelligence without losing control.</h3>
              <p className="bp-lgf-p">
                Take over the example conversation while keeping the inquiry and its context in view.
              </p>
              <div className="bp-workforce-demo"><SampleThread /></div>
              <Link prefetch={false} href="/product" className="bp-lgf-glass bp-lgf-btn">
                <span>Inspect workspace architecture</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
