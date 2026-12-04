"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicClosingBand, PublicHero } from "@/components/PublicStory";

type Category = "All" | "Channels" | "Calendars" | "AI & Billing";

const integrationItems = [
  {
    name: "Website Chat Widget",
    category: "Channels" as const,
    status: "Available",
    summary:
      "Embeddable cross-origin widget (/widget.js) with signed guest continuity and direct Unified Inbox routing.",
    details: "Workspace allowed-origin enforcement and guest turn metering.",
  },
  {
    name: "Resend Email",
    category: "Channels" as const,
    status: "Available",
    summary:
      "Verified inbound email.received webhook ingestion and workspace-scoped staff replies with provider receipts.",
    details: "HMAC webhook signature verification and monthly workspace quota enforcement.",
  },
  {
    name: "WhatsApp Business Cloud API",
    category: "Channels" as const,
    status: "Subject to Meta approval",
    summary:
      "Official Graph API v25.0 integration with Meta Embedded Signup, WABA selection, and voice-note transcription.",
    details: "Requires authorized business assets, permissions, and Meta App Review approval.",
  },
  {
    name: "Instagram Direct & Messenger",
    category: "Channels" as const,
    status: "Subject to Meta approval",
    summary:
      "Connect eligible Instagram professional accounts and Facebook Pages for unified inbox triage.",
    details: "Availability depends on Meta review, Page/IG permissions, and 24-hour window rules.",
  },
  {
    name: "Google Calendar",
    category: "Calendars" as const,
    status: "Available",
    summary:
      "Least-privilege OAuth 2.0 integration reading busy slots and creating, updating, or cancelling synced bookings.",
    details: "AES-256-GCM encrypted refresh tokens and calendar selection per workspace.",
  },
  {
    name: "Microsoft Outlook Calendar",
    category: "Calendars" as const,
    status: "Available",
    summary:
      "Account OAuth flow connecting Microsoft 365 / Outlook calendar availability with StarX Flow appointments.",
    details: "Conflict checking and targeted external cancellation sync.",
  },
  {
    name: "Google Gemini & NVIDIA Inference",
    category: "AI & Billing" as const,
    status: "Available",
    summary:
      "Multi-provider AI runtime powering grounded RAG retrieval, validated tool calls, and Playground simulation.",
    details: "Per-workspace atomic turn admission and automatic staff handoff on quota.",
  },
  {
    name: "Creem Subscriptions",
    category: "AI & Billing" as const,
    status: "Merchant of Record",
    summary:
      "Handles Starter, Growth, and Pro USD subscriptions (monthly and annual) and customer billing portals.",
    details: "Live checkout availability depends on merchant configuration in workspace billing.",
  },
] as const;

const categories: readonly Category[] = ["All", "Channels", "Calendars", "AI & Billing"];

export function IntegrationsClient() {
  const [selected, setSelected] = useState<Category>("All");
  const visible =
    selected === "All"
      ? integrationItems
      : integrationItems.filter((item) => item.category === selected);

  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="Integrations Directory"
        align="center"
        title={
          <>
            Connected to the tools{" "}
            <span className="text-[#A4C7B5] font-normal">you already run.</span>
          </>
        }
        lead="Explore supported customer channels, calendar synchronization providers, AI runtimes, and subscription billing infrastructure."
        showActions={false}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#0D4729] pb-6">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter integrations">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selected === cat}
                  onClick={() => setSelected(cat)}
                  className={`px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    selected === cat
                      ? "bg-[#D6F7E8] text-[#010B06]"
                      : "bg-[#010B06] border border-[#0D4729] text-[#A4C7B5] hover:text-[#FAFAFA]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <p className="text-xs font-mono text-[#A4C7B5]" data-optical-capture="text">
              Showing {visible.length} of {integrationItems.length} integrations
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {visible.map((item) => (
              <article
                key={item.name}
                className="rounded-2xl border border-[#0D4729] bg-[#010B06] p-6 sm:p-7 flex flex-col justify-between gap-5"
                data-optical-capture="box"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#4E9D77]" data-optical-capture="text">
                      {item.category}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                        item.status === "Available" || item.status === "Merchant of Record"
                          ? "border-[#1E623D] bg-[#071D13] text-[#34D399]"
                          : "border-[#4E9D77]/40 bg-[#042515] text-[#D6F7E8]"
                      }`}
                      data-optical-capture="text"
                    >
                      {item.status}
                    </span>
                  </div>
                  <h2 className="text-xl font-medium text-[#FAFAFA] tracking-tight" data-optical-capture="text">
                    {item.name}
                  </h2>
                  <p className="text-sm text-[#E3F3E8] leading-relaxed" data-optical-capture="text">
                    {item.summary}
                  </p>
                </div>
                <p className="text-xs text-[#A4C7B5] pt-4 border-t border-[#0D4729]" data-optical-capture="text">
                  {item.details}
                </p>
              </article>
            ))}
          </div>

          <div className="rounded-2xl border border-[#0D4729] bg-[#010B06] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4" data-optical-capture="box">
            <p className="text-sm text-[#A4C7B5]" data-optical-capture="text">
              Deferred capabilities such as direct Twilio SMS and live PSTN voice telephony remain disabled in production and are not offered on active plans.
            </p>
            <Link href="/security" className="sx-text-action text-xs shrink-0">
              <span>Review data policies</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}
