import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { CheckCircle2 } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Returning to StarX Flow',
  robots: { index: false, follow: false },
};

/**
 * Verified App Link / Universal Link fallback landing page.
 *
 * - On Android: uses a package-pinned `intent://` URI so Chrome/Samsung Internet/Edge deliver
 *   the exact `https://starx-flow.runs-on.dev/auth/native/callback` URI to `com.starxflow.mobile`
 *   (strictly matching PKCE `redirect_uri` and preventing custom-scheme hijacking).
 * - On iOS / other platforms: falls back to `starxflow://auth/callback` matching `StarXNativeBrowserAuth.swift`.
 *
 * Never renders or forwards access tokens, refresh tokens, or OTP hashes.
 */
export default async function NativeAuthCallbackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [sp, reqHeaders] = await Promise.all([searchParams, headers()]);
  const safe = new URLSearchParams();
  const code = typeof sp.code === 'string' ? sp.code.trim() : '';
  const state = typeof sp.state === 'string' ? sp.state.trim() : '';
  const error = typeof sp.error === 'string' ? sp.error.trim() : '';

  if (code && /^sxna_[A-Za-z0-9_-]{32,123}$/.test(code)) safe.set('code', code);
  if (error && /^[a-z_]{2,48}$/i.test(error)) safe.set('error', error);
  if (state && /^[A-Za-z0-9\-._~]{16,256}$/.test(state)) safe.set('state', state);

  const qs = safe.toString() ? `?${safe.toString()}` : '';
  const ua = reqHeaders.get('user-agent') || '';
  const isAndroid = /Android/i.test(ua);
  const deepLink = isAndroid
    ? `intent://starx-flow.runs-on.dev/auth/native/callback${qs}#Intent;scheme=https;package=com.starxflow.mobile;end`
    : `starxflow://auth/callback${qs}`;

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12 text-ink">
      <div className="mx-auto w-full max-w-md rounded-3xl border border-emerald-500/25 bg-zinc-950/95 p-8 text-center shadow-2xl">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
        <h1 className="mt-4 text-xl font-semibold text-zinc-50">Return to StarX Flow</h1>
        <p className="mt-2 text-xs text-zinc-400">
          Tap below if the StarX Flow app did not reopen automatically.
        </p>
        <a
          href={deepLink}
          className="mt-6 inline-flex w-full items-center justify-center rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
        >
          Open StarX Flow
        </a>
      </div>
    </main>
  );
}
