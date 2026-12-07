import { NextRequest, NextResponse } from 'next/server';
import { authenticateSalesRequest, recordSalesAudit } from '@/lib/sales/capabilityProfile';
import { executeMcpToolCall, MCP_SALES_TOOLS } from '@/lib/sales/mcpAdapter';
import { expectedMcpResourceUri } from '@/lib/sales/oauthServer';
import { SalesApiError } from '@/lib/sales/salesApiService';

export async function POST(req: NextRequest) {
  if (process.env.SALES_MCP_ENABLED !== 'true' && process.env.NODE_ENV !== 'test') {
    return NextResponse.json(
      { jsonrpc: '2.0', error: { code: -32001, message: 'Custom MCP connector is disabled pending confirmation.' } },
      { status: 503 }
    );
  }
  const resourceUri = expectedMcpResourceUri(req.nextUrl.origin);

  // Reject query-string tokens strictly per OAuth 2.1 / MCP security best practices
  if (req.nextUrl.searchParams.has('access_token') || req.nextUrl.searchParams.has('token')) {
    return NextResponse.json(
      { jsonrpc: '2.0', error: { code: -32001, message: 'Tokens in URL query strings are forbidden; use Authorization header.' } },
      { status: 400 }
    );
  }

  const auth = await authenticateSalesRequest(req, { expectedResourceUri: resourceUri });
  if (!auth.ok) {
    return NextResponse.json(
      { jsonrpc: '2.0', error: { code: -32001, message: auth.message, data: { code: auth.code, request_id: auth.requestId } } },
      {
        status: auth.status,
        headers:
          auth.status === 401
            ? { 'WWW-Authenticate': `Bearer resource_metadata="${req.nextUrl.origin}/.well-known/oauth-protected-resource"` }
            : undefined,
      }
    );
  }

  const rpc = (await req.json().catch(() => null)) as {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  } | null;

  if (!rpc || rpc.jsonrpc !== '2.0' || !rpc.method) {
    return NextResponse.json(
      { jsonrpc: '2.0', id: rpc?.id ?? null, error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' } },
      { status: 400 }
    );
  }

  const rpcId = rpc.id ?? null;

  try {
    if (rpc.method === 'initialize') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          protocolVersion: '2025-03-26',
          serverInfo: { name: 'starx-flow-sales-mcp', version: '1.0.0' },
          capabilities: { tools: { listChanged: false } },
          actorProfile: auth.actor.actorProfile,
          environment: auth.actor.policy.environment,
        },
      });
    }

    if (rpc.method === 'tools/list') {
      const visibleTools = MCP_SALES_TOOLS.filter((t) => auth.actor.scopes.has(t.scope)).map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      }));
      return NextResponse.json({ jsonrpc: '2.0', id: rpcId, result: { tools: visibleTools } });
    }

    if (rpc.method === 'tools/call') {
      const toolName = String(rpc.params?.name || '');
      const toolArgs = (rpc.params?.arguments && typeof rpc.params.arguments === 'object'
        ? rpc.params.arguments
        : {}) as Record<string, unknown>;
      const output = await executeMcpToolCall(auth.actor, toolName, toolArgs);

      await recordSalesAudit({
        organizationId: auth.actor.organizationId,
        actorId: auth.actor.userId,
        actorProfile: auth.actor.actorProfile,
        action: `mcp.tools.call.${toolName}`,
        resourceType: 'mcp_tool',
        resourceId: toolName,
        requestId: auth.actor.requestId,
        permissionChecked: toolName,
        outcome: 'allowed',
      });

      return NextResponse.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
          structuredContent: output,
          isError: false,
        },
      });
    }

    return NextResponse.json(
      { jsonrpc: '2.0', id: rpcId, error: { code: -32601, message: `Method "${rpc.method}" not found.` } },
      { status: 404 }
    );
  } catch (err) {
    if (err instanceof SalesApiError) {
      await recordSalesAudit({
        organizationId: auth.actor.organizationId,
        actorId: auth.actor.userId,
        actorProfile: auth.actor.actorProfile,
        action: `mcp.${rpc.method}`,
        resourceType: 'mcp_tool',
        requestId: auth.actor.requestId,
        permissionChecked: String(rpc.params?.name || rpc.method),
        outcome: err.status === 403 ? 'denied' : 'error',
        details: { code: err.code },
      });
      return NextResponse.json(
        { jsonrpc: '2.0', id: rpcId, error: { code: -32000, message: err.message, data: { code: err.code } } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { jsonrpc: '2.0', id: rpcId, error: { code: -32603, message: 'Internal MCP execution error' } },
      { status: 500 }
    );
  }
}
