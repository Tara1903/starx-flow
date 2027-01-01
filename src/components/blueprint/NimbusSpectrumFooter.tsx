"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUp, ChevronDown } from "lucide-react";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";
import { STARX_SPECTRUM_RGB } from "@/lib/brand/tokens";
import { MobileAppDiscoveryButton } from "../MobileAppDiscovery";
import { StarXBrandMark } from "../public/StarXBrandMark";

const FOOTER_COLUMNS = [
  {
    id: "platform",
    title: "Platform",
    links: [
      { label: "Platform overview", href: "/product" },
      { label: "Capabilities", href: "/features" },
      { label: "AI workforce", href: "/ai-agents" },
      { label: "How it works", href: "/how-it-works" },
      { label: "Download apps", href: "/download" },
      { label: "Mobile app", href: "/app" },
    ],
  },
  {
    id: "ecosystem",
    title: "Ecosystem",
    links: [
      { label: "Integrations", href: "/integrations" },
      { label: "Pricing", href: "/pricing" },
      { label: "WhatsApp automation", href: "/whatsapp-ai-chatbot" },
      { label: "Instagram automation", href: "/instagram-ai-automation" },
      { label: "Unified inbox", href: "/ai-customer-support" },
    ],
  },
  {
    id: "solutions",
    title: "Solutions",
    links: [
      { label: "Industry solutions", href: "/industries" },
      { label: "Beauty & salons", href: "/industries/beauty-salons" },
      { label: "Dental clinics", href: "/industries/dental-clinics" },
      { label: "Gyms & fitness", href: "/industries/gyms-fitness" },
      { label: "Real estate", href: "/industries/real-estate" },
    ],
  },
  {
    id: "company",
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Security & privacy", href: "/security" },
      { label: "Book a demo", href: "/demo" },
      { label: "Contact", href: "/contact" },
      { label: "Resources", href: "/resources" },
    ],
  },
] as const;

