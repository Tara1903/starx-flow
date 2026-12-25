import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { runAutopilotTurn } from '@/lib/autopilot/orchestrator';
import { buildWorkspaceAutopilotContext } from '@/lib/autopilot/workspaceContext';

const chatSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
  currentRoute: z.string().max(180).optional(),
  activeContext: z
    .object({
      route: z.string().max(180),
      module: z.string().max(64).optional(),
      selectedEntityType: z.enum(['lead', 'conversation', 'appointment', 'order', 'task', 'knowledge', 'workflow', 'agent']).optional(),
      selectedEntityId: z.string().uuid().optional(),
    })
    .optional(),
  stream: z.boolean().optional(),
  requestedCapability: z
    .object({
      id: z.string().min(3).max(120),
      input: z.record(z.string(), z.unknown()).default({}),
      approvalId: z.string().uuid().optional(),
    })
    .optional(),
});

export async function POST(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || 'Invalid chat request.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const ctx = buildWorkspaceAutopilotContext(auth.session, req);
  // Keep client-supplied route/module hints bounded and non-authoritative;
  // server-side tools always re-fetch data strictly scoped to ctx.organizationId.
  const effectiveRoute = parsed.data.activeContext?.route || parsed.data.currentRoute;
  const contextLabel = parsed.data.activeContext?.module
    ? `${effectiveRoute || '/dashboard'} [module=${parsed.data.activeContext.module}]`
    : effectiveRoute;
  const wantsStream = Boolean(parsed.data.stream || req.headers.get('accept')?.includes('text/event-stream'));

  if (!wantsStream) {
    const result = await runAutopilotTurn({
      ctx,
      message: parsed.data.message,
      conversationId: parsed.data.conversationId,
      currentRoute: contextLabel,
      requestedCapability: parsed.data.requestedCapability,
    });
    return NextResponse.json({ ok: true, data: result }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Stream closed by client
        }
      };
      try {
        const result = await runAutopilotTurn({
          ctx,
          message: parsed.data.message,
          conversationId: parsed.data.conversationId,
          currentRoute: contextLabel,
          requestedCapability: parsed.data.requestedCapability,
          signal: req.signal,
          onDelta: (chunk) => send('delta', chunk),
        });
        send('complete', { ok: true, data: result });
      } catch (err) {
        send('error', { ok: false, error: err instanceof Error ? err.message : 'Autopilot stream error.' });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
    },
  });
}
