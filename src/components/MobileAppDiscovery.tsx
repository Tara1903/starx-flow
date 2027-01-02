"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Download, Globe, Monitor, Smartphone, X } from "lucide-react";
import { OpticalScene } from "./optical/OpticalScene";
import { OpticalSurface } from "./optical/OpticalSurface";
import { usePublicReducedMotion } from "./PublicMotion";
import { ANDROID_RELEASE } from "@/lib/androidRelease";
import {
  PLATFORM_RELEASES,
  detectClientPlatform,
  formatBytes,
  getPrimaryDownloadArtifact,
  type DetectedClientInfo,
  type PlatformReleaseEntry,
} from "@/lib/releases/platformCatalog";

const SESSION_KEY = "starx-install-discovery-shown";
const DISMISS_UNTIL_KEY = "starx-install-discovery-dismiss-until";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const SUPPRESSED_PREFIXES = [
  "/download",
  "/app",
  "/dashboard",
  "/admin",
  "/command",
  "/setup",
  "/auth",
  "/login",
  "/signup",
  "/book/",
  "/intake/",
  "/pay/",
  "/chat",
];

const TRUSTED_DOWNLOAD_PREFIX = "https://github.com/Tara1903/starx-flow-releases/releases/download/";

function sanitizeCatalogPlatforms(items: PlatformReleaseEntry[]): PlatformReleaseEntry[] {
  return items.map((entry) => ({
    ...entry,
    webLaunchUrl:
      typeof entry.webLaunchUrl === "string" && /^\/(?!\/)/.test(entry.webLaunchUrl)
        ? entry.webLaunchUrl
        : undefined,
    artifacts: Array.isArray(entry.artifacts)
      ? entry.artifacts.filter((art) => {
          if (!art || typeof art.downloadUrl !== "string") return false;
          try {
            const parsed = new URL(art.downloadUrl);
            return (
              parsed.protocol === "https:" &&
              parsed.hostname === "github.com" &&
              parsed.href.startsWith(TRUSTED_DOWNLOAD_PREFIX)
            );
          } catch {
            return false;
          }
        })
      : [],
  }));
}

