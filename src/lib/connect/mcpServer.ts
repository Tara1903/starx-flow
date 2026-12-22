/**
 * StarX Connect V1 — Stateless Remote MCP Server Factory
 *
 * Uses official @modelcontextprotocol/sdk@1.32.3 WebStandardStreamableHTTPServerTransport
 * in strictly stateless mode (sessionIdGenerator: undefined, enableJsonResponse: true)
 * for Vercel serverless compatibility.
 *
 * Does NOT advertise unsupported session, streaming SSE, progress, or notification capabilities.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import {
  CONNECT_API_VERSION,
  CONNECT_MAX_RESPONSE_BYTES,
  ConnectError,
  enforceResponseSizeCap,
  redactConnectSecrets,
} from './contracts';
import type { ConnectPrincipal } from './authContext';
import { CONNECT_UI_RESOURCES, renderConnectUiHtml } from './uiWidgets';
import { CONNECT_TOOLS, invokeConnectTool, type ConnectToolDef } from './toolCatalog';
import { CANONICAL_PLANS } from '@/lib/plans';

export const CONNECT_PROMPTS = [
  {
    name: 'onboard_dental_clinic',
    description: 'Guide a dental clinic owner through resumable StarX Flow onboarding, service setup, FAQs, simulation testing, and explicit activation approval.',
    args: { businessName: z.string().min(1).max(120).optional() },
  },
  {
    name: 'integrate_nextjs_widget',
    description: 'Inspect widget config and generate safe Next.js embed instructions with allowed origin verification.',
    args: { websiteOrigin: z.string().url().optional() },
  },
  {
    name: 'triage_daily_leads',
    description: 'Review CRM pipeline summary, stale leads, and pending approvals without making unapproved outbound sends.',
    args: {},
  },
  {
    name: 'configure_ai_receptionist',
    description: 'Preview AI receptionist behavior, test synthetic questions, and highlight remaining setup items.',
    args: { businessType: z.string().max(80).optional() },
  },
] as const;

export function toolVisibleToPrincipal(tool: ConnectToolDef, principal: ConnectPrincipal): boolean {
  return principal.scopes.has(tool.scope);
}

export function createConnectMcpServer(input: {
  principal: ConnectPrincipal;
  correlationId: string;
  clientSupportsUi?: boolean;
}) {
  const { principal, correlationId, clientSupportsUi } = input;
  const server = new McpServer(
    { name: 'starx-flow-connect', version: '1.0.0' },
    {
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
        prompts: { listChanged: false },
      },
    }
  );

  // Register only tools authorized for this caller's effective 12-way scopes!
  for (const tool of CONNECT_TOOLS) {
    if (!toolVisibleToPrincipal(tool, principal)) continue;

    server.registerTool(
      tool.id,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: z.object(tool.inputShape).strict(),
        annotations: {
          readOnlyHint: tool.riskClass === 'A',
          destructiveHint: tool.riskClass === 'C',
          idempotentHint: tool.idempotency !== 'none',
          openWorldHint: false,
        },
        ...(clientSupportsUi && tool.uiResourceUri
          ? {
              _meta: {
                ui: { resourceUri: tool.uiResourceUri },
                'openai/outputTemplate': tool.uiResourceUri,
              },
            }
          : {}),
      },
      async (rawArgs: Record<string, unknown>) => {
        try {
          const result = await invokeConnectTool({
            principal,
            toolId: tool.id,
            rawArgs,
            correlationId,
            transport: 'mcp',
          });
          const structured = {
            ok: result.ok,
            apiVersion: CONNECT_API_VERSION,
            toolId: tool.id,
            availability: tool.availability,
            correlationId,
            ...(result.executionId ? { executionId: result.executionId } : {}),
            ...(result.approvalId ? { approvalId: result.approvalId } : {}),
            ...(result.errorCode ? { errorCode: result.errorCode } : {}),
            ...(result.errorMessage ? { errorMessage: redactConnectSecrets(result.errorMessage) } : {}),
            data: result.data,
          };
          const safeJson = redactConnectSecrets(enforceResponseSizeCap(structured));
          const parsedBack = JSON.parse(safeJson) as Record<string, unknown>;
          return {
            content: [{ type: 'text' as const, text: safeJson.slice(0, CONNECT_MAX_RESPONSE_BYTES) }],
            structuredContent: parsedBack,
            isError: !result.ok,
            ...(clientSupportsUi && tool.uiResourceUri
              ? { _meta: { 'ui/resourceUri': tool.uiResourceUri } }
              : {}),
          };
        } catch (err) {
          const ce =
            err instanceof ConnectError
              ? err
              : new ConnectError(500, 'TOOL_EXECUTION_ERROR', 'Tool execution failed safely.');
          const payload = {
            ok: false,
            toolId: tool.id,
            correlationId,
            error: { code: ce.code, message: redactConnectSecrets(ce.message), retryable: ce.retryable },
          };
          return {
            content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
            structuredContent: payload,
            isError: true,
          };
        }
      }
    );
  }

  // Static documentation & capability resources
  server.registerResource(
    'starx_capabilities',
    'starx://capabilities',
    { title: 'StarX Connect Capabilities', description: 'Authorized tool catalog and honest channel readiness.', mimeType: 'application/json' },
    async () => ({
      contents: [
        {
          uri: 'starx://capabilities',
          mimeType: 'application/json',
          text: JSON.stringify({
            service: 'starx-flow-connect',
            apiVersion: CONNECT_API_VERSION,
            workspaceId: principal.organizationId,
            authorizedScopes: Array.from(principal.scopes),
            availableChannels: ['web_chat', 'email', 'google_calendar'],
            pendingExternalApprovalChannels: ['whatsapp', 'instagram', 'messenger'],
            excludedCapabilities: ['arbitrary_sql', 'shell', 'filesystem', 'platform_admin', 'vault_secrets', 'billing_purchase'],
            tools: CONNECT_TOOLS.filter((t) => toolVisibleToPrincipal(t, principal)).map((t) => ({
              id: t.id,
              group: t.group,
              riskClass: t.riskClass,
              availability: t.availability,
              scope: t.scope,
            })),
          }),
        },
      ],
    })
  );

  server.registerResource(
    'starx_plans',
    'starx://plans',
    { title: 'StarX Flow Canonical Plans', description: 'Predictable flat-rate USD plans processed via Creem.', mimeType: 'application/json' },
    async () => ({
      contents: [
        {
          uri: 'starx://plans',
          mimeType: 'application/json',
          text: JSON.stringify(
            ['trial', 'single_platform', 'starter', 'growth', 'pro'].map((id) => {
              const p = CANONICAL_PLANS[id as keyof typeof CANONICAL_PLANS];
              return {
                id: p.id,
                name: p.name,
                priceMonthlyUsd: p.price,
                priceAnnualUsd: p.annualPrice,
                limits: {
                  workspaces: p.limits.workspaces,
                  aiAgents: p.limits.ai_agents,
                  apiKeys: p.limits.api_keys,
                  monthlyAiCredits: p.limits.ai_credits_per_month,
                },
              };
            })
          ),
        },
      ],
    })
  );

  server.registerResource(
    'starx_widget_nextjs',
    'starx://docs/widget-nextjs',
    { title: 'Next.js Widget Integration Guide', description: 'Safe public embed snippet for StarX Flow Web Chat Widget.', mimeType: 'text/markdown' },
    async () => ({
      contents: [
        {
          uri: 'starx://docs/widget-nextjs',
          mimeType: 'text/markdown',
          text: [
            '# StarX Flow Web Chat Widget — Next.js App Router',
            '',
            'Add the public script (never put private API keys in browser code):',
            '',
            '```tsx',
            "import Script from 'next/script';",
            '',
            '<Script',
            '  src="https://starx-flow.runs-on.dev/widget.js"',
            `  data-org-id="${principal.organizationId}"`,
            '  strategy="lazyOnload"',
            '/>',
            '```',
            '',
            'Configure `allowedWidgetOrigins` in StarX Flow Settings or via `integrations:configure`, then call `validate_widget_installation`.',
          ].join('\n'),
        },
      ],
    })
  );

  // Interactive MCP Apps UI templates (io.modelcontextprotocol/ui)
  for (const res of CONNECT_UI_RESOURCES) {
    server.registerResource(
      `ui_${res.uri.split('/').pop()}`,
      res.uri,
      { title: res.name, description: res.description, mimeType: res.mimeType },
      async () => {
        const html = renderConnectUiHtml(res.uri) || '<p>Widget unavailable</p>';
        return { contents: [{ uri: res.uri, mimeType: res.mimeType, text: html }] };
      }
    );
  }

  // Curated workflow prompts
  for (const p of CONNECT_PROMPTS) {
    server.registerPrompt(p.name, { description: p.description, argsSchema: p.args }, async (args) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: `Execute StarX Flow workflow "${p.name}" carefully using only authorized Connect tools. Present any approval requirements clearly before activating live changes. Arguments: ${JSON.stringify(args || {})}`,
          },
        },
      ],
    }));
  }

  // Explicitly override McpServer's automatic listChanged:true registration (D-C01 stateless server)
  server.server.registerCapabilities({
    tools: { listChanged: false },
    resources: { subscribe: false, listChanged: false },
    prompts: { listChanged: false },
  });

  return server;
}

export async function handleStatelessMcpPost(input: {
  req: Request;
  principal: ConnectPrincipal;
  correlationId: string;
  parsedBody: unknown;
}): Promise<Response> {
  const clientSupportsUi = Boolean(
    input.req.headers.get('accept')?.includes('text/html') ||
      JSON.stringify(input.parsedBody || {}).includes('io.modelcontextprotocol/ui')
  );

  const server = createConnectMcpServer({
    principal: input.principal,
    correlationId: input.correlationId,
    clientSupportsUi,
  });

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // Strictly stateless for Vercel serverless!
    enableJsonResponse: true,
  });

  await server.connect(transport);
  try {
    return await transport.handleRequest(input.req, { parsedBody: input.parsedBody });
  } finally {
    await transport.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
}
