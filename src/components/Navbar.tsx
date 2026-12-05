"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Compass,
  House,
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
import { opticalMaterials, type OpticalMaterial } from "@/lib/optical/materials";
import { spatialMotion } from "@/lib/motion/SpatialChoreography";
import type { OpticalMotionChannels } from "@/lib/motion/spatial";
import { useAuthStore } from "@/store/authStore";

type NavEntry = readonly [label: string, href: string, detail: string];

export const siteGroups = {
  Product: [
    ["Mobile app", "/app", "Explore StarX Flow on Android"],
    ["Platform overview", "/product", "Conversations, AI workers, and operations in one system"],
    ["Capabilities", "/features", "Unified inbox, scheduling, CRM, orders, and tasks"],
    ["AI workforce", "/ai-agents", "Configurable AI workers with scoped tools and oversight"],
    ["Unified inbox", "/ai-customer-support", "Web chat, email, and social threads with human takeover"],
    ["Workflow automation", "/business-workflow-automation", "Automated follow-ups, team tasks, and execution history"],
    ["How it works", "/how-it-works", "Follow a customer request from enquiry to confirmed booking"],
  ] as readonly NavEntry[],
  Solutions: [
    ["Beauty & salons", "/industries/beauty-salons", "Consultation triage, stylists, and slot confirmations"],
    ["Dental & medical clinics", "/industries/dental-clinics", "Patient enquiries, intake forms, and calendar sync"],
    ["Gyms & fitness studios", "/industries/gyms-fitness", "Trial enquiries, onboarding sequences, and bookings"],
    ["Wellness & spas", "/industries/wellness-therapy", "Treatment scheduling and reminder workflows"],
    ["Real estate", "/industries/real-estate", "Lead qualification, viewing slots, and CRM follow-ups"],
    ["Education", "/industries/education", "Course enquiries and advisor appointment booking"],
  ] as readonly NavEntry[],
  Resources: [
    ["Resource library", "/resources", "Playbooks, implementation guides, and research articles"],
    ["Interactive demo", "/demo", "Book a tailored product walkthrough for your team"],
    ["Security & privacy", "/security", "Workspace isolation, encryption, and GDPR controls"],
    ["Compare platforms", "/compare/starx-flow-vs-manychat", "How StarX Flow compares to point-solution tools"],
    ["About StarX Flow", "/about", "Product mission and global service-business focus"],
  ] as readonly NavEntry[],
} as const;

type Group = keyof typeof siteGroups;
const groupKeys = Object.keys(siteGroups) as Group[];

const obsidianNavGlass: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"],
  absorption: "obsidian-black",
  ior: 1.45,
  thickness: 16,
  density: 0.34,
  roughness: 0.21,
  transmission: 0.68,
  reflection: 0.32,
  curvature: 0.15,
  lighting: 0.46,
  environment: 0.34,
  dispersion: 0.004,
  refraction: 1.44,
};

const dropdownGlass: OpticalMaterial = {
  ...opticalMaterials["Frosted Liquid"],
  absorption: "obsidian-black",
  ior: 1.45,
  thickness: 24,
  density: 0.38,
  roughness: 0.3,
  transmission: 0.62,
  reflection: 0.38,
  curvature: 0.16,
  lighting: 0.46,
  environment: 0.3,
  dispersion: 0.003,
  refraction: 1.38,
};

