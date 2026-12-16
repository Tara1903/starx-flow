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
import { StarXBrandMark } from "./public/StarXBrandMark";
import { opticalMaterials, type OpticalMaterial } from "@/lib/optical/materials";
import { spatialMotion } from "@/lib/motion/SpatialChoreography";
import type { OpticalMotionChannels } from "@/lib/motion/spatial";
import { useAuthStore } from "@/store/authStore";

type NavEntry = readonly [label: string, href: string, detail: string];

interface ProductMegaItem {
  readonly label: string;
  readonly href: string;
  readonly detail: string;
  readonly previewTitle: string;
  readonly previewBadge: string;
  readonly previewNote: string;
  readonly previewImage: string;
}

const PRODUCT_MEGA_LEFT: readonly ProductMegaItem[] = [
  {
    label: "Product overview",
    href: "/product",
    detail: "Conversations, AI workforce & daily operations in one workspace",
    previewTitle: "Connected Business Operating System",
    previewBadge: "LIVE ARCHITECTURE",
    previewNote: "Unifies Web Chat, verified Email, calendar locking, CRM, and operator control.",
    previewImage: "/motion-v3/workforce.webp",
  },
  {
    label: "How it works",
    href: "/how-it-works",
    detail: "Follow a customer inquiry from first message to confirmed booking",
    previewTitle: "End-to-End Request Execution",
    previewBadge: "CONFLICT CHECKED",
    previewNote: "Policy retrieval, Google/Outlook free-busy checks, and database slot reservation.",
    previewImage: "/motion-v3/calendar.webp",
  },
  {
    label: "AI Workforce",
    href: "/ai-agents",
    detail: "Industry-grounded AI assistants with scoped tools and Playground tests",
    previewTitle: "Configurable AI Workers",
    previewBadge: "19 CATEGORIES · 153 TYPES",
    previewNote: "Seeded from industry rules with website extraction, gap alerts & safety guardrails.",
    previewImage: "/motion-v3/receptionist.webp",
  },
  {
    label: "Unified Inbox",
    href: "/ai-customer-support",
    detail: "Web Chat and verified Email threads with instant human takeover",
    previewTitle: "Real-Time Unified Queue",
    previewBadge: "1-CLICK AI PAUSE",
    previewNote: "Conversation summaries, smart drafts, and immediate manual operator control.",
    previewImage: "/prototype-v2/inbox-desktop.png",
  },
];

const PRODUCT_MEGA_MIDDLE: readonly ProductMegaItem[] = [
  {
    label: "CRM",
    href: "/features#customers",
    detail: "Deduplicated contact profiles, saved filters & stale lead alerts",
    previewTitle: "Customer Pipeline & Deduplication",
    previewBadge: "CRM RECORDS",
    previewNote: "Merges duplicate contacts automatically and links every thread to lead status.",
    previewImage: "/motion-v3/crm.webp",
  },
  {
    label: "Calendar and bookings",
    href: "/how-it-works#schedule",
    detail: "Two-way Google Calendar & configurable Outlook slot sync",
    previewTitle: "Conflict-Protected Scheduling",
    previewBadge: "GOOGLE + OUTLOOK",
    previewNote: "Checks live availability before offering or confirming time windows.",
    previewImage: "/motion-v3/appointments.webp",
  },
  {
    label: "Workflow Automation",
    href: "/business-workflow-automation",
    detail: "Industry templates, trigger conditions & failure recovery",
    previewTitle: "No-Code Automation Rules",
    previewBadge: "TEMPLATE LIBRARY",
    previewNote: "Automates confirmations, reminders, tasks, and follow-up queues within quota.",
    previewImage: "/motion-v3/automation.webp",
  },
  {
    label: "Orders and tasks",
    href: "/features",
    detail: "Track service orders, intake checklists & team task ownership",
    previewTitle: "Orders, Intake & Team Tasks",
    previewBadge: "OPERATIONAL BOARD",
    previewNote: "Keeps commitments moving right alongside active customer conversations.",
    previewImage: "/motion-v3/orders.webp",
  },
  {
    label: "Analytics",
    href: "/features#customers",
    detail: "Workspace conversion funnels, thread metrics & AI activity logs",
    previewTitle: "Operational Visibility & Telemetry",
    previewBadge: "WORKSPACE ANALYTICS",
    previewNote: "Inspect conversation volume, AI resolution logs, and pipeline activity.",
    previewImage: "/motion-v3/analytics.webp",
  },
];

