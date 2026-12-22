/**
 * @starx-flow/sdk — Typed StarX Flow Connect Developer API Client
 *
 * Safety rules:
 *  - Zero runtime dependencies (uses standard Web fetch + AbortSignal).
 *  - Retries ONLY idempotent GET reads on 429/502/503/504.
 *  - NEVER automatically retries mutating POST/PATCH/DELETE calls with uncertain outcomes!
 */

export interface StarXClientOptions {
  baseUrl?: string;
  apiKey?: string;
  accessToken?: string;
  timeoutMs?: number;
  maxReadRetries?: number;
  fetchImpl?: typeof fetch;
}

export interface ConnectEnvelope<T> {
  ok: true;
  data: T;
  meta: {
    requestId: string;
    apiVersion: string;
    toolId?: string;
    executionId?: string;
  };
}

export class StarXConnectError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  readonly requestId?: string;
  readonly outcomeUncertain: boolean;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    retryable?: boolean;
    requestId?: string;
    outcomeUncertain?: boolean;
  }) {
    super(params.message);
    this.name = 'StarXConnectError';
    this.status = params.status;
    this.code = params.code;
    this.retryable = Boolean(params.retryable);
    this.requestId = params.requestId;
    this.outcomeUncertain = Boolean(params.outcomeUncertain);
  }
}

export function createIdempotencyKey(prefix = 'sxc'): string {
  const rand = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${rand}`;
}

export class StarXConnectClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly maxReadRetries: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: StarXClientOptions) {
    this.baseUrl = (options.baseUrl || 'https://starx-flow.runs-on.dev').replace(/\/$/, '');
    this.token = options.accessToken || options.apiKey || '';
    if (!this.token) {
      throw new StarXConnectError({
        status: 401,
        code: 'MISSING_CREDENTIAL',
        message: 'Provide an OAuth accessToken or workspace-scoped apiKey.',
      });
    }
    this.timeoutMs = Math.max(1000, Math.min(60_000, options.timeoutMs ?? 15_000));
    this.maxReadRetries = Math.max(0, Math.min(3, options.maxReadRetries ?? 2));
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    opts?: { body?: unknown; idempotencyKey?: string; signal?: AbortSignal; query?: Record<string, string | number | undefined> }
  ): Promise<ConnectEnvelope<T>> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (opts?.query) {
      for (const [k, v] of Object.entries(opts.query)) {
        if (v !== undefined) url.searchParams.set(k, String(v));
      }
    }

    const isRead = method === 'GET';
    const maxAttempts = isRead ? 1 + this.maxReadRetries : 1; // NEVER auto-retry uncertain mutations!

    let lastErr: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      const onExternalAbort = () => controller.abort();
      opts?.signal?.addEventListener('abort', onExternalAbort, { once: true });

      try {
        const headers: Record<string, string> = {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/json',
        };
        if (opts?.body !== undefined) headers['Content-Type'] = 'application/json';
        if (opts?.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

        const resp = await this.fetchImpl(url.toString(), {
          method,
          headers,
          body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
          signal: controller.signal,
        });

        const payload = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
        if (!resp.ok || !payload || payload.ok === false) {
          const errObj = (payload?.error || {}) as Record<string, unknown>;
          const retryable = Boolean(errObj.retryable) || resp.status === 429 || resp.status >= 502;
          const err = new StarXConnectError({
            status: resp.status,
            code: String(errObj.code || `HTTP_${resp.status}`),
            message: String(errObj.message || `StarX Connect request failed (${resp.status}).`),
            retryable,
            requestId: typeof payload?.request_id === 'string' ? payload.request_id : undefined,
            // Flag network/5xx mutations as uncertain so callers reconcile instead of blind-retrying!
            outcomeUncertain: !isRead && resp.status >= 500,
          });
          if (isRead && retryable && attempt < maxAttempts - 1) {
            await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt)));
            lastErr = err;
            continue;
          }
          throw err;
        }

        return payload as unknown as ConnectEnvelope<T>;
      } catch (e) {
        if (e instanceof StarXConnectError) throw e;
        if (!isRead) {
          throw new StarXConnectError({
            status: 0,
            code: 'UNCERTAIN_MUTATION_OUTCOME',
            message: e instanceof Error ? `Mutation outcome uncertain: ${e.message}` : 'Mutation outcome uncertain.',
            retryable: false,
            outcomeUncertain: true,
          });
        }
        lastErr = e;
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt)));
          continue;
        }
      } finally {
        clearTimeout(timer);
        opts?.signal?.removeEventListener('abort', onExternalAbort);
      }
    }

    throw new StarXConnectError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: lastErr instanceof Error ? lastErr.message : 'Request failed.',
      retryable: true,
    });
  }

  // ---- Typed Resource Methods ----
  getCapabilities() {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/meta/capabilities');
  }
  getPlans() {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/meta/plans');
  }
  getWorkspace() {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/workspace');
  }
  listLeads(query?: { limit?: number; stage?: string }) {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/leads', { query });
  }
  createLead(input: { name: string; email?: string; phone?: string; source?: string; notes?: string }, idempotencyKey = createIdempotencyKey('lead')) {
    return this.request<Record<string, unknown>>('POST', '/api/developer/v1/leads', { body: input, idempotencyKey });
  }
  listAppointments(query?: { limit?: number }) {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/appointments', { query });
  }
  checkAvailability(date: string, serviceName?: string) {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/appointments/availability', { query: { date, serviceName } });
  }
  createAppointment(
    input: { customerName: string; serviceName: string; scheduledAt: string; durationMinutes?: number },
    idempotencyKey = createIdempotencyKey('appt')
  ) {
    return this.request<Record<string, unknown>>('POST', '/api/developer/v1/appointments', { body: input, idempotencyKey });
  }
  searchKnowledge(query: string) {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/knowledge/search', { query: { query } });
  }
  getBusinessAnalytics(windowDays = 30) {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/analytics/business', { query: { windowDays } });
  }
  getWidgetConfig() {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/widget/config');
  }
  validateWidgetInstallation(websiteOrigin: string) {
    return this.request<Record<string, unknown>>('POST', '/api/developer/v1/widget/validate', { body: { websiteOrigin } });
  }
  getExecutionStatus(executionId: string) {
    return this.request<Record<string, unknown>>('GET', `/api/developer/v1/executions/${encodeURIComponent(executionId)}`);
  }
  listPendingApprovals() {
    return this.request<Record<string, unknown>>('GET', '/api/developer/v1/approvals');
  }
  cancelExecution(executionId: string) {
    return this.request<Record<string, unknown>>('POST', `/api/developer/v1/executions/${encodeURIComponent(executionId)}/cancel`, {
      idempotencyKey: createIdempotencyKey('cancel'),
    });
  }
  async pollExecutionUntilSettled(executionId: string, opts?: { intervalMs?: number; maxPolls?: number; signal?: AbortSignal }) {
    const intervalMs = opts?.intervalMs ?? 1500;
    const maxPolls = opts?.maxPolls ?? 20;
    const terminal = new Set(['completed', 'failed', 'cancelled', 'expired', 'unknown_external_outcome']);
    for (let i = 0; i < maxPolls; i++) {
      const res = await this.getExecutionStatus(executionId);
      const execState = (res.data.execution as Record<string, unknown> | null)?.state;
      const graphState = (res.data.taskGraph as Record<string, unknown> | null)?.state;
      const cur = String(graphState || execState || '');
      if (terminal.has(cur)) return res;
      await new Promise((r) => setTimeout(r, intervalMs));
      if (opts?.signal?.aborted) break;
    }
    return this.getExecutionStatus(executionId);
  }
}
