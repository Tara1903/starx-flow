"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Compass,
  House,
  Layers,
  Menu,
  Tags,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { OpticalScene } from "./optical/OpticalScene";
import { OpticalSurface } from "./optical/OpticalSurface";
import { useOpticalScene } from "./optical/OpticalContext";
import { ActiveIndicator } from "./optical/RefractiveNavigation";
import { MagneticAction, usePublicReducedMotion } from "./PublicMotion";
import { StarXBrandMark } from "./public/StarXBrandMark";
import { opticalMaterials, type OpticalMaterial } from "@/lib/optical/materials";
import { spatialMotion } from "@/lib/motion/SpatialChoreography";
import type { OpticalMotionChannels } from "@/lib/motion/spatial";
import { useAuthStore } from "@/store/authStore";

interface PrimaryDestination {
  readonly label: string;
  readonly href: string;
  readonly matches: (pathname: string) => boolean;
}

const PRIMARY_DESTINATIONS: readonly PrimaryDestination[] = [
  {
    label: "Product",
    href: "/product",
    matches: (p) =>
      p === "/product" ||
      p === "/features" ||
      p === "/ai-agents" ||
      p === "/ai-customer-support" ||
      p === "/business-workflow-automation" ||
      p === "/how-it-works" ||
      p === "/app" ||
      p === "/download" ||
      p.startsWith("/scenarios/"),
  },
  {
    label: "Solutions",
    href: "/industries",
    matches: (p) =>
      p === "/industries" ||
      p.startsWith("/industries/") ||
      p.startsWith("/use-cases/") ||
      p === "/whatsapp-ai-chatbot" ||
      p === "/instagram-ai-automation",
  },
  {
    label: "Integrations",
    href: "/integrations",
    matches: (p) => p === "/integrations",
  },
  {
    label: "Pricing",
    href: "/pricing",
    matches: (p) => p === "/pricing" || p.startsWith("/compare/"),
  },
  {
    label: "Company",
    href: "/company",
    matches: (p) =>
      p === "/company" ||
      p === "/about" ||
      p === "/security" ||
      p === "/contact" ||
      p === "/resources" ||
      p.startsWith("/resources/") ||
      p === "/demo" ||
      p === "/privacy" ||
      p === "/terms",
  },
];

const MOBILE_MORE_LINKS: readonly { label: string; href: string; detail: string }[] = [
  { label: "Integrations", href: "/integrations", detail: "Live Web Chat, Email, Calendars, Creem & Meta status" },
  { label: "Company hub", href: "/company", detail: "Overview of StarX Flow mission, trust & legal pages" },
  { label: "About StarX Flow", href: "/about", detail: "Built around reliable customer operations" },
  { label: "Security & privacy", href: "/security", detail: "Tenant isolation, encryption & GDPR controls" },
  { label: "Resources & guides", href: "/resources", detail: "Playbooks, implementation guides & architecture notes" },
  { label: "Book a demo", href: "/demo", detail: "Guided walkthrough matched to your industry" },
  { label: "Contact", href: "/contact", detail: "Sales, onboarding, and platform support" },
  { label: "Download centre", href: "/download", detail: "Windows, Android, TV, Wear OS, Web PWA & SHA-256 verification" },
  { label: "Android companion", href: "/app", detail: "Portable StarX Flow app architecture" },
];

/* Refractive Crystal Glass — clean translucent material without murky green tint */
const darkNavGlass: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"],
  absorption: "polar-white",
  ior: 1.51,
  thickness: 15,
  density: 0.08,
  roughness: 0.10,
  transmission: 0.90,
  reflection: 0.44,
  curvature: 0.18,
  lighting: 0.48,
  environment: 0.40,
  dispersion: 0.008,
  refraction: 1.54,
};

const lightSurfaceNavGlass: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"],
  absorption: "polar-white",
  ior: 1.49,
  thickness: 14,
  density: 0.06,
  roughness: 0.12,
  transmission: 0.91,
  reflection: 0.40,
  curvature: 0.16,
  lighting: 0.44,
  environment: 0.36,
  dispersion: 0.006,
  refraction: 1.50,
};

