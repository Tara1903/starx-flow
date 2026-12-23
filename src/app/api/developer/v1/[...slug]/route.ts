/**
 * StarX Connect V1 — Versioned Developer REST API (/api/developer/v1/*)
 * Single canonical router dispatching to CONNECT_TOOLS (exact parity with /api/mcp!).
 * Default disabled (HTTP 503) until CONNECT_DEV_API_ENABLED + DB connect.dev_api_enabled = true.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getConnectGateState } from '@/lib/connect/flags';
import { authenticateConnectRequest } from '@/lib/connect/authContext';
import {
  connectCorsHeaders,
  connectJsonError,
  connectJsonOk,
  ConnectError,
  getCorrelationId,
  readBoundedJsonBody,
} from '@/lib/connect/contracts';
import { CONNECT_TOOLS, invokeConnectTool, type ConnectToolDef } from '@/lib/connect/toolCatalog';

export const dynamic = 'force-dynamic';

interface RouteMatch {
  tool: ConnectToolDef;
  pathParams: Record<string, string>;
}

const EXTRA_ROUTES: Array<{ method: string; path: string; toolId: string }> = [
  { method: 'GET', path: '/api/developer/v1/meta/capabilities', toolId: 'get_platform_capabilities' },
  { method: 'GET', path: '/api/developer/v1/meta/plans', toolId: 'get_subscription_plans' },
  { method: 'GET', path: '/api/developer/v1/workspace', toolId: 'get_workspace_context' },
  { method: 'GET', path: '/api/developer/v1/workspaces', toolId: 'list_workspaces' },
  { method: 'GET', path: '/api/developer/v1/onboarding', toolId: 'get_onboarding_status' },
  { method: 'POST', path: '/api/developer/v1/onboarding/preview', toolId: 'preview_business_configuration' },
  { method: 'PATCH', path: '/api/developer/v1/onboarding/business', toolId: 'configure_business' },
  { method: 'PATCH', path: '/api/developer/v1/onboarding/services', toolId: 'configure_services' },
  { method: 'PATCH', path: '/api/developer/v1/onboarding/hours', toolId: 'set_business_hours' },
  { method: 'POST', path: '/api/developer/v1/onboarding/test', toolId: 'test_business_configuration' },
  { method: 'POST', path: '/api/developer/v1/onboarding/activate', toolId: 'request_onboarding_activation' },
  { method: 'GET', path: '/api/developer/v1/leads', toolId: 'list_leads' },
  { method: 'POST', path: '/api/developer/v1/leads', toolId: 'create_lead' },
  { method: 'GET', path: '/api/developer/v1/leads/:leadId', toolId: 'get_lead' },
  { method: 'PATCH', path: '/api/developer/v1/leads/:leadId', toolId: 'update_lead' },
  { method: 'GET', path: '/api/developer/v1/contacts/search', toolId: 'search_contacts' },
  { method: 'GET', path: '/api/developer/v1/leads/:leadId/context', toolId: 'get_customer_context' },
  { method: 'GET', path: '/api/developer/v1/pipeline/summary', toolId: 'get_pipeline_summary' },
  { method: 'POST', path: '/api/developer/v1/tasks', toolId: 'create_followup_task' },
  { method: 'GET', path: '/api/developer/v1/tasks', toolId: 'list_tasks' },
  { method: 'GET', path: '/api/developer/v1/appointments', toolId: 'list_appointments' },
  { method: 'GET', path: '/api/developer/v1/appointments/availability', toolId: 'check_availability' },
  { method: 'POST', path: '/api/developer/v1/appointments', toolId: 'create_appointment' },
  { method: 'POST', path: '/api/developer/v1/appointments/:appointmentId/cancel', toolId: 'cancel_appointment' },
  { method: 'GET', path: '/api/developer/v1/waitlist', toolId: 'get_waitlist' },
  { method: 'GET', path: '/api/developer/v1/employees', toolId: 'list_ai_employees' },
  { method: 'POST', path: '/api/developer/v1/employees/generate', toolId: 'generate_ai_employee' },
  { method: 'POST', path: '/api/developer/v1/employees/:agentId/pause', toolId: 'pause_ai_employee' },
  { method: 'GET', path: '/api/developer/v1/teams', toolId: 'list_agent_teams' },
  { method: 'POST', path: '/api/developer/v1/teams', toolId: 'create_agent_team' },
  { method: 'POST', path: '/api/developer/v1/workflows/run', toolId: 'run_approved_workflow' },
  { method: 'GET', path: '/api/developer/v1/executions/:executionId', toolId: 'get_execution_status' },
  { method: 'POST', path: '/api/developer/v1/executions/:executionId/cancel', toolId: 'cancel_execution' },
  { method: 'GET', path: '/api/developer/v1/knowledge', toolId: 'list_knowledge_sources' },
  { method: 'GET', path: '/api/developer/v1/knowledge/search', toolId: 'search_business_knowledge' },
  { method: 'GET', path: '/api/developer/v1/knowledge/gaps', toolId: 'get_knowledge_gaps' },
  { method: 'POST', path: '/api/developer/v1/knowledge/gaps/:gapId/resolve', toolId: 'resolve_knowledge_gap' },
  { method: 'GET', path: '/api/developer/v1/automations', toolId: 'list_automations' },
  { method: 'POST', path: '/api/developer/v1/automations/generate', toolId: 'generate_automation' },
  { method: 'POST', path: '/api/developer/v1/quotations', toolId: 'create_quotation_draft' },
  { method: 'GET', path: '/api/developer/v1/orders', toolId: 'get_order_summary' },
  { method: 'GET', path: '/api/developer/v1/health', toolId: 'get_business_health' },
  { method: 'GET', path: '/api/developer/v1/analytics/business', toolId: 'get_business_analytics' },
  { method: 'GET', path: '/api/developer/v1/analytics/workforce', toolId: 'get_workforce_impact' },
  { method: 'GET', path: '/api/developer/v1/analytics/usage', toolId: 'get_usage_summary' },
  { method: 'GET', path: '/api/developer/v1/integrations', toolId: 'list_supported_integrations' },
  { method: 'GET', path: '/api/developer/v1/integrations/calendars', toolId: 'get_calendar_connection_status' },
  { method: 'GET', path: '/api/developer/v1/widget/config', toolId: 'get_widget_configuration' },
  { method: 'POST', path: '/api/developer/v1/widget/validate', toolId: 'validate_widget_installation' },
  { method: 'GET', path: '/api/developer/v1/approvals', toolId: 'list_pending_approvals' },
  { method: 'GET', path: '/api/developer/v1/capabilities/authorized', toolId: 'get_authorized_capabilities' },
];

function matchRoute(method: string, pathname: string): RouteMatch | null {
  const reqSegs = pathname.replace(/\/$/, '').split('/');
  for (const r of EXTRA_ROUTES) {
    if (r.method !== method) continue;
    const patSegs = r.path.split('/');
    if (patSegs.length !== reqSegs.length) continue;
    const params: Record<string, string> = {};
    let matched = true;
    for (let i = 0; i < patSegs.length; i++) {
      if (patSegs[i].startsWith(':')) {
        try {
          params[patSegs[i].slice(1)] = decodeURIComponent(reqSegs[i]);
        } catch {
          throw new ConnectError(400, 'INVALID_PATH_ENCODING', 'Malformed URL path parameter.');
        }
      } else if (patSegs[i] !== reqSegs[i]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      const tool = CONNECT_TOOLS.find((t) => t.id === r.toolId);
      if (tool) return { tool, pathParams: params };
    }
  }
  return null;
}

async function handle(req: NextRequest) {
  const requestId = getCorrelationId(req);
  const cors = connectCorsHeaders(req.headers.get('origin'));
  try {
    const authHeader = req.headers.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      const gate = await getConnectGateState();
      if (!gate.devApiEnabled) {
        throw new ConnectError(503, 'CONNECT_DEV_API_DISABLED', 'StarX Connect Developer REST API is disabled pending confirmation.');
      }
    }

    const pathname = req.nextUrl.pathname;
    const match = matchRoute(req.method, pathname);
    if (!match) {
      if (authHeader.startsWith('Bearer ')) {
        const gate = await getConnectGateState();
        if (!gate.devApiEnabled) {
          throw new ConnectError(503, 'CONNECT_DEV_API_DISABLED', 'StarX Connect Developer REST API is disabled pending confirmation.');
        }
      }
      throw new ConnectError(404, 'ROUTE_NOT_FOUND', `Developer API endpoint ${req.method} ${pathname} not found.`);
    }

    const principal = await authenticateConnectRequest(req, {
      transport: 'rest',
      requireScope: match.tool.scope,
    });

    const args: Record<string, unknown> = {};
    if (req.method === 'GET') {
      for (const [k, v] of req.nextUrl.searchParams.entries()) {
        if (k === 'limit' || k === 'windowDays') args[k] = Number(v);
        else args[k] = v;
      }
    } else {
      const body = await readBoundedJsonBody(req);
      if (body && typeof body === 'object' && !Array.isArray(body)) {
        Object.assign(args, body as Record<string, unknown>);
      }
      const idemHeader = req.headers.get('idempotency-key');
      if (idemHeader && !args.idempotencyKey) args.idempotencyKey = idemHeader;
    }
    // LOW-4 fix: URL path parameters always take precedence over JSON body fields!
    Object.assign(args, match.pathParams);

    const result = await invokeConnectTool({
      principal,
      toolId: match.tool.id,
      rawArgs: args,
      correlationId: requestId,
      transport: 'rest',
    });

    if (!result.ok) {
      const status =
        result.errorCode === 'APPROVAL_REQUIRED'
          ? 202
          : result.errorCode === 'CONFLICT'
            ? 409
            : 400;
      return connectJsonOk(
        {
          errorCode: result.errorCode,
          errorMessage: result.errorMessage,
          approvalId: result.approvalId,
          executionId: result.executionId,
          ...(result.data && typeof result.data === 'object' ? result.data : {}),
        },
        requestId,
        { status, headers: cors }
      );
    }

    return connectJsonOk(result.data, requestId, {
      headers: cors,
      meta: {
        toolId: match.tool.id,
        ...(result.executionId ? { executionId: result.executionId } : {}),
      },
    });
  } catch (err) {
    return connectJsonError(err, requestId, cors);
  }
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: connectCorsHeaders(req.headers.get('origin')) });
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
