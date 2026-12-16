import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ZodError, ZodSchema } from 'zod';
import { apiErrorResponse, zodValidationError } from '@/lib/security/apiError';

export interface PaginationParams {
  limit: number;
  cursor: string | null;
  sort: 'asc' | 'desc';
  status: string | null;
}

export function resolveCorrelationId(req?: NextRequest | Request | null): string {
  const incoming =
    req?.headers.get('x-correlation-id')?.trim() ||
    req?.headers.get('x-request-id')?.trim();
  if (incoming && /^[a-zA-Z0-9._-]{8,96}$/.test(incoming)) {
    return incoming;
  }
  return `sxie_${crypto.randomUUID()}`;
}

export function parsePaginationParams(
  searchParams: URLSearchParams,
  defaults?: { limit?: number; maxLimit?: number; sort?: 'asc' | 'desc' }
): PaginationParams {
  const maxLimit = defaults?.maxLimit ?? 100;
  const rawLimit = Number(searchParams.get('limit') || defaults?.limit || 25);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(maxLimit, Math.max(1, Math.trunc(rawLimit)))
    : defaults?.limit ?? 25;
  const cursorRaw = searchParams.get('cursor')?.trim() || null;
  const sortRaw = searchParams.get('sort')?.trim().toLowerCase();
  const sort: 'asc' | 'desc' = sortRaw === 'asc' ? 'asc' : defaults?.sort ?? 'desc';
  const status = searchParams.get('status')?.trim() || null;
  return { limit, cursor: cursorRaw, sort, status };
}

export function buildPageInfo<T extends { createdAt?: string; created_at?: string; seq?: number | string }>(
  items: T[],
  limit: number,
  cursorExtractor?: (item: T) => string
): { hasMore: boolean; nextCursor: string | null; limit: number } {
  const hasMore = items.length > limit;
  const sliced = hasMore ? items.slice(0, limit) : items;
  const last = sliced[sliced.length - 1];
  const nextCursor =
    hasMore && last
      ? cursorExtractor
        ? cursorExtractor(last)
        : String(last.seq ?? last.createdAt ?? last.created_at ?? '') || null
      : null;
  return { hasMore, nextCursor, limit };
}

export function sxieJson<T extends Record<string, unknown>>(
  payload: T,
  options: { status?: number; correlationId?: string } = {}
): NextResponse<T & { meta: { correlationId: string; apiVersion: '2.0'; timestamp: string } }> {
  const correlationId = options.correlationId || resolveCorrelationId();
  const res = NextResponse.json(
    {
      ...payload,
      meta: {
        correlationId,
        apiVersion: '2.0' as const,
        timestamp: new Date().toISOString(),
      },
    },
    { status: options.status ?? 200 }
  );
  res.headers.set('X-Correlation-ID', correlationId);
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export function sxieError(
  status: number,
  code: string,
  message: string,
  correlationId?: string,
  details?: unknown
) {
  const res = apiErrorResponse(status, code, message, details);
  res.headers.set('Cache-Control', 'private, no-store');
  if (correlationId) res.headers.set('X-Correlation-ID', correlationId);
  return res;
}

export async function parseJsonBody<T>(
  req: NextRequest | Request,
  schema: ZodSchema<T>,
  correlationId?: string
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      ok: false,
      response: sxieError(400, 'BAD_JSON', 'Invalid JSON request body', correlationId),
    };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const res = zodValidationError(parsed.error as ZodError);
    res.headers.set('Cache-Control', 'private, no-store');
    if (correlationId) res.headers.set('X-Correlation-ID', correlationId);
    return { ok: false, response: res };
  }
  return { ok: true, data: parsed.data };
}
