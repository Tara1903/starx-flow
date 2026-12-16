import crypto from 'node:crypto';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

export type SpanStatus = 'ok' | 'blocked' | 'degraded' | 'error';

export interface TelemetrySpan {
  id: string;
  correlationId: string;
  organizationId: string;
  stage: string;
  status: SpanStatus;
  durationMs: number;
  provider?: string;
  actionName?: string;
  detail?: Record<string, string | number | boolean | null>;
  recordedAt: string;
}

const MAX_SPANS = 400;
const recentSpans: TelemetrySpan[] = [];

export function recordTelemetrySpan(input: Omit<TelemetrySpan, 'id' | 'recordedAt'>): TelemetrySpan {
  const cleanDetail: Record<string, string | number | boolean | null> | undefined = input.detail
    ? Object.fromEntries(
        Object.entries(input.detail).map(([k, v]) => [
          k,
          typeof v === 'string' ? sanitizeClientError(v, v).slice(0, 180) : v,
        ])
      )
    : undefined;

  const span: TelemetrySpan = {
    id: `span_${crypto.randomUUID().slice(0, 12)}`,
    correlationId: input.correlationId,
    organizationId: input.organizationId,
    stage: input.stage,
    status: input.status,
    durationMs: Math.max(0, Math.round(input.durationMs * 100) / 100),
    provider: input.provider,
    actionName: input.actionName,
    detail: cleanDetail,
    recordedAt: new Date().toISOString(),
  };

  recentSpans.push(span);
  if (recentSpans.length > MAX_SPANS) {
    recentSpans.splice(0, recentSpans.length - MAX_SPANS);
  }
  return span;
}

export function listRecentSpans(organizationId: string, limit = 50): TelemetrySpan[] {
  return recentSpans
    .filter((s) => s.organizationId === organizationId)
    .slice(-Math.min(100, Math.max(1, limit)))
    .reverse();
}

export function clearTelemetrySpans(): void {
  recentSpans.length = 0;
}
