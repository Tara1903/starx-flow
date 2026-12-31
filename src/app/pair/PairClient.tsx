'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LogIn,
  ShieldCheck,
  Tv,
  Watch,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { syncAccessTokenCookie } from '@/lib/auth/clientCookie';

interface PairingPreview {
  deviceLabel: string | null;
  platform: 'android_tv' | 'tvos' | 'wear_os' | 'watchos' | string;
  pairingScope: 'tv_display_readonly' | 'watch_companion' | string;
  expiresAt: string;
}

interface PairingApproved {
  pairingId?: string;
  deviceLabel?: string | null;
  platform?: string;
  pairingScope?: string;
}

function normalizeCodeInput(raw: string): string {
  const clean = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

function rawAlnumLength(raw: string): number {
  return raw.replace(/[^A-Za-z0-9]/g, '').length;
}

function platformLabel(platform?: string): string {
  switch (platform) {
    case 'android_tv':
      return 'Android TV';
    case 'tvos':
      return 'Apple TV';
    case 'wear_os':
      return 'Wear OS Watch';
    case 'watchos':
      return 'Apple Watch';
    default:
      return 'Companion Device';
  }
}

function scopeLabel(scope?: string): string {
  return scope === 'watch_companion'
    ? 'Watch companion (alerts & approvals)'
    : 'Read-only display (zero customer PII)';
}

function formatExpiry(iso?: string): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso) - Date.now();
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return 'Expired';
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s left`;
}

export function PairClient() {
  const searchParams = useSearchParams();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const authLoading = useAuthStore((s) => s.isLoading);
  const userEmail = useAuthStore((s) => s.user?.email);

  const initialCode = useMemo(() => {
    const param = searchParams.get('code') || searchParams.get('pairCode') || '';
    return normalizeCodeInput(param);
  }, [searchParams]);

  const [code, setCode] = useState(initialCode);
  const [preview, setPreview] = useState<PairingPreview | null>(null);
  const [approved, setApproved] = useState<PairingApproved | null>(null);
  const [busy, setBusy] = useState<'idle' | 'preview' | 'approve'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const autoPreviewedRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialCode && !code) {
      setCode(initialCode);
    }
  }, [code, initialCode]);

  useEffect(() => {
    if (!preview?.expiresAt || approved) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [approved, preview?.expiresAt]);

  const mapPairingError = (status: number, body: { error?: string; reason?: string } | null) => {
    if (status === 401) return 'Please sign in to verify and approve this device.';
    if (status === 403) {
      return body?.error || 'Only workspace Owners or Admins can approve paired devices.';
    }
    if (status === 404 || body?.reason === 'not_found') {
      return 'Pairing code not found or expired. Press Refresh QR Code on your TV and scan again.';
    }
    if (status === 409) {
      if (body?.reason === 'already_approved' || body?.reason === 'already_exchanged') {
        return 'This pairing code has already been used.';
      }
      if (body?.reason === 'revoked') return 'This pairing code was revoked.';
      return 'This pairing code is no longer valid. Generate a new code on your TV.';
    }
    if (status === 429) {
      return 'Too many pairing attempts. Wait a minute and try again.';
    }
    return body?.error || 'Could not reach StarX Flow pairing service. Please try again.';
  };

  // Uses same-origin HttpOnly/Lax session cookie WITHOUT an Authorization header
  // so mobileRouteSecurity allows the verified browser cookie session cleanly.
  const callPairing = useCallback(async (payload: Record<string, string>) => {
    await syncAccessTokenCookie();
    const res = await fetch('/api/mobile/v1/pairing', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, json };
  }, []);

  const handlePreview = useCallback(
    async (targetCode?: string) => {
      const normalized = normalizeCodeInput(targetCode ?? code);
      if (rawAlnumLength(normalized) !== 8) {
        setError('Enter the 8-character pairing code shown on your TV or watch.');
        return;
      }
      setBusy('preview');
      setError(null);
      setPreview(null);
      setApproved(null);
      try {
        const { ok, status, json } = await callPairing({
          action: 'preview',
          userCode: normalized,
        });
        if (!ok || !json?.success) {
          setError(mapPairingError(status, json));
          return;
        }
        setPreview({
          deviceLabel: json.deviceLabel ?? null,
          platform: json.platform ?? 'android_tv',
          pairingScope: json.pairingScope ?? 'tv_display_readonly',
          expiresAt: json.expiresAt,
        });
      } catch {
        setError('Network error while checking pairing code. Check your connection and retry.');
      } finally {
        setBusy('idle');
      }
    },
    [callPairing, code]
  );

  useEffect(() => {
    if (authLoading || !isLoggedIn || approved) return;
    if (rawAlnumLength(initialCode) === 8 && autoPreviewedRef.current !== initialCode) {
      autoPreviewedRef.current = initialCode;
      void handlePreview(initialCode);
    }
  }, [approved, authLoading, handlePreview, initialCode, isLoggedIn]);

  const handleApprove = async () => {
    const normalized = normalizeCodeInput(code);
    if (rawAlnumLength(normalized) !== 8) {
      setError('Enter a valid 8-character code.');
      return;
    }
    setBusy('approve');
    setError(null);
    try {
      const { ok, status, json } = await callPairing({
        action: 'approve',
        userCode: normalized,
      });
      if (!ok || !json?.success) {
        setError(mapPairingError(status, json));
        return;
      }
      setApproved({
        pairingId: json.pairingId,
        deviceLabel: json.deviceLabel ?? preview?.deviceLabel ?? null,
        platform: json.platform ?? preview?.platform,
        pairingScope: json.pairingScope ?? preview?.pairingScope,
      });
      setPreview(null);
    } catch {
      setError('Network error while approving device. Please try again.');
    } finally {
      setBusy('idle');
    }
  };

  const loginReturnUrl = `/pair${rawAlnumLength(code) > 0 ? `?code=${encodeURIComponent(normalizeCodeInput(code))}` : ''}`;
  const isWatch = (preview?.platform || approved?.platform || '').includes('watch') ||
    (preview?.platform || approved?.platform || '').includes('wear');
  const expiryText = useMemo(
    () => (preview?.expiresAt ? formatExpiry(preview.expiresAt) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preview?.expiresAt, tick]
  );
  const isExpired = expiryText === 'Expired';

  return (
    <main className="min-h-[100dvh] bg-[#070b0a] text-white flex flex-col items-center justify-center px-4 py-10 font-sans relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-72 w-72 rounded-full bg-emerald-500/15 blur-3xl"
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/10 bg-[#0d1412]/90 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm font-semibold tracking-wide text-emerald-300">
            StarX Flow
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Device Pairing
          </span>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {approved ? 'Device connected' : 'Pair your device'}
          </h1>
          <p className="text-sm text-white/65 leading-relaxed">
            {approved
              ? 'Your TV or watch will automatically sign in within a few seconds.'
              : 'Approve the code shown on your Android TV or companion watch to link it to your StarX Flow workspace.'}
          </p>
        </div>

        {approved ? (
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-300 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">
                  {approved.deviceLabel || platformLabel(approved.platform)}
                </p>
                <p className="text-xs text-emerald-200/90">{scopeLabel(approved.pairingScope)}</p>
              </div>
            </div>
            <div className="pt-2 flex flex-col gap-2">
              <Link
                href="/dashboard"
                className="w-full inline-flex items-center justify-center rounded-xl bg-emerald-400 px-4 py-3 text-sm font-semibold text-[#05100c] hover:bg-emerald-300 transition-colors"
              >
                Open Dashboard
              </Link>
              <button
                type="button"
                onClick={() => {
                  setApproved(null);
                  setCode('');
                  setError(null);
                  autoPreviewedRef.current = null;
                }}
                className="w-full inline-flex items-center justify-center rounded-xl border border-white/15 px-4 py-2.5 text-xs font-medium text-white/80 hover:bg-white/5 transition-colors"
              >
                Pair another device
              </button>
            </div>
          </div>
        ) : authLoading ? (
          <div className="flex items-center justify-center gap-2.5 py-8 text-sm text-white/70">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
            Checking your StarX Flow session…
          </div>
        ) : !isLoggedIn ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-white/50">Pairing Code</p>
              <p className="font-mono text-2xl font-semibold tracking-[0.2em] text-emerald-300">
                {code || 'XXXX-XXXX'}
              </p>
            </div>
            <Link
              href={`/login?returnUrl=${encodeURIComponent(loginReturnUrl)}`}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3.5 text-sm font-semibold text-[#05100c] hover:bg-emerald-300 transition-colors"
            >
              <LogIn className="h-4 w-4" />
              Sign in to approve device
            </Link>
            <p className="text-xs text-center text-white/50">
              After signing in, you’ll come straight back to approve this device.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="pair-code-input" className="block text-xs font-medium text-white/70">
                8-character pairing code
              </label>
              <div className="flex gap-2">
                <input
                  id="pair-code-input"
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={9}
                  value={code}
                  onChange={(e) => {
                    const next = normalizeCodeInput(e.target.value);
                    setCode(next);
                    setPreview(null);
                    setError(null);
                  }}
                  placeholder="ABCD-2345"
                  className="flex-1 min-w-0 rounded-xl border border-white/15 bg-black/40 px-4 py-3 font-mono text-lg tracking-[0.18em] text-white placeholder:text-white/25 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/25"
                />
                <button
                  type="button"
                  onClick={() => void handlePreview()}
                  disabled={busy !== 'idle' || rawAlnumLength(code) !== 8}
                  className="shrink-0 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-40 transition-colors"
                >
                  {busy === 'preview' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify'}
                </button>
              </div>
              {userEmail && (
                <p className="text-xs text-white/50">Signed in as {userEmail}</p>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-xs text-amber-200 leading-relaxed"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                <span>{error}</span>
              </div>
            )}

            {preview && (
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.07] p-4 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
                    {isWatch ? <Watch className="h-5 w-5" /> : <Tv className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-semibold text-white truncate">
                      {preview.deviceLabel || platformLabel(preview.platform)}
                    </p>
                    <p className="text-xs text-white/65">{platformLabel(preview.platform)}</p>
                    <p className="text-xs text-emerald-200/90">{scopeLabel(preview.pairingScope)}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs text-white/60">
                  <span>Code validity</span>
                  <span className={isExpired ? 'text-amber-300 font-medium' : 'font-mono text-white/80'}>
                    {expiryText || 'Active'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => void handleApprove()}
                  disabled={busy !== 'idle' || isExpired}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3.5 text-sm font-semibold text-[#05100c] hover:bg-emerald-300 disabled:opacity-40 transition-colors"
                >
                  {busy === 'approve' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Approving…
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Approve {platformLabel(preview.platform)}
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="pt-1 text-center">
              <Link
                href="/dashboard"
                className="text-xs text-white/55 hover:text-white/85 underline underline-offset-4"
              >
                Go to Dashboard instead
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
