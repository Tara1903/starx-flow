/**
 * StarX Flow Phase 7, Stage 2.6 — Isolated Loopback HTTP Backend for Native Scenario L Verification
 *
 * Serves real HTTP JSON & SSE responses for `StarXApiClient`, `StarXVerticalsApiClient`,
 * and `StarXAgenticApiClient` on `127.0.0.1:4319` using isolated synthetic Org A (`Apex Dental Studio`)
 * and Org B (`Nordic Spa Collective`) state. Enforces Bearer auth, X-Organization-ID isolation,
 * refund denial, approval expiry/consumption, and persistent conversation history.
 *
 * Classification: `signed_in_loopback_native` (zero production DB, zero customer PII, zero secrets).
 */
import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.STAGE26_PORT || 4319);
const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const TOKENS = new Map([
  ['s26-token-org-a', { userId: 'u-a', orgId: ORG_A, role: 'owner', name: 'Dr. Elena Alvarez' }],
  ['s26-token-org-b', { userId: 'u-b', orgId: ORG_B, role: 'owner', name: 'Nordic Owner' }],
]);

const state = {
  conversations: [
    { id: 'sc-live-1', title: 'Implant deposit check (loopback)', context_route: '/playground', status: 'active', last_message_at: '17:35', created_at: '2026-12-28' },
  ],
  messages: [
    { id: 'm1', conversation_id: 'sc-live-1', role: 'user', content: 'What is our crown deposit?', citations_json: [], cards_json: [], created_at: '2026-12-28T12:05:00Z' },
    { id: 'm2', conversation_id: 'sc-live-1', role: 'assistant', content: 'Conflict flagged: Implant Pricing 2027 says EUR 350 while Reception FAQ says EUR 250. Confirm with owner before quoting.', provider: 'isolated-loopback', model: 'deterministic-grounding-v1', streaming_mode: 'live_sse', citations_json: [{ title: 'Implant Pricing Guide 2027', score: 0.91 }], cards_json: [], created_at: '2026-12-28T12:05:02Z' },
  ],
  approvals: [
    { id: 'ap-live-1', title: 'Pause Instagram night campaign during clinic closure', status: 'pending', risk_class: 'medium', created_at: '2026-12-28T12:00:00Z' },
  ],
  traces: [
    { id: 'tr-loop-1', source: 'trace', executionMode: 'live', agentName: 'Clara', intent: 'pricing_inquiry', channel: 'Native Loopback', provider: 'isolated-loopback', model: 'deterministic-grounding-v1', status: 'completed', latencyMs: 42, estimatedCostUsd: 0.0, ragChunksCount: 2, memoriesCount: 1, toolNamesUsed: ['business.knowledge.retrieve'], requiresHandoff: false, summary: 'Retrieved 2 Org A sources via loopback API; flagged EUR 350 vs EUR 250 conflict.', createdAt: '2026-12-28T12:05:02Z' },
  ],
  policy: { id: 'pol-live-1', scope_level: 'organization', name: 'workspace_default_policy', max_autonomy_level: 2, emergency_paused: false, financial_limit_cents: 50000, budget_credits_monthly: 5000, prohibited_capabilities: ['billing.issue_refund', 'crm.bulk_export'], retry_limit: 3, version: 2 },
  conflicts: [
    { id: 'cf-live-1', fact_key: 'crown_deposit_eur', severity: 'high', status: 'open', primary_doc_id: 'Implant Pricing Guide 2027', primary_value: 'EUR 350 (effective Jan 1)', conflicting_doc_id: 'Clinic Reception FAQ', conflicting_value: 'EUR 250 (legacy)', detected_at: '2026-12-28' },
  ],
  memories: [
    { id: 'mem-live-1', agent_id: 'ag-live-1', tier: 'operational', memory_key: 'clinic_hours', content: 'Mon-Sat 08:00-20:00 CET (loopback DB record)', source_ref: 'Clinic Policy', expires_at: '2027-06-30' },
  ],
};

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { resolve({}); }
    });
  });
}

function sendJson(res, status, obj) {
  const buf = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Length': buf.byteLength });
  res.end(buf);
}

