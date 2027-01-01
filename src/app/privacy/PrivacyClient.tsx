"use client";

import React from "react";
import Link from "next/link";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

export function PrivacyClient() {
  return (
    <div className="sx-surface-obsidian pt-28 sm:pt-32 lg:pt-36 pb-20 min-h-screen relative z-10 overflow-hidden" data-optical-capture="box">
      <div className="sx-wrap-narrow relative z-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-8 text-xs font-mono text-[#A4C7B5] uppercase tracking-widest flex items-center gap-2">
          <Link href="/" className="hover:text-[#34D399] transition-colors">Home</Link>
          <span>/</span>
          <span className="text-[#D6F7E8]">Privacy Policy</span>
        </nav>

        <div className="mb-12 space-y-4">
          <div className="sx-eyebrow" data-optical-capture="text">
            <span className="sx-eyebrow-rule" />
            <span>Data Protection &amp; Governance</span>
          </div>
          <h1 className="sx-display-lg" data-optical-capture="text">
            Privacy <span className="text-[#A4C7B5] font-normal">Policy</span>
          </h1>
          <p className="text-[#A4C7B5] font-mono text-xs" data-optical-capture="text">
            Last updated: January 1, 2027 • Compliant with GDPR Articles 17 &amp; 20, Google API Services User Data Policy (Limited Use), Google Workspace API User Data &amp; Developer Policy, and Meta Platform Terms
          </p>
        </div>

        <div className="rounded-2xl border border-[#0D4729] bg-[#02110A] p-7 sm:p-12" data-optical-capture="box">
          <div className="space-y-12">
            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">1. Information We Collect &amp; Purpose Limitation</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-3">
                We collect account and workspace configuration data that you provide directly to operate StarX Flow, including your name, verified work email address, business phone number, staff rosters, service menus, working hours, and StarX Flow bookings created by you or your customers.
              </p>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                <strong className="text-white">Strict Separation for Google User Data:</strong> Any user data obtained via Google OAuth or Google APIs is governed exclusively by the strict Limited Use commitments in{" "}
                <a href="#google-user-data" className="text-emerald-400 underline">
                  Section 5 (Google API User Data &amp; Limited Use Policy)
                </a>
                . StarX Flow accesses and uses Google user data solely to provide or improve user-facing features prominent in the StarX Flow user interface, and never for advertising, marketing analytics, data brokerage, or generalized AI model training.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">2. Tenant Isolation &amp; Zero Generalized AI Model Training</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                Every merchant organization is isolated by PostgreSQL Row Level Security (RLS) policies. Your client conversations, booking schedules, Google user data, and intake waiver records are never shared with or exposed to any other business. We strictly do not use merchant conversations, workspace records, or Google user data to develop, improve, fine-tune, or train any generalized, foundational, internal, or third-party AI or machine learning models.
              </p>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">3. Data Security, Transport &amp; Storage Encryption</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                All data in transit is encrypted using TLS 1.3 with HTTP Strict Transport Security (HSTS) enforced across all endpoints. Sensitive OAuth access and refresh tokens are encrypted at rest with AES-256-GCM, and persistent database records are encrypted at rest with AES-256. Webhooks from Meta WhatsApp Cloud API and Instagram Direct are validated cryptographically with HMAC-SHA256 signatures.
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
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">5. Google API User Data &amp; Limited Use Policy</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-4">
                StarX Flow accesses, uses, stores, and transfers Google user data <strong className="text-white">solely to provide and improve user-facing features that are prominent in the StarX Flow user interface</strong>, and for no other purpose. When integrating with Google APIs, StarX Flow requests only the minimum OAuth 2.0 scopes strictly required for the feature chosen by the user:
              </p>
              <ul className="list-disc pl-6 space-y-3 text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-5">
                <li>
                  <strong className="text-white">Google Calendar Integration (Minimum Scopes Requested):</strong>{" "}
                  When a workspace administrator connects Google Calendar in <em>Workspace Settings → External integrations &amp; channels</em>, StarX Flow requests only:{" "}
                  <span className="font-mono text-emerald-300 text-sm">https://www.googleapis.com/auth/calendar.calendarlist.readonly</span>,{" "}
                  <span className="font-mono text-emerald-300 text-sm">https://www.googleapis.com/auth/calendar.events</span>,{" "}
                  <span className="font-mono text-emerald-300 text-sm">openid</span>, and{" "}
                  <span className="font-mono text-emerald-300 text-sm">email</span>.
                </li>
                <li>
                  <strong className="text-white">Optional Google Sign-In:</strong>{" "}
                  If a user chooses <em>Continue with Google</em> to authenticate into StarX Flow, our authentication service requests standard non-sensitive OpenID Connect scopes (<span className="font-mono text-emerald-300 text-sm">openid</span>, <span className="font-mono text-emerald-300 text-sm">email</span>, <span className="font-mono text-emerald-300 text-sm">profile</span>) solely to verify account identity and initialize their workspace account profile.
                </li>
                <li>
                  <strong className="text-white">Google User Data Accessed:</strong>{" "}
                  (1) Your Google account email address (via <span className="font-mono text-emerald-300 text-sm">openid</span>/<span className="font-mono text-emerald-300 text-sm">email</span>) to label the connected Google Calendar account in Workspace Settings and Bookings &amp; Schedule; (2) your subscribed Google Calendar list, identifiers, names, and time zones (via <span className="font-mono text-emerald-300 text-sm">calendar.calendarlist.readonly</span>); and (3) event time ranges, titles, attendees, links, and statuses (via <span className="font-mono text-emerald-300 text-sm">calendar.events</span>) on your selected target calendar.
                </li>
                <li>
                  <strong className="text-white">Purpose of Access (User-Facing Calendar Functionality Only):</strong>{" "}
                  StarX Flow uses Google Calendar data exclusively to: (a) display your Google Calendars in Workspace Settings so you can choose which calendar receives workspace bookings; (b) read existing busy intervals in real time to prevent double-bookings on your booking pages and display your external schedule inside the workspace Calendar view; and (c) create, reschedule/update, and cancel/delete booking events on your selected Google Calendar when appointments are created, modified, or cancelled in StarX Flow.
                </li>
                <li>
                  <strong className="text-white">Strict Technical Exclusion from AI Training, Advertising &amp; Secondary Processing:</strong>{" "}
                  StarX Flow never uses or transfers Google user data (raw, aggregated, anonymized, or derived) for advertising, retargeting, interest-based ads, data brokerage, creditworthiness evaluations, or unrelated marketing. We never use Google Workspace or Google Calendar data to develop, improve, fine-tune, or train any AI or machine learning models (whether generalized, foundational, internal, or third-party). OAuth tokens and Google Calendar event titles, descriptions, or attendees are <strong className="text-white">never</strong> ingested into Knowledge Base vector indexes, marketing automation, or external analytics, and when StarX Flow checks scheduling availability for customer booking requests, only anonymous open/booked slot availability windows are evaluated—never private Google Calendar event details.
                </li>
                <li>
                  <strong className="text-white">Data Storage &amp; Protection:</strong>{" "}
                  Google OAuth access and refresh tokens are encrypted at rest with <strong className="text-white">AES-256-GCM</strong>, transmitted exclusively over <strong className="text-white">TLS 1.3</strong>, protected during OAuth handshake with cryptographically signed session-bound state cookies, and isolated strictly per organization using PostgreSQL Row Level Security (RLS). Third-party Google Calendar event titles and times displayed in your workspace calendar view are fetched on demand for the authenticated session; database tables persist only minimal external calendar IDs and StarX booking-to-Google event ID mappings (<span className="font-mono text-emerald-300 text-sm">external_calendars</span> and <span className="font-mono text-emerald-300 text-sm">external_calendar_events</span>) necessary to reschedule or cancel synced bookings.
                </li>
                <li>
                  <strong className="text-white">Data Sharing, Transfer Restrictions &amp; Applicable Third-Party Processors:</strong>{" "}
                  StarX Flow does not sell, rent, lease, or transfer Google user data to third parties except as strictly necessary to provide the prominent user-facing calendar/authentication features using the following essential infrastructure processors bound by written confidentiality and Limited Use obligations: <strong className="text-white">Supabase Inc.</strong> (managed PostgreSQL + RLS database hosting AES-256-GCM encrypted OAuth credentials and booking-to-event ID mappings) and <strong className="text-white">Vercel Inc.</strong> (encrypted TLS 1.3 serverless execution for OAuth and calendar sync endpoints). External AI inference providers (Google Gemini, NVIDIA NIM), payment processors (Creem), email delivery (Resend), and Meta messaging services do <strong className="text-white">not</strong> receive Google OAuth tokens or raw Google Calendar event details. In the event of a merger, acquisition, or asset sale, Google user data will not be transferred or made subject to different privacy terms unless we first obtain your affirmative prior consent.
                </li>
                <li>
                  <strong className="text-white">Human Access Restrictions:</strong>{" "}
                  StarX Flow prohibits personnel, engineers, and contractors from reading Google user data unless: (a) you provide explicit affirmative prior agreement to view specific data for a requested support investigation; (b) access is strictly necessary for security or abuse prevention; (c) disclosure is required to comply with applicable law; or (d) data is aggregated and anonymized solely for internal security and operational reliability.
                </li>
                <li>
                  <strong className="text-white">Retention, Disconnection, OAuth Token Revocation &amp; Deletion:</strong>{" "}
                  Google OAuth credentials and external calendar synchronization mappings are retained only while Google Calendar remains connected to your workspace. Clicking <em>Disconnect</em> in <em>Workspace Settings → External integrations &amp; channels</em> immediately revokes the OAuth token with Google (<span className="font-mono text-emerald-300 text-sm">https://oauth2.googleapis.com/revoke</span>), clears active server caches, and deletes stored Google credentials and external calendar records. Deleting your account via <span className="font-mono text-emerald-300 text-sm">/api/gdpr/delete</span> likewise revokes Google OAuth tokens and purges workspace calendar records. You may also revoke access directly at any time from your{" "}
                  <a
                    href="https://myaccount.google.com/permissions"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-400 underline"
                  >
                    Google Account Permissions
                  </a>{" "}
                  page.
                </li>
              </ul>
              <div className="rounded-xl border border-[#1E623D] bg-[#041A0F] p-5 text-base text-[#D6F7E8] leading-relaxed">
                StarX Flow&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{" "}
                <a
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-300 underline font-medium"
                >
                  Google API Services User Data Policy
                </a>
                , including the Limited Use requirements, and the{" "}
                <a
                  href="https://developers.google.com/workspace/workspace-api-user-data-developer-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-300 underline font-medium"
                >
                  Google Workspace API User Data and Developer Policy
                </a>
                .
              </div>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">6. Programmatic GDPR &amp; Meta User Data Deletion</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                Under GDPR Articles 17 and 20, merchants and their consumers possess the right to data portability and complete erasure. StarX Flow provides automated API endpoints (<span className="font-mono text-emerald-300 text-sm">/api/gdpr/export</span> and <span className="font-mono text-emerald-300 text-sm">/api/gdpr/delete</span>) allowing instant JSON export and irreversible cascade deletion of personal data (including automatic Google OAuth token revocation and credential erasure), as well as a signed Meta Platform Data Deletion Callback endpoint at <span className="font-mono text-emerald-300 text-sm">https://starx-flow.runs-on.dev/api/meta/data-deletion</span> returning an auditable confirmation code and verification status URL.
              </p>
            </section>

            <section id="connect-apps-push">
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">7. StarX Connect (Remote MCP / OAuth 2.1), Companion Apps &amp; Push Notifications</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal mb-4">
                When you authorize an external AI host or integration through <span className="font-mono text-emerald-300 text-sm">StarX Connect</span> (<span className="font-mono text-emerald-300 text-sm">/api/mcp</span> or <span className="font-mono text-emerald-300 text-sm">/api/developer/v1/*</span>), StarX Flow enforces OAuth 2.1 with mandatory PKCE (<span className="font-mono text-emerald-300 text-sm">S256</span>), short-lived 15-minute access tokens, rotating 30-day refresh tokens, and explicit workspace/scope consent at <span className="font-mono text-emerald-300 text-sm">/oauth/consent</span>. Only data permitted by your granted scopes is accessible to that connected client, and you may revoke any connection at any time in <em>Dashboard → Connect</em>.
              </p>
              <ul className="list-disc pl-6 space-y-2 text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                <li><strong className="text-white">Multi-Platform Clients:</strong> StarX Flow provides Web/PWA, Windows Desktop, Android phone/tablet/foldable, Android TV (Beta, read-only dashboard with QR pairing), and Wear OS (Beta, scoped <span className="font-mono text-emerald-300 text-sm">watch_companion</span> token). Native clients authenticate via unified browser PKCE without storing account passwords locally.</li>
                <li><strong className="text-white">FCM Web Push &amp; Mobile Notifications:</strong> Browser push alerts via <span className="font-mono text-emerald-300 text-sm">/firebase-messaging-sw.js</span> and mobile Firebase Cloud Messaging (FCM) notifications are opt-in and transmit workspace alert routing tokens with sensitive customer details redacted from push payloads.</li>
                <li><strong className="text-white">Reliability Diagnostics:</strong> Android, Android TV, and Wear OS builds bundle Firebase Crashlytics and Performance Monitoring solely to diagnose crashes and latency. Customer conversation bodies and Google Calendar event contents are excluded from diagnostic telemetry.</li>
              </ul>
            </section>

            <section>
              <h2 className="font-editorial text-2xl md:text-3xl font-bold text-white mb-4">8. Contact Security &amp; Privacy Engineering</h2>
              <p className="text-base md:text-lg text-ink-secondary leading-relaxed font-normal">
                For questions regarding this Privacy Policy or to submit compliance, Google user data revocation, or deletion requests, please email our team at{" "}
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
