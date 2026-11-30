"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Instagram, Mail, Calendar, Check } from "lucide-react";

const WAVEFORM_HEIGHTS = [
  10, 14, 22, 16, 28, 36, 20, 12,
  12, 20, 36, 28, 16, 22, 14, 10,
];

function StarXCoreTile({ size = "md" }: { size?: "md" | "sm" }) {
  const dim = size === "md" ? "w-14 h-14 rounded-2xl" : "w-11 h-11 rounded-xl";
  const iconDim = size === "md" ? "w-6 h-6" : "w-5 h-5";
  return (
    <div
      className={`${dim} relative flex items-center justify-center shrink-0`}
      style={{
        background: "linear-gradient(135deg, #6ee7b7 0%, #28DFA0 45%, #0ea974 100%)",
        boxShadow:
          "0 0 28px rgba(40, 223, 160, 0.48), inset 0 1.5px 2px rgba(255, 255, 255, 0.65)",
      }}
    >
      <svg className={`${iconDim} text-[#032114]`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3V21M3 12H21M5.6 5.6L18.4 18.4M18.4 5.6L5.6 18.4"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function HowItWorksFlowSection() {
  const prefersReduced = useReducedMotion();

  return (
    <section
      id="scene-how-it-works"
      aria-labelledby="how-it-works-flow-heading"
      className="content-defer-fold relative py-20 px-4 sm:px-6 lg:px-8 overflow-hidden"
    >
      {/* Subtle Sanctuary Environment Backdrop Highlighting Capability Pedestals */}
      <img
        src="/assets/starx_clean_env.webp"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-[50%_76%] opacity-[0.26]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(2, 11, 8, 0.96) 0%, rgba(2, 12, 8, 0.62) 45%, rgba(2, 11, 8, 0.96) 100%)",
        }}
      />

      <div className="relative z-10 max-w-6xl mx-auto">
        {/* Section Header */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0.9, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl mb-10 sm:mb-12"
        >
          <div className="flex items-center gap-3 text-[11px] font-mono tracking-[0.2em] uppercase text-emerald-300/90 mb-3">
            <span>03 / HOW IT WORKS</span>
            <span className="inline-block w-8 h-px bg-emerald-400/50" aria-hidden="true" />
          </div>

          <h2
            id="how-it-works-flow-heading"
            className="text-4xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.04] text-white"
          >
            <span className="block">Three steps.</span>
            <span className="block text-[#28DFA0]">One smooth flow.</span>
          </h2>

          <p className="mt-3.5 text-sm sm:text-base text-zinc-300/85 leading-relaxed">
            From your first customer message to the next confirmed appointment.
          </p>
        </motion.div>

        {/* Three Spatial Liquid Glass Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* STEP 01: CONNECT */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0.92, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.55, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="spatial-glass-card rounded-3xl p-7 flex flex-col justify-between min-h-[296px] border border-emerald-400/20 group"
          >
            <div className="relative z-10 text-xs font-mono text-emerald-300/75 tabular-nums">01</div>

            {/* Orbiting Communication Channels around StarX Core */}
            <div className="relative z-10 h-36 flex items-center justify-center my-2">
              {/* Tilted Ellipse Track */}
              <svg
                aria-hidden="true"
                viewBox="0 0 220 120"
                className="w-52 h-28 pointer-events-none"
                fill="none"
              >
                <ellipse
                  cx="110"
                  cy="60"
                  rx="82"
                  ry="40"
                  transform="rotate(-14 110 60)"
                  stroke="#34d399"
                  strokeOpacity="0.24"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
              </svg>

              <div className="absolute inset-0 flex items-center justify-center">
                <StarXCoreTile />
              </div>

              {/* WhatsApp Orbit Node */}
              <div
                aria-label="WhatsApp integration"
                title="WhatsApp"
                className="sx-hiw-orbit-node sx-hiw-orbit-0 absolute w-8 h-8 rounded-xl bg-[#072418]/90 border border-emerald-400/40 flex items-center justify-center text-[#34d399] shadow-[0_0_14px_rgba(40,223,160,0.22)]"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 6.45 17.5 2 12.04 2Z" />
                </svg>
              </div>

              {/* Instagram Orbit Node */}
              <div
                aria-label="Instagram integration"
                title="Instagram"
                className="sx-hiw-orbit-node sx-hiw-orbit-1 absolute w-8 h-8 rounded-xl bg-[#072418]/90 border border-emerald-400/40 flex items-center justify-center text-[#6ee7b7] shadow-[0_0_14px_rgba(40,223,160,0.2)]"
              >
                <Instagram className="w-3.5 h-3.5" />
              </div>

              {/* Email Orbit Node */}
              <div
                aria-label="Email integration"
                title="Email"
                className="sx-hiw-orbit-node sx-hiw-orbit-2 absolute w-8 h-8 rounded-xl bg-[#072418]/90 border border-emerald-400/40 flex items-center justify-center text-emerald-200 shadow-[0_0_14px_rgba(40,223,160,0.18)]"
              >
                <Mail className="w-3.5 h-3.5" />
              </div>

              {/* Calendar Orbit Node */}
              <div
                aria-label="Calendar integration"
                title="Calendar"
                className="sx-hiw-orbit-node sx-hiw-orbit-3 absolute w-8 h-8 rounded-xl bg-[#072418]/90 border border-emerald-400/40 flex items-center justify-center text-[#34d399] shadow-[0_0_14px_rgba(40,223,160,0.22)]"
              >
                <Calendar className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="relative z-10">
              <h3 className="text-lg font-semibold text-white">Connect</h3>
              <p className="text-xs sm:text-sm text-zinc-300/80 mt-1.5 leading-relaxed">
                Bring your business communication and calendar together.
              </p>
            </div>
          </motion.div>

          {/* STEP 02: CONFIGURE */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0.92, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.55, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="spatial-glass-card rounded-3xl p-7 flex flex-col justify-between min-h-[296px] border border-emerald-400/20 group"
          >
            <div className="relative z-10 text-xs font-mono text-emerald-300/75 tabular-nums">02</div>

            {/* Animated Emerald Waveform Flanking the StarX AI Core */}
            <div className="relative z-10 h-36 flex items-center justify-center gap-1.5 my-2 px-1">
              <div className="flex items-center gap-1">
                {WAVEFORM_HEIGHTS.slice(0, 8).map((h, i) => (
                  <span
                    key={`wl-${i}`}
                    className="sx-hiw-wave-bar w-1 rounded-full bg-gradient-to-b from-[#6ee7b7] via-[#28DFA0] to-[#059669]"
                    style={{
                      height: `${h}px`,
                      animationDelay: `${i * 0.11}s`,
                    }}
                  />
                ))}
              </div>

              <div className="mx-1.5">
                <StarXCoreTile />
              </div>

              <div className="flex items-center gap-1">
                {WAVEFORM_HEIGHTS.slice(8).map((h, i) => (
                  <span
                    key={`wr-${i}`}
                    className="sx-hiw-wave-bar w-1 rounded-full bg-gradient-to-b from-[#6ee7b7] via-[#28DFA0] to-[#059669]"
                    style={{
                      height: `${h}px`,
                      animationDelay: `${(i + 8) * 0.11}s`,
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="relative z-10">
              <h3 className="text-lg font-semibold text-white">Configure</h3>
              <p className="text-xs sm:text-sm text-zinc-300/80 mt-1.5 leading-relaxed">
                Set your services, availability and the knowledge your AI should use.
              </p>
            </div>
          </motion.div>

          {/* STEP 03: GO LIVE */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0.92, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.55, delay: 0.23, ease: [0.16, 1, 0.3, 1] }}
            className="spatial-glass-card rounded-3xl p-7 flex flex-col justify-between min-h-[296px] border border-emerald-400/20 group"
          >
            <div className="relative z-10 text-xs font-mono text-emerald-300/75 tabular-nums">03</div>

            {/* Animated Booking Confirmed Glass Sub-Card */}
            <div className="relative z-10 h-36 flex items-center justify-center my-2">
              <div className="sx-hiw-confirm-card w-full max-w-[235px] rounded-2xl px-5 py-4 bg-[#051a11]/85 border border-emerald-400/30 shadow-[0_14px_32px_rgba(0,0,0,0.55),0_0_24px_rgba(40,223,160,0.14)] text-center">
                <div className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#28DFA0] text-[#032014] mb-2.5 shadow-[0_0_20px_rgba(40,223,160,0.55)]">
                  <span
                    aria-hidden="true"
                    className="sx-hiw-pulse-ring absolute inset-0 rounded-full border border-[#6ee7b7]"
                  />
                  <Check className="w-4 h-4 stroke-[2.8]" />
                </div>
                <div className="text-xs sm:text-sm font-semibold text-white">Booking confirmed</div>
                <div className="text-[11px] text-emerald-200/75 mt-0.5">You&apos;re in flow.</div>
              </div>
            </div>

            <div className="relative z-10">
              <h3 className="text-lg font-semibold text-white">Go live</h3>
              <p className="text-xs sm:text-sm text-zinc-300/80 mt-1.5 leading-relaxed">
                Let your intelligent front desk handle everyday conversations.
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
