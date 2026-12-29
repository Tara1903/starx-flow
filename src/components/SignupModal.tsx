"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { LiquidGlassOTPModalView } from "./ui/OTPInput";
import {
  X,
  ArrowRight,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  KeyRound,
  Compass,
  Fingerprint,
} from "lucide-react";
import { validateStrongPassword } from "../lib/auth/passwordStrength";
import { cn } from "../lib/utils";
import { useAuthStore } from "../store/authStore";
import { useUIStore } from "../store/uiStore";
import { useShield } from "../lib/shield";

interface SignupModalProps {
  onClose?: () => void;
  isStandalone?: boolean;
  defaultMode?: "login" | "signup";
  defaultLoginMethod?: "password" | "otp";
  returnUrl?: string;
  invitation?: boolean;
}

function getLocalReturnUrl(value?: string): string | undefined {
  if (!value?.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return undefined;
  try {
    const origin = "https://local.invalid";
    const url = new URL(value, origin);
    const normalized = url.pathname + url.search + url.hash;
    if (
      url.origin === origin &&
      normalized.startsWith("/") &&
      !normalized.startsWith("//") &&
      !normalized.startsWith("/\\")
    ) {
      return normalized;
    }
  } catch {
    return undefined;
  }
}

const PENDING_SIGNUP_STORAGE_KEY = "starx_pending_signup_v1";
const PENDING_SIGNUP_TTL_MS = 60 * 60 * 1000; // Matches Supabase 60-minute OTP expiry

function savePendingSignup(email: string, invitationReturn?: string) {
  try {
    sessionStorage.setItem(
      PENDING_SIGNUP_STORAGE_KEY,
      JSON.stringify({ email, startedAt: Date.now(), invitationReturn })
    );
  } catch {
    // Storage unavailable
  }
}

function loadPendingSignup(): { email: string; startedAt: number; invitationReturn?: string } | null {
  try {
    const raw = sessionStorage.getItem(PENDING_SIGNUP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.email || typeof parsed.startedAt !== "number") return null;
    if (Date.now() - parsed.startedAt > PENDING_SIGNUP_TTL_MS) {
      sessionStorage.removeItem(PENDING_SIGNUP_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function clearPendingSignup() {
  try {
    sessionStorage.removeItem(PENDING_SIGNUP_STORAGE_KEY);
  } catch {
    // Storage unavailable
  }
}

function validateSignupPassword(password: string, email?: string): string | null {
  return validateStrongPassword(password, email);
}

export function SignupModal({
  onClose,
  isStandalone = false,
  defaultMode,
  defaultLoginMethod,
  returnUrl,
  invitation = false,
}: SignupModalProps) {
  const router = useRouter();
  const safeReturnUrl = getLocalReturnUrl(returnUrl);
  const invitationReturn = invitation ? "/signup?invited=1" : undefined;
  const prefersReduced = useReducedMotion();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  // Global UI Store
  const authMode = useUIStore((state) => state.authMode);
  const setAuthMode = useUIStore((state) => state.setAuthMode);
  const isFirstVisitPrompt = useUIStore((state) => state.isFirstVisitPrompt);

  useEffect(() => {
    if (defaultMode) {
      setAuthMode(defaultMode);
    }
  }, [defaultMode, setAuthMode]);

  // Local Form States
  const [loginMethod, setLoginMethod] = useState<"password" | "otp">(defaultLoginMethod || "password");
  const [showPassword, setShowPassword] = useState(false);

  // Form Fields - Login
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Form Fields - Signup
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");

  // Operation States & Duplicate-Submit Locks
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const verifyingRef = useRef(false);
  const storeOauthError = useAuthStore((state) => state.oauthError);
  const clearOAuthError = useAuthStore((state) => state.clearOAuthError);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const urlError =
      search.get("oauth_error") ||
      hash.get("error_description") ||
      search.get("error_description") ||
      hash.get("error") ||
      search.get("error") ||
      storeOauthError;
    if (urlError) {
      setSubmitError(urlError.replace(/\+/g, " ").trim());
      clearOAuthError();
    }
  }, [storeOauthError, clearOAuthError]);
  const [isSuccess, setIsSuccess] = useState(false);

  // 8-Character OTP States
  const [otpSent, setOtpSent] = useState(false);
  const [otpContext, setOtpContext] = useState<"login" | "signup">("login");
  const [sentEmail, setSentEmail] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpChars, setOtpChars] = useState<string[]>(Array(8).fill(""));

  // Auth Store Methods
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const signInWithPassword = useAuthStore((state) => state.signInWithPassword);
  const signUpWithPassword = useAuthStore((state) => state.signUpWithPassword);
  const sendOtp = useAuthStore((state) => state.sendOtp);
  const verifyOtp = useAuthStore((state) => state.verifyOtp);
  const verifySignupOtp = useAuthStore((state) => state.verifySignupOtp);
  const resendSignupOtp = useAuthStore((state) => state.resendSignupOtp);
  const signInWithGoogle = useAuthStore((state) => state.signInWithGoogle);
  const signInWithPasskey = useAuthStore((state) => state.signInWithPasskey);
  const requestPasswordReset = useAuthStore((state) => state.requestPasswordReset);
  const [isPasskeyLoading, setIsPasskeyLoading] = useState(false);

  const [resetNotice, setResetNotice] = useState<string | null>(null);

  // Restore pending signup OTP screen across page refresh (email + timestamp only; never OTP/password)
  useEffect(() => {
    if (isLoggedIn || otpSent) return;
    const effectiveMode = defaultMode || authMode;
    if (effectiveMode !== "signup") return;
    const pending = loadPendingSignup();
    if (!pending) return;
    const elapsedSec = Math.floor((Date.now() - pending.startedAt) / 1000);
    setOtpContext("signup");
    setSentEmail(pending.email);
    setSignupEmail(pending.email);
    setOtpSent(true);
    setResendCooldown(Math.max(0, 60 - elapsedSec));
    setStatusNotice("Verification pending. Enter the 8-character code sent to your email.");
  }, [authMode, defaultMode, isLoggedIn, otpSent]);

  // Shield Bot Protection & Honeypot
  const shield = useShield();
  const [honeypot, setHoneypot] = useState("");

  // Mark first-visit prompt dismissed when user skips or closes
  const dismissGuest = () => {
    try {
      localStorage.setItem("starx_auth_prompt_dismissed_v1", "true");
    } catch {
      // Storage unavailable
    }
    if (onClose) onClose();
  };

  // Close overlay modal on Escape key
  useEffect(() => {
    if (isStandalone) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting && !isVerifying) {
        dismissGuest();
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isStandalone, isSubmitting, isVerifying]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Handle Passkey Sign In (Supabase WebAuthn)
  const handlePasskeySignIn = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setIsPasskeyLoading(true);
    setSubmitError(null);
    setStatusNotice(null);
    setResetNotice(null);

    try {
      const { error } = await signInWithPasskey();
      if (error) {
        setSubmitError(error);
        return;
      }
      dismissGuest();
      router.push(invitationReturn || safeReturnUrl || "/dashboard");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      setIsPasskeyLoading(false);
    }
  };

  // Handle Login Submit
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setSubmitError(null);
    setStatusNotice(null);

    const cleanLoginEmail = loginEmail.trim();
    if (!cleanLoginEmail || !cleanLoginEmail.includes("@")) {
      setSubmitError("Please enter a valid email address.");
      return;
    }

    if (loginMethod === "otp") {
      submittingRef.current = true;
      setIsSubmitting(true);
      try {
        const { error } = await sendOtp(cleanLoginEmail, undefined, "login");
        if (error) {
          setSubmitError(error);
        } else {
          setOtpContext("login");
          setSentEmail(cleanLoginEmail);
          setOtpSent(true);
          setResendCooldown(60);
          setOtpChars(Array(8).fill(""));
          setStatusNotice("8-character verification code sent to your email.");
        }
      } finally {
        submittingRef.current = false;
        setIsSubmitting(false);
      }
      return;
    }

    if (!loginPassword) {
      setSubmitError("Please enter your password.");
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const { error, emailNotConfirmed } = await signInWithPassword(cleanLoginEmail, loginPassword);

      if (error) {
        if (emailNotConfirmed) {
          const normalized = cleanLoginEmail.toLowerCase();
          savePendingSignup(normalized, invitationReturn);
          const resendRes = await resendSignupOtp(normalized);
          setLoginPassword("");
          setOtpContext("signup");
          setSentEmail(normalized);
          setOtpSent(true);
          setResendCooldown(60);
          setOtpChars(Array(8).fill(""));
          setStatusNotice(
            resendRes.error
              ? "Your email verification is pending. Enter your 8-character code below or resend once cooldown ends."
              : "Your email verification is pending. We sent a fresh 8-character verification code to your email."
          );
          return;
        }
        setSubmitError(error);
        return;
      }

      dismissGuest();
      router.push(invitationReturn || safeReturnUrl || "/dashboard");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Handle Signup Submit (OTP-Only Registration Verification)
  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setSubmitError(null);
    setStatusNotice(null);

    if (honeypot) return;
    const score = shield.getScore();
    if (score < 20) {
      setSubmitError("Verification required. Please refresh.");
      return;
    }

    if (!signupName.trim()) {
      setSubmitError("Please enter your full name.");
      return;
    }

    const cleanEmail = signupEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setSubmitError("Please enter a valid work email.");
      return;
    }

    const passwordErr = validateSignupPassword(signupPassword, cleanEmail);
    if (passwordErr) {
      setSubmitError(passwordErr);
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setStatusNotice("Creating your account and sending an 8-character verification code...");
    try {
      const { error, otpVerificationRequired } = await signUpWithPassword(
        cleanEmail,
        signupPassword,
        { owner_name: signupName.trim() }
      );

      if (error) {
        setStatusNotice(null);
        setSubmitError(error);
        return;
      }

      // Clear password from React state once registration is submitted
      setSignupPassword("");

      if (otpVerificationRequired) {
        savePendingSignup(cleanEmail, invitationReturn);
        setOtpContext("signup");
        setSentEmail(cleanEmail);
        setOtpSent(true);
        setResendCooldown(60);
        setOtpChars(Array(8).fill(""));
        setStatusNotice("8-character verification code sent. Check your inbox.");
        return;
      }

      clearPendingSignup();
      dismissGuest();
      router.push(invitationReturn || (safeReturnUrl?.startsWith("/setup") ? safeReturnUrl : "/setup/account"));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Resend 8-Character OTP handler (context-aware: signup vs login)
  const handleResend = async () => {
    if (resendCooldown > 0 || submittingRef.current || verifyingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const { error } =
        otpContext === "signup"
          ? await resendSignupOtp(sentEmail)
          : await sendOtp(sentEmail, undefined, "login");

      if (error) {
        setSubmitError(error);
      } else {
        if (otpContext === "signup") {
          savePendingSignup(sentEmail, invitationReturn);
        }
        setResendCooldown(60);
        setOtpChars(Array(8).fill(""));
        setStatusNotice("A new 8-character verification code has been sent.");
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Submit & Verify 8-Character OTP (context-aware: Supabase signup vs login)
  const triggerVerification = async (codeToVerify?: string) => {
    if (verifyingRef.current || isSuccess) return;

    const rawCode = codeToVerify ?? otpChars.join("");
    const code =
      otpContext === "signup"
        ? rawCode.replace(/\D/g, "")
        : rawCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase();

    if (code.length !== 8) {
      setSubmitError("Please enter all 8 characters of your verification code.");
      return;
    }

    verifyingRef.current = true;
    setIsVerifying(true);
    setSubmitError(null);
    setStatusNotice(null);

    try {
      const startTime = Date.now();
      const { error, isNewUser } =
        otpContext === "signup"
          ? await verifySignupOtp(sentEmail, code)
          : await verifyOtp(sentEmail, code);

      const elapsed = Date.now() - startTime;
      const remainingDelay = Math.max(0, 1400 - elapsed);
      if (remainingDelay > 0) {
        await new Promise((r) => setTimeout(r, remainingDelay));
      }

      if (error) {
        setSubmitError(error);
        return;
      }

      clearPendingSignup();
      setIsSuccess(true);
      setTimeout(() => {
        dismissGuest();
        if (otpContext === "signup" || authMode === "signup" || isNewUser) {
          router.push(invitationReturn || (safeReturnUrl?.startsWith("/setup") ? safeReturnUrl : "/setup/account"));
        } else {
          router.push(invitationReturn || safeReturnUrl || "/dashboard");
        }
      }, 1600);
    } finally {
      verifyingRef.current = false;
      setIsVerifying(false);
    }
  };

  // ─── 8-DIGIT OTP VERIFICATION SCREEN (REFERENCE 05 LIQUID GLASS VIEW) ───
  if (otpSent) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !isVerifying) dismissGuest();
        }}
        className={
          isStandalone
            ? "min-h-screen flex flex-col items-center justify-start pt-28 sm:pt-36 pb-16 px-4 sm:px-6 bg-canvas text-ink relative z-10 overflow-y-auto"
            : "fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-xl"
        }
      >
        <motion.div
          initial={{ scale: 0.94, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.94, opacity: 0, y: 16 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="otp-modal-title"
          className={cn(
            "relative w-full max-w-lg glass-card-obsidian rounded-3xl overflow-hidden border border-emerald-500/25 shadow-[0_30px_90px_rgba(0,0,0,0.92),0_0_55px_rgba(16,185,129,0.18)]",
            isStandalone ? "mt-4" : ""
          )}
        >
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent" />

          {/* Top Close button */}
          {!isStandalone && (
            <div className="absolute top-4 right-4 z-20">
              <button
                type="button"
                onClick={dismissGuest}
                disabled={isVerifying}
                aria-label="Close verification modal"
                className="w-9 h-9 flex items-center justify-center rounded-full text-ink-secondary hover:text-ink hover:bg-raised transition-colors cursor-pointer disabled:opacity-30"
              >
                <X size={18} />
              </button>
            </div>
          )}

          <LiquidGlassOTPModalView
            otpChars={otpChars}
            setOtpChars={(next) => {
              setSubmitError(null);
              setOtpChars(next);
            }}
            email={sentEmail}
            isVerifying={isVerifying}
            isSuccess={isSuccess}
            submitError={submitError}
            statusNotice={statusNotice}
            resendCooldown={resendCooldown}
            onResend={handleResend}
            isResending={isSubmitting}
            onVerify={(code) => triggerVerification(code)}
            onChangeEmail={() => {
              if (otpContext === "signup") {
                clearPendingSignup();
                setAuthMode("signup");
                setSignupEmail(sentEmail);
              }
              setOtpSent(false);
              setSubmitError(null);
              setStatusNotice(null);
              setOtpChars(Array(8).fill(""));
            }}
            onClose={dismissGuest}
            title={otpContext === "signup" ? "Verify your email" : "Let's verify your account"}
            subtitle={
              otpContext === "signup"
                ? "Enter the 8-character verification code sent to your email address."
                : "We've sent an 8-character code to your email. It'll auto-verify once entered."
            }
            verifyButtonLabel={otpContext === "signup" ? "Verify email" : "Verify code"}
            resendButtonLabel="Resend code"
            changeEmailLabel="Change email address"
            charset={otpContext === "signup" ? "numeric" : "unambiguous"}
          />
        </motion.div>
      </motion.div>
    );
  }

  // ─── GLASSY LOGIN FORM V2 (DIRECT MATCH TO REFERENCE VIDEO) ───
  // Unified Auth Workspace Shell (standalone /login & /signup or modal dialog)
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => {
        if (!isStandalone && e.target === e.currentTarget && !isSubmitting) dismissGuest();
      }}
      className={
        isStandalone
          ? "min-h-screen flex flex-col items-center justify-start pt-8 sm:pt-12 pb-12 px-4 sm:px-6 bg-canvas text-ink relative z-10 selection:bg-emerald-500/30 selection:text-emerald-200 overflow-y-auto"
          : "fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-xl overflow-y-auto"
      }
      style={
        !isStandalone
          ? { WebkitBackdropFilter: "blur(8px) saturate(160%)", backdropFilter: "blur(8px) saturate(160%)" }
          : undefined
      }
    >
      {isStandalone && (
        <header className="w-full max-w-[880px] flex items-center justify-between gap-4 pb-5">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-semibold text-ink hover:text-action-hover transition-colors"
          >
            <img src="/logo.svg" alt="" className="w-6 h-6 rounded-md object-contain" />
            <span>StarX Flow</span>
          </Link>
          <Link
            href="/"
            className="text-xs font-medium text-ink-secondary hover:text-ink transition-colors px-3 py-1.5 rounded-lg border border-divider bg-surface"
          >
            Back to website
          </Link>
        </header>
      )}
      <motion.div
        initial={false}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.98, opacity: 0.92, y: 8 }}
        transition={{ type: "spring", damping: 28, stiffness: 300 }}
        role={isStandalone ? undefined : "dialog"}
        aria-modal={isStandalone ? undefined : true}
        aria-labelledby={isStandalone ? undefined : "auth-modal-title"}
        className={cn(
          "relative w-full max-w-[880px] bg-surface/96 backdrop-blur-3xl rounded-[28px] overflow-hidden border border-divider shadow-[0_24px_80px_rgba(0,0,0,0.28)] dark:shadow-[0_32px_100px_rgba(0,0,0,0.92),0_0_60px_rgba(16,185,129,0.10)] flex flex-col",
          isStandalone ? "mt-2 mb-8" : "my-auto"
        )}
        style={{ WebkitBackdropFilter: "blur(10px) saturate(175%)", backdropFilter: "blur(10px) saturate(175%)" }}
      >
        {/* Subtle Ambient Emerald Accent Spotlights with soft gradient falloff (no CSS blur(90px) pass) */}
        <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400/80 to-transparent z-30" />
        <motion.div
          animate={
            prefersReduced
              ? { scale: 1, opacity: 0.2 }
              : { scale: [1, 1.08, 1], opacity: [0.15, 0.25, 0.15] }
          }
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: 6, repeat: Infinity, ease: "easeInOut" }
          }
          className="absolute -top-36 -left-36 w-80 h-80 rounded-full pointer-events-none"
          style={{
            background: "radial-gradient(circle, rgba(16, 185, 129, 0.26) 0%, rgba(16, 185, 129, 0.08) 45%, transparent 72%)",
          }}
        />
        <motion.div
          animate={
            prefersReduced
              ? { scale: 1, opacity: 0.16 }
              : { scale: [1, 1.12, 1], opacity: [0.1, 0.2, 0.1] }
          }
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: 7, repeat: Infinity, ease: "easeInOut", delay: 1 }
          }
          className="absolute -bottom-36 -right-36 w-80 h-80 rounded-full pointer-events-none"
          style={{
            background: "radial-gradient(circle, rgba(16, 185, 129, 0.2) 0%, rgba(16, 185, 129, 0.06) 45%, transparent 72%)",
          }}
        />

        {/* Top Header Controls: ONLY on overlay modal (!isStandalone). On standalone /login and /signup, the floating top navbar already displays the brand logo and dashboard links */}
        {!isStandalone && (
          <div className="relative z-30 flex items-center justify-between px-6 sm:px-8 pt-5 pb-2">
            <div className="flex items-center gap-2">
              <img src="/logo.svg" alt="" className="w-6 h-6 rounded-md object-contain" />
              <span className="text-sm font-semibold tracking-tight text-ink">
                StarX Flow
              </span>
              <span className="sr-only">Welcome to StarX Flow</span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={dismissGuest}
                disabled={!ready || isSubmitting}
                aria-label="Close modal"
                className="w-9 h-9 flex items-center justify-center rounded-full text-ink-secondary hover:text-ink hover:bg-raised transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {isStandalone && <div className="h-2 sm:h-3" />}

        {/* Mobile Segmented Capsule Switcher (< 768px ONLY - Hidden on Desktop >= 768px) */}
        <div className="md:hidden px-6 pt-2 pb-1">
          <div className="grid grid-cols-2 w-full p-1 bg-raised border border-divider rounded-2xl relative">
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setSubmitError(null);
              }}
              className={cn(
                "relative z-10 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer text-center",
                authMode === "login" ? "text-selected font-bold" : "text-ink-muted hover:text-ink"
              )}
            >
              {authMode === "login" && (
                <motion.div
                  layoutId={prefersReduced ? undefined : "mobile-auth-tab"}
                  className="absolute inset-0 bg-selected-surface border border-selected/35 rounded-xl -z-10 shadow-sm"
                  transition={{ type: "spring", stiffness: 350, damping: 30 }}
                />
              )}
              Sign In
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthMode("signup");
                setSubmitError(null);
              }}
              className={cn(
                "relative z-10 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer text-center",
                authMode === "signup" ? "text-selected font-bold" : "text-ink-muted hover:text-ink"
              )}
            >
              {authMode === "signup" && (
                <motion.div
                  layoutId={prefersReduced ? undefined : "mobile-auth-tab"}
                  className="absolute inset-0 bg-selected-surface border border-selected/35 rounded-xl -z-10 shadow-sm"
                  transition={{ type: "spring", stiffness: 350, damping: 30 }}
                />
              )}
              Create Account
            </button>
          </div>
        </div>

        {/* Error & Status Notifications */}
        {submitError && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="mx-6 sm:mx-8 mt-2 p-3 rounded-xl bg-state-error-surface border border-state-error-border text-state-error-ink text-xs font-medium flex items-center justify-between"
          >
            <span>{submitError}</span>
            <button
              type="button"
              aria-label="Dismiss error message"
              onClick={() => setSubmitError(null)}
              className="text-state-error-ink hover:opacity-80 p-1.5 rounded-md ml-2 cursor-pointer"
            >
              &times;
            </button>
          </motion.div>
        )}
        {statusNotice && !submitError && (
          <div
            role="status"
            className="mx-6 sm:mx-8 mt-2 p-3 rounded-xl bg-selected-surface border border-selected/30 text-selected text-xs font-medium flex items-center justify-between"
          >
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Dual-Column Workspace Auth Container (Desktop >= 768px) */}
        <div className="relative md:min-h-[590px] overflow-hidden rounded-b-[28px]">
          <div className="hidden md:block relative w-full min-h-[590px]">
            {/* Left Column: Login Form */}
            <motion.div
              initial={false}
              animate={{
                opacity: authMode === "login" ? 1 : 0.08,
                x: authMode === "login" ? 0 : prefersReduced ? 0 : -20,
                scale: authMode === "login" ? 1 : prefersReduced ? 1 : 0.97,
              }}
              transition={{
                duration: prefersReduced ? 0.12 : 0.36,
                ease: [0.16, 1, 0.3, 1],
              }}
              aria-hidden={authMode !== "login"}
              inert={authMode !== "login" ? true : undefined}
              className={cn(
                "absolute top-0 left-0 w-1/2 h-full px-8 lg:px-10 py-8 flex flex-col justify-between",
                authMode === "login"
                  ? "pointer-events-auto z-10"
                  : "pointer-events-none select-none z-0"
              )}
            >
              <div>
                {isStandalone && authMode === "login" ? (
                  <h1 id="auth-modal-title" className="text-2xl font-bold text-ink tracking-tight">
                    Sign in to StarX Flow
                  </h1>
                ) : (
                  <h2 id={authMode === "login" ? "auth-modal-title" : undefined} className="text-2xl font-bold text-ink tracking-tight">
                    Sign in to StarX Flow
                  </h2>
                )}
                <p className="text-xs text-ink-muted mt-1 mb-4">
                  Access your omnichannel inbox, CRM, and AI engine
                </p>

                {/* Google OAuth & Passkey Quick Sign-In */}
                <div className="space-y-2 mb-3">
                  <button
                    type="button"
                    onClick={async () => {
                      setIsSubmitting(true);
                      setSubmitError(null);
                      const target = invitationReturn || safeReturnUrl;
                      const { error } = await signInWithGoogle(target ? new URL(target, location.origin).href : undefined);
                      setIsSubmitting(false);
                      if (error) setSubmitError(error);
                    }}
                    disabled={!ready || isSubmitting}
                    className="w-full py-2.5 min-h-[40px] px-3 rounded-2xl text-xs font-medium text-ink bg-raised hover:bg-canvas border border-divider hover:border-divider-strong transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    <span>Continue with Google</span>
                  </button>

                  <button
                    type="button"
                    data-testid="login-passkey-btn"
                    onClick={handlePasskeySignIn}
                    disabled={!ready || isSubmitting}
                    className="w-full py-2.5 min-h-[40px] px-3 rounded-2xl text-xs font-medium text-ink bg-raised hover:bg-selected-surface border border-divider hover:border-selected/40 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Fingerprint className={cn("w-4 h-4 text-selected", isPasskeyLoading && "animate-pulse")} aria-hidden="true" />
                    <span>{isPasskeyLoading ? "Verify with your device..." : "Sign in with Passkey"}</span>
                  </button>
                </div>

                {/* Method Selector Tabs: Password vs 8-Character OTP */}
                <div className="grid grid-cols-2 p-1 bg-raised border border-divider rounded-xl mb-3">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod("password");
                      setSubmitError(null);
                    }}
                    className={cn(
                      "py-2 min-h-[36px] text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5",
                      loginMethod === "password"
                        ? "bg-selected-surface text-selected border border-selected/35 shadow-sm"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    <Lock size={13} />
                    <span>Password</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod("otp");
                      setSubmitError(null);
                    }}
                    className={cn(
                      "py-2 min-h-[36px] text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5",
                      loginMethod === "otp"
                        ? "bg-selected-surface text-selected border border-selected/35 shadow-sm"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    <KeyRound size={13} />
                    <span>Email Code</span>
                  </button>
                </div>

                <form method="post" onSubmit={handleLoginSubmit} className="space-y-3">
                  {/* Input 1: Email or Username */}
                  <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                    <User size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                    <input
                      type="email"
                      aria-label="Email or Username"
                      autoComplete="username webauthn"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="Email or Username"
                      required
                      className="w-full bg-transparent text-ink placeholder:text-ink-muted text-xs sm:text-sm outline-none"
                    />
                  </div>

                  {/* Input 2: Password */}
                  {loginMethod === "password" ? (
                    <div className="space-y-1.5">
                      <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                        <Lock size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                        <input
                          type={showPassword ? "text" : "password"}
                          aria-label="Password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Password"
                          required
                          className="w-full bg-transparent text-ink placeholder:text-ink-muted text-xs sm:text-sm outline-none pr-9"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-1.5 p-2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                        >
                          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                      <div className="flex items-center justify-between px-1">
                        <button
                          type="button"
                          onClick={async () => {
                            setSubmitError(null);
                            setResetNotice(null);
                            if (!loginEmail.trim() || !loginEmail.includes("@")) {
                              setSubmitError("Enter your account email above to receive a password reset link.");
                              return;
                            }
                            setIsSubmitting(true);
                            const { error } = await requestPasswordReset(loginEmail.trim());
                            setIsSubmitting(false);
                            if (error) setSubmitError(error);
                            else setResetNotice("If an account exists for that email, a recovery link has been sent.");
                          }}
                          className="text-[11px] text-selected hover:opacity-80 underline underline-offset-2 cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      {resetNotice && (
                        <p role="status" className="text-[11px] text-selected px-1">
                          {resetNotice}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-2xl bg-selected-surface border border-selected/25 text-xs text-selected flex items-center gap-2">
                      <KeyRound size={14} className="shrink-0 text-selected" />
                      <span>An 8-character verification code will be sent to your email.</span>
                    </div>
                  )}

                  {/* Action Button */}
                  <div className="pt-2">
                    <motion.button
                      whileHover={{ scale: 1.02, y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ type: "spring", stiffness: 400, damping: 25 }}
                      type="submit"
                      data-testid="login-submit-btn"
                      disabled={!ready || isSubmitting}
                      className="w-full py-2.5 px-6 rounded-full text-xs sm:text-sm font-semibold text-action-ink bg-action hover:bg-action-hover border border-selected/35 transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      <span>{loginMethod === "otp" ? "Send Verification Code" : "Login"}</span>
                    </motion.button>
                  </div>
                </form>
              </div>

              {/* Bottom Navigation Links */}
              <div className="space-y-1.5 text-center text-xs text-ink-muted pt-3 border-t border-divider">
                <div>
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    data-testid="switch-to-signup-btn"
                    onClick={() => {
                      setAuthMode("signup");
                      setSubmitError(null);
                    }}
                    className="text-selected font-semibold hover:opacity-80 underline underline-offset-2 transition-colors cursor-pointer"
                  >
                    Sign Up
                  </button>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod((prev) => (prev === "password" ? "otp" : "password"));
                      setSubmitError(null);
                    }}
                    className="text-ink-secondary hover:text-ink text-xs py-1.5 px-2 rounded-lg transition-colors cursor-pointer"
                  >
                    {loginMethod === "password" ? "Prefer Email Verification Code?" : "Use Password Instead"}
                  </button>
                </div>
              </div>
            </motion.div>

            {/* Right Column: Create Account Form */}
            <motion.div
              initial={false}
              animate={{
                opacity: authMode === "signup" ? 1 : 0.08,
                x: authMode === "signup" ? 0 : prefersReduced ? 0 : 20,
                scale: authMode === "signup" ? 1 : prefersReduced ? 1 : 0.97,
              }}
              transition={{
                duration: prefersReduced ? 0.12 : 0.36,
                ease: [0.16, 1, 0.3, 1],
              }}
              aria-hidden={authMode !== "signup"}
              inert={authMode !== "signup" ? true : undefined}
              className={cn(
                "absolute top-0 left-1/2 w-1/2 h-full px-8 lg:px-10 py-8 flex flex-col justify-between",
                authMode === "signup"
                  ? "pointer-events-auto z-10"
                  : "pointer-events-none select-none z-0"
              )}
            >
              <div>
                {isStandalone && authMode === "signup" ? (
                  <h1 id="auth-modal-title" className="text-2xl font-bold text-ink tracking-tight">
                    Create your workspace
                  </h1>
                ) : (
                  <h2 id={authMode === "signup" ? "auth-modal-title" : undefined} className="text-2xl font-bold text-ink tracking-tight">
                    Create your workspace
                  </h2>
                )}
                <p className="text-xs text-ink-muted mt-1 mb-3">
                  Start your 7-day free trial &bull; No card required
                </p>

                {/* Google OAuth & Passkey Quick Sign-In */}
                <div className="space-y-2 mb-3">
                  <button
                    type="button"
                    onClick={async () => {
                      setIsSubmitting(true);
                      setSubmitError(null);
                      const target = invitationReturn || safeReturnUrl;
                      const { error } = await signInWithGoogle(target ? new URL(target, location.origin).href : undefined);
                      setIsSubmitting(false);
                      if (error) setSubmitError(error);
                    }}
                    disabled={!ready || isSubmitting}
                    className="w-full py-2.5 min-h-[40px] px-3 rounded-2xl text-xs font-medium text-ink bg-raised hover:bg-canvas border border-divider hover:border-divider-strong transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    <span>Continue with Google</span>
                  </button>

                  <button
                    type="button"
                    data-testid="signup-passkey-btn"
                    onClick={handlePasskeySignIn}
                    disabled={!ready || isSubmitting}
                    className="w-full py-2.5 min-h-[40px] px-3 rounded-2xl text-xs font-medium text-ink bg-raised hover:bg-selected-surface border border-divider hover:border-selected/40 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Fingerprint className={cn("w-4 h-4 text-selected", isPasskeyLoading && "animate-pulse")} aria-hidden="true" />
                    <span>{isPasskeyLoading ? "Verify with your device..." : "Sign in with Passkey"}</span>
                  </button>
                </div>

                <form method="post" onSubmit={handleSignupSubmit} className="space-y-3">
                  {/* Input 1: Full Name */}
                  <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                    <User size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                    <input
                      type="text"
                      aria-label="Full Name"
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      placeholder="Full Name"
                      required
                      className="w-full bg-transparent text-ink placeholder:text-ink-muted text-xs sm:text-sm outline-none"
                    />
                  </div>

                  {/* Input 2: Work Email */}
                  <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                    <Mail size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                    <input
                      type="email"
                      aria-label="Work Email"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="Work Email"
                      required
                      className="w-full bg-transparent text-ink placeholder:text-ink-muted text-xs sm:text-sm outline-none"
                    />
                  </div>

                  {/* Input 3: Create Password */}
                  <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                    <Lock size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                    <input
                      type={showPassword ? "text" : "password"}
                      aria-label="Create Password"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Create Password (8+ chars, Aa1!)"
                      required
                      minLength={8}
                      className="w-full bg-transparent text-ink placeholder:text-ink-muted text-xs sm:text-sm outline-none pr-9"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-1.5 p-2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>

                  {/* Honeypot field */}
                  <input
                    type="text"
                    name="website_pot"
                    value={honeypot}
                    onChange={(e) => {
                      setHoneypot(e.target.value);
                      shield.setHoneypot(e.target.value.length > 0);
                    }}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    style={{ position: "absolute", left: "-9999px", height: 0, width: 0, opacity: 0 }}
                  />

                  {/* Action Button */}
                  <div className="pt-2">
                    <motion.button
                      whileHover={{ scale: 1.02, y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ type: "spring", stiffness: 400, damping: 25 }}
                      type="submit"
                      data-testid="signup-submit-btn"
                      disabled={!ready || isSubmitting}
                      className="w-full py-2.5 px-6 rounded-full text-xs sm:text-sm font-semibold text-action-ink bg-action hover:bg-action-hover border border-selected/35 transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      <span>{isSubmitting ? "Sending verification code..." : "Sign Up"}</span>
                    </motion.button>
                  </div>
                </form>
              </div>

              {/* Bottom Navigation Links */}
              <div className="space-y-1.5 text-center text-xs text-ink-muted pt-3 border-t border-divider">
                <div>
                  Already a Member?{" "}
                  <button
                    type="button"
                    data-testid="switch-to-login-btn"
                    onClick={() => {
                      clearPendingSignup();
                      setAuthMode("login");
                      setSubmitError(null);
                      setStatusNotice(null);
                    }}
                    className="text-selected font-semibold hover:opacity-80 underline underline-offset-2 transition-colors cursor-pointer"
                  >
                    Login
                  </button>
                </div>
                <p className="text-[11px] text-ink-muted">
                  We&apos;ll send an 8-character OTP to verify your email.
                </p>
              </div>
            </motion.div>

            {/* Layer 3: Bespoke StarX Flow Workspace Sliding Preview Panel */}
            <motion.div
              initial={false}
              animate={{ x: authMode === "login" ? "100%" : "0%" }}
              transition={
                prefersReduced
                  ? { duration: 0.01 }
                  : {
                      type: "spring",
                      stiffness: 200,
                      damping: 24,
                      mass: 0.8,
                    }
              }
              style={{
                background:
                  "linear-gradient(155deg, rgba(16, 48, 34, 0.92) 0%, rgba(11, 15, 22, 0.97) 55%, rgba(8, 11, 16, 0.99) 100%)",
                WebkitBackdropFilter: "blur(12px) saturate(150%)",
                backdropFilter: "blur(12px) saturate(150%)",
              }}
              className="hidden md:flex absolute top-0 left-0 w-1/2 h-full z-20 flex-col justify-between p-9 overflow-hidden border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
            >
              {/* Dynamic Specular Edge Highlights */}
              <motion.div
                animate={{ opacity: authMode === "signup" ? 1 : 0 }}
                transition={{ duration: 0.35, ease: "easeInOut" }}
                className="absolute top-0 bottom-0 right-0 w-[2px] bg-gradient-to-b from-transparent via-emerald-300/70 to-transparent pointer-events-none"
              />
              <motion.div
                animate={{ opacity: authMode === "login" ? 1 : 0 }}
                transition={{ duration: 0.35, ease: "easeInOut" }}
                className="absolute top-0 bottom-0 left-0 w-[2px] bg-gradient-to-b from-transparent via-emerald-300/70 to-transparent pointer-events-none"
              />

              {/* Dynamic Content inside the Workspace Preview Panel */}
              <div className="relative z-10 w-full h-full">
                <AnimatePresence initial={false}>
                  {authMode === "signup" ? (
                    <motion.div
                      key="overlay-welcome-back"
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 18 }}
                      transition={{ duration: prefersReduced ? 0.12 : 0.32, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 flex flex-col justify-between"
                    >
                      <div className="space-y-4">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 px-2.5 py-1 rounded-full w-fit">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          StarX Flow Console
                        </span>
                        <div className="space-y-2">
                          <h2 className="text-2xl lg:text-[26px] font-bold text-white tracking-tight leading-snug">
                            Already running your desk on StarX Flow?
                          </h2>
                          <p className="text-xs lg:text-[13px] text-zinc-300 leading-relaxed">
                            Pick up right where your AI receptionist, Web Chat, Business Email, CRM, and bookings left off.
                          </p>
                        </div>

                        <div className="rounded-2xl bg-[#0D131A]/90 border border-[#25313E] p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#94A3B8] pb-2 border-b border-[#25313E] whitespace-nowrap">
                            <span>Workspace preview</span>
                            <span className="text-emerald-300">Omnichannel Ready</span>
                          </div>
                          {[
                            { title: "Unified Inbox & Triage", detail: "Web Chat, Email & approved Meta channels in one queue" },
                            { title: "CRM & Booking Sync", detail: "Auto-qualified leads and live calendar slots" },
                            { title: "Instant Human Takeover", detail: "1-click handoff with full conversation context" },
                          ].map((row) => (
                            <div key={row.title} className="flex items-start gap-2.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                              <div>
                                <p className="text-xs font-medium text-[#F1F5F9] leading-snug">{row.title}</p>
                                <p className="text-[11px] text-[#94A3B8] leading-snug">{row.detail}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2">
                        <motion.button
                          whileHover={prefersReduced ? undefined : { scale: 1.03, y: -1 }}
                          whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                          transition={{ type: "spring", stiffness: 400, damping: 25 }}
                          type="button"
                          data-testid="overlay-signin-btn"
                          onClick={() => {
                            setAuthMode("login");
                            setSubmitError(null);
                          }}
                          className="px-7 py-2.5 min-h-[42px] rounded-full border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-white font-semibold text-xs tracking-wide transition-colors shadow-lg flex items-center gap-2 group cursor-pointer"
                        >
                          <span>Sign In</span>
                          <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                        </motion.button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="overlay-hello-friend"
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -18 }}
                      transition={{ duration: prefersReduced ? 0.12 : 0.32, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 flex flex-col justify-between"
                    >
                      <div className="space-y-4">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 px-2.5 py-1 rounded-full w-fit">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          Omnichannel Engagement
                        </span>
                        <div className="space-y-2">
                          <h2 className="text-2xl lg:text-[26px] font-bold text-white tracking-tight leading-snug">
                            Launch your AI front desk in minutes.
                          </h2>
                          <p className="text-xs lg:text-[13px] text-zinc-300 leading-relaxed">
                            Answer customer inquiries around the clock, qualify leads in CRM, and hand off seamlessly to your team.
                          </p>
                        </div>

                        <div className="rounded-2xl bg-[#0D131A]/90 border border-[#25313E] p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#94A3B8] pb-2 border-b border-[#25313E] whitespace-nowrap">
                            <span>Workspace preview</span>
                            <span className="text-emerald-300">WhatsApp · IG · Web</span>
                          </div>
                          {[
                            { title: "AI Engine + Knowledge Base", detail: "Grounded replies from your approved playbooks" },
                            { title: "Automated Booking & Payments", detail: "Confirm slots and deposits inside chat" },
                            { title: "Operator Copilot & Handoff", detail: "Switch smoothly between AI and staff anytime" },
                          ].map((row) => (
                            <div key={row.title} className="flex items-start gap-2.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                              <div>
                                <p className="text-xs font-medium text-[#F1F5F9] leading-snug">{row.title}</p>
                                <p className="text-[11px] text-[#94A3B8] leading-snug">{row.detail}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2">
                        <motion.button
                          whileHover={prefersReduced ? undefined : { scale: 1.03, y: -1 }}
                          whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                          transition={{ type: "spring", stiffness: 400, damping: 25 }}
                          type="button"
                          data-testid="overlay-create-account-btn"
                          onClick={() => {
                            setAuthMode("signup");
                            setSubmitError(null);
                          }}
                          className="px-7 py-2.5 min-h-[42px] rounded-full border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-white font-semibold text-xs tracking-wide transition-colors shadow-lg flex items-center gap-2 group cursor-pointer"
                        >
                          <span>Create Account</span>
                          <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                        </motion.button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          </div>

          {/* ════════════════════════════════════════════════════════════════
             MOBILE VIEW (< 768px): SINGLE RESPONSIVE CARD
             ════════════════════════════════════════════════════════════════ */}
          <div className="block md:hidden p-6 overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              {authMode === "signup" ? (
                <motion.div
                  key="mobile-signup-view"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -24 }}
                  transition={{ duration: prefersReduced ? 0.12 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <div>
                    {isStandalone ? (
                      <h1 className="text-2xl font-bold text-ink tracking-tight">Create your workspace</h1>
                    ) : (
                      <h2 className="text-2xl font-bold text-ink tracking-tight">Create your workspace</h2>
                    )}
                    <p className="text-xs text-ink-muted mt-0.5">
                      Start your 7-day free trial &bull; No card required
                    </p>
                  </div>

                  {/* Google OAuth & Passkey Quick Sign-In */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setIsSubmitting(true);
                        setSubmitError(null);
                        const target = invitationReturn || safeReturnUrl;
                      const { error } = await signInWithGoogle(target ? new URL(target, location.origin).href : undefined);
                        setIsSubmitting(false);
                        if (error) setSubmitError(error);
                      }}
                      disabled={!ready || isSubmitting}
                      className="w-full py-2.5 min-h-[40px] px-3 rounded-2xl text-xs font-medium text-ink bg-raised hover:bg-canvas border border-divider hover:border-divider-strong transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                      </svg>
                      <span>Continue with Google</span>
                    </button>

                    <button
                      type="button"
                      data-testid="signup-passkey-mobile-btn"
                      onClick={handlePasskeySignIn}
                      disabled={!ready || isSubmitting}
                      className="w-full py-2.5 min-h-[40px] px-3 rounded-2xl text-xs font-medium text-ink bg-raised hover:bg-selected-surface border border-divider hover:border-selected/40 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Fingerprint className={cn("w-4 h-4 text-selected", isPasskeyLoading && "animate-pulse")} aria-hidden="true" />
                      <span>{isPasskeyLoading ? "Verify with your device..." : "Sign in with Passkey"}</span>
                    </button>
                  </div>

                  <form method="post" onSubmit={handleSignupSubmit} className="space-y-3">
                    {/* Input 1: Full Name */}
                    <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                      <User size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                      <input
                        type="text"
                        aria-label="Full Name"
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        placeholder="Full Name"
                        required
                        className="w-full bg-transparent text-ink placeholder:text-ink-muted text-base md:text-sm outline-none"
                      />
                    </div>

                    {/* Input 2: Work Email */}
                    <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                      <Mail size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                      <input
                        type="email"
                        aria-label="Work Email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="Work Email"
                        required
                        className="w-full bg-transparent text-ink placeholder:text-ink-muted text-base md:text-sm outline-none"
                      />
                    </div>

                    {/* Input 3: Create Password */}
                    <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                      <Lock size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                      <input
                        type={showPassword ? "text" : "password"}
                        aria-label="Create Password"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder="Create Password (8+ chars, Aa1!)"
                        required
                        minLength={8}
                        className="w-full bg-transparent text-ink placeholder:text-ink-muted text-base md:text-sm outline-none pr-9"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-1.5 p-2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>

                    {/* Action Button */}
                    <div className="pt-1">
                      <motion.button
                        whileHover={{ scale: 1.02, y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        type="submit"
                        disabled={!ready || isSubmitting}
                        className="w-full py-2.5 px-6 rounded-full text-sm font-semibold text-action-ink bg-action hover:bg-action-hover border border-selected/35 transition-all cursor-pointer shadow-sm disabled:opacity-50"
                      >
                        <span>{isSubmitting ? "Sending verification code..." : "Sign Up"}</span>
                      </motion.button>
                    </div>
                  </form>

                  <p className="text-center text-[11px] text-ink-muted">
                    We&apos;ll send an 8-character OTP to verify your email.
                  </p>

                  <div className="text-center text-xs text-ink-muted pt-1">
                    Already a Member?{" "}
                    <button
                      type="button"
                      onClick={() => {
                        clearPendingSignup();
                        setAuthMode("login");
                        setSubmitError(null);
                        setStatusNotice(null);
                      }}
                      className="text-selected underline font-semibold cursor-pointer"
                    >
                      Login
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="mobile-login-view"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
                  transition={{ duration: prefersReduced ? 0.12 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <div>
                    {isStandalone ? (
                      <h1 className="text-2xl font-bold text-ink tracking-tight">Sign in to StarX Flow</h1>
                    ) : (
                      <h2 className="text-2xl font-bold text-ink tracking-tight">Sign in to StarX Flow</h2>
                    )}
                    <p className="text-xs text-ink-muted mt-0.5">
                      Access your omnichannel inbox, CRM, and AI engine
                    </p>
                  </div>

                  {/* Google OAuth & Passkey Quick Sign-In */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setIsSubmitting(true);
                        setSubmitError(null);
                        const target = invitationReturn || safeReturnUrl;
                      const { error } = await signInWithGoogle(target ? new URL(target, location.origin).href : undefined);
                        setIsSubmitting(false);
                        if (error) setSubmitError(error);
                      }}
                      disabled={!ready || isSubmitting}
                      className="w-full py-2.5 min-h-[40px] px-3 rounded-2xl text-xs font-medium text-ink bg-raised hover:bg-canvas border border-divider hover:border-divider-strong transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                      </svg>
                      <span>Continue with Google</span>
                    </button>

                    <button
                      type="button"
                      data-testid="login-passkey-mobile-btn"
                      onClick={handlePasskeySignIn}
                      disabled={!ready || isSubmitting}
                      className="w-full py-2.5 min-h-[40px] px-3 rounded-2xl text-xs font-medium text-ink bg-raised hover:bg-selected-surface border border-divider hover:border-selected/40 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Fingerprint className={cn("w-4 h-4 text-selected", isPasskeyLoading && "animate-pulse")} aria-hidden="true" />
                      <span>{isPasskeyLoading ? "Verify with your device..." : "Sign in with Passkey"}</span>
                    </button>
                  </div>

                  {/* Method Selector Tabs */}
                  <div className="grid grid-cols-2 p-1 bg-raised border border-divider rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod("password");
                        setSubmitError(null);
                      }}
                      className={cn(
                        "py-2 min-h-[36px] text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5",
                        loginMethod === "password"
                          ? "bg-selected-surface text-selected border border-selected/35 shadow-sm"
                          : "text-ink-secondary hover:text-ink"
                      )}
                    >
                      <Lock size={13} />
                      <span>Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod("otp");
                        setSubmitError(null);
                      }}
                      className={cn(
                        "py-2 min-h-[36px] text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5",
                        loginMethod === "otp"
                          ? "bg-selected-surface text-selected border border-selected/35 shadow-sm"
                          : "text-ink-secondary hover:text-ink"
                      )}
                    >
                      <KeyRound size={13} />
                      <span>Email Code</span>
                    </button>
                  </div>

                  <form method="post" onSubmit={handleLoginSubmit} className="space-y-3">
                    {/* Input 1: Email or Username */}
                    <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                      <User size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                      <input
                        type="email"
                        aria-label="Email or Username"
                        autoComplete="username webauthn"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Email or Username"
                        required
                        className="w-full bg-transparent text-ink placeholder:text-ink-muted text-base md:text-sm outline-none"
                      />
                    </div>

                    {/* Input 2: Password */}
                    {loginMethod === "password" ? (
                      <div className="relative flex items-center bg-raised border border-divider focus-within:border-action-hover focus-within:bg-surface rounded-2xl px-3.5 py-2.5 transition-all duration-300 ease-out group">
                        <Lock size={16} className="text-ink-muted group-focus-within:text-selected transition-colors mr-2.5 shrink-0" />
                        <input
                          type={showPassword ? "text" : "password"}
                          aria-label="Password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Password"
                          required
                          className="w-full bg-transparent text-ink placeholder:text-ink-muted text-base md:text-sm outline-none pr-9"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          aria-pressed={showPassword}
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-1.5 p-2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink cursor-pointer"
                        >
                          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-2xl bg-selected-surface border border-selected/25 text-xs text-selected flex items-center gap-2">
                        <KeyRound size={14} className="shrink-0 text-selected" />
                        <span>An 8-character verification code will be sent to your email.</span>
                      </div>
                    )}

                    {/* Action Button */}
                    <div className="pt-1">
                      <motion.button
                        whileHover={{ scale: 1.02, y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        type="submit"
                        disabled={!ready || isSubmitting}
                        className="w-full py-2.5 px-6 rounded-full text-sm font-semibold text-action-ink bg-action hover:bg-action-hover border border-selected/35 transition-all cursor-pointer shadow-sm disabled:opacity-50"
                      >
                        <span>{loginMethod === "otp" ? "Send Verification Code" : "Login"}</span>
                      </motion.button>
                    </div>
                  </form>

                  <div className="text-center text-xs text-ink-muted pt-2">
                    Don&apos;t have an account?{" "}
                    <button
                      type="button"
                      onClick={() => setAuthMode("signup")}
                      className="text-selected underline font-semibold cursor-pointer"
                    >
                      Sign Up
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
