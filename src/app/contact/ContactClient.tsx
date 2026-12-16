"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, CheckCircle2, Copy, Loader2, Mail, MessageSquare } from "lucide-react";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

export function ContactClient() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("Product & Workspace Architecture");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; message?: string }>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { name?: string; email?: string; message?: string } = {};
    if (!name.trim()) nextErrors.name = "Please enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Please enter a valid work email address.";
    }
    if (message.trim().length < 8) {
      nextErrors.message = "Please enter at least a short sentence describing your request.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Please review the highlighted fields before continuing.");
      return;
    }

    setFieldErrors({});
    setError(null);
    setIsSubmitting(true);
    window.setTimeout(() => {
      setIsSubmitting(false);
      setSubmitted(true);
    }, 180);
  };

  const formattedBody = `Name: ${name.trim()}\nEmail: ${email.trim()}\nTopic: ${topic}\n\n${message.trim()}`;
  const prefilledMailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    `[StarX Flow · ${topic}] Enquiry from ${name.trim()}`,
  )}&body=${encodeURIComponent(formattedBody)}`;

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(`To: ${SUPPORT_EMAIL}\nSubject: [StarX Flow · ${topic}]\n\n${formattedBody}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const inputClass =
    "w-full min-h-[44px] rounded-lg px-3.5 text-sm text-[#F8FAFC] border border-white/15 bg-black/45 placeholder:text-zinc-500 outline-none focus:border-[#34D399] focus:ring-1 focus:ring-[#34D399]/40 transition-colors";

  return (
    <div data-surface="dark" className="bp-page bp-contact-linear pt-28 pb-32 sm:pt-36 sm:pb-28 px-5 sm:px-8">
      <div className="max-w-[1140px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
        {/* 11A — Linear Left Editorial Rail (~42%: Title & Hairline-Divided Channels) */}
        <div className="lg:col-span-5 space-y-8">
          <header className="space-y-4">
            <p
              style={{
                margin: 0,
                fontFamily: "var(--font-sx-mono), monospace",
                fontSize: "11px",
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: "#67E8F9",
              }}
            >
              Contact
            </p>
            <h1
              style={{
                margin: 0,
                fontSize: "clamp(36px, 4.4vw, 54px)",
                fontWeight: 500,
                lineHeight: 1.05,
                letterSpacing: "-0.03em",
                color: "#F8FAFC",
              }}
            >
              How can we help?
            </h1>
            <p style={{ margin: 0, fontSize: "16px", lineHeight: 1.6, color: "#CBD5E1" }}>
              Reach the StarX Flow engineering and onboarding team for architecture guidance, workspace support, or guided walkthroughs.
            </p>
          </header>

          {/* Hairline-divided Linear rows */}
          <div className="divide-y divide-white/10 border-t border-b border-white/10">
            <div className="py-5 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#F8FAFC]">
                <MessageSquare size={14} color="#34D399" aria-hidden="true" />
                <span>Product &amp; Walkthroughs</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: "#94A3B8" }}>
                Request a 15-minute live walkthrough of Unified Inbox, industry AI presets, and conflict-locked booking.
              </p>
              <Link
                href="/demo"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#34D399] hover:underline"
                style={{ textDecoration: "none" }}
              >
                <span>Schedule a demo</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>

            <div className="py-5 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#F8FAFC]">
                <Mail size={14} color="#67E8F9" aria-hidden="true" />
                <span>Direct Technical Support</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: "#94A3B8" }}>
                Active workspace questions, Creem subscriptions, Google Calendar sync, or privacy requests.
              </p>
              <a
                href={getSupportMailto("Direct Contact")}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#67E8F9] hover:underline"
                style={{ textDecoration: "none" }}
              >
                <span>{SUPPORT_EMAIL}</span>
                <ArrowRight size={13} aria-hidden="true" />
              </a>
            </div>
          </div>

          <ul
            className="space-y-3 text-sm"
            style={{ color: "#CBD5E1", listStyle: "none", padding: 0, margin: 0 }}
          >
            <li className="flex items-center justify-between gap-4 border-b border-white/10 pb-2.5">
              <span className="text-xs uppercase tracking-wider text-zinc-400">Security &amp; Privacy</span>
              <Link href="/security" className="text-xs text-[#F8FAFC] hover:text-[#67E8F9] hover:underline">
                Review architecture →
              </Link>
            </li>
            <li className="flex items-center justify-between gap-4">
              <span className="text-xs uppercase tracking-wider text-zinc-400">Plans &amp; Billing</span>
              <Link href="/pricing" className="text-xs text-[#F8FAFC] hover:text-[#34D399] hover:underline">
                Compare tiers →
              </Link>
            </li>
          </ul>
        </div>

        {/* 11B — Linear Elevated Split Inquiry Form (~54%) */}
        <div
          className="lg:col-span-7 bp-contact-card rounded-2xl p-6 sm:p-8 lg:sticky lg:top-28 border border-white/10"
          style={{
            background: "linear-gradient(160deg, #11131A 0%, #0D0F14 100%)",
            boxShadow: "0 20px 56px rgba(0, 0, 0, 0.58)",
          }}
        >
          {submitted ? (
            <div className="space-y-5 py-2" role="status" aria-live="polite">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="inline-flex items-center gap-2 text-base font-medium text-[#F8FAFC]">
                  <CheckCircle2 size={20} color="#34D399" aria-hidden="true" />
                  <span>Email draft prepared — open your email app to send</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-[#34D399]/15 text-[#A5E8CF] shrink-0">
                  Draft ready · Not sent
                </span>
              </div>

              <p className="text-sm leading-relaxed text-zinc-300">
                Thank you, <strong className="text-white">{name}</strong>. Your message has been formatted below for{" "}
                <strong className="text-white">{SUPPORT_EMAIL}</strong>. Nothing is transmitted automatically from this page—open your email app or copy the draft to send it.
              </p>

              {/* Ticket Preview Box */}
              <div className="rounded-xl border border-white/10 bg-black/45 p-4 space-y-2 text-xs">
                <div className="flex justify-between gap-2 text-zinc-400 font-mono">
                  <span>TOPIC: {topic}</span>
                  <span>FROM: {email}</span>
                </div>
                <p className="text-zinc-100 leading-relaxed whitespace-pre-wrap m-0 pt-2 border-t border-white/10">
                  {message}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={prefilledMailto}
                  className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 min-h-[42px] text-xs font-semibold bg-[#34D399] text-[#06070B] hover:bg-[#6EE7B7] transition-colors"
                  style={{ textDecoration: "none" }}
                >
                  <span>Open in email app to send</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 min-h-[42px] text-xs font-medium border border-white/15 bg-white/5 text-white hover:border-[#67E8F9]/60 transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check size={14} color="#34D399" aria-hidden="true" />
                      <span>Copied draft</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} aria-hidden="true" />
                      <span>Copy email draft</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setName("");
                    setEmail("");
                    setMessage("");
                    setFieldErrors({});
                    setCopied(false);
                  }}
                  className="text-xs text-zinc-400 underline hover:text-white cursor-pointer ml-auto"
                >
                  Draft another enquiry
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <h2 className="text-lg font-medium text-[#EFF8F3]">Prepare a direct enquiry</h2>
                <p className="text-xs mt-1 text-[#C6D5CD]">
                  Target response within 1 business day (Mon–Fri, best effort). Active workspace issues may email directly.
                </p>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-xs rounded-lg p-3 border"
                  style={{
                    color: "#fecaca",
                    borderColor: "rgba(248, 113, 113, 0.45)",
                    background: "rgba(127, 29, 29, 0.35)",
                  }}
                >
                  {error}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#EFF8F3]">
                    Your name *
                  </span>
                  <input
                    type="text"
                    value={name}
                    aria-invalid={Boolean(fieldErrors.name)}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                    }}
                    placeholder="Alex Morgan"
                    className={inputClass}
                  />
                  {fieldErrors.name && <span className="block text-[11px] text-red-300">{fieldErrors.name}</span>}
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#EFF8F3]">
                    Work email *
                  </span>
                  <input
                    type="email"
                    value={email}
                    aria-invalid={Boolean(fieldErrors.email)}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                    }}
                    placeholder="alex@company.com"
                    className={inputClass}
                  />
                  {fieldErrors.email && <span className="block text-[11px] text-red-300">{fieldErrors.email}</span>}
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#EFF8F3]">
                  Topic
                </span>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className={inputClass}
                >
                  <option value="Product & Workspace Architecture">Product &amp; Workspace Architecture</option>
                  <option value="Pricing & Subscriptions">Pricing &amp; Subscriptions</option>
                  <option value="Security & Compliance">Security &amp; Compliance</option>
                  <option value="General Enquiry">General Enquiry</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#EFF8F3]">
                  Message *
                </span>
                <textarea
                  rows={5}
                  value={message}
                  aria-invalid={Boolean(fieldErrors.message)}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (fieldErrors.message) setFieldErrors((p) => ({ ...p, message: undefined }));
                  }}
                  placeholder="Share your service workflow requirements, team size, or question..."
                  className="w-full rounded-lg p-3.5 text-sm text-[#F8FAFC] border border-white/15 bg-black/45 placeholder:text-zinc-500 outline-none focus:border-[#34D399] focus:ring-1 focus:ring-[#34D399]/40 transition-colors"
                />
                {fieldErrors.message && <span className="block text-[11px] text-red-300">{fieldErrors.message}</span>}
              </label>

              <div className="space-y-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg px-6 py-2.5 min-h-[44px] text-sm font-semibold bg-[#34D399] text-[#06070B] hover:bg-[#6EE7B7] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                      <span>Preparing draft...</span>
                    </>
                  ) : (
                    <>
                      <span>Prepare email draft</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </>
                  )}
                </button>
                <p className="text-[11px] text-zinc-400">
                  Prepares a formatted mail draft for your email app or clipboard—nothing is dispatched automatically without your mail client.
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
