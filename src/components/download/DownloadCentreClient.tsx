'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Globe,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  ANDROID_SIGNER_CERT_SHA256,
  PHASE8_CHECKSUMS_URL,
  PHASE8_RELEASE_PAGE_URL,
  PHASE8_RELEASE_TAG,
  PLATFORM_RELEASES,
  detectClientPlatform,
  formatBytes,
  getPrimaryDownloadArtifact,
  type DetectedClientInfo,
  type PlatformFamily,
  type PlatformReleaseEntry,
  type ShowcaseDeviceKey,
} from '@/lib/releases/platformCatalog';
import { SpatialDownloadStage3D } from './SpatialDownloadStage3D';

type FilterTab = 'all' | 'recommended' | PlatformFamily;

const FILTER_TABS: ReadonlyArray<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All platforms' },
  { id: 'recommended', label: 'For this device' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'wearable_tv', label: 'TV & Watch' },
  { id: 'web', label: 'Web & ChromeOS' },
];

function statusToneClasses(status: PlatformReleaseEntry['status']): string {
  switch (status) {
    case 'verified_direct':
    case 'live_pwa':
      return 'border-[#19B583]/45 bg-[#19B583]/15 text-[#34D399]';
    case 'beta_direct':
      return 'border-[#F2D6A0]/45 bg-[#F2D6A0]/12 text-[#F2D6A0]';
    default:
      return 'border-[rgba(165,232,207,0.2)] bg-[#0B1511] text-[#9CB3A8]';
  }
}

