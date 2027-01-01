"use client";

import React from "react";
import Link from "next/link";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

export function TermsClient() {
  return (
    <div className="sx-surface-obsidian pt-28 sm:pt-32 lg:pt-36 pb-20 min-h-screen relative z-10 overflow-hidden" data-optical-capture="box">
      <div className="sx-wrap-narrow relative z-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-8 text-xs font-mono text-[#A4C7B5] uppercase tracking-widest flex items-center gap-2">
          <Link href="/" className="hover:text-[#34D399] transition-colors">Home</Link>
          <span>/</span>
          <span className="text-[#D6F7E8]">Terms of Service</span>
        </nav>

        <div className="mb-12 space-y-4">
          <div className="sx-eyebrow" data-optical-capture="text">
            <span className="sx-eyebrow-rule" />
            <span>Merchant Operating Agreement</span>
          </div>
          <h1 className="sx-display-lg" data-optical-capture="text">
            Terms of <span className="text-[#A4C7B5] font-normal">Service</span>
          </h1>
          <p className="text-[#A4C7B5] font-mono text-xs" data-optical-capture="text">Last updated: January 1, 2027 • Effective upon account creation</p>
        </div>

        <div className="rounded-2xl border border-[#0D4729] bg-[#02110A] p-7 sm:p-12" data-optical-capture="box">
          <div className="space-y-12">
            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">1. Acceptance of Terms</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                By creating an account, connecting third-party calendars, or utilizing StarX Flow software, you enter into a binding agreement with StarX Flow (&ldquo;Service&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) and agree to abide by these Terms of Service.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">2. Description of Platform &amp; Services</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                StarX Flow provides an AI-powered Business Operating System and conversational front desk across Website Chat, verified Business Email, Meta-approved WhatsApp Business Cloud API, Instagram Direct, and Facebook Messenger, with Google Calendar and Microsoft Outlook sync, Web/PWA (with opt-in FCM Web Push), direct-install Windows, Android, Android TV (Beta), and Wear OS (Beta) clients, and the StarX Connect remote MCP server (OAuth 2.1 + PKCE S256).
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">3. Flat Subscriptions &amp; Zero Commission Policy</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                StarX Flow operates strictly on transparent monthly software subscription tiers ($19 Single Platform, $29 Starter, $59 Growth, $99 Pro) in USD, with a 7-day free trial for new workspaces. We charge zero percent (0%) commissions on appointments booked, services completed, or revenue processed through your platform.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">4. Merchant Ownership of Client Data</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                You retain 100% intellectual property and commercial ownership of your client lists, appointment histories, intake waiver records, and conversation logs. StarX Flow never sells, aggregates, or monetizes merchant customer data.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">5. Third-Party Messaging Platform, Opt-In &amp; 24-Hour Window Compliance</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                Merchants connecting WhatsApp Business Cloud API (including via Meta Embedded Signup) or Instagram channels agree to operate in strict compliance with the Meta Platform Terms, WhatsApp Business Messaging Policy, and applicable anti-spam regulations. You must obtain verifiable recipient opt-in before sending proactive messages, respect the 24-hour customer care window (using Meta-approved templates outside open customer sessions), and honor customer opt-out commands (<span className="font-mono text-emerald-300 text-sm">STOP</span> / <span className="font-mono text-emerald-300 text-sm">UNSUBSCRIBE</span>) immediately. Automated spamming, unsolicited mass marketing, or deceptive communications are strictly prohibited and may result in immediate channel revocation.
              </p>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal mt-4">
                When connecting external AI clients via StarX Connect (<span className="font-mono text-emerald-300 text-sm">/api/mcp</span> / OAuth 2.1), you are responsible for reviewing requested workspace scopes and revoking unused connections. Direct-install Windows (<span className="font-mono text-emerald-300 text-sm">.exe</span>/<span className="font-mono text-emerald-300 text-sm">.msi</span>/<span className="font-mono text-emerald-300 text-sm">.zip</span>) and Android/TV/Wear OS APK downloads should be verified against published SHA-256 checksums on <span className="font-mono text-emerald-300 text-sm">/download</span>. Companion apps bundle Firebase Crashlytics and Performance telemetry strictly for stability diagnostics, and FCM Web Push notifications require explicit browser opt-in.
              </p>
            </section>

            <section id="ai-acceptable-use">
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">6. AI Acceptable Use Policy &amp; Prohibited Content</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-4">
                Users are prohibited from using StarX Flow to generate, request, distribute, promote, or facilitate sexually explicit, pornographic, or not-safe-for-work (NSFW) AI-generated content. This restriction applies to all AI agents, automated communications, AI Playground features, and other AI-powered capabilities provided by StarX Flow.
              </p>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                We enforce automated safety filtering across supported AI models and automated messaging channels, and violations may result in immediate suspension or termination of access. Legitimate, non-sexual clinical, healthcare, educational, wellness, and professional business communications remain permitted.
              </p>
            </section>

            <section id="cancellations-and-refunds">
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">7. Subscription Cancellation, Refunds &amp; Data Deletion</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-4">
                Subscriptions are processed by Creem as our Merchant of Record. You may cancel your monthly or annual subscription or disconnect third-party integrations at any time. Upon cancellation, active paid access continues through the end of the current billing cycle (or cancels immediately when initiated through billing support where applicable), and encrypted OAuth tokens are revoked/purged upon disconnection.
              </p>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                You or Meta App users may trigger permanent deletion of workspace or Meta-linked records via our GDPR management tools and <span className="font-mono text-emerald-300 text-sm">https://starx-flow.runs-on.dev/api/meta/data-deletion</span>. For billing, cancellation, or refund assistance, contact{" "}
                <a href={getSupportMailto("Billing & Cancellation Support")} className="text-emerald-400 underline font-mono">
                  {SUPPORT_EMAIL}
                </a>
                .
              </p>
            </section>

            <section id="support-contact">
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">8. Official Customer Support</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                For account assistance, technical support, acceptable use inquiries, or merchant compliance questions, contact our official support team at{" "}
                <a href={getSupportMailto()} className="text-emerald-400 underline font-mono">
                  {SUPPORT_EMAIL}
                </a>
                .
              </p>
            </section>

            <section id="credits" className="scroll-mt-28 pt-8 border-t border-[#0D4729]">
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">9. Open-Source &amp; 3D Asset Attributions</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-5">
                StarX Flow incorporates curated public-domain and Creative Commons 3D geometry resources transformed into offline triangular particle coordinates and WebGL reflections:
              </p>
              <ul className="space-y-4 text-sm md:text-base text-ink-secondary leading-relaxed">
                <li className="rounded-xl border border-[#145333] bg-[#041A0F]/60 p-4 space-y-1">
                  <div className="font-medium text-white">
                    <a
                      href="https://sketchfab.com/3d-models/alien-neuron-network-core-9b1af8411cf94819af3c60fef1ab6c36"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-300 underline hover:text-emerald-200"
                    >
                      Alien neuron network core
                    </a>{" "}
                    by{" "}
                    <a
                      href="https://sketchfab.com/3dhdscan"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-300 underline hover:text-emerald-200"
                    >
                      3dhdscan
                    </a>
                  </div>
                  <p className="text-xs md:text-sm text-ink-secondary">
                    Licensed under{" "}
                    <a
                      href="https://creativecommons.org/licenses/by/4.0/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-400 underline"
                    >
                      Creative Commons Attribution 4.0 International (CC BY 4.0)
                    </a>
                    . Modified offline by normalizing around the biological soma center, stratifying surface samples across four structural neural layers and 11 interactive regions, and quantizing into triangular particle coordinates.
                  </p>
                </li>
                <li className="rounded-xl border border-[#145333] bg-[#041A0F]/60 p-4 space-y-1">
                  <div className="font-medium text-white">
                    <a
                      href="https://mint.gg/free-3d-models/anatomical-human-brain"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-300 underline hover:text-emerald-200"
                    >
                      Anatomical Human Brain
                    </a>{" "}
                    via mint.gg
                  </div>
                  <p className="text-xs md:text-sm text-ink-secondary">
                    Licensed under Creative Commons CC0 1.0 Universal (Public Domain). Sampled offline into normalized triangular particle coordinates.
                  </p>
                </li>
                <li className="rounded-xl border border-[#145333] bg-[#041A0F]/60 p-4 space-y-1">
                  <div className="font-medium text-white">
                    <a
                      href="https://polyhaven.com/a/studio_small_02"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-300 underline hover:text-emerald-200"
                    >
                      Studio Small 02 HDRI
                    </a>{" "}
                    by Greg Zaal (Poly Haven)
                  </div>
                  <p className="text-xs md:text-sm text-ink-secondary">
                    Licensed under Creative Commons CC0 1.0 Universal (Public Domain). Bundled locally as <span className="font-mono text-xs text-emerald-300">/env/studio_small_02_1k.hdr</span>.
                  </p>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
