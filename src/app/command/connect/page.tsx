'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Shield, Plug, AlertTriangle, ArrowLeft, Activity, PackageCheck } from 'lucide-react';

interface CommandConnectPayload {
  overview: {
    activeClients: number;
    activeGrants: number;
    activeWorkspaceKeys: number;
    securityEvents24h: number;
    toolCount: number;
    scopeCount: number;
  };
  flags: Array<{ flag_key: string; enabled: boolean; description?: string }>;
  clients: Array<{ client_id: string; client_name: string; client_kind: string; trust_tier: string; status: string }>;
  publications: Array<{ platform_key: string; display_name: string; stage: string; package_version: string; blocker_note?: string }>;
  securityEvents: Array<{ id: string; event_type: string; severity: string; client_id?: string; created_at: string }>;
  tools: Array<{ id: string; group: string; scope: string; riskClass: string; availability: string }>;
}

export default function CommandConnectPage() {
  const [data, setData] = useState<CommandConnectPayload | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'denied'>('loading');
  const [tab, setTab] = useState<'overview' | 'clients' | 'tools' | 'security' | 'pubs'>('overview');
  const [msg, setMsg] = useState('');

  async function load() {
    setStatus('loading');
    const res = await fetch('/api/command/connect', { cache: 'no-store' });
    if (res.status === 401 || res.status === 403) {
      setStatus('denied');
      return;
    }
    const j = await res.json().catch(() => null);
    setData(j?.data || null);
    setStatus('ok');
  }

  useEffect(() => {
    load();
  }, []);

  async function runAction(body: Record<string, unknown>) {
    setMsg('');
    const res = await fetch('/api/command/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok) {
      setMsg(j?.error?.message || `Action blocked (${res.status}). Step-up verification may be required.`);
      return;
    }
    await load();
  }

  if (status === 'loading') {
    return <main className="min-h-screen bg-zinc-950 p-8 text-sm text-zinc-400">Loading Command Connect Control Center...</main>;
  }
  if (status === 'denied' || !data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-100">
        <div className="max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-8">
          <h1 className="text-lg font-semibold">Platform Operator Access Required</h1>
          <p className="mt-2 text-xs text-zinc-400">Sign in with an authorized StarX Command account carrying <code>integrations.read</code>.</p>
          <Link href="/command" className="mt-5 inline-flex rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white">
            Return to Command
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-8 text-zinc-900 sm:px-6 lg:px-8 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <Link href="/command" className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5" /> StarX Command 2.0
            </Link>
            <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-semibold">
              <Plug className="h-6 w-6 text-emerald-500" /> Connect Control Center
            </h1>
            <p className="mt-1 text-xs text-zinc-500">
              Platform governance for inbound OAuth 2.1 clients, MCP tools, kill switches, and marketplace stages. Zero raw customer tokens exposed.
            </p>
          </div>
          <Link href="/command/workforce" className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium dark:border-zinc-700">
            Workforce Control
          </Link>
        </header>

        {msg && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {msg}
          </div>
        )}

        <nav className="flex flex-wrap gap-2">
          {([
            ['overview', 'Overview & Kill Switches'],
            ['clients', `OAuth Clients (${data.clients.length})`],
            ['tools', `Tool Catalog (${data.tools.length})`],
            ['security', `Security Events (${data.securityEvents.length})`],
            ['pubs', `Publications (${data.publications.length})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
                tab === id
                  ? 'bg-emerald-600 text-white'
                  : 'border border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === 'overview' && (
          <div className="space-y-5">
            <section className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-xs text-zinc-500">Active OAuth clients</p>
                <p className="mt-1 text-2xl font-semibold">{data.overview.activeClients}</p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-xs text-zinc-500">Active grants</p>
                <p className="mt-1 text-2xl font-semibold">{data.overview.activeGrants}</p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-xs text-zinc-500">Workspace API keys</p>
                <p className="mt-1 text-2xl font-semibold">{data.overview.activeWorkspaceKeys}</p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <p className="text-xs text-zinc-500">Security events (24h)</p>
                <p className="mt-1 text-2xl font-semibold">{data.overview.securityEvents24h}</p>
              </div>
            </section>

            <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-500" /> Emergency Kill Switches (Step-Up Protected)
              </h2>
              <div className="mt-4 space-y-3">
                {data.flags.map((f) => (
                  <div key={f.flag_key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                    <div>
                      <p className="font-mono text-xs font-semibold">{f.flag_key}</p>
                      <p className="text-[11px] text-zinc-500">{f.description || 'Connect runtime gate'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => runAction({ action: 'toggle_kill_switch', flagKey: f.flag_key, enabled: !f.enabled })}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                        f.enabled ? 'bg-red-600 text-white' : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'
                      }`}
                    >
                      {f.enabled ? 'Enabled — Disable' : 'Disabled — Enable'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'clients' && (
          <section className="space-y-2">
            {data.clients.map((c) => (
              <div key={c.client_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div>
                  <p className="text-sm font-medium">{c.client_name} <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] dark:bg-zinc-800">{c.trust_tier}</span></p>
                  <p className="font-mono text-xs text-zinc-500">{c.client_id} · {c.status}</p>
                </div>
                {c.status === 'active' ? (
                  <button type="button" onClick={() => runAction({ action: 'suspend_client', clientId: c.client_id, reason: 'operator_suspend' })} className="rounded border border-red-300 px-3 py-1 text-xs text-red-600">
                    Suspend
                  </button>
                ) : (
                  <button type="button" onClick={() => runAction({ action: 'reactivate_client', clientId: c.client_id })} className="rounded border border-emerald-400 px-3 py-1 text-xs text-emerald-600">
                    Reactivate
                  </button>
                )}
              </div>
            ))}
          </section>
        )}

        {tab === 'tools' && (
          <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                <tr><th className="p-3">Tool ID</th><th className="p-3">Group</th><th className="p-3">Scope</th><th className="p-3">Risk</th><th className="p-3">Availability</th></tr>
              </thead>
              <tbody>
                {data.tools.map((t) => (
                  <tr key={t.id} className="border-b border-zinc-100 dark:border-zinc-800/60">
                    <td className="p-3 font-mono">{t.id}</td>
                    <td className="p-3">{t.group}</td>
                    <td className="p-3 font-mono">{t.scope}</td>
                    <td className="p-3">{t.riskClass}</td>
                    <td className="p-3">{t.availability}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === 'security' && (
          <section className="space-y-2">
            {data.securityEvents.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-300 p-6 text-xs text-zinc-500 dark:border-zinc-700">
                <Activity className="mr-1.5 inline h-4 w-4" /> Zero Connect security events in the past 24 hours.
              </p>
            ) : (
              data.securityEvents.map((e) => (
                <div key={e.id} className="rounded-lg border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                  <Shield className="mr-1.5 inline h-3.5 w-3.5 text-emerald-500" />
                  <strong>{e.event_type}</strong> ({e.severity}) · {e.client_id || 'n/a'} · {e.created_at}
                </div>
              ))
            )}
          </section>
        )}

        {tab === 'pubs' && (
          <section className="space-y-2">
            {data.publications.map((p) => (
              <div key={p.platform_key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                <span><PackageCheck className="mr-1.5 inline h-4 w-4 text-emerald-500" /><strong>{p.display_name}</strong> v{p.package_version}</span>
                <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono dark:bg-zinc-800">{p.stage}</span>
              </div>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