export function DownloadCentreClient() {
  const [detected, setDetected] = useState<DetectedClientInfo>({
    platform: 'unknown',
    label: 'Web',
    recommendedEntryId: 'web-pwa',
  });
  const [activeDevice, setActiveDevice] = useState<ShowcaseDeviceKey>('desktop');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [expandedId, setExpandedId] = useState<string>('windows');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
    const info = detectClientPlatform(
      nav.userAgent || '',
      nav.userAgentData?.platform || nav.platform || '',
      nav.maxTouchPoints || 0,
    );
    setDetected(info);
    const entry = PLATFORM_RELEASES.find((p) => p.id === info.recommendedEntryId);
    if (entry) {
      setActiveDevice(entry.deviceKey);
      setExpandedId(entry.id);
    }
  }, []);

  const recommendedEntry = useMemo(
    () => PLATFORM_RELEASES.find((p) => p.id === detected.recommendedEntryId) ?? PLATFORM_RELEASES[2],
    [detected.recommendedEntryId],
  );
  const recommendedArtifact = useMemo(
    () => getPrimaryDownloadArtifact(recommendedEntry),
    [recommendedEntry],
  );

  const visibleEntries = useMemo(() => {
    if (filter === 'all') return PLATFORM_RELEASES;
    if (filter === 'recommended') return [recommendedEntry];
    return PLATFORM_RELEASES.filter((e) => e.family === filter);
  }, [filter, recommendedEntry]);

  const copyText = (id: string, value: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    }).catch(() => {});
  };

  return (
    <div className="sx-surface-obsidian min-h-screen">
      {/* Act 1 — Hero + Volumetric Liquid Glass 3D Device Stage */}
      <section className="relative overflow-hidden border-b border-[rgba(165,232,207,0.12)] pt-28 pb-16 sm:pt-36 sm:pb-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_72%_32%,rgba(25,181,131,0.18),transparent_56%)]"
        />
        <div className="sx-wrap relative grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-7 lg:col-span-5">
            <div className="sx-eyebrow">
              <span className="sx-eyebrow-rule" />
              Release {PHASE8_RELEASE_TAG} · Direct Distribution
            </div>
            <h1 className="sx-display-xl">
              One workspace, <span className="sx-serif-italic">every surface.</span>
            </h1>
            <p className="sx-lead">
              Install verified StarX Flow builds for Windows and Android, launch the live Web App with
              FCM browser push, or inspect exact build status for TV, Wear OS, Linux, and Apple platforms.
            </p>

            <div className="space-y-3 rounded-2xl border border-[rgba(165,232,207,0.18)] bg-[#0B1511]/80 p-5 backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#9CB3A8]">
                  Detected device: <strong className="text-[#EFF8F3]">{detected.label}</strong>
                </span>
                <span className={`sx-mono rounded-full border px-2.5 py-0.5 text-[11px] ${statusToneClasses(recommendedEntry.status)}`}>
                  {recommendedEntry.statusLabel}
                </span>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                {recommendedArtifact ? (
                  <a
                    href={recommendedArtifact.downloadUrl}
                    className="sx-cta-primary inline-flex min-h-11 items-center gap-2"
                  >
                    <Download size={16} />
                    <span>
                      Install {recommendedEntry.shortName} (Sideload)
                    </span>
                  </a>
                ) : recommendedEntry.webLaunchUrl ? (
                  <Link
                    href={recommendedEntry.webLaunchUrl}
                    className="sx-cta-primary inline-flex min-h-11 items-center gap-2"
                  >
                    <Globe size={16} />
                    <span>Open Web App / PWA</span>
                  </Link>
                ) : (
                  <a
                    href="#platforms"
                    className="sx-cta-primary inline-flex min-h-11 items-center gap-2"
                  >
                    <span>View release status</span>
                  </a>
                )}

                <a
                  href="#platforms"
                  className="inline-flex min-h-11 items-center rounded-full border border-[rgba(165,232,207,0.24)] px-5 text-sm font-medium text-[#EFF8F3] transition-colors hover:border-[#34D399]"
                >
                  All platforms
                </a>
              </div>

              {recommendedArtifact ? (
                <p className="sx-mono text-[11px] text-[#9CB3A8]">
                  {recommendedArtifact.architecture} · {formatBytes(recommendedArtifact.bytes)} · SHA-256{' '}
                  {recommendedArtifact.sha256.slice(0, 12)}…
                </p>
              ) : (
                <p className="text-xs text-[#9CB3A8]">{recommendedEntry.storeStatus}</p>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <SpatialDownloadStage3D activeDevice={activeDevice} onSelectDevice={setActiveDevice} />
          </div>
        </div>
      </section>

      {/* Act 2 — Unified Release Matrix */}
      <section id="platforms" className="sx-wrap py-20 sm:py-24">
        <div className="flex flex-wrap items-end justify-between gap-6 pb-8 border-b border-[rgba(165,232,207,0.14)]">
          <div className="space-y-3 max-w-2xl">
            <div className="sx-eyebrow">
              <span className="sx-eyebrow-rule" />
              Platform Release Matrix
            </div>
            <h2 className="sx-display-lg">Every build, verified honestly.</h2>
            <p className="sx-body">
              Direct installers originate from public GitHub Releases over HTTPS with exact SHA-256 checksums.
              Platforms waiting on native runners or store certificates are marked clearly — zero fake buttons.
            </p>
          </div>
          <a
            href={PHASE8_CHECKSUMS_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[rgba(165,232,207,0.22)] bg-[#0B1511] px-4 text-xs font-medium text-[#EFF8F3] hover:border-[#34D399]"
          >
            <Terminal size={14} className="text-[#34D399]" />
            <span>SHA256SUMS.txt</span>
            <ExternalLink size={12} />
          </a>
        </div>

        <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Filter platforms">
          {FILTER_TABS.map((t) => {
            const active = filter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(t.id)}
                className={`min-h-[40px] rounded-full px-4 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#19B583] text-[#050908] font-semibold'
                    : 'border border-[rgba(165,232,207,0.16)] bg-[#0B1511] text-[#EFF8F3] hover:border-[#34D399]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="mt-8 divide-y divide-[rgba(165,232,207,0.12)] border-y border-[rgba(165,232,207,0.12)]">
          {visibleEntries.map((entry) => {
            const primary = getPrimaryDownloadArtifact(entry);
            const isExpanded = expandedId === entry.id;
            return (
              <article key={entry.id} className="py-6 sm:py-7">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-xl font-medium text-[#EFF8F3]">{entry.name}</h3>
                      <span
                        className={`sx-mono rounded-full border px-2.5 py-0.5 text-[11px] ${statusToneClasses(entry.status)}`}
                      >
                        {entry.statusLabel}
                      </span>
                      <span className="sx-mono text-xs text-[#9CB3A8]">
                        v{entry.version}
                        {entry.buildNumber != null ? ` · build ${entry.buildNumber}` : ''}
                      </span>
                    </div>
                    <p className="text-sm leading-6 text-[#9CB3A8]">{entry.summary}</p>
                    <p className="text-xs text-[#9CB3A8]">
                      <span className="text-[#EFF8F3]/80">{entry.minOs}</span> · {entry.architectureLabel} ·{' '}
                      {entry.firebaseStatus}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {primary ? (
                      <a
                        href={primary.downloadUrl}
                        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#19B583] px-5 text-sm font-semibold text-[#050908] transition-colors hover:bg-[#34D399]"
                      >
                        <Download size={15} />
                        <span>
                          {entry.family === 'desktop' ? 'Install' : 'Sideload'} {primary.format} ({formatBytes(primary.bytes)})
                        </span>
                      </a>
                    ) : entry.webLaunchUrl ? (
                      <>
                        <Link
                          href={entry.webLaunchUrl}
                          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#19B583] px-5 text-sm font-semibold text-[#050908] transition-colors hover:bg-[#34D399]"
                        >
                          <Globe size={15} />
                          <span>Open Web App</span>
                        </Link>
                        {entry.id === 'chromeos' && (() => {
                          const androidEntry = PLATFORM_RELEASES.find((p) => p.id === 'android');
                          const x86Art = androidEntry?.artifacts.find((a) => a.id === 'android-x86_64');
                          return x86Art ? (
                            <a
                              href={x86Art.downloadUrl}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#19B583]/50 bg-[#19B583]/15 px-4 text-xs font-medium text-[#34D399] hover:bg-[#19B583] hover:text-[#050908]"
                            >
                              <Download size={14} />
                              <span>Sideload APK</span>
                            </a>
                          ) : null;
                        })()}
                      </>
                    ) : (
                      <span className="inline-flex min-h-11 items-center rounded-full border border-[rgba(165,232,207,0.18)] px-4 text-xs text-[#9CB3A8]">
                        {entry.storeStatus}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setActiveDevice(entry.deviceKey);
                        setExpandedId(isExpanded ? '' : entry.id);
                      }}
                      aria-expanded={isExpanded}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[rgba(165,232,207,0.2)] bg-[#0B1511] px-4 text-xs font-medium text-[#EFF8F3] hover:border-[#34D399] cursor-pointer"
                    >
                      <span>{isExpanded ? 'Hide details' : 'Checksums & install'}</span>
                      <ChevronDown
                        size={14}
                        className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-6 grid gap-6 rounded-2xl border border-[rgba(165,232,207,0.14)] bg-[#0B1511]/85 p-5 sm:p-6 lg:grid-cols-2">
                    <div className="space-y-4">
                      {entry.blockerNote && (
                        <div className="rounded-xl border border-[#F2D6A0]/35 bg-[#F2D6A0]/10 p-3.5 text-xs leading-5 text-[#F2D6A0]">
                          {entry.blockerNote}
                        </div>
                      )}
                      <div>
                        <h4 className="sx-mono text-[11px] uppercase tracking-wider text-[#34D399]">
                          Installation steps
                        </h4>
                        <ol className="mt-2.5 space-y-1.5 text-sm leading-6 text-[#EFF8F3]/90">
                          {entry.installSteps.map((step, i) => (
                            <li key={step} className="flex gap-2.5">
                              <span className="sx-mono text-xs text-[#34D399] pt-1">{i + 1}.</span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                      <div>
                        <h4 className="sx-mono text-[11px] uppercase tracking-wider text-[#34D399]">
                          Release notes
                        </h4>
                        <ul className="mt-2 space-y-1 text-xs leading-5 text-[#9CB3A8]">
                          {entry.releaseNotes.map((note) => (
                            <li key={note}>• {note}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h4 className="sx-mono text-[11px] uppercase tracking-wider text-[#34D399]">
                        {entry.artifacts.length > 0 ? 'Verified artifacts & SHA-256' : 'Distribution status'}
                      </h4>
                      {entry.artifacts.length === 0 ? (
                        <div className="rounded-xl border border-[rgba(165,232,207,0.14)] bg-[#050908] p-4 text-xs leading-6 text-[#9CB3A8]">
                          <p className="font-medium text-[#EFF8F3]">{entry.storeStatus}</p>
                          <p className="mt-1">
                            No binary artifact is published for this target yet. StarX Flow never serves
                            placeholder installers.
                          </p>
                        </div>
                      ) : (
                        entry.artifacts.map((art) => (
                          <div
                            key={art.id}
                            className="space-y-2 rounded-xl border border-[rgba(165,232,207,0.16)] bg-[#050908] p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-medium text-[#EFF8F3]">{art.label}</p>
                                <p className="text-xs text-[#9CB3A8]">
                                  {art.architecture} · {formatBytes(art.bytes)} · {art.signingSummary}
                                </p>
                              </div>
                              <a
                                href={art.downloadUrl}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#19B583]/50 bg-[#19B583]/15 px-3.5 text-xs font-medium text-[#34D399] hover:bg-[#19B583] hover:text-[#050908]"
                              >
                                <Download size={13} />
                                <span>{art.format}</span>
                              </a>
                            </div>
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-[rgba(165,232,207,0.1)] bg-[#0B1511] px-3 py-2">
                              <code className="sx-mono truncate text-[11px] text-[#A5E8CF]">
                                {art.sha256}
                              </code>
                              <button
                                type="button"
                                onClick={() => copyText(art.id, art.sha256)}
                                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#34D399] cursor-pointer"
                                aria-label={`Copy SHA-256 for ${art.filename}`}
                              >
                                {copiedId === art.id ? <Check size={13} /> : <Copy size={13} />}
                                <span>{copiedId === art.id ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Act 3 — Security, Checksums & Update Architecture */}
      <section className="border-t border-[rgba(165,232,207,0.12)] bg-[#07100C] py-20">
        <div className="sx-wrap grid gap-8 md:grid-cols-3">
          <div className="space-y-3">
            <ShieldCheck className="text-[#34D399]" size={22} />
            <h3 className="text-lg font-medium text-[#EFF8F3]">Integrity & SHA-256</h3>
            <p className="text-sm leading-6 text-[#9CB3A8]">
              Every direct installer matches the immutable SHA-256 digest published in{' '}
              <a href={PHASE8_CHECKSUMS_URL} target="_blank" rel="noreferrer" className="text-[#34D399] underline underline-offset-4">
                SHA256SUMS.txt
              </a>{' '}
              on the public release tag.
            </p>
          </div>
          <div className="space-y-3">
            <Terminal className="text-[#34D399]" size={22} />
            <h3 className="text-lg font-medium text-[#EFF8F3]">Signing Transparency</h3>
            <p className="text-sm leading-6 text-[#9CB3A8]">
              Android APKs use APK Signature Scheme v3 matching App Link fingerprint{' '}
              <code className="sx-mono text-[11px] text-[#A5E8CF] break-all">
                {ANDROID_SIGNER_CERT_SHA256.slice(0, 29)}…
              </code>
              . Windows EV Authenticode signing is pending.
            </p>
          </div>
          <div className="space-y-3">
            <ArrowUpRight className="text-[#34D399]" size={22} />
            <h3 className="text-lg font-medium text-[#EFF8F3]">Separate In-App Updater</h3>
            <p className="text-sm leading-6 text-[#9CB3A8]">
              This public download hub operates independently from the existing Android native in-app
              update endpoint. Inspect{' '}
              <Link href="/app" className="text-[#34D399] underline underline-offset-4">
                /app
              </Link>{' '}
              or{' '}
              <a href={PHASE8_RELEASE_PAGE_URL} target="_blank" rel="noreferrer" className="text-[#34D399] underline underline-offset-4">
                release notes
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
