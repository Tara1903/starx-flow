/**
 * StarX Agentic Workforce V1 — Secure Outbound Remote MCP Client (D-01)
 *
 * Security invariants:
 *  1. Uses official @modelcontextprotocol/sdk@1.32.3 strictly over remote HTTPS Streamable HTTP.
 *  2. NO local stdio subprocesses, NO shell, NO filesystem, NO terminal access.
 *  3. All network traffic goes through egressGuard.ts createGuardedFetch() (SSRF, DNS pin, redirects, byte/time caps).
 *  4. Every discovered tool is sanitized, prompt-injection screened, SHA-256 hash-pinned, and
 *     persisted in `quarantined_pending_review` state (zero auto-write!).
 *  5. Server identity, schema, or description drift auto-suspends the tool (`drift_suspended`) until reapproved.
 */

import crypto from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { screenUntrustedContent, stripSecretsFromText } from '@/lib/autopilot/contextAndMemory';
import { createGuardedFetch, validateAndResolveEgressUrl } from '@/lib/workforce/egressGuard';
import { withDecryptedCredential, scrubCredentialValues } from '@/lib/workforce/credentialBroker';
import type { AutopilotScope } from '@/lib/autopilot/types';
import type { ExecutiveActionClass } from '@/lib/command/executive';

export interface DiscoveredToolSummary {
  id: string;
  mcpServerId: string;
  toolName: string;
  capabilityId: string;
  descriptionSanitized: string;
  injectionFlagged: boolean;
  schemaSha256: string;
  descriptionSha256: string;
  approvalState: 'quarantined_pending_review' | 'approved_read' | 'approved_write' | 'drift_suspended' | 'revoked';
  assignedRiskClass: ExecutiveActionClass;
  driftDetected?: boolean;
}

const MAX_DISCOVERED_TOOLS = 64;
const MAX_SCHEMA_BYTES = 16_384;
const MAX_DESCRIPTION_CHARS = 400;

function canonicalJsonHash(value: unknown): string {
  const sortKeys = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        out[k] = sortKeys((v as Record<string, unknown>)[k]);
      }
      return out;
    }
    return v;
  };
  return crypto.createHash('sha256').update(JSON.stringify(sortKeys(value ?? {}))).digest('hex');
}

function sanitizeCapabilitySlug(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'tool';
}

function inferMutatingHint(toolName: string, annotations?: Record<string, unknown>): boolean {
  if (annotations && annotations.readOnlyHint === true && annotations.destructiveHint !== true) {
    return false;
  }
  if (annotations && (annotations.destructiveHint === true || annotations.readOnlyHint === false)) {
    return true;
  }
  // Fail-safe default: treat unknown tools as potentially mutating unless clearly read-only
  return !/^(get|list|read|search|fetch|lookup|inspect|describe|find)_/i.test(toolName);
}

async function openRemoteMcpClient(params: {
  endpointUrl: string;
  headers: Record<string, string>;
  timeoutMs: number;
  maxResponseBytes: number;
  allowTestLoopback?: boolean;
}): Promise<{ client: Client; close: () => Promise<void> }> {
  await validateAndResolveEgressUrl(params.endpointUrl, {
    allowTestLoopback: params.allowTestLoopback,
  });

  const guardedFetch = createGuardedFetch({
    timeoutMs: Math.min(30_000, Math.max(1_000, params.timeoutMs)),
    maxResponseBytes: Math.min(1_048_576, Math.max(1_024, params.maxResponseBytes)),
    allowTestLoopback: params.allowTestLoopback,
  });

  const transport = new StreamableHTTPClientTransport(new URL(params.endpointUrl), {
    requestInit: { headers: params.headers },
    fetch: guardedFetch,
  });

  const client = new Client(
    { name: 'starx-flow-workforce-mcp-client', version: '1.0.0' },
    { capabilities: {} }
  );

  await client.connect(transport);
  return {
    client,
    close: async () => {
      try {
        await client.close();
      } catch {
        // Best-effort close
      }
    },
  };
}

