/**
 * Idempotency helper shared by client retry queues and API mutation handlers
 * so transient timeouts or double-submissions never create duplicate records.
 */

export function createIdempotencyKey(prefix = "req"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function extractIdempotencyKey(req: Request, body?: Record<string, unknown>): string | null {
  const headerVal =
    req.headers.get("idempotency-key") || req.headers.get("Idempotency-Key");
  const bodyVal =
    body && typeof body.idempotencyKey === "string" ? body.idempotencyKey : null;
  const candidate = (headerVal || bodyVal || "").trim();
  if (!candidate || candidate.length > 128) return null;
  return candidate;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  requestDigest?: string;
}

interface InFlightEntry<T> {
  promise: Promise<T>;
  requestDigest?: string;
}

export class IdempotencyConflictError extends Error {
  readonly code = 'IDEMPOTENCY_KEY_REUSED';
  constructor(message = 'Idempotency key reused with a different payload') {
    super(message);
    this.name = 'IdempotencyConflictError';
  }
}

/**
 * Deterministic canonical JSON digest (client- and server-safe) to detect
 * reused Idempotency-Key headers with mismatched payloads.
 */
export function canonicalPayloadDigest(payload: unknown): string {
  const sortValue = (val: unknown): unknown => {
    if (Array.isArray(val)) return val.map(sortValue);
    if (val && typeof val === 'object') {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(val as Record<string, unknown>).sort()) {
        sorted[k] = sortValue((val as Record<string, unknown>)[k]);
      }
      return sorted;
    }
    return val;
  };
  return JSON.stringify(sortValue(payload)) ?? '';
}

const MEMORY_TTL_MS = 10 * 60 * 1000;
const serverIdempotencyStore = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, InFlightEntry<unknown>>();

function pruneExpired() {
  const now = Date.now();
  for (const [key, entry] of serverIdempotencyStore.entries()) {
    if (entry.expiresAt <= now) {
      serverIdempotencyStore.delete(key);
    }
  }
}

/**
 * Ensures concurrent or retried calls with the same scoped key execute `work`
 * at most once within the retention window and return the exact same result.
 * Rejects mismatched payloads when `requestDigest` is provided.
 */
export async function runWithIdempotency<T>(
  scopedKey: string | null,
  work: () => Promise<T>,
  options?: { requestDigest?: string | null }
): Promise<{ result: T; deduplicated: boolean }> {
  if (!scopedKey) {
    return { result: await work(), deduplicated: false };
  }

  const digest = options?.requestDigest || undefined;

  pruneExpired();
  const cached = serverIdempotencyStore.get(scopedKey);
  if (cached && cached.expiresAt > Date.now()) {
    if (digest && cached.requestDigest && cached.requestDigest !== digest) {
      throw new IdempotencyConflictError();
    }
    return { result: cached.value as T, deduplicated: true };
  }

  const active = inFlightRequests.get(scopedKey);
  if (active) {
    if (digest && active.requestDigest && active.requestDigest !== digest) {
      throw new IdempotencyConflictError();
    }
    const result = (await active.promise) as T;
    return { result, deduplicated: true };
  }

  const promise = work()
    .then((res) => {
      serverIdempotencyStore.set(scopedKey, {
        value: res,
        expiresAt: Date.now() + MEMORY_TTL_MS,
        requestDigest: digest,
      });
      return res;
    })
    .finally(() => {
      inFlightRequests.delete(scopedKey);
    });

  inFlightRequests.set(scopedKey, { promise, requestDigest: digest });
  return { result: await promise, deduplicated: false };
}