function sampleSpectrumRgb(uInput: number): [number, number, number] {
  const u = Math.max(0, Math.min(1, uInput));
  for (let i = 0; i < STARX_SPECTRUM_RGB.length - 1; i++) {
    const [u0, c0] = STARX_SPECTRUM_RGB[i];
    const [u1, c1] = STARX_SPECTRUM_RGB[i + 1];
    if (u <= u1) {
      const f = (u - u0) / Math.max(0.0001, u1 - u0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return STARX_SPECTRUM_RGB[STARX_SPECTRUM_RGB.length - 1][1];
}

// 5x7 crisp bitmap matrix for architectural StarX Flow pixel display
const PIXEL_FONT_5X7: Record<string, string[]> = {
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  " ": ["00", "00", "00", "00", "00", "00", "00"],
};

function PixelWordmark({ text }: { text: string }) {
  const rects = useMemo(() => {
    const out: Array<{ x: number; y: number }> = [];
    let cursorX = 0;
    const cell = 6;
    const gap = 1.6;
    const pitch = cell + gap;

    for (const ch of text.toUpperCase()) {
      const glyph = PIXEL_FONT_5X7[ch] ?? PIXEL_FONT_5X7[" "];
      const cols = glyph[0].length;
      for (let r = 0; r < glyph.length; r++) {
        for (let c = 0; c < cols; c++) {
          if (glyph[r][c] === "1") {
            out.push({ x: (cursorX + c) * pitch, y: r * pitch });
          }
        }
      }
      cursorX += cols + 1.4;
    }
    return { items: out, width: Math.max(10, cursorX * pitch - 1.4 * pitch), height: 7 * pitch - gap };
  }, [text]);

  return (
    <svg
      viewBox={`0 0 ${rects.width} ${rects.height}`}
      className="bp-spectrum-pixel-wordmark"
      role="img"
      aria-label="StarX Flow"
    >
      {rects.items.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={5.8} height={5.8} fill="#EFF8F3" />
      ))}
    </svg>
  );
}

function prepareSpectrumFrame(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const background = ctx.createLinearGradient(0, 0, 0, Math.max(1, height));
  background.addColorStop(0, "#06070B");
  background.addColorStop(.52, "#070B2A");
  background.addColorStop(.84, "#050B44");
  background.addColorStop(1, "#050B44");
  const sliceWidth = width < 640 ? 6 : 4;
  const slices = Array.from({ length: Math.ceil(width / sliceWidth) }, (_, index) => {
    const x = index * sliceWidth;
    const u = x / Math.max(1, width);
    const [r, g, b] = sampleSpectrumRgb(u);
    const ripple = Math.sin(u * 14.5 + 1.2) * .6 + Math.cos(u * 23) * .4;
    const fadeEnd = height * .86 * (.88 + .08 * ripple);
    const fadeStart = height * .86 * (.50 + .08 * ripple);
    const paint = ctx.createLinearGradient(0, 0, 0, Math.max(1, fadeEnd));
    paint.addColorStop(0, "transparent");
    paint.addColorStop(.22, `rgba(${r},${g},${b},.58)`);
    paint.addColorStop(Math.min(.80, Math.max(.34, fadeStart / Math.max(1, fadeEnd))), `rgba(${r},${g},${b},.76)`);
    paint.addColorStop(1, "transparent");
    return { paint, fadeEnd, x };
  });
  const pitch = Math.max(9.5, (width / 1600) * 11.5);
  const count = Math.floor(width / pitch);
  const ledColours = Array.from({ length: count }, (_, column) => {
    const rgb = sampleSpectrumRgb(column / Math.max(1, count - 1));
    return `rgb(${rgb.map(value => Math.round(value + (255 - value) * .35)).join(",")})`;
  });
  return { width, height, background, sliceWidth, slices, pitch, ledColours };
}

function drawSpectrumFrame(ctx: CanvasRenderingContext2D, frame: ReturnType<typeof prepareSpectrumFrame>, tMs: number) {
  const { width: w, height: h, background, sliceWidth, slices, pitch, ledColours } = frame;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, h);

  const period = 5040;
  const tNorm = ((tMs % period) + period) % period;
  const phi = (tNorm / period) * Math.PI * 2;
  for (const { x } of slices) {
    const sway = Math.sin(phi + x * .004) * 6;
    const index = Math.min(slices.length - 1, Math.max(0, Math.round((x + sway) / sliceWidth)));
    const { paint, fadeEnd } = slices[index];
    const pleat =
      .26 * Math.sin((x / 23) * Math.PI * 2 + phi) +
      .22 * Math.sin((x / 37) * Math.PI * 2 - phi * 2) +
      .20 * Math.sin((x / 61) * Math.PI * 2 + phi) +
      .17 * Math.sin((x / 97) * Math.PI * 2 - phi * 2) +
      .15 * Math.sin((x / 140) * Math.PI * 2 + phi * 2);
    ctx.globalAlpha = .78 + .22 * pleat;
    ctx.fillStyle = paint;
    ctx.fillRect(x, 0, sliceWidth + .6, fadeEnd);
  }
  ctx.globalAlpha = 1;

  // 2. Circular spectral LED dot-matrix falling clusters ("equalizer rain")
  const dotR = Math.max(2.1, (w / 1600) * 2.75);
  const numCols = ledColours.length;
  const maxRows = Math.floor((h * 0.58) / pitch);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let c = 0; c < numCols; c++) {
    const ux = c / Math.max(1, numCols - 1);
    ctx.fillStyle = ledColours[c];

    // Zone-specific falling cluster height L(u, phi)
    let lenNorm = 0.34;
    let density = 0.78;
    if (ux < 0.12) {
      lenNorm = 0.42 + 0.05 * Math.sin(phi + ux * 18);
      density = 0.84;
    } else if (ux < 0.20) {
      lenNorm = 0.22 + 0.18 * Math.max(0, Math.sin(phi + 1.2 + ux * 12));
      density = 0.54;
    } else if (ux < 0.26) {
      lenNorm = 0.38 * Math.max(0, Math.sin(phi + 0.3));
      density = 0.78;
    } else if (ux < 0.38) {
      lenNorm = 0.32 * Math.max(0, Math.sin(phi - 1.6));
      density = 0.72;
    } else if (ux < 0.50) {
      const walker = 0.415 + 0.045 * Math.sin(phi * 2);
      const distW = Math.abs(ux - walker);
      lenNorm = distW < 0.05 ? 0.38 * (1 - distW / 0.05) : 0.12;
      density = 0.64;
    } else if (ux < 0.69) {
      lenNorm = 0.33 + 0.15 * Math.sin(phi + 2.4 + ux * 9);
      density = 0.62;
    } else if (ux < 0.88) {
      lenNorm = 0.47 + 0.05 * Math.sin(2 * phi + ux * 14);
      density = 0.86;
    } else {
      lenNorm = 0.48 + 0.06 * Math.sin(phi + 0.8 + ux * 10);
      density = ux > 0.89 && ux < 0.905 ? 0.18 : 0.80;
    }

    const colRows = Math.floor(maxRows * lenNorm);
    const cx = c * pitch + pitch * 0.5;
    for (let r = 0; r < colRows; r++) {
      const cellHash = (((c * 374761393 + r * 668265263) ^ Math.floor((tNorm / 160) * 193)) >>> 0) % 1000;
      if (cellHash / 1000 > density) continue;

      const topFeather = r < 2 ? 0.28 + r * 0.35 : 1;
      const tailFade = r >= colRows - 2 ? Math.max(0.15, 1 - (r - (colRows - 2)) * 0.42) : 1;
      const flicker =
        ux > 0.26 && ux < 0.62
          ? 0.45 + 0.55 * Math.max(0, Math.sin(phi * 3 + c * 1.3 + r * 0.9))
          : 0.78 + 0.22 * Math.sin(phi + r * 0.6);

      const alpha = Math.max(0.08, Math.min(0.94, 0.80 * topFeather * tailFade * flicker));
      const cy = r * pitch + 24;

      ctx.globalAlpha = alpha * .34;
      ctx.beginPath();
      ctx.arc(cx, cy, dotR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function NimbusSpectrumFooter() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const emailId = useId();
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState<string | null>(null);
  const [mobileOpenCol, setMobileOpenCol] = useState<string>("platform");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let visible = false;
    let frame: ReturnType<typeof prepareSpectrumFrame>;
    const start = performance.now();
    let lastPaint = 0;

    const tick = (now: number) => {
      raf = 0;
      if (!visible || document.hidden || mq.matches) return;
      if (now - lastPaint >= (frame.width < 640 ? 31 : 15)) {
        drawSpectrumFrame(ctx, frame, now - start);
        lastPaint = now;
      }
      raf = requestAnimationFrame(tick);
    };
    const updateAnimation = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = visible && !document.hidden && !mq.matches ? requestAnimationFrame(tick) : 0;
    };
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      frame = prepareSpectrumFrame(ctx, rect.width, rect.height);
      drawSpectrumFrame(ctx, frame, mq.matches ? 210 : performance.now() - start);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updateAnimation();
    }, { threshold: .01 });
    const onChange = () => {
      resize();
      updateAnimation();
    };
    resize();
    observer.observe(canvas);
    document.addEventListener("visibilitychange", updateAnimation);
    window.addEventListener("resize", resize);
    mq.addEventListener("change", onChange);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateAnimation);
      window.removeEventListener("resize", resize);
      mq.removeEventListener("change", onChange);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  const handleBackToTop = () => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  };

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned || !cleaned.includes("@") || !cleaned.includes(".")) {
      setSubscribed("Please enter a valid work email address.");
      return;
    }
    const mailtoHref = getSupportMailto("Product Updates & Release Notes");
    setSubscribed(
      `Updates are sent via direct team dispatches—request prepared for ${cleaned}. Email ${SUPPORT_EMAIL} anytime or open your draft at the link below.`,
    );
    if (typeof window !== "undefined") {
      try {
        window.open(
          `${mailtoHref}&body=${encodeURIComponent(`Please add ${cleaned} to occasional StarX Flow product update notes.`)}`,
          "_blank",
          "noopener,noreferrer",
        );
      } catch {
        // Blocked popups still show direct email instructions cleanly in status region
      }
    }
    setEmail("");
  };

  return (
    <footer className="bp-footer" aria-label="Site footer">
      {/* 14A — Spectrum Grid Architectural Curtain, Circular LED Rain & Pixel Wordmark */}
      <div className="bp-spectrum-zone">
        <canvas ref={canvasRef} className="bp-spectrum-canvas" aria-hidden="true" />

        <div className="bp-spectrum-chrome-top">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "18px" }}>
            <StarXBrandMark size={38} variant="color" />
            <PixelWordmark text="StarX Flow" />
          </div>

          <button
            type="button"
            onClick={handleBackToTop}
            className="bp-spectrum-top-tile"
            aria-label="Scroll back to top of page"
          >
            <ArrowUp size={18} aria-hidden="true" />
            <span>Back to top</span>
          </button>
        </div>

        <div
          className="bp-spectrum-bar"
          style={{ maxWidth: "1400px", width: "100%", margin: "0 auto" }}
        >
          <p className="bp-spectrum-tagline">
            Intelligence for the work that keeps your business moving.
          </p>

          <div className="bp-spectrum-socials">
            <Link prefetch={false} href="/demo" className="bp-spectrum-social-btn" aria-label="Book a demo">
              <span style={{ fontSize: "12px", fontWeight: 600 }}>DM</span>
            </Link>
            <Link prefetch={false} href="/contact" className="bp-spectrum-social-btn" aria-label="Contact StarX Flow">
              <span style={{ fontSize: "12px", fontWeight: 600 }}>CT</span>
            </Link>
            <a href={getSupportMailto()} className="bp-spectrum-social-btn" aria-label="Email support">
              <span style={{ fontSize: "12px", fontWeight: 600 }}>@</span>
            </a>
          </div>
        </div>
        <div className="bp-spectrum-nimbus-bridge" aria-hidden="true" />
      </div>

      {/* 14B — NimbusOS Deep Royal Indigo Sky + Double-Bordered White Card */}
      <div className="bp-nimbus-zone">
        <div style={{ maxWidth: "1400px", margin: "0 auto" }}>
          <div className="bp-nimbus-hero">
            <p
              style={{
                margin: 0,
                fontFamily: "var(--font-sx-mono), monospace",
                fontSize: "11px",
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: "rgba(165, 232, 207, 0.84)",
              }}
            >
              Product updates
            </p>
            <h2 className="bp-nimbus-h2">
              Stay in the flow. Keep conversations, schedules, and teams aligned.
            </h2>
            <p className="bp-nimbus-lede">
              Occasional release notes, product guides, and workflow dispatches—request updates by email from {SUPPORT_EMAIL}.
            </p>

            <form className="bp-nimbus-form" onSubmit={handleSubscribe} noValidate>
              <label htmlFor={emailId} className="sr-only">
                Work email address
              </label>
              <input
                id={emailId}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="bp-nimbus-input"
                autoComplete="email"
              />
              <button type="submit" className="bp-nimbus-submit">
                <span>Request updates</span>
                <span className="bp-nimbus-submit-box" aria-hidden="true">
                  <ArrowRight size={16} />
                </span>
              </button>
            </form>
            {subscribed && (
              <p
                role="status"
                aria-live="polite"
                style={{
                  margin: "12px 0 0",
                  fontSize: "13px",
                  color: "#EFF8F3",
                }}
              >
                {subscribed}
              </p>
            )}
          </div>

          <div className="bp-nimbus-card">
            <div className="bp-nimbus-card-grid">
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "18px" }}>
                <div>
                  <Link
                    prefetch={false}
                    href="/"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "10px",
                      color: "#14231E",
                      textDecoration: "none",
                      fontSize: "16px",
                      fontWeight: 600,
                    }}
                  >
                    <StarXBrandMark size={26} variant="light" />
                    <span>StarX Flow</span>
                  </Link>
                  <p
                    style={{
                      margin: "12px 0 0",
                      fontSize: "14px",
                      lineHeight: 1.55,
                      color: "#52665C",
                      maxWidth: "30ch",
                    }}
                  >
                    AI-powered Business Operating System for service businesses worldwide.
                  </p>
                  <div style={{ marginTop: "12px", fontSize: "13px", color: "#176B50" }}>
                    <MobileAppDiscoveryButton />
                  </div>
                </div>

                <div>
                  <a
                    href={getSupportMailto()}
                    style={{
                      display: "block",
                      fontSize: "13.5px",
                      color: "#176B50",
                      textDecoration: "none",
                      fontWeight: 500,
                    }}
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  <Link prefetch={false} href="/contact" className="bp-nimbus-touch-btn">
                    <span>Get in touch</span>
                    <span className="bp-nimbus-touch-cap" aria-hidden="true">
                      <ArrowRight size={16} />
                    </span>
                  </Link>
                </div>
              </div>

              {FOOTER_COLUMNS.map((col) => {
                const isOpen = mobileOpenCol === col.id;
                return (
                  <section key={col.id} className="bp-nimbus-col" aria-labelledby={`footer-col-${col.id}`}>
                    <h3 id={`footer-col-${col.id}`} className="bp-nimbus-col-desktop-heading">
                      {col.title}
                    </h3>

                    <button
                      type="button"
                      className="bp-nimbus-col-mobile-trigger"
                      aria-expanded={isOpen}
                      aria-controls={`footer-panel-${col.id}`}
                      onClick={() => setMobileOpenCol(isOpen ? "" : col.id)}
                    >
                      <span>{col.title}</span>
                      <ChevronDown
                        size={16}
                        aria-hidden="true"
                        style={{
                          transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 180ms ease",
                        }}
                      />
                    </button>

                    <ul
                      id={`footer-panel-${col.id}`}
                      className="bp-nimbus-col-list"
                      data-mobile-open={isOpen ? "true" : "false"}
                    >
                      {col.links.map((item) => (
                        <li key={item.href}>
                          <Link prefetch={false} href={item.href}>
                            {item.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>

            <div className="bp-nimbus-bottom">
              <span suppressHydrationWarning>© {new Date().getFullYear()} StarX Flow. All rights reserved.</span>
              <nav className="bp-nimbus-legal" aria-label="Legal and compliance">
                <Link prefetch={false} href="/privacy">
                  Privacy policy
                </Link>
                <Link prefetch={false} href="/terms">
                  Terms of service
                </Link>
                <Link prefetch={false} href="/terms#credits">
                  Credits
                </Link>
                <Link prefetch={false} href="/security">
                  Security
                </Link>
                <Link prefetch={false} href="/admin/login">
                  Admin sign in
                </Link>
              </nav>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