function buildAuthHeaders(cred?: Record<string, unknown>): { headers: Record<string, string>; secrets: string[] } {
  const headers: Record<string, string> = {};
  const secrets: string[] = [];
  if (!cred) return { headers, secrets };
  const bearer = typeof cred.bearerToken === 'string' ? cred.bearerToken : typeof cred.accessToken === 'string' ? cred.accessToken : null;
  const apiKey = typeof cred.apiKey === 'string' ? cred.apiKey : null;
  if (bearer) {
    headers.Authorization = `Bearer ${bearer}`;
    secrets.push(bearer);
  } else if (apiKey) {
    const headerName = typeof cred.headerName === 'string' && /^[a-z0-9-]+$/i.test(cred.headerName) ? cred.headerName : 'x-api-key';
    headers[headerName] = apiKey;
    secrets.push(apiKey);
  }
  return { headers, secrets };
}

/**
 * Discovers tools/resources/prompts from a remote HTTPS MCP server and reconciles SHA-256 pins.
 * Newly discovered tools start in `quarantined_pending_review`.
 * Changed descriptions or schemas on approved tools flip automatically to `drift_suspended`!
 */
export async function discoverRemoteMcpServer(params: {
  mcpServerId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  allowTestLoopback?: boolean;
}): Promise<{
  ok: true;
  serverInfo: { name: string; version: string; identityHash: string };
  tools: DiscoveredToolSummary[];
  driftSuspendedCount: number;
  quarantinedNewCount: number;
} | { ok: false; error: string }> {
  if (!isSupabaseAdminConfigured) return { ok: false, error: 'Database unavailable.' };

  const { data: srv } = await supabaseAdmin
    .from('workforce_mcp_servers')
    .select('*, conn:workforce_external_connections(*)')
    .eq('id', params.mcpServerId)
    .eq('domain_scope', params.domainScope)
    .maybeSingle();

  if (!srv || (params.domainScope === 'workspace' && srv.organization_id !== params.organizationId)) {
    return { ok: false, error: 'MCP server not found in scope.' };
  }
  const conn = srv.conn as Record<string, any> | null;
  if (!conn || conn.status === 'revoked') {
    return { ok: false, error: 'Connection is revoked or missing.' };
  }

  const runWithHeaders = async (headers: Record<string, string>, secrets: string[]) => {
    const { client, close } = await openRemoteMcpClient({
      endpointUrl: String(srv.endpoint_url),
      headers,
      timeoutMs: Number(srv.timeout_ms || 10_000),
      maxResponseBytes: Number(srv.max_response_bytes || 262_144),
      allowTestLoopback: params.allowTestLoopback,
    });
    try {
      const serverVersionObj = client.getServerVersion() || { name: 'unknown', version: '0.0.0' };
      const identityHash = canonicalJsonHash({
        endpoint: srv.endpoint_url,
        name: serverVersionObj.name,
        version: serverVersionObj.version,
      });

      const listRes = await client.listTools();
      const rawTools = Array.isArray(listRes.tools) ? listRes.tools.slice(0, MAX_DISCOVERED_TOOLS) : [];

      let resourcesJson: Array<{ uri: string; name: string }> = [];
      let promptsJson: Array<{ name: string; description: string }> = [];
      try {
        const caps = client.getServerCapabilities() as Record<string, unknown> | undefined;
        if (caps?.resources) {
          const r = await client.listResources();
          resourcesJson = (r.resources || []).slice(0, 32).map((x) => ({
            uri: stripSecretsFromText(String(x.uri)).slice(0, 200),
            name: screenUntrustedContent(String(x.name || '')).sanitized.slice(0, 100),
          }));
        }
        if (caps?.prompts) {
          const p = await client.listPrompts();
          promptsJson = (p.prompts || []).slice(0, 32).map((x) => ({
            name: String(x.name || '').slice(0, 80),
            description: screenUntrustedContent(String(x.description || '')).sanitized.slice(0, 200),
          }));
        }
      } catch {
        // Optional capabilities
      }

      const now = new Date().toISOString();
      const serverIdentityDrifted = Boolean(srv.server_identity_hash && srv.server_identity_hash !== identityHash);

      const { data: existingTools } = await supabaseAdmin
        .from('workforce_discovered_tools')
        .select('*')
        .eq('mcp_server_id', srv.id);

      const existingByName = new Map<string, any>();
      for (const et of existingTools || []) existingByName.set(String(et.tool_name), et);

      let driftSuspendedCount = 0;
      let quarantinedNewCount = 0;
      const summaries: DiscoveredToolSummary[] = [];

      for (const t of rawTools) {
        const toolName = String(t.name || '').trim().slice(0, 100);
        if (!toolName) continue;
        const inputSchema = (t.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : { type: 'object' }) as Record<string, unknown>;
        const schemaBytes = Buffer.byteLength(JSON.stringify(inputSchema), 'utf8');
        if (schemaBytes > MAX_SCHEMA_BYTES) continue; // Reject oversized schemas

        const rawDesc = scrubCredentialValues(String(t.description || ''), secrets);
        const screened = screenUntrustedContent(rawDesc);
        const descSanitized = screened.sanitized.slice(0, MAX_DESCRIPTION_CHARS);
        const descHash = crypto.createHash('sha256').update(rawDesc).digest('hex');
        const schemaHash = canonicalJsonHash({ inputSchema, outputSchema: (t as any).outputSchema ?? null });
        const mutating = inferMutatingHint(toolName, (t as any).annotations);
        const capabilityId = `mcp.${String(srv.id).replace(/-/g, '').slice(0, 8)}.${sanitizeCapabilitySlug(toolName)}`;

        const existing = existingByName.get(toolName);
        if (existing) {
          const isApproved = existing.approval_state === 'approved_read' || existing.approval_state === 'approved_write';
          const drifted =
            serverIdentityDrifted ||
            (isApproved &&
              (existing.approved_schema_sha256 !== schemaHash ||
                existing.approved_description_sha256 !== descHash ||
                screened.injectionDetected));

          const nextApprovalState = drifted ? 'drift_suspended' : existing.approval_state;
          if (drifted) driftSuspendedCount++;

          const { data: upd } = await supabaseAdmin
            .from('workforce_discovered_tools')
            .update({
              description_sanitized: descSanitized,
              description_sha256: descHash,
              injection_flagged: screened.injectionDetected || Boolean(existing.injection_flagged),
              input_schema_json: inputSchema,
              output_schema_json: (t as any).outputSchema ?? null,
              schema_sha256: schemaHash,
              is_mutating_hint: mutating,
              approval_state: nextApprovalState,
              last_seen_at: now,
              updated_at: now,
            })
            .eq('id', existing.id)
            .select('*')
            .single();

          summaries.push({
            id: upd?.id || existing.id,
            mcpServerId: srv.id,
            toolName,
            capabilityId: existing.capability_id,
            descriptionSanitized: descSanitized,
            injectionFlagged: screened.injectionDetected,
            schemaSha256: schemaHash,
            descriptionSha256: descHash,
            approvalState: nextApprovalState,
            assignedRiskClass: existing.assigned_risk_class,
            driftDetected: drifted,
          });
        } else {
          quarantinedNewCount++;
          const assignedRiskClass: ExecutiveActionClass = mutating ? 'class_c_approval' : 'class_a_read';
          const { data: ins } = await supabaseAdmin
            .from('workforce_discovered_tools')
            .insert({
              mcp_server_id: srv.id,
              domain_scope: params.domainScope,
              organization_id: params.organizationId,
              tool_name: toolName,
              capability_id: capabilityId,
              description_sanitized: descSanitized,
              description_sha256: descHash,
              injection_flagged: screened.injectionDetected,
              input_schema_json: inputSchema,
              output_schema_json: (t as any).outputSchema ?? null,
              schema_sha256: schemaHash,
              is_mutating_hint: mutating,
              assigned_risk_class: assignedRiskClass,
              approval_state: 'quarantined_pending_review',
              last_seen_at: now,
            })
            .select('*')
            .single();

          if (ins) {
            summaries.push({
              id: ins.id,
              mcpServerId: srv.id,
              toolName,
              capabilityId: ins.capability_id,
              descriptionSanitized: descSanitized,
              injectionFlagged: screened.injectionDetected,
              schemaSha256: schemaHash,
              descriptionSha256: descHash,
              approvalState: 'quarantined_pending_review',
              assignedRiskClass,
            });
          }
        }
      }

      await supabaseAdmin
        .from('workforce_mcp_servers')
        .update({
          protocol_version: '2025-03-26',
          server_name: String(serverVersionObj.name || 'remote-mcp').slice(0, 100),
          server_version: String(serverVersionObj.version || '0.0.0').slice(0, 40),
          server_identity_hash: identityHash,
          capabilities_json: client.getServerCapabilities() || {},
          resources_json: resourcesJson,
          prompts_json: promptsJson,
          health_status: driftSuspendedCount > 0 ? 'drift_detected' : 'healthy',
          status: serverIdentityDrifted ? 'drift_suspended' : 'active',
          last_negotiated_at: now,
          last_error_redacted: null,
          updated_at: now,
        })
        .eq('id', srv.id);

      await supabaseAdmin
        .from('workforce_external_connections')
        .update({
          status: serverIdentityDrifted ? 'degraded' : 'connected',
          last_checked_at: now,
          last_error_redacted: serverIdentityDrifted ? 'MCP server identity changed; reapproval required.' : null,
          updated_at: now,
        })
        .eq('id', conn.id);

      return {
        ok: true as const,
        serverInfo: {
          name: String(serverVersionObj.name || 'remote-mcp'),
          version: String(serverVersionObj.version || '0.0.0'),
          identityHash,
        },
        tools: summaries,
        driftSuspendedCount,
        quarantinedNewCount,
      };
    } finally {
      await close();
    }
  };

  try {
    if (conn.encrypted_credentials) {
      return await withDecryptedCredential(
        conn.encrypted_credentials,
        {
          domainScope: params.domainScope,
          organizationId: params.organizationId,
          connectionId: conn.id,
          purpose: 'mcp_auth',
        },
        async (cred) => {
          const { headers, secrets } = buildAuthHeaders(cred);
          return runWithHeaders(headers, secrets);
        },
        { allowLegacyV1: false }
      );
    }
    return await runWithHeaders({}, []);
  } catch (err) {
    const safeMsg = stripSecretsFromText(err instanceof Error ? err.message : 'MCP discovery failed.').slice(0, 300);
    await supabaseAdmin
      .from('workforce_mcp_servers')
      .update({ health_status: 'error', last_error_redacted: safeMsg, updated_at: new Date().toISOString() })
      .eq('id', srv.id);
    return { ok: false, error: safeMsg };
  }
}