function isSuppressedPath(pathname: string): boolean {
  return SUPPRESSED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Intelligent platform-aware app discovery & download popup.
 * Completely separate from the native Android in-app update system.
 */
export function MobileAppDiscovery({
  automatic,
  delayMs = 22_000,
}: {
  automatic: boolean;
  delayMs?: number;
}) {
  const pathname = usePathname() || "/";
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [catalog, setCatalog] = useState<readonly PlatformReleaseEntry[]>(PLATFORM_RELEASES);
  const [detected, setDetected] = useState<DetectedClientInfo>({
    platform: "unknown",
    label: "Web",
    recommendedEntryId: "web-pwa",
  });
  const reduced = usePublicReducedMotion();

  useEffect(() => {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    setDetected(
      detectClientPlatform(
        nav.userAgent || "",
        nav.userAgentData?.platform || nav.platform || "",
        nav.maxTouchPoints || 0,
      ),
    );
  }, []);

  useEffect(() => {
    const show = () => {
      setClosing(false);
      setOpen(true);
    };
    window.addEventListener("starx:mobile-app", show);
    window.addEventListener("starx:download-app", show);
    return () => {
      window.removeEventListener("starx:mobile-app", show);
      window.removeEventListener("starx:download-app", show);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/releases/catalog", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { platforms?: PlatformReleaseEntry[] } | null) => {
        if (!cancelled && Array.isArray(payload?.platforms) && payload.platforms.length > 0) {
          setCatalog(sanitizeCatalogPlatforms(payload.platforms));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    const element = dialog.current;
    if (!element || !open) return;
    element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      if (element.open) element.close();
    };
  }, [open]);

  useEffect(() => {
    if (!automatic || isSuppressedPath(pathname) || isStandalonePwa()) return;
    let timer = 0;
    let engaged = false;
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return;
      const snoozeUntil = Number(localStorage.getItem(DISMISS_UNTIL_KEY) || "0");
      if (Number.isFinite(snoozeUntil) && snoozeUntil > Date.now()) return;
    } catch {
      return;
    }

    const onScroll = () => {
      if (engaged || window.scrollY < window.innerHeight * 0.45) return;
      engaged = true;
      timer = window.setTimeout(() => {
        if (document.hidden || document.querySelector("dialog[open]") || isSuppressedPath(window.location.pathname)) {
          return;
        }
        try {
          sessionStorage.setItem(SESSION_KEY, "1");
        } catch {
          return;
        }
        setOpen(true);
      }, delayMs);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, [automatic, delayMs, pathname]);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_UNTIL_KEY, String(Date.now() + SEVEN_DAYS_MS));
    } catch {
      // Storage is optional.
    }
    if (reduced) {
      setOpen(false);
      return;
    }
    setClosing(true);
    window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 180);
  };

  const entry = useMemo(
    () => catalog.find((p) => p.id === detected.recommendedEntryId) ?? catalog.find((p) => p.id === "web-pwa") ?? PLATFORM_RELEASES[2],
    [catalog, detected.recommendedEntryId],
  );
  const artifact = useMemo(() => getPrimaryDownloadArtifact(entry), [entry]);
  const DeviceIcon =
    entry.family === "desktop" ? Monitor : entry.family === "mobile" ? Smartphone : Globe;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="install-discovery-title"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
      className="m-auto w-[min(92vw,680px)] max-h-[90dvh] overflow-y-auto rounded-[28px] border border-[#4E9D77]/40 bg-[#050908] p-0 text-[#EFF8F3] backdrop:bg-black/75"
    >
      {open && (
        <motion.div
          initial={reduced ? false : { opacity: 0, scale: 0.97, y: 12 }}
          animate={closing ? { opacity: 0, scale: 0.98, y: 8 } : { opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.2 }}
        >
          <OpticalScene settings={{ layerLimit: 2 }} className="!bg-[#050908]">
            <OpticalSurface
              optics={{ material: "Architectural Glass", layer: 1, elevation: 18, clearCenter: true }}
              className="relative grid gap-6 p-6 sm:grid-cols-[1fr_176px] sm:p-9"
            >
              <button
                onClick={dismiss}
                type="button"
                aria-label="Dismiss app installation prompt"
                className="absolute right-4 top-4 z-10 rounded-full p-2 text-[#D6F7E8] hover:bg-[#0D4729] cursor-pointer"
              >
                <X size={20} />
              </button>

              <div className="space-y-4 rounded-2xl bg-[#050908]/95 p-5">
                <p className="sx-mono flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-[#34D399]">
                  <DeviceIcon size={14} />
                  <span>
                    StarX Flow for {entry.shortName} · v{entry.version}
                  </span>
                </p>
                <h2 id="install-discovery-title" className="text-2xl sm:text-3xl font-medium tracking-tight">
                  {artifact ? `Get StarX Flow on ${entry.shortName}.` : "Run StarX Flow anywhere."}
                </h2>
                <p className="text-sm leading-6 text-[#9CB3A8]">
                  {artifact
                    ? `${entry.summary} Verified direct download (${formatBytes(artifact.bytes)} · SHA-256 checked).`
                    : `${entry.summary}`}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {artifact ? (
                    <a
                      href={artifact.downloadUrl}
                      onClick={dismiss}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#19B583] px-5 text-sm font-semibold text-[#050908] hover:bg-[#34D399]"
                    >
                      <Download size={15} />
                      <span>{entry.family === "desktop" ? "Install (Direct)" : "Install (Sideload)"}</span>
                    </a>
                  ) : entry.webLaunchUrl ? (
                    <Link
                      href={entry.webLaunchUrl}
                      onClick={dismiss}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#19B583] px-5 text-sm font-semibold text-[#050908] hover:bg-[#34D399]"
                    >
                      <Globe size={15} />
                      <span>Open Web App</span>
                    </Link>
                  ) : null}

                  <Link
                    href="/download"
                    onClick={dismiss}
                    className="inline-flex min-h-11 items-center rounded-full border border-[rgba(165,232,207,0.24)] px-4 text-sm text-[#EFF8F3] hover:border-[#34D399]"
                  >
                    Learn more
                  </Link>
                </div>

                <div className="flex items-center justify-between pt-2 text-xs text-[#9CB3A8]">
                  <span>{artifact ? `${formatBytes(artifact.bytes)} · SHA-256 verified · no store required` : entry.storeStatus}</span>
                  <button
                    type="button"
                    onClick={dismiss}
                    className="underline underline-offset-4 hover:text-[#EFF8F3] cursor-pointer"
                  >
                    Not now
                  </button>
                </div>
              </div>

              <div className="mx-auto flex w-28 flex-col items-center justify-center gap-3 sm:w-40">
                {entry.family === "mobile" ? (
                  <img
                    src="/android-sign-in.webp"
                    width="320"
                    height="711"
                    alt="StarX Flow mobile app sign-in screen"
                    className="rounded-2xl border border-[#1E623D]"
                  />
                ) : (
                  <div className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-[#1E623D]/70 bg-[#0B1511] p-4 text-center">
                    <DeviceIcon size={34} className="text-[#34D399]" />
                    <span className="sx-mono text-[10px] uppercase tracking-wider text-[#A5E8CF]">
                      {entry.statusLabel}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-xs text-[#9CB3A8]">
                  <img src={ANDROID_RELEASE.iconPath} width={24} height={24} alt="" className="rounded-md" />
                  <span>{entry.minOs.split("(")[0].trim()}</span>
                </div>
              </div>
            </OpticalSurface>
          </OpticalScene>
        </motion.div>
      )}
    </dialog>
  );
}

export function MobileAppDiscoveryButton() {
  return (
    <button
      type="button"
      className="hover:text-[#34D399] transition-colors cursor-pointer"
      onClick={() => window.dispatchEvent(new Event("starx:download-app"))}
    >
      Get the StarX Flow app
    </button>
  );
}
