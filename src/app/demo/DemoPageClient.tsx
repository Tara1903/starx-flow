"use client";

import React, { useState } from "react";
import { CheckCircle, Loader2, ArrowRight, ShieldCheck, Clock } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { demoRequestSchema, submitDemoRequest, type DemoFormValues } from "@/lib/demoRequest";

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
    formState: { errors },
  } = useForm<DemoFormValues>({
    resolver: zodResolver(demoRequestSchema),
    defaultValues: {
      fullName: "",
      workEmail: "",
      phone: "",
      businessName: "",
      businessType: "Beauty & Salons",
      businessSize: "2–5 staff",
      primaryNeed: "WhatsApp AI Booking",
      preferredContact: "email",
      website: "",
      notes: "",
      honeypot: "",
      consent: true,
    },
  });

  const onSubmit = async (data: DemoFormValues) => {
    if (pending.current) return;
    pending.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const submitted = await submitDemoRequest(data);
      setSuccessData(submitted);
    } catch (err: any) {
      setSubmitError(err.message || "Submission failed. Please try again.");
    } finally {
      pending.current = false;
      setIsSubmitting(false);
    }
  };

  if (successData) {
    return (
      <div className="p-6 sm:p-10 rounded-2xl border border-[#34D399]/40 bg-[#071D13] text-center space-y-5">
        <div className="w-14 h-14 rounded-full bg-[#10B981]/15 border border-[#34D399]/50 text-[#34D399] flex items-center justify-center mx-auto">
          <CheckCircle className="w-7 h-7" />
        </div>
        <h2 className="text-2xl font-medium text-[#FAFAFA] tracking-tight">
          Demonstration Request Confirmed
        </h2>
        <p className="text-sm text-[#A4C7B5] leading-relaxed max-w-md mx-auto">
          {successData.message}
        </p>
        <div className="p-3.5 rounded-xl bg-[#010B06] border border-[#0D4729] text-xs text-[#A4C7B5] font-mono inline-block">
          Reference Code: <span className="text-[#D6F7E8] font-semibold">{successData.referenceId}</span>
        </div>
      </div>
    );
  }

  const inputClass =
    "w-full px-3.5 py-2.5 rounded-xl bg-[#010B06] border border-[#1E623D] text-[#FAFAFA] placeholder:text-[#A4C7B5]/55 text-sm outline-none focus:border-[#34D399] focus:ring-1 focus:ring-[#34D399]/40 transition-colors";
  const labelClass =
    "block text-[11px] font-mono text-[#A4C7B5] mb-1.5 uppercase tracking-wider";

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={!ready || isSubmitting} className="min-w-0 space-y-5">
        {submitError && (
          <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-500/40 text-red-300 text-xs font-mono">
            {submitError}
          </div>
        )}

        <input type="text" {...register("honeypot")} className="hidden" tabIndex={-1} autoComplete="off" />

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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

          <div>
            <label htmlFor="demo-businessType" className={labelClass}>
              Industry Vertical <span className="text-[#34D399]">*</span>
            </label>
            <select id="demo-businessType" {...register("businessType")} className={inputClass}>
              <option value="Beauty & Salons">Hair Salons &amp; Beauty Studios</option>
              <option value="Medical & Dental">Dental &amp; Aesthetic Clinics</option>
              <option value="Gyms & Fitness Studios">Gyms &amp; Boutique Fitness</option>
              <option value="Wellness & Spas">Day Spas &amp; Wellness Centers</option>
              <option value="Professional & Trades">Professional Services &amp; Trades</option>
              <option value="Other">Other Service Business</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div>
            <label htmlFor="demo-phone" className={labelClass}>
              Phone / WhatsApp
            </label>
            <input
              id="demo-phone"
              {...register("phone")}
              placeholder="+1 (555) 234-5678"
              aria-invalid={!!errors.phone}
              className={inputClass}
            />
            {errors.phone && (
              <p role="alert" className="text-xs text-red-400 mt-1.5 font-mono">
                {errors.phone.message}
              </p>
            )}
          </div>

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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div>
            <label htmlFor="demo-preferredContact" className={labelClass}>
              Preferred Contact
            </label>
            <select id="demo-preferredContact" {...register("preferredContact")} className={inputClass}>
              <option value="email">Email</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="phone">Phone Call</option>
            </select>
          </div>

          <div>
            <label htmlFor="demo-primaryNeed" className={labelClass}>
              Primary Goal
            </label>
            <select id="demo-primaryNeed" {...register("primaryNeed")} className={inputClass}>
              <option value="WhatsApp AI Booking">Automate WhatsApp bookings</option>
              <option value="Missed Calls & Triage">Eliminate phone tag &amp; FAQ backlog</option>
              <option value="Calendar Double Booking Prevention">Sync Google &amp; Outlook calendars</option>
              <option value="Reduce No-Shows">Automate reminders &amp; follow-ups</option>
              <option value="Multi-Location Routing">Unify multi-location lead routing</option>
            </select>
          </div>
        </div>

        <div className="pt-1">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              {...register("consent")}
              className="mt-1 w-4 h-4 rounded border-[#1E623D] bg-[#010B06] text-[#10B981] focus:ring-[#34D399]/40"
            />
            <span className="text-xs text-[#A4C7B5] leading-relaxed">
              I agree to receive a tailored product demonstration and follow-up from StarX Flow in accordance with the{" "}
              <a href="/privacy" className="text-[#34D399] underline hover:text-[#D6F7E8]" target="_blank" rel="noreferrer">
                Privacy Policy
              </a>
              . We never share your data or send spam.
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
          className="sx-cta-primary w-full cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Scheduling your demonstration...</span>
            </>
          ) : (
            <>
              <span>Request tailored demonstration</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>

        <div className="flex flex-wrap items-center justify-center gap-5 text-[11px] text-[#A4C7B5] pt-1 font-mono">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#34D399]" /> 15-minute walkthrough
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" /> No credit card required
          </span>
        </div>
      </fieldset>
    </form>
  );
}
