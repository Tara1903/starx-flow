"use client";

import React from "react";
import { ArrowRight, Calendar, ShieldCheck, Zap, Sparkles } from "lucide-react";
import { useUIStore } from "../../store/uiStore";
import { SEO_CONFIG } from "@/lib/seoConfig";

export function AboutClient() {
  const openSignup = useUIStore((state) => state.openSignup);

  return (
    <div className="pt-32 lg:pt-40 pb-20 lg:pb-28 min-h-screen relative overflow-hidden bg-canvas text-ink">
      {/* Background Emerald Ambient Glow */}
      <div
        aria-hidden="true"
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[550px] pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at 50% 10%, rgba(40, 223, 160, 0.16) 0%, rgba(16, 185, 129, 0.05) 50%, transparent 80%)",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute bottom-1/4 right-0 w-[600px] h-[600px] pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(16, 185, 129, 0.08) 0%, transparent 70%)",
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        {/* Intro Section */}
        <div className="max-w-4xl mx-auto text-center mb-16 md:mb-24 pt-4 md:pt-8">
          <div className="spatial-pill-badge mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            Our Mission &amp; Purpose
          </div>
          <h1 className="font-editorial text-4xl sm:text-6xl md:text-7xl font-bold tracking-tight text-white mb-8 leading-[1.08]">
            Built for modern <br />
            <span className="text-gradient-emerald">
              hands-on service businesses.
            </span>
          </h1>

          <div className="glass-panel p-8 md:p-14 rounded-[2.5rem] relative border-emerald-400/30 shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_30px_rgba(40,223,160,0.12)]">
            <div className="space-y-6 text-lg md:text-xl text-ink-secondary leading-relaxed font-normal text-left">
              <p className="font-editorial font-bold text-white text-2xl md:text-3xl text-center mb-6 leading-snug">
                &ldquo;We believe service business owners should spend their time serving clients, not answering repetitive phone calls.&rdquo;
              </p>
              <p>
                {SEO_CONFIG.defaultDescription}
              </p>
              <p>
                The platform brings customer messages, appointment booking, calendar sync, CRM, and routine workflows into one workspace for service teams.
              </p>
            </div>
          </div>
        </div>

        {/* Platform Operating Standards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 py-12 mb-24">
          <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center border-emerald-500/20">
            <span className="text-4xl md:text-5xl font-black text-white mb-2 font-mono">
              0%
            </span>
            <span className="text-ink-secondary text-xs tracking-wider uppercase font-mono font-semibold">
              Booking Commissions
            </span>
          </div>
          <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center border-emerald-500/20">
            <span className="text-4xl md:text-5xl font-black text-white mb-2 font-mono">
              100%
            </span>
            <span className="text-ink-secondary text-xs tracking-wider uppercase font-mono font-semibold">
              Client Data Ownership
            </span>
          </div>
          <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center border-emerald-500/20">
            <span className="text-4xl md:text-5xl font-black text-white mb-2 font-mono">
              2-Way
            </span>
            <span className="text-ink-secondary text-xs tracking-wider uppercase font-mono font-semibold">
              Live Calendar Sync
            </span>
          </div>
          <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center border-emerald-400/30 shadow-[0_0_20px_rgba(40,223,160,0.12)]">
            <span className="text-4xl md:text-5xl font-black text-emerald-300 mb-2 font-mono">
              TLS 1.3
            </span>
            <span className="text-emerald-200/80 text-xs tracking-wider uppercase font-mono font-semibold">
              Encrypted Transport &amp; RLS
            </span>
          </div>
        </div>

        {/* Service Business Operations */}
        <div className="glass-panel rounded-[3rem] p-8 md:p-14 mb-24 border-emerald-500/20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 md:gap-16 items-center">
            <div className="order-2 lg:order-1 flex gap-4 h-[350px] sm:h-[450px]">
              <div className="w-1/2 h-full pt-8 md:pt-12">
                <img
                  src="https://images.unsplash.com/photo-1545205597-3d9d02c29597?auto=format&fit=crop&q=80&w=600"
                  alt="Wellness and Yoga Studio"
                  width={600}
                  height={400}
                  loading="lazy"
                  className="w-full h-full object-cover rounded-[2rem] opacity-75 border border-emerald-400/25 filter grayscale hover:grayscale-0 transition-all duration-500 shadow-xl"
                />
              </div>
              <div className="w-1/2 h-full pb-8 md:pb-12">
                <img
                  src="https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&q=80&w=600"
                  alt="Clinic Treatment Session"
                  width={600}
                  height={400}
                  loading="lazy"
                  className="w-full h-full object-cover rounded-[2rem] opacity-75 border border-emerald-400/25 filter grayscale hover:grayscale-0 transition-all duration-500 shadow-xl"
                />
              </div>
            </div>
            <div className="order-1 lg:order-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 text-xs font-mono tracking-wider text-emerald-300 uppercase mb-6">
                Service Business Operations
              </div>
              <h2 className="font-editorial text-3xl lg:text-5xl font-bold text-white mb-6 md:mb-8 tracking-tight leading-tight">
                From the first inquiry <span className="text-gradient-emerald">to the next appointment.</span>
              </h2>
              <div className="space-y-4 md:space-y-6 text-base md:text-lg text-ink-secondary font-normal leading-relaxed">
                <p>
                  When teams are with clients, messages and booking requests can pile up. StarX Flow helps them answer common questions and capture appointment requests through the channels customers already use.
                </p>
                <p>
                  The AI receptionist checks calendar availability before booking. Teams can connect Google Calendar or Microsoft Outlook and keep track of conversations in a shared inbox.
                </p>
                <p>
                  Customer records and workflow automation help staff follow up after the appointment and take over conversations that need their attention.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Merchant Trust and Values Section */}
        <div className="mb-28">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <div className="spatial-pill-badge mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              Core Principles
            </div>
            <h2 className="font-editorial text-3xl md:text-5xl font-bold text-white tracking-tight">
              Designed for reliability and trust.
            </h2>
            <p className="text-ink-secondary text-lg mt-4 font-normal">
              Service business operations demand perfect scheduling and absolute dependability. Here is how StarX Flow delivers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            <div className="glass-panel glass-panel-hover rounded-[2rem] p-8 md:p-10 border-emerald-500/20 group">
              <div className="w-12 h-12 bg-emerald-500/15 rounded-2xl flex items-center justify-center text-emerald-300 mb-6 border border-emerald-400/30 group-hover:scale-105 transition-transform shadow-[0_0_15px_rgba(40,223,160,0.15)]">
                <ShieldCheck size={24} />
              </div>
              <h3 className="font-editorial text-xl font-bold text-white mb-4">Enterprise Security &amp; Tenant Isolation</h3>
              <p className="text-ink-secondary text-sm leading-relaxed font-normal">
                Client records and appointments are isolated via PostgreSQL Row Level Security (RLS), transmitted over TLS 1.3, and encrypted at rest with AES-256.
              </p>
            </div>

            <div className="glass-panel glass-panel-hover rounded-[2rem] p-8 md:p-10 border-emerald-500/20 group">
              <div className="w-12 h-12 bg-emerald-500/15 rounded-2xl flex items-center justify-center text-emerald-300 mb-6 border border-emerald-400/30 group-hover:scale-105 transition-transform shadow-[0_0_15px_rgba(40,223,160,0.15)]">
                <Calendar size={24} />
              </div>
              <h3 className="font-editorial text-xl font-bold text-white mb-4">Engineered Concurrency Locking</h3>
              <p className="text-ink-secondary text-sm leading-relaxed font-normal">
                Two-way calendar synchronization with Google Calendar and Microsoft Outlook, backed by PostgreSQL exclusion constraint locks to eliminate double-bookings.
              </p>
            </div>

            <div className="glass-panel glass-panel-hover rounded-[2rem] p-8 md:p-10 border-emerald-500/20 group">
              <div className="w-12 h-12 bg-emerald-500/15 rounded-2xl flex items-center justify-center text-emerald-300 mb-6 border border-emerald-400/30 group-hover:scale-105 transition-transform shadow-[0_0_15px_rgba(40,223,160,0.15)]">
                <Zap size={24} />
              </div>
              <h3 className="font-editorial text-xl font-bold text-white mb-4">Real-Time Conversational Booking</h3>
              <p className="text-ink-secondary text-sm leading-relaxed font-normal">
                Our conversational receptionist engages WhatsApp and Instagram inquiries instantly at peak intent, qualifying leads and locking in slots in seconds.
              </p>
            </div>
          </div>
        </div>

        {/* CTA Section */}
        <div className="glass-panel max-w-5xl mx-auto rounded-[2.5rem] p-10 sm:p-16 text-center mb-8 border-emerald-400/30 shadow-[0_20px_50px_rgba(0,0,0,0.9),0_0_30px_rgba(40,223,160,0.15)]">
          <h2 className="font-editorial text-3xl sm:text-5xl font-bold text-white mb-5 tracking-tight leading-tight">
            Stop losing leads to unanswered phone calls.
          </h2>
          <p className="text-lg text-ink-secondary max-w-2xl mx-auto mb-9 font-normal leading-relaxed">
            Take minutes to set up, plug in your booking calendars, and let StarX Flow put your client bookings and WhatsApp customer care on autopilot.
          </p>
          <button
            type="button"
            onClick={openSignup}
            className="spatial-btn-primary"
          >
            Start Automating Free
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
