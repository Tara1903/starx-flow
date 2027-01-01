import type { Metadata } from 'next';
import Link from 'next/link';
import { CONNECT_SCOPES } from '@/lib/connect/contracts';
import { CONNECT_TOOLS } from '@/lib/connect/toolCatalog';
import { SEO_CONFIG, getBreadcrumbs, getCanonicalUrl, getPageMeta } from '@/lib/seoConfig';
import { JsonLd, breadcrumbSchema, techArticleSchema, webPageSchema } from '@/components/seo/SchemaMarkup';

const pageMeta = getPageMeta('/docs/connect');
const canonicalUrl = getCanonicalUrl('/docs/connect');

export const metadata: Metadata = {
  title: pageMeta.title,
  description: pageMeta.description,
  alternates: { canonical: canonicalUrl },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    url: canonicalUrl,
    images: [
      {
        url: SEO_CONFIG.defaultOgImage,
        width: 1200,
        height: 630,
        alt: pageMeta.title,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    images: [SEO_CONFIG.defaultOgImage],
  },
};

const QUICKSTART_CONFIGS = [
  { name: 'Codex CLI', code: 'codex mcp add starx-flow --url https://starx-flow.runs-on.dev/api/mcp' },
  { name: 'Google Antigravity (.agents/mcp_config.json)', code: '{\n  "mcpServers": {\n    "starx-flow": { "serverUrl": "https://starx-flow.runs-on.dev/api/mcp" }\n  }\n}' },
  { name: 'Claude Code', code: 'claude mcp add --transport http starx-flow https://starx-flow.runs-on.dev/api/mcp' },
  { name: 'VS Code (.vscode/mcp.json)', code: '{\n  "servers": {\n    "starx-flow": {\n      "type": "http",\n      "url": "https://starx-flow.runs-on.dev/api/mcp",\n      "oauth": { "callbackPort": 8790 }\n    }\n  }\n}' },
  { name: 'Cursor (.cursor/mcp.json)', code: '{\n  "mcpServers": {\n    "starx-flow": { "url": "https://starx-flow.runs-on.dev/api/mcp" }\n  }\n}' },
  { name: 'Windsurf (mcp_config.json)', code: '{\n  "mcpServers": {\n    "starx-flow": { "serverUrl": "https://starx-flow.runs-on.dev/api/mcp" }\n  }\n}' },
];

export default function ConnectDocsPage() {
  return (
    <main className="min-h-screen bg-zinc-50 px-4 pt-28 pb-16 sm:pt-32 lg:pt-36 text-zinc-900 sm:px-6 lg:px-8 dark:bg-zinc-950 dark:text-zinc-100">
      <JsonLd data={webPageSchema(canonicalUrl, pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs('/docs/connect'))} />
      <JsonLd
        data={techArticleSchema({
          title: pageMeta.title,
          description: pageMeta.description,
          url: canonicalUrl,
          datePublished: '2026-12-23',
          dateModified: '2027-01-01',
        })}
      />
      <div className="mx-auto max-w-5xl space-y-12">
        <header className="space-y-3 border-b border-zinc-200 pb-8 dark:border-zinc-800">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            StarX Connect V1 · Developer Documentation
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Connect AI assistants and apps to StarX Flow
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Remote stateless Streamable HTTP MCP server (<code className="font-mono">https://starx-flow.runs-on.dev/api/mcp</code>), OAuth 2.1 with mandatory PKCE <code className="font-mono">S256</code>, RFC 9728 / RFC 8414 discovery, CIMD, versioned REST API (<code className="font-mono">/api/developer/v1/</code>), and <code className="font-mono">@starx-flow/sdk</code>.
          </p>
          <div className="flex flex-wrap gap-3 pt-2 text-xs">
            <Link href="/dashboard/connect" className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700">
              Manage Connected Apps
            </Link>
            <Link href="/support" className="rounded-lg border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900">
              Support
            </Link>
            <Link href="/privacy" className="rounded-lg border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900">
              Privacy &amp; Data Sharing
            </Link>
          </div>
        </header>

        <section className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 text-xs text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
          <strong>Live availability:</strong> Remote <code className="font-mono">/api/mcp</code> and <code className="font-mono">/api/developer/v1/*</code> are live in controlled production behind OAuth 2.1 PKCE (<code className="font-mono">S256</code>) and workspace-scoped developer keys (unauthenticated calls return HTTP <code className="font-mono">401</code> with RFC 9728 metadata). Meta App Review is approved for WhatsApp, Instagram, and Messenger (each workspace connects its own authorized accounts); unconfigured Tier 2 OAuth integrations return honest <code className="font-mono">requires_provider_app_setup</code> status.
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-2 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-base font-semibold">Quick Answer: How do I connect ChatGPT, Claude, or Cursor to StarX Flow?</h2>
          <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
            Point any Streamable HTTP MCP client (Codex CLI, Claude Code, Google Antigravity, VS Code, Cursor, or Windsurf) to <code className="font-mono">https://starx-flow.runs-on.dev/api/mcp</code>. The client discovers StarX Flow’s OAuth 2.1 + PKCE <code className="font-mono">S256</code> endpoints automatically via RFC 9728 / RFC 8414, prompts you to select a workspace at <code className="font-mono">/oauth/consent</code>, and grants scoped tool access across CRM, bookings, unified inbox, and workflows.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Quick Start by Host</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {QUICKSTART_CONFIGS.map((item) => (
              <div key={item.name} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="text-sm font-semibold">{item.name}</h3>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-zinc-100 p-3 font-mono text-xs dark:bg-zinc-950">{item.code}</pre>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">OAuth 2.1 Discovery &amp; Security</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
            <li>Protected Resource Metadata: <code className="font-mono">/.well-known/oauth-protected-resource</code> (RFC 9728)</li>
            <li>Authorization Server Metadata: <code className="font-mono">/.well-known/oauth-authorization-server</code> (RFC 8414)</li>
            <li>Short-lived 15-minute access tokens + rotating 30-day refresh tokens with automatic reuse-family revocation</li>
            <li>Mandatory PKCE <code className="font-mono">S256</code>, RFC 8707 <code className="font-mono">resource</code> audience binding, exact redirect URI matching (zero wildcards)</li>
            <li>Trusted consent screen at <code className="font-mono">/oauth/consent</code> with explicit workspace selection and granular scope opt-in</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Next.js Website Chat Widget Embed</h2>
          <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-white p-4 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900">{`import Script from 'next/script';

<Script
  src="https://starx-flow.runs-on.dev/widget.js"
  data-org-id="YOUR_WORKSPACE_UUID"
  strategy="lazyOnload"
/>`}</pre>
          <p className="text-xs text-zinc-500">
            Never embed workspace API keys or OAuth tokens in client-side browser code. Restrict allowed domains under Settings → Widget Origins and validate with <code className="font-mono">validate_widget_installation</code>.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">External Scopes ({CONNECT_SCOPES.length})</h2>
          <div className="flex flex-wrap gap-2">
            {CONNECT_SCOPES.map((sc) => (
              <span key={sc} className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900">
                {sc}
              </span>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Canonical Tool Catalog ({CONNECT_TOOLS.length} Tools)</h2>
          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                <tr>
                  <th className="p-3">Tool ID</th>
                  <th className="p-3">Group</th>
                  <th className="p-3">Scope</th>
                  <th className="p-3">Risk</th>
                  <th className="p-3">Description</th>
                </tr>
              </thead>
              <tbody>
                {CONNECT_TOOLS.map((t) => (
                  <tr key={t.id} className="border-b border-zinc-100 dark:border-zinc-800/50">
                    <td className="p-3 font-mono font-medium">{t.id}</td>
                    <td className="p-3">{t.group}</td>
                    <td className="p-3 font-mono">{t.scope}</td>
                    <td className="p-3">{t.riskClass}</td>
                    <td className="p-3 text-zinc-600 dark:text-zinc-400">{t.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
