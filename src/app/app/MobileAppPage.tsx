"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowDown, ArrowUpRight, Bell, CalendarDays, CloudOff, Inbox, Users } from "lucide-react";
import { EditorialReveal, usePublicReducedMotion } from "@/components/PublicMotion";
import { ANDROID_RELEASE, type AndroidReleaseManifestEntry } from "@/lib/androidRelease";
import { findReleaseEntry, formatBytes, getPrimaryDownloadArtifact } from "@/lib/releases/platformCatalog";

const features = [
  { icon: Inbox, title: "Conversations in reach", text: "Review shared inbox threads and take over a conversation when your team needs you." },
  { icon: Users, title: "Customer context", text: "Work with customer and lead records in your selected workspace." },
  { icon: Bell, title: "AI Workforce", text: "Review your agent fleet and preview a receptionist reply in AI Playground before working in the inbox." },
  { icon: CalendarDays, title: "Appointments and operations", text: "Inspect appointments and keep track of the work around each customer." },
  { icon: Bell, title: "Privacy-conscious alerts", text: "Receive workspace notifications designed to protect sensitive details." },
  { icon: CloudOff, title: "An offline outbox", text: "Supported changes can be queued offline and reconciled when connectivity returns." },
];

const screenshots = [
  { path: "/android-leads.webp", label: "Customer pipeline", alt: "Android CRM showing a synthetic lead in the contacted stage" },
  { path: "/android-calendar.webp", label: "Appointments", alt: "Android calendar and booking controls in the test workspace" },
];