interface SolutionObjective {
  readonly label: string;
  readonly industryLabel: string;
  readonly href: string;
  readonly note: string;
  readonly accent: string;
}

const SOLUTIONS_OBJECTIVES: readonly SolutionObjective[] = [
  {
    label: "Handle customer inquiries accurately",
    industryLabel: "Beauty salons & studios",
    href: "/industries/beauty-salons",
    note: "Answers service duration, cancellation policies, and stylist availability from verified docs.",
    accent: "#F472B6",
  },
  {
    label: "Prevent scheduling conflicts",
    industryLabel: "Dental & wellness clinics",
    href: "/industries/dental-clinics",
    note: "Non-clinical administrative scheduling with conflict checks and immediate staff escalation.",
    accent: "#67E8F9",
  },
  {
    label: "Convert trials and inquiries",
    industryLabel: "Gyms & fitness studios",
    href: "/industries/gyms-fitness",
    note: "Coordinates trial classes, shares digital intake waivers, and queues coach follow-ups.",
    accent: "#34D399",
  },
  {
    label: "Organize buyer leads & viewings",
    industryLabel: "Real estate & property",
    href: "/industries/real-estate",
    note: "Links property facts, advisor calendars, and deduplicated CRM lead stages.",
    accent: "#FBBF24",
  },
];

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
    ["Contact", "/contact", "Sales enquiries and platform assistance"],
    ["Security & privacy", "/security", "Workspace isolation, encryption, and GDPR controls"],
    ["Compare platforms", "/compare/starx-flow-vs-manychat", "How StarX Flow compares to point-solution tools"],
    ["About StarX Flow", "/about", "Product mission and global service-business focus"],
  ] as readonly NavEntry[],
} as const;

type Group = keyof typeof siteGroups;
const groupKeys = Object.keys(siteGroups) as Group[];

const darkNavGlass: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"],
  absorption: "polar-white",
  ior: 1.50,
  thickness: 15,
  density: 0.12,
  roughness: 0.12,
  transmission: 0.86,
  reflection: 0.46,
  curvature: 0.18,
  lighting: 0.52,
  environment: 0.42,
  dispersion: 0.008,
  refraction: 1.50,
};

const lightSurfaceNavGlass: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"],
  absorption: "polar-white",
  ior: 1.49,
  thickness: 14,
  density: 0.10,
  roughness: 0.14,
  transmission: 0.88,
  reflection: 0.44,
  curvature: 0.16,
  lighting: 0.50,
  environment: 0.38,
  dispersion: 0.007,
  refraction: 1.48,
};

const dropdownGlass: OpticalMaterial = {
  ...opticalMaterials["Frosted Liquid"],
  absorption: "polar-white",
  ior: 1.46,
  thickness: 20,
  density: 0.16,
  roughness: 0.24,
  transmission: 0.78,
  reflection: 0.40,
  curvature: 0.16,
  lighting: 0.48,
  environment: 0.34,
  dispersion: 0.005,
  refraction: 1.44,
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
      <StarXBrandMark size={26} />
      <span>StarX Flow</span>
    </Link>
  );
}