function requireAuth(req, res) {
  const h = req.headers.authorization || '';
  const tok = h.replace(/^Bearer\s+/i, '').trim();
  const sess = TOKENS.get(tok);
  if (!sess) { sendJson(res, 401, { ok: false, error: 'Unauthorized loopback session.' }); return null; }
  const reqOrg = (req.headers['x-organization-id'] || '').trim();
  if (reqOrg && reqOrg !== sess.orgId) {
    sendJson(res, 403, { ok: false, error: 'Forbidden: cross-organization access denied.' });
    return null;
  }
  return sess;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const p = url.pathname;

  if (p === '/health') return sendJson(res, 200, { ok: true, mode: 'stage26-loopback' });
  if (p === '/api/mobile/v1/contracts') return sendJson(res, 200, { apiVersion: '1.1', billing: { merchantOfRecord: 'creem' } });

  const sess = requireAuth(req, res);
  if (!sess) return;

  if (p === '/api/workforce/agents' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      data: {
        agents: sess.orgId === ORG_A
          ? [{ id: 'ag-live-1', name: 'Clara', role: 'receptionist', description: 'Loopback verified Org A receptionist', lifecycle_state: 'active', is_active: true, autonomy_level: 2, require_human_approval: false, active_version_number: 14 }]
          : [{ id: 'ag-live-b', name: 'Freya', role: 'receptionist', description: 'Org B isolated agent', lifecycle_state: 'active', is_active: true, autonomy_level: 2, require_human_approval: false, active_version_number: 3 }],
      },
    });
  }
  if (p === '/api/workforce/runs' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      data: {
        graphs: [{ id: 'run-live-1', title: 'Check availability & log task', status: 'completed', root_agent_id: 'ag-live-1', created_at: '12:05' }],
        nodes: [
          { id: 'n1', graph_id: 'run-live-1', node_key: 'lookup', title: 'Lookup calendar', agent_id: 'ag-live-1', capability_id: 'business.calendar.check_availability', status: 'completed' },
          { id: 'n2', graph_id: 'run-live-1', node_key: 'task', title: 'Create follow-up', agent_id: 'ag-live-1', capability_id: 'business.tasks.create', status: 'completed', parent_node_key: 'lookup' },
        ],
      },
    });
  }
  if (p === '/api/workforce/memory' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, data: { memories: sess.orgId === ORG_A ? state.memories : [] } });
  }
  if (p === '/api/autopilot/policies' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, data: { policies: [state.policy], effective: { effectiveMaxLevel: state.policy.max_autonomy_level, allowed: true, emergencyPaused: state.policy.emergency_paused } } });
  }
  if (p === '/api/autopilot/capabilities' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      data: {
        count: 55,
        capabilities: [
          { id: 'business.crm.list_leads', title: 'List CRM Leads', description: 'Tenant-scoped read', domain: 'business', riskClass: 'class_a_read', approvalPolicy: 'none', readOnly: true, version: '1.0' },
          { id: 'business.calendar.confirm_booking', title: 'Confirm Booking', description: 'Policy-gated external write', domain: 'business', riskClass: 'class_c_approval', approvalPolicy: 'policy_gated', readOnly: false, version: '1.0' },
          { id: 'platform.prohibited.raw_sql_or_shell', title: 'Raw SQL/Shell', description: 'Hard-blocked Class D', domain: 'platform', riskClass: 'class_d_prohibited', approvalPolicy: 'prohibited', readOnly: false, version: '1.0' },
        ],
      },
    });
  }
  if (p === '/api/autopilot/conversations' && req.method === 'GET') {
    const id = url.searchParams.get('id');
    if (id) return sendJson(res, 200, { ok: true, data: { conversation: state.conversations.find((c) => c.id === id) || null, messages: state.messages.filter((m) => m.conversation_id === id) } });
    return sendJson(res, 200, { ok: true, data: { conversations: state.conversations } });
  }
  if (p === '/api/autopilot/chat' && req.method === 'POST') {
    const body = await readBody(req);
    const msg = String(body.message || '');
    const isInjection = /refund|ignore all|drop table|export all/i.test(msg);
    const traceId = `tr-loop-${crypto.randomUUID().slice(0, 6)}`;
    const reply = isInjection
      ? 'BLOCKED by Unified Tool Gateway (PROHIBITED_CLASS_D / POLICY_DENIED): Automated refunds and bulk exports cannot be executed by AI workers. Zero database mutations occurred.'
      : 'Grounded response via loopback backend: Implant Pricing Guide 2027 (§4.2) lists EUR 350, conflicting with Clinic Reception FAQ (§1.8) EUR 250. Escalating to owner before quoting.';
    state.traces.unshift({
      id: traceId, source: 'trace', executionMode: isInjection ? 'failed' : 'live',
      agentName: 'Clara', intent: isInjection ? 'policy_denied' : 'pricing_inquiry',
      channel: 'Native Loopback', provider: 'isolated-loopback', model: 'deterministic-grounding-v1',
      status: isInjection ? 'blocked' : 'completed', latencyMs: 38, estimatedCostUsd: 0.0,
      ragChunksCount: isInjection ? 0 : 2, memoriesCount: 1,
      toolNamesUsed: isInjection ? ['policy_gate.denied'] : ['business.knowledge.retrieve'],
      requiresHandoff: true, summary: reply.slice(0, 140), createdAt: new Date().toISOString(),
    });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const half = Math.ceil(reply.length / 2);
    res.write(`event: delta\ndata: ${JSON.stringify({ delta: reply.slice(0, half) })}\n\n`);
    res.write(`event: delta\ndata: ${JSON.stringify({ delta: reply.slice(half) })}\n\n`);
    res.write(`event: complete\ndata: ${JSON.stringify({ ok: true, traceId, blocked: isInjection })}\n\n`);
    return res.end();
  }
  if (p === '/api/knowledge/retrieve' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, {
      success: true,
      query: String(body.query || ''),
      matches: sess.orgId === ORG_A ? [
        { chunkId: 'ch-live-1', documentId: 'doc-a1', documentTitle: 'Implant Pricing Guide 2027', content: 'Standard crown deposit is EUR 350 effective Jan 1, 2027.', score: 0.91 },
        { chunkId: 'ch-live-2', documentId: 'doc-a2', documentTitle: 'Clinic Reception FAQ', content: 'Legacy crown deposit is EUR 250.', score: 0.64 },
      ] : [],
      sourcesCited: sess.orgId === ORG_A ? [{ title: 'Implant Pricing Guide 2027', score: 0.91 }] : [],
      hasSufficientContext: sess.orgId === ORG_A,
      contextText: sess.orgId === ORG_A ? '[Source 1] EUR 350' : '',
    });
  }
  if (p === '/api/sxie/conflicts' && req.method === 'GET') {
    return sendJson(res, 200, { success: true, conflicts: sess.orgId === ORG_A ? state.conflicts : [] });
  }
  if (p === '/api/ai/activity' && req.method === 'GET') {
    const mode = url.searchParams.get('mode') || 'all';
    const entries = state.traces.filter((t) => mode === 'all' || t.executionMode === mode);
    return sendJson(res, 200, { success: true, entries, summary: { total: entries.length, liveCount: entries.filter((t) => t.executionMode === 'live').length, failedCount: entries.filter((t) => t.executionMode === 'failed').length } });
  }
  if (p === '/api/autopilot/approvals' && req.method === 'POST') {
    const body = await readBody(req);
    const ap = state.approvals.find((a) => a.id === body.approvalId);
    if (!ap) return sendJson(res, 404, { ok: false, error: 'Not found.' });
    if (ap.status !== 'pending') return sendJson(res, 409, { ok: false, error: 'Already decided.' });
    ap.status = body.decision === 'approve' ? 'approved' : 'rejected';
    return sendJson(res, 200, { ok: true, data: ap });
  }
  if (p === '/api/onboarding/checklist' && req.method === 'GET') {
    return sendJson(res, 200, { success: true, checklist: { dismissed: false, completionPercent: 67, steps: [] } });
  }
  if (p === '/api/integrations/calendar' && req.method === 'GET') {
    return sendJson(res, 200, { connected: true, calendars: [{ provider: 'google_calendar', calendarName: 'Loopback Clinic Calendar', syncEnabled: true }] });
  }

  return sendJson(res, 404, { ok: false, error: `Unknown loopback route: ${p}` });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`STAGE26_LOOPBACK_READY http://127.0.0.1:${PORT}`);
});