export function MobileAppPage({
  downloadEnabled,
  release = ANDROID_RELEASE,
}: {
  downloadEnabled: boolean;
  release?: AndroidReleaseManifestEntry;
}) {
  const section = useRef<HTMLElement>(null);
  const reduced = usePublicReducedMotion();
  const directAndroidEntry = findReleaseEntry("android");
  const directAndroidApk = directAndroidEntry ? getPrimaryDownloadArtifact(directAndroidEntry) : null;
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "end start"] });
  const progress = useSpring(scrollYProgress, { stiffness: 110, damping: 25 });
  const y = useTransform(progress, [0, 1], [32, -32]);
  const rotate = useTransform(progress, [0, 1], [-7, 5]);
  return (
    <div className="sx-surface-obsidian">
      <section ref={section} className="relative overflow-hidden border-b border-[#0D4729] pt-28 pb-16 md:pt-40 sm:pb-28">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_75%_40%,rgba(12,90,51,0.25),transparent_52%)]" />
        <div className="sx-wrap relative grid items-center gap-14 lg:grid-cols-2">
          <EditorialReveal immediate className="space-y-7 max-w-xl">
            <div className="flex items-center gap-3">
              <img src={release.iconPath} alt="" width={44} height={44} className="rounded-xl" />
              <div className="sx-eyebrow"><span className="sx-eyebrow-rule" />StarX Flow for Android</div>
            </div>
            <h1 className="sx-display-xl">Your workspace, <span className="sx-serif-italic">wherever work takes you.</span></h1>
            <p className="sx-body">Keep conversations, customers and appointments close with the StarX Flow mobile companion.</p>
            <div className="flex flex-wrap gap-3">
              {directAndroidApk && (
                <a href={directAndroidApk.downloadUrl} className="sx-cta-primary inline-flex items-center gap-2">
                  Install Android (Sideload) <ArrowDown size={16} />
                </a>
              )}
              <Link href="/download" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#1E623D] px-5 text-sm text-[#FAFAFA] hover:border-[#34D399]">
                All platforms & checksums <ArrowUpRight size={15} />
              </Link>
            </div>
            <p className="text-sm text-[#A4C7B5]">
              {directAndroidApk
                ? `Direct signed APK · v${directAndroidEntry?.version} (build ${directAndroidEntry?.buildNumber}) · ${directAndroidApk.architecture} · ${formatBytes(directAndroidApk.bytes)} · no Play Store required`
                : "Direct signed APK sideload — see /download for checksums and builds"}
            </p>
          </EditorialReveal>
          <div className="flex justify-center" style={{ perspective: "1100px" }}>
            <motion.figure style={reduced ? undefined : { y, rotateY: rotate, rotateX: 3, transformStyle: "preserve-3d" }} className="relative w-[250px] sm:w-[290px] rounded-[2.6rem] p-3 border border-[#4E9D77]/50 bg-[#010B06] shadow-[0_35px_110px_rgba(16,185,129,0.14)]">
              <img src="/android-dashboard.webp" width="640" height="1338" alt="StarX Flow Android dashboard with workspace metrics and shortcuts" className="block w-full rounded-[1.9rem]" />
              <figcaption className="mt-3 text-center text-xs text-[#A4C7B5]">Android dashboard · test workspace</figcaption>
            </motion.figure>
          </div>
        </div>
      </section>
      <section className="sx-wrap py-20 sm:py-28">
        <EditorialReveal className="max-w-2xl space-y-4"><div className="sx-eyebrow"><span className="sx-eyebrow-rule" />Connected on the move</div><h2 className="sx-display-lg">The work follows your team.</h2><p className="sx-body">Move between desktop and mobile with your workspace context close at hand.</p></EditorialReveal>
        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => <EditorialReveal key={title} className="h-full rounded-2xl border border-[#1E623D]/50 bg-[#02110A] p-6"><Icon className="text-[#34D399]" size={20} /><h3 className="mt-6 text-lg text-[#FAFAFA]">{title}</h3><p className="mt-3 text-sm leading-6 text-[#A4C7B5]">{text}</p></EditorialReveal>)}
        </div>
        <div className="mt-12 grid justify-items-center gap-8 sm:grid-cols-2">
          {screenshots.map(({ path, label, alt }) => (
            <figure key={path} className="w-full max-w-[290px] rounded-[2.6rem] border border-[#4E9D77]/50 bg-[#010B06] p-3">
              <img src={path} width="640" height="1338" alt={alt} loading="lazy" className="block w-full rounded-[1.9rem]" />
              <figcaption className="mt-3 text-center text-xs text-[#A4C7B5]">{label}</figcaption>
            </figure>
          ))}
        </div>
      </section>
      <section id="download" className="border-t border-[#0D4729] bg-[#02110A] py-20 sm:py-28">
        <div className="sx-wrap grid gap-10 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="sx-eyebrow"><span className="sx-eyebrow-rule" />Availability</div>
            <h2 className="sx-display-lg">Get ready for mobile.</h2>
            {directAndroidApk ? (
              <div className="flex flex-wrap gap-3">
                <a href={directAndroidApk.downloadUrl} className="sx-cta-primary inline-flex items-center gap-2">
                  Install Android APK (Sideload)
                </a>
                {downloadEnabled && (
                  <a href={release.downloadPath} className="inline-flex min-h-11 items-center rounded-full border border-[#1E623D] px-5 text-sm text-[#FAFAFA] hover:border-[#34D399]">
                    In-app updater APK
                  </a>
                )}
              </div>
            ) : downloadEnabled ? (
              <a href={release.downloadPath} className="sx-cta-primary">Download Android APK</a>
            ) : (
              <p className="sx-body">The signed Android release is undergoing device acceptance. Public downloads will open after approval.</p>
            )}
            <p className="text-sm text-[#A4C7B5]">Version {directAndroidEntry?.version ?? release.version} · Build {directAndroidEntry?.buildNumber ?? release.versionCode} · {((directAndroidApk?.bytes ?? release.bytes) / 1_000_000).toFixed(2)} MB</p>
            <p className="break-all text-xs text-[#A4C7B5]">SHA-256 {directAndroidApk?.sha256 ?? release.sha256}</p>
            {(directAndroidEntry?.releaseNotes ?? release.releaseNotes).length > 0 && (
              <div className="rounded-xl border border-[#1E623D]/40 bg-[#010B06]/80 p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#34D399]">
                  Release notes · v{directAndroidEntry?.version ?? release.version}
                </p>
                <ul className="space-y-1 text-xs leading-5 text-[#A4C7B5]">
                  {(directAndroidEntry?.releaseNotes ?? release.releaseNotes).map((note) => (
                    <li key={note}>• {note}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <span className="rounded-full border border-[#1E623D] px-5 py-3 text-sm text-[#A4C7B5]">Direct Sideload · APK v3 Signed</span>
              <span className="rounded-full border border-[#1E623D] px-5 py-3 text-sm text-[#A4C7B5]">FCM + Crashlytics Active</span>
            </div>
          </div>
          <div className="rounded-2xl border border-[#1E623D]/50 bg-[#010B06] p-7 space-y-4">
            <h3 className="text-xl text-[#FAFAFA]">Android installation</h3>
            <p className="text-sm leading-6 text-[#A4C7B5]">Requires {directAndroidEntry?.minOs ?? `Android ${release.minAndroid} or later`}. Download the signed APK on your device and follow the Android installation prompts.</p>
            {downloadEnabled && (
              <figure className="hidden items-center gap-4 lg:flex">
                <img src="/assets/starx-flow-android-download.svg" width={120} height={120} alt="" className="rounded-lg" />
                <figcaption className="text-sm text-[#A4C7B5]">Scan with your Android phone to open this download page.</figcaption>
              </figure>
            )}
            <Link href="/product" className="sx-text-action"><span>Explore the platform</span><ArrowUpRight size={15} /></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
