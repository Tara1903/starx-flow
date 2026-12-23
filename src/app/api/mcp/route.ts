/**
 * StarX Connect V1 — Canonical Remote MCP Endpoint (/api/mcp)
 *
 * Transport: Stateless Streamable HTTP via @modelcontextprotocol/sdk WebStandardStreamableHTTPServerTransport.
 * Production Gate: Returns HTTP 503 until BOTH CONNECT_MCP_ENABLED=true AND DB feature flag
 * connect.mcp_enabled + connect.global_enabled are explicitly activated in M27.
 * Legacy Sales MCP remains strictly isolated behind SALES_MCP_ENABLED (paused).
 */
import { NextRequest, NextResponse } from 'next/server';
import { getConnectGateState } from '@/lib/connect/flags';
import { authenticateConnectRequest } from '@/lib/connect/authContext';
import {
  connectCorsHeaders,
  ConnectError,
  CONNECT_MAX_REQUEST_BYTES,
  getCanonicalOrigin,
  getCorrelationId,
  readBoundedJsonBody,
} from '@/lib/connect/contracts';
import { handleStatelessMcpPost } from '@/lib/connect/mcpServer';

export const dynamic = 'force-dynamic';

function disabled503(requestId: string, cors: Record<string, string>) {
  return NextResponse.json(
    {
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Custom MCP connector is disabled pending confirmation.',
      },
    },
    {
      status: 503,
      headers: {
        ...cors,
        'Cache-Control': 'no-store',
        'x-correlation-id': requestId,
      },
    }
  );
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: {
      ...connectCorsHeaders(req.headers.get('origin')),
      Allow: 'POST, OPTIONS',
    },
  });
}

export async function GET(req: NextRequest) {
  const requestId = getCorrelationId(req);
  return NextResponse.json(
    {
      jsonrpc: '2.0',
      error: {
        code: -32600,
        message: 'Stateless Streamable HTTP server accepts POST requests only; server-initiated SSE streams are not advertised.',
      },
    },
    {
      status: 405,
      headers: {
        ...connectCorsHeaders(req.headers.get('origin')),
        Allow: 'POST, OPTIONS',
        'Cache-Control': 'no-store',
        'x-correlation-id': requestId,
      },
    }
  );
}

export async function DELETE(req: NextRequest) {
  return GET(req);
}

export async function POST(req: NextRequest) {
  const requestId = getCorrelationId(req);
  const cors = connectCorsHeaders(req.headers.get('origin'));
  const origin = getCanonicalOrigin(req);

  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    const gate = await getConnectGateState();
    if (!gate.mcpEnabled) {
      return disabled503(requestId, cors);
    }
  }

  let principal;
  try {
    principal = await authenticateConnectRequest(req, { transport: 'mcp' });
  } catch (err) {
    const ce = err instanceof ConnectError ? err : new ConnectError(401, 'UNAUTHORIZED', 'Authentication failed.');
    if (ce.status === 503 && ce.code === 'CONNECT_MCP_DISABLED') {
      return disabled503(requestId, cors);
    }
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        error: { code: -32001, message: ce.message, data: { code: ce.code, request_id: requestId } },
      },
      {
        status: ce.status,
        headers: {
          ...cors,
          'Cache-Control': 'no-store',
          'x-correlation-id': requestId,
          ...(ce.status === 401
            ? {
                'WWW-Authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", error="${ce.code.toLowerCase()}"`,
              }
            : {}),
        },
      }
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = await readBoundedJsonBody(req, CONNECT_MAX_REQUEST_BYTES);
    if (!parsedBody || typeof parsedBody !== 'object') {
      throw new ConnectError(400, 'INVALID_REQUEST', 'Invalid JSON-RPC 2.0 request body.');
    }
  } catch (err) {
    const ce = err instanceof ConnectError ? err : new ConnectError(400, 'INVALID_REQUEST', 'Malformed request body.');
    return NextResponse.json(
      { jsonrpc: '2.0', error: { code: -32600, message: ce.message } },
      { status: ce.status, headers: { ...cors, 'Cache-Control': 'no-store', 'x-correlation-id': requestId } }
    );
  }

  // Forward a clean standard Request with correlation ID so SDK transport handles negotiation strictly
  const response = await handleStatelessMcpPost({
    req,
    principal,
    correlationId: requestId,
    parsedBody,
  });

  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  headers.set('x-correlation-id', requestId);
  headers.set('Cache-Control', 'no-store');

  return new Response(response.body, { status: response.status, headers });
}