const navLighting = {
  key: 0.42,
  rim: 0.48,
  bounce: 0.14,
  ambient: 0.36,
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

export function Brand() {
  return (
    <Link href="/" aria-label="StarX Flow home" className="sx-nav-brand">
      <img src="/logo.svg" width="26" height="26" alt="" />
      <span>StarX Flow</span>
    </Link>
  );
}

function SiteMenu({
  open,
  setOpen,
  navMotion,
}: {
  open: Group | "Menu" | null;
  setOpen: (next: Group | "Menu" | null) => void;
  navMotion?: OpticalMotionChannels;
}) {
  const AccountAction = navMotion ? MagneticAction : Link;
  const path = usePathname();
  const holder = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const loggedIn = useAuthStore((s) => s.isLoggedIn);
  const scene = useOpticalScene();

  useEffect(() => {
    setOpen(null);
  }, [path, setOpen]);

  useEffect(() => {
    const closeOutside = (e: PointerEvent) => {
      if (!holder.current?.contains(e.target as Node)) setOpen(null);
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        setOpen(null);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, setOpen]);

  useEffect(() => {
    if (open) {
      holder.current
        ?.querySelector<HTMLAnchorElement>("#site-links a")
        ?.focus({ preventScroll: true });
    }
  }, [open]);

  const toggle = (name: Group | "Menu", el: HTMLButtonElement) => {
    trigger.current = el;
    setOpen(open === name ? null : name);
  };

  const close = () => setOpen(null);
  const accountHref = loggedIn ? "/dashboard" : "/signup";
  const activeAttr = (href: string) => (path === href ? "page" : undefined);

  const mobileLink = (href: string, title: string, Icon: typeof House) => (
    <Link
      href={href}
      onClick={close}
      aria-current={activeAttr(href)}
      className="sx-nav-mobile-btn"
    >
      {path === href && <ActiveIndicator id="public-mobile-active" />}
      <Icon size={17} />
      <span>{title}</span>
    </Link>
  );

  return (
    <div
      className="sx-nav-holder"
      ref={holder}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
          close();
        }
      }}
    >
      <DocumentCapture />
      <OpticalSurface
        as="nav"
        aria-label="Primary navigation"
        className="sx-nav-bar"
        optics={{
          material: obsidianNavGlass,
          shape: "capsule",
          layer: 1,
          elevation: 34,
          clearCenter: true,
          ...(navMotion && { interactive: true, motion: navMotion }),
        }}
      >
        <div className="sx-nav-desktop">
          <Brand />
          <div className="sx-nav-links">
            {(["Product", "Solutions"] as const).map((group) => {
              const isGroupActive =
                open === group ||
                (!open &&
                  siteGroups[group].some(([, href]) => path === href));
              return (
                <button
                  key={group}
                  type="button"
                  className="sx-nav-item"
                  aria-expanded={open === group}
                  aria-controls={open === group ? "site-links" : undefined}
                  onClick={(e) => toggle(group, e.currentTarget)}
                >
                  {navMotion && isGroupActive && <ActiveIndicator id="public-desktop-active" />}
                  <span>{group}</span>
                  <ChevronDown
                    size={13}
                    style={{
                      transform: open === group ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 180ms ease",
                    }}
                  />
                </button>
              );
            })}
            <Link
              href="/integrations"
              className="sx-nav-item"
              aria-current={activeAttr("/integrations")}
            >
              {!open && path === "/integrations" && (
                <ActiveIndicator id="public-desktop-active" />
              )}
              <span>Integrations</span>
            </Link>
            <button
              type="button"
              className="sx-nav-item"
              aria-expanded={open === "Resources"}
              aria-controls={open === "Resources" ? "site-links" : undefined}
              onClick={(e) => toggle("Resources", e.currentTarget)}
            >
              {navMotion && (open === "Resources" ||
                (!open &&
                  siteGroups.Resources.some(([, href]) => path === href))) && (
                <ActiveIndicator id="public-desktop-active" />
              )}
              <span>Resources</span>
              <ChevronDown
                size={13}
                style={{
                  transform:
                    open === "Resources" ? "rotate(180deg)" : "rotate(0deg)",
                  transition: "transform 180ms ease",
                }}
              />
            </button>
            <Link
              href="/pricing"
              className="sx-nav-item"
              aria-current={activeAttr("/pricing")}
            >
              {!open && path === "/pricing" && (
                <ActiveIndicator id="public-desktop-active" />
              )}
              <span>Pricing</span>
            </Link>
          </div>
          <div className="sx-nav-account">
            {!loggedIn && (
              <Link href="/login" className="sx-nav-signin">
                Sign in
              </Link>
            )}
            <AccountAction href={accountHref} className="sx-nav-cta">
              <span>{loggedIn ? "Workspace" : "Get started"}</span>
              <ArrowUpRight size={14} />
            </AccountAction>
          </div>
        </div>

        <div className="sx-nav-mobile">
          {mobileLink("/", "Home", House)}
          {mobileLink("/product", "Product", Compass)}
          {mobileLink("/pricing", "Pricing", Tags)}
          <button
            type="button"
            className="sx-nav-mobile-btn"
            aria-expanded={open === "Menu"}
            aria-controls={open === "Menu" ? "site-links" : undefined}
            onClick={(e) => toggle("Menu", e.currentTarget)}
          >
            {open === "Menu" ? <X size={17} /> : <Menu size={17} />}
            <span>Menu</span>
          </button>
        </div>
      </OpticalSurface>

      <AnimatePresence>
        {open && (
          <motion.div
            id="site-links"
            className="sx-nav-panel-wrap"
            initial={{ y: 8, opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 6, opacity: 0 }}
            transition={spatialMotion.panel}
            onUpdate={scene?.invalidate}
          >
            <OpticalSurface
              optics={{
                material: dropdownGlass,
                shape: "slab",
                layer: 2,
                elevation: 45,
                radius: 22,
              }}
              className="sx-nav-panel-surface"
            >
              <div className="sx-nav-panel-inner">
                {(open === "Menu" ? groupKeys : [open]).map((group) => (
                  <section key={group} className="sx-nav-panel-section">
                    <h2 className="sx-nav-panel-heading">{group}</h2>
                    <div className="sx-nav-panel-grid">
                      {siteGroups[group].filter(([, href]) => href !== "/app" || (path !== "/login" && path !== "/signup")).map(([label, href, detail]) => (
                        <Link
                          key={href + label}
                          href={href}
                          onClick={close}
                          className="sx-nav-panel-link"
                        >
                          <div>
                            <strong>{label}</strong>
                            <small>{detail}</small>
                          </div>
                          <ArrowUpRight size={14} />
                        </Link>
                      ))}
                    </div>
                  </section>
                ))}
                {open === "Menu" && (
                  <section className="sx-nav-panel-section">
                    <h2 className="sx-nav-panel-heading">Workspace</h2>
                    <div className="sx-nav-panel-grid">
                      <Link href="/integrations" onClick={close} className="sx-nav-panel-link">
                        <div>
                          <strong>Integrations</strong>
                          <small>Channels, calendars, and Creem billing</small>
                        </div>
                        <ArrowUpRight size={14} />
                      </Link>
                      {!loggedIn && (
                        <Link href="/login" onClick={close} className="sx-nav-panel-link">
                          <div>
                            <strong>Sign in</strong>
                            <small>Access an existing StarX Flow workspace</small>
                          </div>
                          <ArrowUpRight size={14} />
                        </Link>
                      )}
                      <Link href={accountHref} onClick={close} className="sx-nav-panel-link">
                        <div>
                          <strong>{loggedIn ? "Open workspace" : "Create workspace"}</strong>
                          <small>
                            {loggedIn ? "Return to your Business OS console" : "Start a 14-day free trial"}
                          </small>
                        </div>
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                  </section>
                )}
              </div>
            </OpticalSurface>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Navbar({ enhanced = false }: { enhanced?: boolean }) {
  const [open, setOpen] = useState<Group | "Menu" | null>(null);
  const { scrollYProgress } = useScroll();
  const curvature = useTransform(scrollYProgress, [0, 0.25, 1], [0.15, 0.21, 0.17]);
  const thickness = useTransform(scrollYProgress, [0, 0.2, 1], [16, 20, 17]);
  const lightAzimuth = useTransform(scrollYProgress, [0, 1], [0, 0.85]);
  const reduced = usePublicReducedMotion();
  const spatial = enhanced && !reduced;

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
      data-expanded={open ? "true" : "false"}
      settings={settings}
    >
      <SiteMenu open={open} setOpen={setOpen} navMotion={spatial ? navMotion : undefined} />
    </OpticalScene>
  );
}
