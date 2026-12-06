"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { OpticalScene } from "./optical/OpticalScene";
import { OpticalSurface } from "./optical/OpticalSurface";
import { usePublicReducedMotion } from "./PublicMotion";
import { ANDROID_RELEASE, type PublicAndroidReleaseManifest } from "@/lib/androidRelease";

export function MobileAppDiscovery({ automatic }: { automatic: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [liveManifest, setLiveManifest] = useState<PublicAndroidReleaseManifest | null>(null);
  const reduced = usePublicReducedMotion();
  useEffect(() => {
    const show = () => { setClosing(false); setOpen(true); };
    window.addEventListener("starx:mobile-app", show);
    return () => window.removeEventListener("starx:mobile-app", show);
  }, []);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/mobile/v1/releases/latest", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { release?: PublicAndroidReleaseManifest } | null) => {
        if (!cancelled && payload?.release) {
          setLiveManifest(payload.release);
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
    return () => { document.body.style.overflow = previous; if (element.open) element.close(); };
  }, [open]);
  useEffect(() => {
    if (!automatic) return;
    let timer = 0;
    let engaged = false;
    try { if (sessionStorage.getItem("starx-mobile-discovery") || localStorage.getItem("starx-mobile-dismissed")) return; } catch { return; }
    const onScroll = () => {
      if (window.scrollY < window.innerHeight || engaged) return;
      engaged = true;
      timer = window.setTimeout(() => {
        if (document.hidden || document.querySelector("dialog[open]")) return;
        try { sessionStorage.setItem("starx-mobile-discovery", "1"); } catch { return; }
        setOpen(true);
      }, 45000);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); window.clearTimeout(timer); };
  }, [automatic]);
  const close = () => {
    try { localStorage.setItem("starx-mobile-dismissed", "1"); } catch { /* Storage is optional. */ }
    if (reduced) { setOpen(false); return; }
    setClosing(true);
    window.setTimeout(() => { setOpen(false); setClosing(false); }, 200);
  };
  const displayVersion = liveManifest?.versionName ?? ANDROID_RELEASE.version;
  const displayBuild = liveManifest?.versionCode ?? ANDROID_RELEASE.versionCode;
  const displayBytes = liveManifest?.bytes ?? ANDROID_RELEASE.bytes;
  const displayMinAndroid = liveManifest?.minAndroid ?? ANDROID_RELEASE.minAndroid;
  const downloadReady = Boolean(liveManifest?.approved);

  return <dialog ref={dialog} aria-labelledby="mobile-discovery-title" onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }} className="m-auto w-[min(92vw,700px)] max-h-[90dvh] overflow-y-auto rounded-[28px] border border-[#4E9D77]/40 bg-[#010B06] p-0 text-[#FAFAFA] backdrop:bg-black/75">
    {open && <motion.div initial={reduced ? false : { opacity: 0, scale: 0.97, y: 12 }} animate={closing ? { opacity: 0, scale: 0.98, y: 8 } : { opacity: 1, scale: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.2 }}>
      <OpticalScene settings={{ layerLimit: 2 }} className="!bg-[#02110A]">
        <OpticalSurface optics={{ material: "Architectural Glass", layer: 1, elevation: 18, clearCenter: true }} className="relative grid gap-6 p-7 sm:grid-cols-[1fr_180px] sm:p-10">
          <button onClick={close} type="button" aria-label="Close mobile app discovery" className="absolute right-4 top-4 z-10 rounded-full p-2 text-[#D6F7E8] hover:bg-[#0D4729]"><X size={20} /></button>
          <div className="space-y-5 rounded-2xl bg-[#010B06]/95 p-5"><p className="text-xs uppercase tracking-[0.2em] text-[#34D399]">StarX Flow mobile · v{displayVersion} (build {displayBuild})</p><h2 id="mobile-discovery-title" className="text-3xl font-medium">Your workspace goes with you.</h2><p className="text-sm leading-6 text-[#A4C7B5]">Keep conversations, customers and appointments close on Android ({(displayBytes / 1_000_000).toFixed(2)} MB).</p><Link href="/app#download" onClick={close} className="inline-flex min-h-11 items-center rounded-full bg-[#D6F7E8] px-5 text-sm font-semibold text-[#010B06]">{downloadReady ? "Download Now" : "Download information"}</Link><p className="text-xs leading-6 text-[#A4C7B5]">Google Play · Coming soon<br />Apple App Store · Coming soon</p><Link href="/app" onClick={close} className="inline-block text-sm text-[#D6F7E8]">Explore mobile app →</Link></div>
          <div className="mx-auto w-28 space-y-3 sm:w-40">
            <img src="/android-sign-in.webp" width="320" height="711" alt="StarX Flow Android sign-in screen" className="rounded-2xl border border-[#1E623D]" />
            <div className="flex items-center gap-2 text-xs text-[#A4C7B5]">
              <img src={ANDROID_RELEASE.iconPath} width={28} height={28} alt="" className="rounded-lg" />
              Android {displayMinAndroid}+
            </div>
          </div>
        </OpticalSurface>
      </OpticalScene>
    </motion.div>}
  </dialog>;
}
export function MobileAppDiscoveryButton() {
  return <button type="button" className="hover:text-[#34D399] transition-colors" onClick={() => window.dispatchEvent(new Event("starx:mobile-app"))}>Discover the mobile app</button>;
}
