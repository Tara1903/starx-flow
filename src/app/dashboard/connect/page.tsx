'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Plug,
  KeyRound,
  ShieldCheck,
  Copy,
  Check,
  Trash2,
  RefreshCw,
  ArrowLeft,
  ExternalLink,
  AlertTriangle,
  Bot,
} from 'lucide-react';

interface GrantItem {
  id: string;
  client_id: string;
  approved_scopes: string[];
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  status: string;
  expires_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

const PLATFORMS = [
  { id: 'chatgpt', name: 'ChatGPT', status: 'Live · Publisher review pending', snippet: 'Remote MCP URL: https://starx-flow.runs-on.dev/api/mcp (OAuth 2.1 PKCE)' },
  { id: 'codex', name: 'OpenAI Codex', status: 'Live (MCP HTTP)', snippet: 'codex mcp add starx-flow --url https://starx-flow.runs-on.dev/api/mcp' },
  { id: 'antigravity', name: 'Google Antigravity', status: 'Live (MCP HTTP)', snippet: '{ "mcpServers": { "starx-flow": { "serverUrl": "https://starx-flow.runs-on.dev/api/mcp" } } }' },
  { id: 'claude_code', name: 'Claude Code', status: 'Live (MCP HTTP)', snippet: 'claude mcp add --transport http starx-flow https://starx-flow.runs-on.dev/api/mcp' },
  { id: 'vscode', name: 'VS Code / Copilot', status: 'Live (MCP HTTP)', snippet: '{ "servers": { "starx-flow": { "type": "http", "url": "https://starx-flow.runs-on.dev/api/mcp" } } }' },
  { id: 'cursor', name: 'Cursor', status: 'Live (MCP HTTP)', snippet: '{ "mcpServers": { "starx-flow": { "url": "https://starx-flow.runs-on.dev/api/mcp" } } }' },
  { id: 'windsurf', name: 'Windsurf', status: 'Live (MCP HTTP)', snippet: '{ "mcpServers": { "starx-flow": { "serverUrl": "https://starx-flow.runs-on.dev/api/mcp" } } }' },
];

export default function CustomerConnectPage() {
  const [tab, setTab] = useState<'overview' | 'platforms' | 'grants' | 'keys'>('overview');
  const [grants, setGrants] = useState<GrantItem[]>([]);
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [keyLimit, setKeyLimit] = useState(1);
  const [planId, setPlanId] = useState('trial');
  const [availableScopes, setAvailableScopes] = useState<string[]>([]);
  const [authState, setAuthState] = useState<'loading' | 'ok' | 'unauth'>('loading');
  const [copiedId, setCopiedId] = useState('');
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScopes, setNewKeyScopes] = useState<string[]>(['workspace:read', 'crm:read']);
  const [revealedKey, setRevealedKey] = useState('');
  const [notice, setNotice] = useState('');
  const loadGenRef = useRef(0);
  const loadAbortRef = useRef<AbortController | null>(null);

  const loadAll = useCallback(async () => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const myGen = ++loadGenRef.current;

    setAuthState('loading');
    try {
      const [gRes, kRes] = await Promise.all([
        fetch('/api/connect/grants', { cache: 'no-store', signal: controller.signal }),
        fetch('/api/connect/keys', { cache: 'no-store', signal: controller.signal }),
      ]);
      if (myGen !== loadGenRef.current || controller.signal.aborted) return;
      if (gRes.status === 401 || kRes.status === 401) {
        setAuthState('unauth');
        return;
      }
      const gJson = await gRes.json().catch(() => null);
      const kJson = await kRes.json().catch(() => null);
      if (myGen !== loadGenRef.current || controller.signal.aborted) return;
      setGrants(gJson?.data?.grants || []);
      setKeys(kJson?.data?.keys || []);
      setKeyLimit(Number(kJson?.data?.limit ?? 1));
      setPlanId(String(kJson?.data?.planId || 'trial'));
      setAvailableScopes(kJson?.data?.availableScopes || []);
      setAuthState('ok');
    } catch {
      if (controller.signal.aborted || myGen !== loadGenRef.current) return;
      setNotice('Could not load StarX Connect data.');
      setAuthState('ok');
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const onWorkspaceChanged = () => {
      setRevealedKey('');
      setNotice('');
      setGrants([]);
      setKeys([]);
      void loadAll();
    };
    window.addEventListener('starx:workspace-changed', onWorkspaceChanged);
    return () => {
      loadAbortRef.current?.abort();
      window.removeEventListener('starx:workspace-changed', onWorkspaceChanged);
    };
  }, [loadAll]);

