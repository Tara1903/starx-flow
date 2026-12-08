"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useAuthStore } from "@/store/authStore";
import { validateStrongPassword } from "@/lib/auth/passwordStrength";

export default function ResetPasswordPage() {
  const router = useRouter();
  const completePasswordReset = useAuthStore((s) => s.completePasswordReset);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [sessionReady, setSessionReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    const verifyRecoverySession = async () => {
      if (!isSupabaseConfigured) {
        if (active) {
          setError("Authentication service is unavailable.");
          setChecking(false);
        }
        return;
      }

      const { data, error: sessionErr } = await supabase.auth.getSession();
      if (!active) return;
      if (sessionErr || !data.session) {
        setError("Recovery link is missing or expired. Request a new password reset from the sign-in page.");
        setSessionReady(false);
      } else {
        setSessionReady(true);
      }
      setChecking(false);
    };

    void verifyRecoverySession();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const pwdErr = validateStrongPassword(newPassword);
    if (pwdErr) {
      setError(pwdErr);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    const res = await completePasswordReset(newPassword);
    setSubmitting(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    setDone(true);
    setTimeout(() => {
      router.replace("/dashboard");
    }, 1400);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-4">
      <div className="w-full max-w-md glass-card-obsidian border border-white/10 rounded-3xl p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Reset your password</h1>
            <p className="text-xs text-zinc-400">Choose a strong password for your StarX Flow account</p>
          </div>
        </div>

        {checking ? (
          <div className="py-8 flex flex-col items-center gap-3 text-xs text-zinc-400">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
            <span>Verifying recovery session...</span>
          </div>
        ) : done ? (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center gap-3 text-xs text-emerald-300">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Password updated. Redirecting to your workspace...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="reset-new-password" className="block text-xs text-zinc-300 mb-1.5">
                New password
              </label>
              <input
                id="reset-new-password"
                type="password"
                minLength={8}
                required
                disabled={!sessionReady || submitting}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-400/60 disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="reset-confirm-password" className="block text-xs text-zinc-300 mb-1.5">
                Confirm password
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                minLength={8}
                required
                disabled={!sessionReady || submitting}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-400/60 disabled:opacity-50"
              />
            </div>

            <button
              type="submit"
              disabled={!sessionReady || submitting}
              className="w-full py-2.5 rounded-full bg-emerald-500 text-black font-semibold text-xs hover:bg-emerald-400 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Updating password..." : "Save new password"}
            </button>

            <button
              type="button"
              onClick={() => router.push("/login")}
              className="w-full text-center text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              Back to Sign In
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