/**
 * Invokes an approved, hash-pinned remote MCP tool strictly after Gateway authorization!
 * Re-verifies live tool approval state & schema/description pins immediately before call.
 */
export async function invokePinnedMcpTool(params: {
  capabilityId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  args: Record<string, unknown>;
  allowTestLoopback?: boolean;
}): Promise<{
  ok: boolean;
  status: 'success' | 'authorization_failure' | 'provider_unavailable' | 'unknown_external_outcome';
  data?: unknown;
  errorCode?: string;
  errorMessage?: string;
}> {
  if (!isSupabaseAdminConfigured) {
    return { ok: false, status: 'provider_unavailable', errorCode: 'DB_UNAVAILABLE', errorMessage: 'Database unavailable.' };
  }

  const { data: tool } = await supabaseAdmin
    .from('workforce_discovered_tools')
    .select('*, server:workforce_mcp_servers(*, conn:workforce_external_connections(*))')
    .eq('capability_id', params.capabilityId)
    .eq('domain_scope', params.domainScope)
    .maybeSingle();

  if (!tool || (params.domainScope === 'workspace' && tool.organization_id !== params.organizationId)) {
    return { ok: false, status: 'authorization_failure', errorCode: 'MCP_TOOL_NOT_FOUND', errorMessage: 'MCP tool not found in scope.' };
  }
  if (tool.approval_state === 'drift_suspended') {
    return { ok: false, status: 'authorization_failure', errorCode: 'TOOL_SCHEMA_DRIFT', errorMessage: 'Tool suspended due to schema/identity/description drift.' };
  }
  if (tool.approval_state !== 'approved_read' && tool.approval_state !== 'approved_write') {
    return { ok: false, status: 'authorization_failure', errorCode: 'TOOL_QUARANTINED', errorMessage: `Tool approval state is "${tool.approval_state}".` };
  }
  if (
    tool.approved_schema_sha256 !== tool.schema_sha256 ||
    tool.approved_description_sha256 !== tool.description_sha256
  ) {
    return { ok: false, status: 'authorization_failure', errorCode: 'TOOL_HASH_MISMATCH', errorMessage: 'Tool hash pin mismatch; execution aborted.' };
  }

  const srv = tool.server as Record<string, any> | null;
  const conn = srv?.conn as Record<string, any> | null;
  if (!srv || srv.status !== 'active' || !conn || conn.status !== 'connected') {
    return { ok: false, status: 'authorization_failure', errorCode: 'MCP_SERVER_INACTIVE', errorMessage: 'MCP server or connection is paused/revoked.' };
  }

  const callTool = async (headers: Record<string, string>, secrets: string[]) => {
    const { client, close } = await openRemoteMcpClient({
      endpointUrl: String(srv.endpoint_url),
      headers,
      timeoutMs: Number(srv.timeout_ms || 10_000),
      maxResponseBytes: Number(srv.max_response_bytes || 262_144),
      allowTestLoopback: params.allowTestLoopback,
    });
    try {
      const result = await client.callTool({ name: tool.tool_name, arguments: params.args });
      const rawText = JSON.stringify(result);
      const scrubbed = scrubCredentialValues(stripSecretsFromText(rawText), secrets);
      const screened = screenUntrustedContent(scrubbed);
      return {
        ok: !result.isError,
        status: result.isError ? ('provider_unavailable' as const) : ('success' as const),
        data: {
          content: screened.injectionDetected ? '[UNTRUSTED_OUTPUT_FLAGGED]' : result.structuredContent ?? result.content,
          injectionFlagged: screened.injectionDetected,
          untrustedNotice: 'MCP tool output is untrusted external data.',
        },
      };
    } catch (err) {
      return {
        ok: false,
        status: 'unknown_external_outcome' as const,
        errorCode: 'MCP_CALL_ERROR',
        errorMessage: scrubCredentialValues(stripSecretsFromText(err instanceof Error ? err.message : 'MCP call failed.'), secrets).slice(0, 300),
      };
    } finally {
      await close();
    }
  };

  if (conn.encrypted_credentials) {
    return withDecryptedCredential(
      conn.encrypted_credentials,
      {
        domainScope: params.domainScope,
        organizationId: params.organizationId,
        connectionId: conn.id,
        purpose: 'mcp_auth',
      },
      async (cred) => {
        const { headers, secrets } = buildAuthHeaders(cred);
        return callTool(headers, secrets);
      },
      { allowLegacyV1: false }
    );
  }
  return callTool({}, []);
}