  async function createKey() {
    setNotice('');
    setRevealedKey('');
    try {
      const res = await fetch('/api/connect/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKeyName, scopes: newKeyScopes, expiresInDays: 90 }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) {
        setNotice(j?.error?.message || 'Could not create API key.');
        return;
      }
      setRevealedKey(String(j.data.apiKey));
      setNewKeyName('');
      await loadAll();
    } catch {
      setNotice('Network error while creating API key.');
    }
  }

  async function revokeKey(id: string) {
    setNotice('');
    try {
      const res = await fetch('/api/connect/keys', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || (j && j.ok === false)) {
        setNotice(j?.error?.message || 'Could not revoke API key.');
        return;
      }
      await loadAll();
    } catch {
      setNotice('Network error while revoking API key.');
    }
  }

  async function revokeGrant(grantId: string) {
    setNotice('');
    try {
      const res = await fetch('/api/connect/grants', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grantId }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || (j && j.ok === false)) {
        setNotice(j?.error?.message || 'Could not revoke client authorization.');
        return;
      }
      await loadAll();
    } catch {
      setNotice('Network error while revoking client authorization.');
    }
  }

  function copy(id: string, text: string) {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  if (authState === 'loading') {
    return <div className="p-6 text-sm text-ink-secondary">Loading StarX Connect...</div>;
  }

  if (authState === 'unauth') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-divider bg-surface p-8">
          <h1 className="text-xl font-semibold text-ink">Sign in required</h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Sign in to manage inbound AI assistant authorizations and workspace developer keys.
          </p>
          <Link href="/login?returnUrl=/dashboard/connect" className="mt-5 inline-flex rounded-lg bg-action px-4 py-2 text-sm font-medium text-on-action hover:bg-action-hover">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const activeGrants = grants.filter((g) => !g.revoked_at);
  const activeKeys = keys.filter((k) => k.status === 'active');

  return (
    <div className="text-ink">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-divider pb-5">
          <div>
            <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Business OS
            </Link>
            <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-semibold tracking-tight">
              <Plug className="h-6 w-6 text-selected" /> StarX Connect
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Manage <strong>inbound</strong> access from external AI assistants and developer apps to your StarX Flow workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/docs/connect" className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-raised">
              Developer Docs <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <Link href="/dashboard/workforce" className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-raised">
              <Bot className="h-3.5 w-3.5" /> Outbound Workforce Apps
            </Link>
          </div>
        </header>

        <div className="rounded-xl border border-selected/25 bg-selected-surface p-4 text-xs text-ink">
          <strong>Inbound vs. Outbound:</strong> StarX Connect controls <em>external assistants calling into</em> your workspace (ChatGPT, Codex, Antigravity, Claude, VS Code, SDK). To connect <em>StarX AI employees out to</em> external apps like Slack or Notion, use{' '}
          <Link href="/dashboard/workforce" className="underline">AI Workforce</Link>.
        </div>

        <nav className="flex flex-wrap gap-2" aria-label="Connect sections">
          {([
            ['overview', 'Overview'],
            ['platforms', 'AI Platforms'],
            ['grants', `Authorized Apps (${activeGrants.length})`],
            ['keys', `API Keys (${activeKeys.length}/${keyLimit})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setNotice('');
              }}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium cursor-pointer transition-colors ${
                tab === id
                  ? 'bg-action text-on-action'
                  : 'border border-divider bg-surface text-ink-secondary hover:bg-raised hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {notice && (
          <div role="alert" className="rounded-lg border border-state-error/35 bg-state-error/10 px-3.5 py-2.5 text-xs text-state-error-ink">
            {notice}
          </div>
        )}

        {tab === 'overview' && (
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-divider bg-surface p-5">
              <p className="text-xs text-ink-muted">Authorized external apps</p>
              <p className="mt-2 text-3xl font-semibold text-ink tabular-nums">{activeGrants.length}</p>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-5">
              <p className="text-xs text-ink-muted">Workspace API keys ({planId})</p>
              <p className="mt-2 text-3xl font-semibold text-ink tabular-nums">
                {activeKeys.length} <span className="text-base font-normal text-ink-muted">/ {keyLimit}</span>
              </p>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-5">
              <p className="text-xs text-ink-muted">Remote MCP Endpoint</p>
              <p className="mt-2 truncate font-mono text-xs text-selected">https://starx-flow.runs-on.dev/api/mcp</p>
              <p className="mt-1 text-[11px] text-ink-muted">OAuth 2.1 PKCE S256 · Streamable HTTP</p>
            </div>
          </section>
        )}

        {tab === 'platforms' && (
          <section className="grid gap-4 md:grid-cols-2">
            {PLATFORMS.map((p) => (
              <div key={p.id} className="rounded-xl border border-divider bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold text-ink">{p.name}</h2>
                  <span className="rounded-full bg-raised border border-divider px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                    {p.status}
                  </span>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-lg bg-canvas-alt border border-divider p-3 font-mono text-xs text-ink">{p.snippet}</pre>
                <button
                  type="button"
                  onClick={() => copy(p.id, p.snippet)}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-selected hover:underline cursor-pointer"
                >
                  {copiedId === p.id ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy config</>}
                </button>
              </div>
            ))}
          </section>
        )}

        {tab === 'grants' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">OAuth Client Authorizations</h2>
              <button type="button" onClick={loadAll} className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink cursor-pointer">
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
            </div>
            {grants.length === 0 ? (
              <p className="rounded-xl border border-dashed border-control-border p-6 text-sm text-ink-muted">
                No external AI assistants have been authorized for this workspace yet.
              </p>
            ) : (
              grants.map((g) => (
                <div key={g.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-divider bg-surface p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-selected" />
                      <span className="truncate font-mono text-xs text-ink">{g.client_id}</span>
                      {g.revoked_at && <span className="rounded bg-state-error/15 px-1.5 py-0.5 text-[10px] text-state-error-ink">Revoked</span>}
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">Scopes: {g.approved_scopes.join(', ')}</p>
                  </div>
                  {!g.revoked_at && (
                    <button
                      type="button"
                      onClick={() => revokeGrant(g.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-state-error/40 px-3 py-1.5 text-xs font-medium text-state-error-ink hover:bg-state-error/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Revoke
                    </button>
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {tab === 'keys' && (
          <section className="space-y-5">
            <div className="rounded-xl border border-divider bg-surface p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                <KeyRound className="h-4 w-4 text-selected" /> Create Workspace API Key
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Plan <strong>{planId}</strong> allows up to <strong>{keyLimit}</strong> active workspace key(s). Keys expire after 90 days by default.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key label (e.g., Next.js Backend)"
                  className="flex-1 rounded-lg border border-control-border bg-canvas-alt px-3 py-2 text-sm text-ink"
                />
                <button
                  type="button"
                  disabled={newKeyName.trim().length < 2}
                  onClick={createKey}
                  className="rounded-lg bg-action px-4 py-2 text-sm font-medium text-on-action hover:bg-action-hover disabled:opacity-50 cursor-pointer"
                >
                  Generate key
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {availableScopes.slice(0, 8).map((sc) => (
                  <label key={sc} className="inline-flex cursor-pointer items-center gap-1 rounded border border-divider bg-canvas-alt px-2 py-1 font-mono text-[11px] text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={newKeyScopes.includes(sc)}
                      onChange={() =>
                        setNewKeyScopes((prev) =>
                          prev.includes(sc) ? prev.filter((x) => x !== sc) : [...prev, sc]
                        )
                      }
                    />
                    {sc}
                  </label>
                ))}
              </div>
              {revealedKey && (
                <div className="mt-4 rounded-lg border border-state-warning/40 bg-state-warning/10 p-3 text-xs text-state-warning-ink">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5" /> Copy now — shown once only:
                  </p>
                  <code className="mt-1 block break-all font-mono text-ink">{revealedKey}</code>
                </div>
              )}
            </div>

            <div className="space-y-2">
              {keys.map((k) => (
                <div key={k.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-divider bg-surface p-4">
                  <div>
                    <p className="text-sm font-medium text-ink">{k.name} <code className="ml-2 font-mono text-xs text-ink-muted">{k.key_prefix}…</code></p>
                    <p className="mt-0.5 text-xs text-ink-muted">{k.scopes.join(', ')} · {k.status}</p>
                  </div>
                  {k.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => revokeKey(k.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-state-error/40 px-3 py-1.5 text-xs font-medium text-state-error-ink hover:bg-state-error/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