const mobileSheetGlass: OpticalMaterial = {
  ...opticalMaterials["Frosted Liquid"],
  absorption: "polar-white",
  ior: 1.46,
  thickness: 20,
  density: 0.14,
  roughness: 0.22,
  transmission: 0.80,
  reflection: 0.36,
  curvature: 0.14,
  lighting: 0.44,
  environment: 0.32,
  dispersion: 0.004,
  refraction: 1.44,
};

const navLighting = {
  key: 0.40,
  rim: 0.46,
  bounce: 0.14,
  ambient: 0.34,
  azimuth: -0.58,
  caustics: 0.0,
};

export function DocumentCapture({ target = "main-content" }: { target?: string }) {
  const scene = useOpticalScene();
  const route = usePathname();

  useEffect(() => {
    const content = document.getElementById(target);
    if (content && scene) {
      return scene.background({
        content,
        viewport: content.closest<HTMLElement>(".console-scroll") ?? undefined,
      });
    }
  }, [route, scene, target]);

  return null;
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" aria-label="StarX Flow home" className="sx-nav-brand">
      <StarXBrandMark size={compact ? 22 : 25} />
      <span>StarX Flow</span>
    </Link>
  );
}

function isLightRootRoute(path: string): boolean {
  return (
    path === "/about" ||
    path === "/company" ||
    path === "/industries" ||
    path.startsWith("/industries/") ||
    path === "/integrations" ||
    path === "/security"
  );
}

