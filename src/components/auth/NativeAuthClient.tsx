'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Lock, Monitor, RefreshCw, ShieldAlert, Smartphone } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { clearAccessTokenCookie, syncAccessTokenCookie } from '@/lib/auth/clientCookie';

interface WorkspaceOption {
  id: string;
  name: string;
  role: string;
  plan: string;
}

interface NativeSessionPayload {
  consentToken: string;
  user: { id: string; email: string };
  client: {
    clientId: string;
    displayName: string;
    platformFamily: 'desktop' | 'android' | 'ios' | 'chromeos';
    redirectUri: string;
  };
  device: {
    deviceLabel: string;
    platform: string | null;
    appVersion: string | null;
  } | null;
  provider: 'starx' | 'google';
  workspaces: WorkspaceOption[];
}

export function NativeAuthClient({ queryString }: { queryString: string }) {
  const router = useRouter();
  const params = useMemo(() => new URLSearchParams(queryString), [queryString]);
  const provider = params.get('provider') === 'google' ? 'google' : 'starx';

  const cleanParams = useMemo(() => {
    const next = new URLSearchParams(params.toString());
    // Strip any transient Supabase OAuth callback params before reusing returnUrl
    next.delete('code');
    next.delete('error');
    next.delete('error_code');
    next.delete('error_description');
    return next;
  }, [params]);

  const cleanReturnPath = useMemo(() => `/auth/native?${cleanParams.toString()}`, [cleanParams]);
  const stateKey = useMemo(() => `starx_native_google_once_${cleanParams.get('state')?.slice(0, 16) || 'x'}`, [cleanParams]);

  const [view, setView] = useState<
    'loading' | 'google_handoff' | 'consent' | 'submitting' | 'redirecting' | 'error'
  >('loading');
  const [payload, setPayload] = useState<NativeSessionPayload | null>(null);
  const [clientName, setClientName] = useState('StarX Flow');
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [redirectUrl, setRedirectUrl] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const ranRef = useRef(false);

  const startGoogleOAuth = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setErrorMsg('Authentication provider is not configured on this server.');
      setView('error');
      return;
    }
    setView('google_handoff');
    setErrorMsg('');
    try {
      sessionStorage.setItem(stateKey, '1');
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${cleanReturnPath}`,
        },
      });
      if (error) {
        setErrorMsg(error.message || 'Could not start Google sign-in.');
      }
    } catch {
      setErrorMsg('Network error starting Google sign-in.');
    }
  }, [cleanReturnPath, stateKey]);

  const bootstrap = useCallback(async () => {
    setView('loading');
    setErrorMsg('');

    try {
      // Reject implicit URL-fragment tokens (prevents fragment leakage & login CSRF)
      if (typeof window !== 'undefined' && window.location.hash) {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        if (hashParams.has('access_token') || hashParams.has('refresh_token')) {
          window.history.replaceState({}, '', cleanReturnPath);
          setErrorMsg('Unsafe authentication response rejected. Please restart sign-in from your StarX Flow app.');
          setView('error');
          return;
        }
      }

      // Handle OAuth provider error returned from Google / Supabase before checking session
      const urlErr = params.get('error_description') || params.get('error');
      if (urlErr && !params.get('code')) {
        setErrorMsg(urlErr.replace(/\+/g, ' '));
        setView('error');
        return;
      }

      // If Supabase returned a PKCE code on our authorize page, exchange it first and strip it from the URL
      let token: string | null = null;
      if (isSupabaseConfigured) {
        const supaCode = params.get('code');
        if (supaCode && !supaCode.startsWith('sxna_')) {
          const { data: ex } = await supabase.auth.exchangeCodeForSession(supaCode).catch(() => ({ data: { session: null } }));
          token = ex?.session?.access_token ?? null;
          window.history.replaceState({}, '', cleanReturnPath);
        }
        if (!token) {
          const { data: sessData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
          token = sessData?.session?.access_token ?? null;
        }
        if (token) {
          await syncAccessTokenCookie();
        }
      }
      setAccessToken(token);

      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(`/api/auth/native/session?${cleanParams.toString()}`, {
        cache: 'no-store',
        headers,
      });
      const json = (await res.json().catch(() => null)) as
        | ({ ok: boolean; error?: string; client?: { displayName?: string } } & Partial<NativeSessionPayload>)
        | null;

      if (json?.client?.displayName) setClientName(json.client.displayName);

      if (res.status === 401) {
        if (provider === 'google') {
          let alreadyTried = false;
          try {
            alreadyTried = sessionStorage.getItem(stateKey) === '1';
          } catch {
            alreadyTried = true;
          }
          if (!alreadyTried) {
            await startGoogleOAuth();
          } else {
            setView('google_handoff');
          }
          return;
        }
        // Primary flow: reuse full existing website /login (defaults to 8-character email OTP!)
        router.replace(`/login?returnUrl=${encodeURIComponent(cleanReturnPath)}&method=otp`);
        return;
      }

      if (!res.ok || !json?.ok || !json.consentToken || !json.client || !json.user) {
        setErrorMsg(json?.error || 'This sign-in link is invalid or expired. Start again from your StarX Flow app.');
        setView('error');
        return;
      }

      const loaded = json as NativeSessionPayload;
      try {
        sessionStorage.removeItem(stateKey);
      } catch {
        // Ignore storage errors
      }
      setPayload(loaded);
      setClientName(loaded.client.displayName);
      setSelectedOrgId(loaded.workspaces[0]?.id || loaded.user.id);
      setView('consent');
    } catch {
      setErrorMsg('Unable to reach StarX Flow. Check your internet connection and try again.');
      setView('error');
    }
  }, [cleanParams, cleanReturnPath, params, provider, router, startGoogleOAuth, stateKey]);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;
    void bootstrap();
  }, [bootstrap]);

  async function submitDecision(decision: 'approve' | 'deny') {
    if (!payload) return;
    setView('submitting');
    setErrorMsg('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch('/api/auth/native/authorize', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          decision,
          consent_token: payload.consentToken,
          organization_id: selectedOrgId,
          client_id: payload.client.clientId,
          redirect_uri: payload.client.redirectUri,
          code_challenge: cleanParams.get('code_challenge') || '',
          code_challenge_method: 'S256',
          state: cleanParams.get('state') || '',
          provider: payload.provider,
          device_id: cleanParams.get('device_id') || null,
          device_label: cleanParams.get('device_label') || null,
          platform: cleanParams.get('platform') || null,
          app_version: cleanParams.get('app_version') || null,
        }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; redirectUrl?: string; error?: string } | null;
      if (!res.ok || !json?.ok || !json.redirectUrl) {
        setErrorMsg(json?.error || 'Authorization could not be completed.');
        setView('consent');
        return;
      }
      setRedirectUrl(json.redirectUrl);
      setView('redirecting');
      // Client-side navigation respects global CSP `form-action 'self'`
      window.location.assign(json.redirectUrl);
    } catch {
      setErrorMsg('Network error submitting authorization.');
      setView('consent');
    }
  }

  async function handleSwitchAccount() {
    try {
      await supabase.auth.signOut();
      clearAccessTokenCookie();
      sessionStorage.removeItem(stateKey);
    } catch {
      // Proceed to login screen
    }
    router.replace(`/login?returnUrl=${encodeURIComponent(cleanReturnPath)}&method=otp`);
  }

  const isDesktop = payload?.client.platformFamily === 'desktop';

  if (view === 'loading') {
    return (
      <div className="mx-auto w-full max-w-md rounded-3xl border border-emerald-500/20 bg-zinc-950/90 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
        <h1 className="text-lg font-semibold text-zinc-50">Checking your StarX Flow session</h1>
        <p className="mt-2 text-xs text-zinc-400">Preparing secure browser sign-in for {clientName}…</p>
      </div>
    );
  }

  if (view === 'google_handoff') {
    return (
      <div className="mx-auto w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-950/95 p-8 shadow-2xl">
        <div className="flex items-center gap-2 text-emerald-400">
          <Lock className="h-4 w-4" />
          <span className="text-xs font-semibold uppercase tracking-wider">StarX Flow</span>
        </div>
        <h1 className="mt-3 text-xl font-semibold text-zinc-50">Continue with Google</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in with Google to authorize <strong className="text-zinc-200">{clientName}</strong>. No tokens are placed in redirect links.
        </p>
        {errorMsg && (
          <p className="mt-4 rounded-xl border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {errorMsg}
          </p>
        )}
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={() => void startGoogleOAuth()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 cursor-pointer"
          >
            Continue with Google
          </button>
          <Link
            href={`/login?returnUrl=${encodeURIComponent(cleanReturnPath)}&method=otp`}
            className="flex w-full items-center justify-center rounded-2xl border border-zinc-700 px-4 py-2.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-900"
          >
            Use StarX Flow email code instead
          </Link>
        </div>
      </div>
    );
  }

  if (view === 'error') {
    return (
      <div className="mx-auto w-full max-w-md rounded-3xl border border-red-900/50 bg-zinc-950/95 p-8 shadow-2xl">
        <div className="flex items-center gap-2.5 text-red-400">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <h1 className="text-lg font-semibold">Authorization could not continue</h1>
        </div>
        <p className="mt-3 text-sm text-zinc-400">{errorMsg}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void bootstrap()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
          <Link
            href="/login"
            className="inline-flex items-center rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-medium text-zinc-200 hover:bg-zinc-900"
          >
            Back to StarX Flow web
          </Link>
        </div>
      </div>
    );
  }

  if (view === 'redirecting' && redirectUrl) {
    return (
      <div className="mx-auto w-full max-w-md rounded-3xl border border-emerald-500/30 bg-zinc-950/95 p-8 text-center shadow-2xl">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
        <h1 className="mt-4 text-xl font-semibold text-zinc-50">Returning to {clientName}</h1>
        <p className="mt-2 text-xs text-zinc-400">
          Your device authorization completed. You can close this browser tab once the app opens.
        </p>
        <a
          href={redirectUrl}
          className="mt-6 inline-flex w-full items-center justify-center rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
        >
          Open {clientName}
        </a>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-md rounded-3xl border border-emerald-500/25 bg-zinc-950/95 p-7 shadow-2xl sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-emerald-400">
          {isDesktop ? <Monitor className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
          <span className="text-xs font-semibold uppercase tracking-wider">Authorize App</span>
        </div>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
          PKCE S256
        </span>
      </div>

      <h1 className="mt-3 text-xl font-semibold tracking-tight text-zinc-50">
        Connect {clientName}
      </h1>
      <p className="mt-1.5 text-xs text-zinc-400">
        Signed in as <strong className="text-zinc-200">{payload?.user.email}</strong>.
        {payload?.device?.deviceLabel ? ` Device: ${payload.device.deviceLabel}.` : ''}
      </p>

      <div className="mt-5">
        <label htmlFor="native-workspace-select" className="block text-xs font-medium text-zinc-300">
          Workspace
        </label>
        <select
          id="native-workspace-select"
          value={selectedOrgId}
          onChange={(e) => setSelectedOrgId(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
        >
          {(payload?.workspaces || []).map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.role})
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-400">
        StarX Flow will issue a short-lived, single-use authorization code for this device. No access or refresh tokens are sent in the redirect URL. You can revoke this device anytime in Settings → Devices.
      </div>

      {errorMsg && (
        <p className="mt-4 rounded-xl border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
          {errorMsg}
        </p>
      )}

      <div className="mt-6 space-y-2.5">
        <button
          type="button"
          disabled={view === 'submitting' || !selectedOrgId}
          onClick={() => void submitDecision('approve')}
          className="w-full rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
        >
          {view === 'submitting' ? 'Authorizing…' : `Authorize ${clientName}`}
        </button>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={view === 'submitting'}
            onClick={() => void submitDecision('deny')}
            className="flex-1 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={view === 'submitting'}
            onClick={() => void handleSwitchAccount()}
            className="flex-1 rounded-xl border border-zinc-800 px-3 py-2 text-xs font-medium text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 disabled:opacity-50 cursor-pointer"
          >
            Switch account
          </button>
        </div>
      </div>
    </div>
  );
}
