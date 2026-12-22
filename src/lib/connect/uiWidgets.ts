/**
 * StarX Connect V1 — Sandboxed Interactive MCP App UI Templates (io.modelcontextprotocol/ui)
 *
 * Self-contained HTML/CSS/JS widgets served via ui://starx-flow/* with mimeType
 * "text/html;profile=mcp-app". Zero privileged credentials embedded! Communicates
 * strictly via standard JSON-RPC 2.0 over window.postMessage (sandbox-safe).
 * Hosts without UI support always receive complete structured JSON + text fallback.
 */

export interface ConnectUiResource {
  uri: string;
  name: string;
  description: string;
  mimeType: 'text/html;profile=mcp-app';
}

export const CONNECT_UI_RESOURCES: ConnectUiResource[] = [
  { uri: 'ui://starx-flow/workspace-selector', name: 'Workspace Selector', description: 'Select or inspect authorized StarX Flow workspaces.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/plans', name: 'Subscription Plans', description: 'Predictable flat-rate USD StarX Flow plan comparison.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/onboarding', name: 'Business Onboarding Preview', description: 'Interactive onboarding checklist, unresolved items, and simulation status.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/availability', name: 'Appointment Availability', description: 'Interactive slot picker summary backed by conflict-protected scheduling.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/lead-detail', name: 'CRM Lead Detail', description: 'Minimized lead profile and pipeline context card.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/analytics', name: 'Business Analytics Summary', description: 'Compact KPI overview across CRM, appointments, and workforce.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/receptionist', name: 'AI Receptionist Preview', description: 'Receptionist configuration and synthetic test results.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/agent-preview', name: 'AI Employee Draft Preview', description: 'Preview generated digital employee before explicit activation.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/execution', name: 'Execution Progress', description: 'Durable execution status, verification state, and correlation trace.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/approval', name: 'Approval Required', description: 'Read-only approval summary linking to trusted StarX Flow UI.', mimeType: 'text/html;profile=mcp-app' },
  { uri: 'ui://starx-flow/integrations', name: 'Integration Status', description: 'Live channel readiness and website widget diagnostics.', mimeType: 'text/html;profile=mcp-app' },
];

export function renderConnectUiHtml(uri: string): string | null {
  const meta = CONNECT_UI_RESOURCES.find((r) => r.uri === uri);
  if (!meta) return null;

  // Escape all interpolated labels safely
  const safeTitle = meta.name.replace(/[<>&"]/g, '');
  const safeDesc = meta.description.replace(/[<>&"]/g, '');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>StarX Flow — ${safeTitle}</title>
<style>
  :root { color-scheme: light dark; --bg:#ffffff; --card:#f4f4f5; --border:#e4e4e7; --fg:#09090b; --muted:#52525b; --accent:#059669; --accent-fg:#ffffff; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#09090b; --card:#18181b; --border:#27272a; --fg:#fafafa; --muted:#a1a1aa; --accent:#10b981; --accent-fg:#052e16; }
  }
  * { box-sizing: border-box; }
  body { margin:0; padding:14px; font-family:system-ui,-apple-system,sans-serif; background:var(--bg); color:var(--fg); }
  .card { border:1px solid var(--border); background:var(--card); border-radius:12px; padding:14px; }
  .hdr { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; }
  .brand { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.08em; color:var(--accent); }
  h1 { margin:2px 0 0; font-size:15px; font-weight:600; }
  p { margin:4px 0 0; font-size:12px; color:var(--muted); }
  .badge { font-size:11px; padding:2px 8px; border-radius:999px; border:1px solid var(--border); background:var(--bg); }
  pre { margin:10px 0 0; padding:10px; border-radius:8px; background:var(--bg); border:1px solid var(--border); font-size:11px; overflow:auto; max-height:260px; white-space:pre-wrap; word-break:break-word; }
  .actions { margin-top:10px; display:flex; gap:8px; flex-wrap:wrap; }
  a.btn { display:inline-block; padding:7px 12px; border-radius:8px; background:var(--accent); color:var(--accent-fg); text-decoration:none; font-size:12px; font-weight:600; }
  a.btn:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
</style>
</head>
<body>
  <section class="card" role="region" aria-label="${safeTitle}">
    <div class="hdr">
      <div>
        <div class="brand">StarX Flow · Connect</div>
        <h1>${safeTitle}</h1>
        <p>${safeDesc}</p>
      </div>
      <span class="badge" id="status">Ready</span>
    </div>
    <pre id="payload" aria-live="polite">Waiting for structured tool result from host...</pre>
    <div class="actions">
      <a class="btn" href="https://starx-flow.runs-on.dev/dashboard/connect" target="_blank" rel="noopener noreferrer">Open in StarX Flow</a>
    </div>
  </section>
  <script>
    (function () {
      var payloadEl = document.getElementById('payload');
      var statusEl = document.getElementById('status');
      window.addEventListener('message', function (ev) {
        var msg = ev && ev.data;
        if (!msg || typeof msg !== 'object') return;
        var data = (msg.params && (msg.params.structuredContent || msg.params.result || msg.params)) || msg.result || msg.structuredContent;
        if (!data) return;
        statusEl.textContent = data.ok === false ? 'Action needed' : 'Verified';
        payloadEl.textContent = JSON.stringify(data, null, 2).slice(0, 12000);
      });
      try {
        window.parent.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/ready', params: { uri: '${uri}' } }, '*');
      } catch (_) {}
    })();
  </script>
</body>
</html>`;
}