function SiteMenu({
  mobileMoreOpen,
  setMobileMoreOpen,
  navMotion,
  navSurface,
  topNavSurface,
}: {
  mobileMoreOpen: boolean;
  setMobileMoreOpen: (next: boolean) => void;
  navMotion?: OpticalMotionChannels;
  navSurface: "dark" | "light";
  topNavSurface: "dark" | "light";
}) {
  const AccountAction = navMotion ? MagneticAction : Link;
  const path = usePathname() || "/";
  const holder = useRef<HTMLDivElement>(null);
  const moreTrigger = useRef<HTMLButtonElement | null>(null);
  const loggedIn = useAuthStore((s) => s.isLoggedIn);
  const scene = useOpticalScene();

  useEffect(() => {
    setMobileMoreOpen(false);
  }, [path, setMobileMoreOpen]);

  useEffect(() => {
    const closeOutside = (e: PointerEvent) => {
      if (mobileMoreOpen && !holder.current?.contains(e.target as Node)) {
        setMobileMoreOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileMoreOpen) {
        setMobileMoreOpen(false);
        moreTrigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [mobileMoreOpen, setMobileMoreOpen]);

  useEffect(() => {
    if (mobileMoreOpen) {
      holder.current
        ?.querySelector<HTMLAnchorElement>("#site-mobile-links a")
        ?.focus({ preventScroll: true });
    }
  }, [mobileMoreOpen]);

  const accountHref = loggedIn ? "/dashboard" : "/signup";
  const closeMore = () => setMobileMoreOpen(false);

  const mobileLink = (
    href: string,
    title: string,
    Icon: typeof House,
    isActive: boolean
  ) => (
    <Link
      href={href}
      onClick={closeMore}
      aria-current={isActive ? "page" : undefined}
      className="sx-nav-mobile-btn"
    >
      {isActive && <ActiveIndicator id="public-mobile-active" />}
      <Icon size={17} aria-hidden="true" />
      <span>{title}</span>
    </Link>
  );

  return (
    <>
      {/* Mobile-only compact top brand & account capsule */}
      <div className="sx-nav-mobile-top" data-nav-surface={topNavSurface}>
        <div className="sx-nav-mobile-top-inner">
          <Brand compact />
          <div className="sx-nav-mobile-top-actions">
            {!loggedIn && (
              <Link href="/login" className="sx-nav-signin">
                Sign in
              </Link>
            )}
            <Link href={accountHref} className="sx-nav-cta">
              <span>{loggedIn ? "Workspace" : "Start free trial"}</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="sx-nav-holder" ref={holder}>
        <DocumentCapture />
        <OpticalSurface
          as="nav"
          aria-label="Primary navigation"
          className="sx-nav-bar"
          optics={{
            material: navSurface === "light" ? lightSurfaceNavGlass : darkNavGlass,
            shape: "capsule",
            layer: 1,
            elevation: 32,
            clearCenter: true,
            ...(navMotion && { interactive: true, motion: navMotion }),
          }}
        >
          <div className="sx-nav-desktop">
            <Brand />
            <div className="sx-nav-links">
              {PRIMARY_DESTINATIONS.map((dest) => {
                const active = dest.matches(path);
                return (
                  <Link
                    key={dest.href}
                    href={dest.href}
                    className="sx-nav-item"
                    aria-current={active ? "page" : undefined}
                  >
                    {active && <ActiveIndicator id="public-desktop-active" />}
                    <span>{dest.label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="sx-nav-account">
              {!loggedIn && (
                <Link href="/login" className="sx-nav-signin">
                  Sign in
                </Link>
              )}
              <AccountAction href={accountHref} className="sx-nav-cta">
                <span>{loggedIn ? "Workspace" : "Start free trial"}</span>
              </AccountAction>
            </div>
          </div>

          <div className="sx-nav-mobile">
            {mobileLink("/", "Home", House, path === "/")}
            {mobileLink("/product", "Product", Compass, PRIMARY_DESTINATIONS[0].matches(path))}
            {mobileLink("/industries", "Solutions", Layers, PRIMARY_DESTINATIONS[1].matches(path))}
            {mobileLink("/pricing", "Pricing", Tags, PRIMARY_DESTINATIONS[3].matches(path))}
            <button
              ref={moreTrigger}
              type="button"
              className="sx-nav-mobile-btn"
              aria-expanded={mobileMoreOpen}
              aria-controls={mobileMoreOpen ? "site-mobile-links" : undefined}
              onClick={() => setMobileMoreOpen(!mobileMoreOpen)}
            >
              {mobileMoreOpen ? <X size={17} aria-hidden="true" /> : <Menu size={17} aria-hidden="true" />}
              <span>More</span>
            </button>
          </div>
        </OpticalSurface>

        <AnimatePresence>
          {mobileMoreOpen && (
            <motion.div
              id="site-mobile-links"
              role="dialog"
              aria-modal="true"
              aria-label="More navigation destinations"
              className="sx-nav-panel-wrap"
              initial={{ y: 10, opacity: 0.7 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 8, opacity: 0 }}
              transition={spatialMotion.panel}
              onUpdate={scene?.invalidate}
            >
              <OpticalSurface
                optics={{
                  material: mobileSheetGlass,
                  shape: "slab",
                  layer: 2,
                  elevation: 44,
                  radius: 22,
                }}
                className="sx-nav-panel-surface"
              >
                <div className="sx-nav-panel-inner">
                  <section className="sx-nav-panel-section">
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <h2 className="sx-nav-panel-heading !mb-0">Explore StarX Flow</h2>
                      <button
                        type="button"
                        onClick={() => {
                          closeMore();
                          moreTrigger.current?.focus();
                        }}
                        aria-label="Close navigation menu"
                        className="w-8 h-8 inline-flex items-center justify-center rounded-full border border-white/15 text-white/80 hover:text-white"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="sx-nav-panel-grid">
                      {MOBILE_MORE_LINKS.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={closeMore}
                          className="sx-nav-panel-link"
                        >
                          <div>
                            <strong>{item.label}</strong>
                            <small>{item.detail}</small>
                          </div>
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  </section>

                  <section className="sx-nav-panel-section">
                    <h2 className="sx-nav-panel-heading">Account</h2>
                    <div className="sx-nav-panel-grid">
                      {!loggedIn && (
                        <Link href="/login" onClick={closeMore} className="sx-nav-panel-link">
                          <div>
                            <strong>Sign in</strong>
                            <small>Access an existing StarX Flow workspace</small>
                          </div>
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      )}
                      <Link href={accountHref} onClick={closeMore} className="sx-nav-panel-link">
                        <div>
                          <strong>{loggedIn ? "Open workspace" : "Start free trial"}</strong>
                          <small>
                            {loggedIn ? "Return to your Business OS console" : "Start a 7-day free trial"}
                          </small>
                        </div>
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </section>
                </div>
              </OpticalSurface>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

export function Navbar({ enhanced = false }: { enhanced?: boolean }) {
  const path = usePathname() || "/";
  const routeDefaultSurface: "dark" | "light" = isLightRootRoute(path) ? "light" : "dark";
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [surfaceState, setSurfaceState] = useState<{
    path: string;
    top: "dark" | "light";
    bottom: "dark" | "light";
  }>({ path, top: routeDefaultSurface, bottom: routeDefaultSurface });
  const navSurface = surfaceState.path === path ? surfaceState.bottom : routeDefaultSurface;
  const topNavSurface = surfaceState.path === path ? surfaceState.top : routeDefaultSurface;
  const [isCompactScroll, setIsCompactScroll] = useState(false);
  const [isYielded, setIsYielded] = useState(false);
  const { scrollYProgress } = useScroll();
  const curvature = useTransform(scrollYProgress, [0, 0.25, 1], [0.16, 0.22, 0.18]);
  const thickness = useTransform(scrollYProgress, [0, 0.2, 1], [15, 19, 16]);
  const lightAzimuth = useTransform(scrollYProgress, [0, 1], [0, 0.85]);
  const reduced = usePublicReducedMotion();
  const spatial = enhanced && !reduced;

  useEffect(() => {
    const evaluateScroll = () => {
      const y = window.scrollY;
      setIsCompactScroll((prev) => (prev ? y > 32 : y > 68));
    };
    evaluateScroll();
    window.addEventListener("scroll", evaluateScroll, { passive: true });
    return () => window.removeEventListener("scroll", evaluateScroll);
  }, []);

  useEffect(() => {
    const evaluateOverlays = () => {
      const blocking = Boolean(
        document.querySelector('[role="dialog"][aria-modal="true"]:not(#site-mobile-links), .bp-detail-panel')
      );
      setIsYielded(blocking);
    };
    evaluateOverlays();
    const observer = new MutationObserver(evaluateOverlays);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isLightRootRoute(path)) {
      setSurfaceState({ path, top: "dark", bottom: "dark" });
      return;
    }

    const evaluateSurface = () => {
      const darkBands = document.querySelectorAll<HTMLElement>(
        '[data-surface="dark"], .bp-sec-drata, .bp-int-raycast, .bp-footer, .bp-lgc-section'
      );
      const isOverDark = (probeY: number) => {
        let overDark = false;
        darkBands.forEach((band) => {
          const rect = band.getBoundingClientRect();
          if (rect.top <= probeY && rect.bottom >= probeY) {
            overDark = true;
          }
        });
        return overDark;
      };
      const isMobile = window.innerWidth < 768;
      const top: "dark" | "light" = isOverDark(isMobile ? 34 : 42) ? "dark" : "light";
      const bottom: "dark" | "light" = isOverDark(isMobile ? window.innerHeight - 44 : 42) ? "dark" : "light";
      setSurfaceState((prev) =>
        prev.path === path && prev.top === top && prev.bottom === bottom
          ? prev
          : { path, top, bottom }
      );
    };

    evaluateSurface();
    window.addEventListener("scroll", evaluateSurface, { passive: true });
    window.addEventListener("resize", evaluateSurface, { passive: true });
    return () => {
      window.removeEventListener("scroll", evaluateSurface);
      window.removeEventListener("resize", evaluateSurface);
    };
  }, [path]);

  const navMotion = useMemo<OpticalMotionChannels>(
    () => ({
      curvature,
      thickness,
    }),
    [curvature, thickness]
  );

  const settings = useMemo(
    () => ({
      layerLimit: 4,
      lighting: navLighting,
      lightMotion: spatial ? lightAzimuth : undefined,
    }),
    [spatial, lightAzimuth]
  );

  return (
    <OpticalScene
      className="sx-nav-scene"
      data-expanded={mobileMoreOpen ? "true" : "false"}
      data-compact={isCompactScroll ? "true" : "false"}
      data-yielded={isYielded ? "true" : "false"}
      data-nav-surface={navSurface}
      settings={settings}
    >
      <SiteMenu
        mobileMoreOpen={mobileMoreOpen}
        setMobileMoreOpen={setMobileMoreOpen}
        navMotion={spatial ? navMotion : undefined}
        navSurface={navSurface}
        topNavSurface={topNavSurface}
      />
    </OpticalScene>
  );
}
