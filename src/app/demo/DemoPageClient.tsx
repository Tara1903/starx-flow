"use client";

import React, { useState } from "react";
import { CheckCircle, Loader2, ArrowRight } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { demoRequestSchema, submitDemoRequest, type DemoFormValues } from "@/lib/demoRequest";
import { IndustrySelector } from "@/components/industries/IndustrySelector";

export function DemoPageClient() {
  const [ready, setReady] = useState(false);
  React.useEffect(() => setReady(true), []);
  const pending = React.useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{ referenceId: string; message: string } | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<DemoFormValues>({
    resolver: zodResolver(demoRequestSchema),
    defaultValues: {
      fullName: "",
      workEmail: "",
      phone: "",
      businessName: "",
      businessType: "Hair Salon",
      businessSize: "2–5 staff",
      primaryNeed: "Web Chat & Booking Automation",
      preferredContact: "email",
      website: "",
      notes: "",
      honeypot: "",
      consent: false,
    },
  });

  const preferredContact = watch("preferredContact");
  const phoneRequired = preferredContact !== "email";

  const onSubmit = async (data: DemoFormValues) => {
    if (pending.current) return;
    pending.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const submitted = await submitDemoRequest(data);
      setSuccessData(submitted);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Submission failed. Please try again.";
      setSubmitError(msg);
    } finally {
      pending.current = false;
      setIsSubmitting(false);
    }
  };

  if (successData) {
    return (
      <div className="p-6 sm:p-10 rounded-2xl border border-white/15 bg-black/45 text-center space-y-5" role="status" aria-live="polite">
        <div className="w-14 h-14 rounded-full bg-[#176B50]/25 border border-[#34D399]/50 text-[#34D399] flex items-center justify-center mx-auto">
          <CheckCircle className="w-7 h-7" aria-hidden="true" />
        </div>
        <h2 className="text-2xl font-medium text-white tracking-tight">
          Demonstration Request Received
        </h2>
        <p className="text-sm leading-relaxed max-w-md mx-auto" style={{ color: "#CBD5E1" }}>
          {successData.message} Our onboarding team will coordinate your walkthrough window via your selected contact method.
        </p>
        <div
          className="p-3.5 rounded-xl bg-black/60 border border-white/15 text-xs inline-block"
          style={{ fontFamily: "var(--font-sx-mono), monospace", color: "#A5E8CF" }}
        >
          Reference Code: <span className="text-white font-semibold">{successData.referenceId}</span>
        </div>
        <div>
          <button
            type="button"
            onClick={() => {
              setSuccessData(null);
              reset();
            }}
            className="text-xs text-[#A5E8CF] hover:text-[#34D399] underline cursor-pointer"
          >
            Submit another request
          </button>
        </div>
      </div>
    );
  }

  const inputClass =
    "w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 text-white placeholder:text-zinc-500 text-base sm:text-sm outline-none focus:border-[#34D399] focus:ring-1 focus:ring-[#34D399]/35 transition-colors";
  const labelClass =
    "block text-[11px] font-mono text-zinc-400 mb-1.5 uppercase tracking-wider";

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate>
      <fieldset disabled={!ready || isSubmitting} className="min-w-0 space-y-6">
        {submitError && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs font-mono">
            {submitError}
          </div>
        )}

        <input type="text" {...register("honeypot")} className="hidden" tabIndex={-1} autoComplete="off" />

        {/* Group 1 — Essential Identity */}
        <div className="space-y-4">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[#F2D6A0] border-b border-white/10 pb-2">
            01 · Contact details
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="demo-fullName" className={labelClass}>
                Your Full Name <span className="text-[#34D399]">*</span>
              </label>
              <input
                id="demo-fullName"
                {...register("fullName")}
                placeholder="Alex Morgan"
                aria-invalid={!!errors.fullName}
                className={inputClass}
              />
              {errors.fullName && (
                <p role="alert" className="text-xs text-red-400 mt-1.5 font-mono">
                  {errors.fullName.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="demo-workEmail" className={labelClass}>
                Work Email Address <span className="text-[#34D399]">*</span>
              </label>
              <input
                id="demo-workEmail"
                {...register("workEmail")}
                type="email"
                placeholder="alex@northsidestudio.com"
                aria-invalid={!!errors.workEmail}
                className={inputClass}
              />
              {errors.workEmail && (
                <p role="alert" className="text-xs text-red-400 mt-1.5 font-mono">
                  {errors.workEmail.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div>
              <label htmlFor="demo-businessName" className={labelClass}>
                Business Name <span className="text-[#34D399]">*</span>
              </label>
              <input
                id="demo-businessName"
                {...register("businessName")}
                placeholder="Northside Studio & Co."
                aria-invalid={!!errors.businessName}
                className={inputClass}
              />
              {errors.businessName && (
                <p role="alert" className="text-xs text-red-400 mt-1.5 font-mono">
                  {errors.businessName.message}
                </p>
              )}
            </div>

            <div className="bp-demo-selector">
              <IndustrySelector
                id="demo-businessType"
                name="businessType"
                label="Industry Vertical"
                required
                value={watch("businessType") || "Hair Salon"}
                mode="public"
                variant="spatial"
                error={errors.businessType?.message}
                onChange={(sel) => {
                  setValue("businessType", sel.value, { shouldValidate: true });
                }}
              />
            </div>
          </div>
        </div>

        {/* Group 2 — Operational Fit */}
        <div className="space-y-4">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[#67E8F9] border-b border-white/10 pb-2">
            02 · Team &amp; workflow focus
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div>
              <label htmlFor="demo-preferredContact" className={labelClass}>
                Preferred Contact
              </label>
              <select id="demo-preferredContact" {...register("preferredContact")} className={inputClass}>
                <option value="email">Email</option>
                <option value="phone">Phone Call</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
            </div>

            <div>
              <label htmlFor="demo-phone" className={labelClass}>
                Phone / WhatsApp {phoneRequired ? <span className="text-[#34D399]">*</span> : "(Optional)"}
              </label>
              <input
                id="demo-phone"
                {...register("phone")}
                placeholder="+1 (555) 234-5678"
                aria-invalid={!!errors.phone}
                aria-required={phoneRequired}
                className={inputClass}
              />
              {phoneRequired && !errors.phone && (
                <p className="text-[11px] text-[#A5E8CF] mt-1 font-mono">
                  Required when requesting {preferredContact === "whatsapp" ? "WhatsApp" : "Phone Call"} follow-up.
                </p>
              )}
              {errors.phone && (
                <p role="alert" className="text-xs text-red-400 mt-1.5 font-mono">
                  {errors.phone.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div>
              <label htmlFor="demo-businessSize" className={labelClass}>
                Team Size
              </label>
              <select id="demo-businessSize" {...register("businessSize")} className={inputClass}>
                <option value="Solo (1 staff)">Solo Operator (1 staff)</option>
                <option value="2–5 staff">Small Team (2–5 staff)</option>
                <option value="6–15 staff">Growing Team (6–15 staff)</option>
                <option value="16+ staff">Multi-Location (16+ staff)</option>
              </select>
            </div>

            <div>
              <label htmlFor="demo-primaryNeed" className={labelClass}>
                Primary Goal
              </label>
              <select id="demo-primaryNeed" {...register("primaryNeed")} className={inputClass}>
                <option value="Web Chat & Booking Automation">24/7 Web Chat &amp; Auto-Booking</option>
                <option value="Calendar Double Booking Prevention">Sync Google &amp; Outlook Calendars</option>
                <option value="Inbox & FAQ Triage">Unify Client Inbox &amp; FAQ Triage</option>
                <option value="Reduce No-Shows">Automate Reminders &amp; Intake Waivers</option>
                <option value="Multi-Location Routing">Multi-Location Lead Routing</option>
                <option value="WhatsApp AI Booking">WhatsApp Booking (Meta Approval Pending)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Group 3 — Explicit Confirmation */}
        <div className="space-y-4 pt-1 border-t border-white/10">
          <div>
            <label className="flex items-start gap-3 cursor-pointer pt-2">
              <input
                id="demo-consent"
                type="checkbox"
                {...register("consent")}
                aria-invalid={!!errors.consent}
                className="mt-0.5 w-4 h-4 rounded border-white/30 bg-black text-[#34D399] accent-[#34D399] focus:ring-[#34D399]/40"
              />
              <span className="text-xs leading-relaxed" style={{ color: "#A1A1AA" }}>
                I agree to receive a tailored product demonstration and follow-up from StarX Flow in accordance with the{" "}
                <a href="/privacy" className="text-[#A5E8CF] underline hover:text-[#34D399]" target="_blank" rel="noreferrer">
                  Privacy Policy
                </a>
                .
              </span>
            </label>
            {errors.consent && (
              <p role="alert" className="text-xs text-red-400 mt-1.5 font-mono">
                {errors.consent.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[46px] rounded-xl bg-[#34D399] text-[#06070B] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#6EE7B7] transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Submitting request...</span>
              </>
            ) : (
              <>
                <span>Request tailored demonstration</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