function SiteMenu({
  open,
  setOpen,
  navMotion,
  navSurface,
}: {
  open: Group | "Menu" | null;
  setOpen: (next: Group | "Menu" | null) => void;
  navMotion?: OpticalMotionChannels;
  navSurface: "dark" | "light";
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
  const [hoveredProduct, setHoveredProduct] = useState<ProductMegaItem>(PRODUCT_MEGA_LEFT[0]);
  const [hoveredObjective, setHoveredObjective] = useState<SolutionObjective>(SOLUTIONS_OBJECTIVES[0]);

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
          material: navSurface === "light" ? lightSurfaceNavGlass : darkNavGlass,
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
              <span>{loggedIn ? "Workspace" : "Start free trial"}</span>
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
            data-mega={open === "Product" ? "product" : open === "Solutions" ? "solutions" : "default"}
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
                {open === "Product" ? (
                  <div className="sx-nav-mega-3col">
                    <section className="sx-nav-panel-section">
                      <h2 className="sx-nav-panel-heading">Core Experience</h2>
                      <div className="sx-nav-mega-list">
                        {PRODUCT_MEGA_LEFT.map((item) => (
                          <Link
                            key={item.href + item.label}
                            href={item.href}
                            onClick={close}
                            onMouseEnter={() => setHoveredProduct(item)}
                            onFocus={() => setHoveredProduct(item)}
                            className="sx-nav-panel-link"
                          >
                            <div>
                              <strong>{item.label}</strong>
                              <small>{item.detail}</small>
                            </div>
                            <ArrowUpRight size={14} />
                          </Link>
                        ))}
                      </div>
                    </section>

                    <section className="sx-nav-panel-section">
                      <h2 className="sx-nav-panel-heading">Daily Operations</h2>
                      <div className="sx-nav-mega-list">
                        {PRODUCT_MEGA_MIDDLE.map((item) => (
                          <Link
                            key={item.href + item.label}
                            href={item.href}
                            onClick={close}
                            onMouseEnter={() => setHoveredProduct(item)}
                            onFocus={() => setHoveredProduct(item)}
                            className="sx-nav-panel-link"
                          >
                            <div>
                              <strong>{item.label}</strong>
                              <small>{item.detail}</small>
                            </div>
                            <ArrowUpRight size={14} />
                          </Link>
                        ))}
                      </div>
                    </section>

                    <aside className="sx-nav-mega-preview" aria-live="polite">
                      <div>
                        <span
                          style={{
                            display: "inline-block",
                            fontSize: "10px",
                            fontFamily: "var(--font-sx-mono), monospace",
                            letterSpacing: "0.1em",
                            textTransform: "uppercase",
                            color: "#34D399",
                            marginBottom: "6px",
                          }}
                        >
                          {hoveredProduct.previewBadge} · Sample preview
                        </span>
                        <div style={{ fontSize: "14px", fontWeight: 600, color: "#F8FAFC", lineHeight: 1.25 }}>
                          {hoveredProduct.previewTitle}
                        </div>
                      </div>
                      <img
                        src={hoveredProduct.previewImage}
                        alt={hoveredProduct.previewTitle}
                        className="sx-nav-mega-preview-img"
                      />
                      <p style={{ margin: 0, fontSize: "12px", lineHeight: 1.45, color: "#CBD5E1" }}>
                        {hoveredProduct.previewNote}
                      </p>
                      <Link href="/app" onClick={close} style={{ fontSize: "12px", color: "#A5E8CF", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        <span>Android companion app</span>
                        <ArrowUpRight size={13} />
                      </Link>
                    </aside>
                  </div>
                ) : open === "Solutions" ? (
                  <div className="sx-nav-mega-2col">
                    <div className="space-y-4">
                      <section className="sx-nav-panel-section">
                        <h2 className="sx-nav-panel-heading">Featured Industries</h2>
                        <div className="sx-nav-panel-grid">
                          {siteGroups.Solutions.map(([label, href, detail]) => (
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

                      <section className="sx-nav-panel-section">
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", paddingTop: "6px", borderTop: "1px solid rgba(164, 199, 181, 0.14)" }}>
                          <span style={{ fontSize: "12px", color: "#CBD5E1" }}>
                            Configured for 19 categories &amp; 153 business types
                          </span>
                          <Link
                            href="/industries"
                            onClick={close}
                            style={{ fontSize: "12px", fontWeight: 600, color: "#34D399", display: "inline-flex", alignItems: "center", gap: "4px", textDecoration: "none" }}
                          >
                            <span>View all industries</span>
                            <ArrowUpRight size={13} />
                          </Link>
                        </div>
                      </section>
                    </div>

                    <aside className="sx-nav-mega-preview" aria-live="polite">
                      <div>
                        <span
                          style={{
                            display: "inline-block",
                            fontSize: "10px",
                            fontFamily: "var(--font-sx-mono), monospace",
                            letterSpacing: "0.1em",
                            textTransform: "uppercase",
                            color: hoveredObjective.accent,
                            marginBottom: "6px",
                          }}
                        >
                          Business Objectives
                        </span>
                        <div className="grid gap-1.5 mt-1">
                          {SOLUTIONS_OBJECTIVES.map((obj) => {
                            const selected = hoveredObjective.label === obj.label;
                            return (
                              <Link
                                key={obj.label}
                                href={obj.href}
                                onClick={close}
                                onMouseEnter={() => setHoveredObjective(obj)}
                                onFocus={() => setHoveredObjective(obj)}
                                style={{
                                  padding: "7px 10px",
                                  borderRadius: "8px",
                                  fontSize: "12px",
                                  fontWeight: selected ? 600 : 400,
                                  color: selected ? "#F8FAFC" : "#CBD5E1",
                                  background: selected ? "rgba(52, 211, 153, 0.12)" : "rgba(255, 255, 255, 0.03)",
                                  border: selected ? "1px solid rgba(52, 211, 153, 0.34)" : "1px solid rgba(255, 255, 255, 0.08)",
                                  textDecoration: "none",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                }}
                              >
                                <span>{obj.label}</span>
                                <ArrowUpRight size={12} />
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                      <div style={{ paddingTop: "8px", borderTop: "1px solid rgba(255, 255, 255, 0.1)" }}>
                        <div style={{ fontSize: "11px", fontWeight: 600, color: hoveredObjective.accent, marginBottom: "3px" }}>
                          {hoveredObjective.industryLabel}
                        </div>
                        <p style={{ margin: 0, fontSize: "12px", lineHeight: 1.45, color: "#CBD5E1" }}>
                          {hoveredObjective.note}
                        </p>
                      </div>
                    </aside>
                  </div>
                ) : (
                  <>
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
                              <strong>{loggedIn ? "Open workspace" : "Start free trial"}</strong>
                              <small>
                                {loggedIn ? "Return to your Business OS console" : "Start a 7-day free trial"}
                              </small>
                            </div>
                            <ArrowUpRight size={14} />
                          </Link>
                        </div>
                      </section>
                    )}
                  </>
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
  const path = usePathname() || "/";
  const [open, setOpen] = useState<Group | "Menu" | null>(null);
  const [navSurface, setNavSurface] = useState<"dark" | "light">("dark");
  const { scrollYProgress } = useScroll();
  const curvature = useTransform(scrollYProgress, [0, 0.25, 1], [0.15, 0.21, 0.17]);
  const thickness = useTransform(scrollYProgress, [0, 0.2, 1], [16, 20, 17]);
  const lightAzimuth = useTransform(scrollYProgress, [0, 1], [0, 0.85]);
  const reduced = usePublicReducedMotion();
  const spatial = enhanced && !reduced;

  useEffect(() => {
    const hasLightCanvas =
      path === "/about" ||
      path === "/industries" ||
      path.startsWith("/industries/") ||
      path === "/integrations" ||
      path === "/security";

    if (!hasLightCanvas) {
      setNavSurface("dark");
      return;
    }

    const evaluateSurface = () => {
      const probeY = window.innerWidth < 768 ? window.innerHeight - 44 : 42;
      const darkBands = document.querySelectorAll<HTMLElement>(
        '[data-surface="dark"], .bp-sec-drata, .bp-int-raycast, .bp-footer, .bp-lgc-section',
      );
      let overDark = false;
      darkBands.forEach((band) => {
        const rect = band.getBoundingClientRect();
        if (rect.top <= probeY && rect.bottom >= probeY) {
          overDark = true;
        }
      });
      setNavSurface(overDark ? "dark" : "light");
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
      data-expanded={open ? "true" : "false"}
      data-nav-surface={navSurface}
      settings={settings}
    >
      <SiteMenu open={open} setOpen={setOpen} navMotion={spatial ? navMotion : undefined} navSurface={navSurface} />
    </OpticalScene>
  );
}
