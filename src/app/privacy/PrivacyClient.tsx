"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

export function PrivacyClient() {
  return (
    <div className="pt-32 lg:pt-40 pb-20 min-h-screen relative z-10 bg-canvas text-ink overflow-hidden">
      {/* Background Emerald Ambient Glow */}
      <div
        aria-hidden="true"
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at 50% 10%, rgba(40, 223, 160, 0.16) 0%, rgba(16, 185, 129, 0.05) 50%, transparent 80%)",
        }}
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 relative z-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-8 text-xs font-mono text-ink-secondary/70 uppercase tracking-widest flex items-center gap-2">
          <Link href="/" className="hover:text-emerald-400 transition-colors">Home</Link>
          <span>/</span>
          <span className="text-emerald-300">Privacy Policy</span>
        </nav>

        <div className="mb-14">
          <div className="spatial-pill-badge mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            Data Protection &amp; Governance
          </div>
          <h1 className="font-editorial text-4xl md:text-6xl font-bold tracking-tight text-white mb-4">
            Privacy <span className="text-gradient-emerald">Policy</span>
          </h1>
          <p className="text-ink-secondary font-mono text-xs">Last updated: December 2, 2026 • Compliant with GDPR Articles 17 &amp; 20, Google API Services User Data Policy, and Meta Platform Terms</p>
        </div>

        <div className="glass-panel p-8 md:p-14 rounded-[2.5rem] border-emerald-400/25 shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_25px_rgba(40,223,160,0.1)]">
          <div className="space-y-12">
            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">1. Information We Collect</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                We collect information that you provide directly to us when creating a merchant account, connecting your calendars, or communicating with customer care. This includes your name, verified work email address, business phone number, staff rosters, service menus, and calendar availability.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">2. Tenant Isolation &amp; Zero Cross-Merchant Training</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                Every merchant organization is isolated by PostgreSQL Row Level Security (RLS) policies. Your client conversations, booking schedules, and intake waiver records are never shared with or exposed to any other business. We strictly do not use merchant client conversations to train public or external AI models.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">3. Data Security, Transport &amp; Storage Encryption</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                All data in transit is encrypted using TLS 1.3 with HTTP Strict Transport Security (HSTS) enforced across all endpoints. Persistent database records are encrypted at rest with AES-256. Webhooks from Meta WhatsApp Cloud API and Instagram Direct are validated cryptographically with HMAC-SHA256 signatures.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">4. WhatsApp, Meta Embedded Signup &amp; Messaging Integrations</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-4">
                StarX Flow interfaces directly with Meta&apos;s official WhatsApp Business Cloud API (v25.0), Meta Embedded Signup, and Instagram Messaging API. When a workspace administrator authorizes Meta permissions (<span className="font-mono text-emerald-300 text-sm">whatsapp_business_management</span>, <span className="font-mono text-emerald-300 text-sm">whatsapp_business_messaging</span>, and <span className="font-mono text-emerald-300 text-sm">instagram_manage_messages</span>), StarX Flow exchanges the authorization code server-side, stores business access tokens encrypted with AES-256-GCM, and subscribes only to webhooks for your authorized business assets.
              </p>
              <ul className="list-disc pl-6 space-y-2 text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                <li>Messages and media exchanged with your customers are processed solely to power Unified Inbox delivery, scheduling workflows, and opt-in customer support. End-user opt-outs (<span className="font-mono text-emerald-300 text-sm">STOP</span> / <span className="font-mono text-emerald-300 text-sm">UNSUBSCRIBE</span>) are honored automatically across outbound messaging.</li>
                <li>Website live-chat visitors remain anonymous until they voluntarily submit contact details with explicit consent.</li>
                <li>Meta Webhook signature verification uses <span className="font-mono text-emerald-300 text-sm">X-Hub-Signature-256</span> HMAC-SHA256 validation, and credentials are never shared across tenant workspaces.</li>
                <li>Data retention: active workspace message logs are retained for the life of your workspace subscription and removed within 30 days of account erasure; idempotency and security audit digests are kept minimally for abuse prevention.</li>
              </ul>
            </section>

            <section id="google-user-data">
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">5. Google User Data &amp; Google Calendar API Disclosure</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-4">
                When an authorized workspace administrator chooses to connect Google Calendar, StarX Flow accesses Google user data strictly under least-privilege OAuth 2.0 scopes matching our Google Cloud Console configuration:
                {" "}
                <span className="font-mono text-emerald-300 text-sm">https://www.googleapis.com/auth/calendar.calendarlist.readonly</span>,{" "}
                <span className="font-mono text-emerald-300 text-sm">https://www.googleapis.com/auth/calendar.events</span>,{" "}
                <span className="font-mono text-emerald-300 text-sm">openid</span>,{" "}
                <span className="font-mono text-emerald-300 text-sm">email</span>, and{" "}
                <span className="font-mono text-emerald-300 text-sm">profile</span>.
              </p>
              <ul className="list-disc pl-6 space-y-2.5 text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-4">
                <li>
                  <strong className="text-white">Google User Data Accessed:</strong> Your Google account email address and display name (to label the connected calendar in Workspace Settings), the list of Google Calendars and time zones on your account (<span className="font-mono text-emerald-300 text-sm">calendar.calendarlist.readonly</span>), and calendar event time ranges, titles, attendees, and statuses (<span className="font-mono text-emerald-300 text-sm">calendar.events</span>).
                </li>
                <li>
                  <strong className="text-white">How StarX Flow Uses Google User Data:</strong> (a) Displaying your available Google Calendars so you can select which calendar to synchronize; (b) reading busy time intervals in real time to prevent double-bookings on your booking pages and AI scheduling assistant; and (c) creating, updating/rescheduling, and cancelling/deleting appointment events directly on your selected Google Calendar when bookings are created, modified, or cancelled in StarX Flow.
                </li>
                <li>
                  <strong className="text-white">Data Sharing, Transfer &amp; Prohibited Uses:</strong> StarX Flow does not sell, rent, lease, or transfer Google user data to third parties, advertisers, or data brokers, and does not use Google user data for targeted advertising. We do not use Google Workspace or Google Calendar data to train external, third-party, or generalized AI/ML models. Human access to Google user data is prohibited except with your explicit consent for support troubleshooting, for security/abuse investigation, or to comply with applicable law.
                </li>
                <li>
                  <strong className="text-white">Data Storage &amp; Protection:</strong> Google OAuth access and refresh tokens are encrypted at rest using AES-256-GCM, transmitted strictly over TLS 1.3, and isolated per tenant organization via PostgreSQL Row Level Security (RLS). Only minimal external event mapping identifiers needed to update or cancel synced bookings are stored alongside appointments.
                </li>
                <li>
                  <strong className="text-white">Data Retention &amp; Revocation:</strong> Google OAuth credentials and external calendar metadata are retained only while Google Calendar remains connected to your workspace. Clicking <em>Disconnect</em> in Workspace Settings revokes the OAuth token and deletes stored Google credentials and calendar mappings immediately. You can also revoke access at any time in your{" "}
                  <a
                    href="https://myaccount.google.com/permissions"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-400 underline"
                  >
                    Google Account Permissions
                  </a>{" "}
                  or erase all workspace data via <span className="font-mono text-emerald-300 text-sm">/api/gdpr/delete</span>.
                </li>
              </ul>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                StarX Flow&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{" "}
                <a
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 underline"
                >
                  Google API Services User Data Policy
                </a>
                , including the Limited Use requirements.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">6. Programmatic GDPR &amp; Meta User Data Deletion</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                Under GDPR Articles 17 and 20, merchants and their consumers possess the right to data portability and complete erasure. StarX Flow provides automated API endpoints (<span className="font-mono text-emerald-300 text-sm">/api/gdpr/export</span> and <span className="font-mono text-emerald-300 text-sm">/api/gdpr/delete</span>) allowing instant JSON export and irreversible cascade deletion of personal data, as well as a signed Meta Platform Data Deletion Callback endpoint at <span className="font-mono text-emerald-300 text-sm">https://starx-flow.runs-on.dev/api/meta/data-deletion</span> returning an auditable confirmation code and verification status URL.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">7. Contact Security &amp; Privacy Engineering</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                For questions regarding this Privacy Policy or to submit compliance or support requests, please email our team at{" "}
                <a href={getSupportMailto("Privacy & Compliance Inquiry")} className="text-emerald-400 underline font-mono">
                  {SUPPORT_EMAIL}
                </a>
                .
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
