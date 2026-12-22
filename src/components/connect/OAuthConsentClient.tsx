'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ShieldAlert, ShieldCheck, CheckCircle2, Lock, ExternalLink } from 'lucide-react';

interface WorkspaceOption {
  id: string;
  name: string;
  role: string;
  plan: string;
}

interface ScopeMeta {
  scope: string;
  label: string;
  description: string;
  risk: 'read' | 'write' | 'execute';
}

interface ConsentSession {
  authenticated: boolean;
  consentToken?: string;
  client?: {
    clientId: string;
    clientName: string;
    clientKind: string;
    trustTier: 'verified_partner' | 'cimd_verified' | 'unverified_dcr';
    verifiedOrigin: string | null;
    redirectUri: string;
  };
  resourceUri?: string;
  requestedScopes?: ScopeMeta[];
  workspaces?: WorkspaceOption[];
  error?: string;
}

export function OAuthConsentClient({ queryString }: { queryString: string }) {
  const params = useMemo(() => new URLSearchParams(queryString), [queryString]);
  const [state, setState] = useState<'loading' | 'ready' | 'submitting' | 'error'>('loading');
  const [session, setSession] = useState<ConsentSession | null>(null);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/connect/oauth/session?${params.toString()}`, { cache: 'no-store' })
      .then(async (r) => {
        const data = await r.json().catch(() => null);
        if (!active) return;
        if (r.status === 401) {
          setSession({ authenticated: false });
          setState('ready');
          return;
        }
        if (!r.ok || !data?.ok) {
          setErrorMsg(data?.error?.message || 'Authorization request is invalid or disabled.');
          setState('error');
          return;
        }
        const payload = data.data as ConsentSession;
        setSession({ ...payload, authenticated: true });
        if (payload.workspaces?.length) setSelectedWorkspaceId(payload.workspaces[0].id);
        // Pre-select read scopes only; write/execute scopes require deliberate opt-in!
        const initial = new Set<string>();
        for (const s of payload.requestedScopes || []) {
          if (s.risk === 'read') initial.add(s.scope);
        }
        setSelectedScopes(initial);
        setState('ready');
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg('Unable to reach StarX Flow authorization service.');
        setState('error');
      });
    return () => {
      active = false;
    };
  }, [params]);

  async function submitDecision(decision: 'approve' | 'deny') {
    if (!session?.consentToken || !session.client) return;
    setState('submitting');
    setErrorMsg('');
    try {
      const res = await fetch('/api/connect/oauth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          consent_token: session.consentToken,
          organization_id: selectedWorkspaceId,
          approved_scopes: Array.from(selectedScopes),
          client_id: session.client.clientId,
          redirect_uri: session.client.redirectUri,
          resource: session.resourceUri,
          code_challenge: params.get('code_challenge') || '',
          code_challenge_method: 'S256',
          state: params.get('state') || '',
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.data?.redirectUrl) {
        setErrorMsg(data?.error?.message || 'Authorization decision could not be completed.');
        setState('ready');
        return;
      }
      // Client-side navigation respects global CSP form-action 'self' without weakening policy!
      window.location.assign(String(data.data.redirectUrl));
    } catch {
      setErrorMsg('Network error submitting authorization decision.');
      setState('ready');
    }
  }

  function toggleScope(scope: string) {
    setSelectedScopes((prev) => {
      const next = new Set(prev);
      if (next.has(scope)) next.delete(scope);
      else next.add(scope);
      return next;
    });
  }

  if (state === 'loading') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-950">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Verifying authorization request...</p>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 dark:border-red-900/50 dark:bg-zinc-950">
        <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
          <ShieldAlert className="h-6 w-6 shrink-0" />
          <h1 className="text-lg font-semibold">Authorization request rejected</h1>
        </div>
        <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">{errorMsg}</p>
        <Link href="/dashboard/connect" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 hover:underline dark:text-emerald-400">
          Return to StarX Connect
        </Link>
      </div>
    );
  }

  if (!session?.authenticated) {
    const nextUrl = encodeURIComponent(`/oauth/consent?${queryString}`);
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
          <Lock className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-wider">StarX Connect</span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Sign in to authorize access
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          An external AI assistant or application wants to connect to your StarX Flow workspace. Sign in with your StarX Flow account first to review permissions.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={`/login?next=${nextUrl}`} className="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700">
            Sign in to StarX Flow
          </Link>
          <Link href={`/signup?next=${nextUrl}`} className="inline-flex items-center justify-center rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900">
            Create account
          </Link>
        </div>
      </div>
    );
  }

  const client = session.client!;
  const isVerified = client.trustTier !== 'unverified_dcr';
  const redirectHost = (() => {
    try { return new URL(client.redirectUri).origin; } catch { return client.redirectUri; }
  })();

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            StarX Connect Authorization
          </span>
          <h1 className="mt-1 text-xl font-semibold text-zinc-900 dark:text-zinc-50">
            Authorize &ldquo;{client.clientName}&rdquo;
          </h1>
          <p className="mt-1 text-xs text-zinc-500 break-all">
            Redirect target: <code className="font-mono">{redirectHost}</code>
          </p>
        </div>
        {isVerified ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            {client.trustTier === 'verified_partner' ? 'Verified partner' : 'Domain verified'}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Unverified client
          </span>
        )}
      </div>

      {!isVerified && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          Display names on dynamically registered clients are self-declared and are not verified by StarX Flow. Only approve if you initiated this connection from a tool you trust.
        </div>
      )}

      <div className="mt-6">
        <label htmlFor="workspace-select" className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
          Select workspace to share
        </label>
        <select
          id="workspace-select"
          value={selectedWorkspaceId}
          onChange={(e) => setSelectedWorkspaceId(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          {(session.workspaces || []).map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.role} · {w.plan})
            </option>
          ))}
        </select>
      </div>

      <div className="mt-6">
        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
          Requested permissions
        </p>
        <p className="mt-0.5 text-xs text-zinc-500">
          Read permissions are pre-selected. Write and execution permissions require explicit opt-in. Sensitive mutations still require approval in StarX Flow.
        </p>
        <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
          {(session.requestedScopes || []).map((s) => (
            <label
              key={s.scope}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200 p-3 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900/60"
            >
              <input
                type="checkbox"
                checked={selectedScopes.has(s.scope)}
                onChange={() => toggleScope(s.scope)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-emerald-600"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{s.label}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    s.risk === 'execute'
                      ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                      : s.risk === 'write'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}>
                    {s.risk}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-500">{s.description}</p>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-400">{s.scope}</p>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="mt-5 rounded-xl bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
        <p className="flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          Data-sharing disclosure
        </p>
        <p className="mt-1">
          Data returned to this external client is governed by that client&apos;s own privacy and retention policies, not StarX Flow&apos;s. You can revoke this connection at any time in{' '}
          <Link href="/dashboard/connect" className="text-emerald-600 underline dark:text-emerald-400">
            Dashboard → Connect
          </Link>
          .{' '}
          <Link href="/privacy" className="inline-flex items-center gap-0.5 text-emerald-600 underline dark:text-emerald-400">
            Privacy Policy <ExternalLink className="h-3 w-3" />
          </Link>
        </p>
      </div>

      {errorMsg && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300">
          {errorMsg}
        </p>
      )}

      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <button
          type="button"
          disabled={state === 'submitting'}
          onClick={() => submitDecision('deny')}
          className="rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
        >
          Deny access
        </button>
        <button
          type="button"
          disabled={state === 'submitting' || !selectedWorkspaceId || selectedScopes.size === 0}
          onClick={() => submitDecision('approve')}
          className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {state === 'submitting' ? 'Authorizing...' : `Approve ${selectedScopes.size} permission${selectedScopes.size === 1 ? '' : 's'}`}
        </button>
      </div>
    </div>
  );
}
