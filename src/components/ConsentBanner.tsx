"use client";

import { useState, useEffect } from "react";
import { needsConsentPrompt, setConsent } from "../services/consent";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";

/**
 * StarX OS — Cookie Consent Banner
 * Docked cleanly above mobile bottom navigation and revealed only after scroll engagement
 * or an idle delay so initial Hero above-the-fold controls stay unobstructed.
 */
export function ConsentBanner() {
  const [visible, setVisible] = useState(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!needsConsentPrompt()) return;

    let shown = false;
    const reveal = () => {
      if (!shown && needsConsentPrompt()) {
        shown = true;
        setVisible(true);
      }
    };

    const isNarrowMobile = window.innerWidth < 640;
    const timer = window.setTimeout(reveal, isNarrowMobile ? 4200 : 1400);

    const onScroll = () => {
      if (window.scrollY > 120) {
        reveal();
        window.removeEventListener("scroll", onScroll);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    const banner = document.getElementById("consent-banner");
    if (!banner) return;
    const measure = () => document.documentElement.style.setProperty("--bp-consent-height", `${banner.offsetHeight}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(banner);
    measure();
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--bp-consent-height");
    };
  }, [visible]);

  const handleAcceptAll = () => {
    setConsent(true);
    setVisible(false);
  };

  const handleEssentialOnly = () => {
    setConsent(false);
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          id="consent-banner"
          role="region"
          aria-label="Cookie consent"
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 18 }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.24 }}
          className="fixed bottom-[calc(4.85rem+env(safe-area-inset-bottom))] sm:bottom-3 left-0 right-0 sm:right-auto sm:left-4 z-[9990] px-3 sm:px-0 sm:max-w-[390px] pointer-events-none"
        >
          <div
            className="mx-auto sm:mx-0 rounded-2xl border border-[#294038] px-3 py-2.5 sm:px-4 sm:py-3 shadow-[0_20px_54px_rgba(5,9,8,0.86),inset_0_1px_0_rgba(165,232,207,0.16)] pointer-events-auto"
            style={{
              backgroundColor: "rgba(11, 21, 17, 0.94)",
              WebkitBackdropFilter: "blur(14px) saturate(140%)",
              backdropFilter: "blur(14px) saturate(140%)",
            }}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1 min-w-0">
                <p className="text-[11.5px] sm:text-xs font-semibold text-[#EFF8F3] leading-snug">
                  Cookies keep auth &amp; security active.{" "}
                  <a
                    href="/privacy"
                    className="text-[#34D399] font-normal underline underline-offset-2 hover:text-[#A5E8CF] transition-colors"
                  >
                    Privacy Policy
                  </a>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  id="consent-essential-only"
                  type="button"
                  onClick={handleEssentialOnly}
                  className="rounded-full border border-[#294038] bg-[#14231E]/80 px-3 py-1.5 min-h-[36px] text-[11px] font-medium text-[#EFF8F3] transition-colors hover:border-[#A5E8CF]/45 cursor-pointer"
                >
                  Essential Only
                </button>
                <button
                  id="consent-accept-all"
                  type="button"
                  onClick={handleAcceptAll}
                  className="rounded-full bg-[#34D399] px-3.5 py-1.5 min-h-[36px] text-[11px] font-semibold text-[#050908] transition-colors hover:bg-[#6EE7B7] cursor-pointer"
                >
                  Accept All
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
