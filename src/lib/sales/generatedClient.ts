import type { SalesLeadProjection, SalesReviewBatchRecord } from './salesApiService';

export interface SalesClientOptions {
  baseUrl: string;
  bearerToken?: string;
  fetchImpl?: typeof fetch;
}

export interface SalesEnvelopeSuccess<T> {
  ok: true;
  data: T;
  request_id: string;
}

export interface SalesEnvelopeError {
  ok: false;
  error: { code: string; message: string; retryable: boolean };
  request_id: string;
}

export type SalesEnvelope<T> = SalesEnvelopeSuccess<T> | SalesEnvelopeError;

export class SalesV1Client {
  private readonly baseUrl: string;
  private readonly bearerToken?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: SalesClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.bearerToken = options.bearerToken;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request<T>(
    path: string,
    init?: RequestInit & { idempotencyKey?: string }
  ): Promise<SalesEnvelope<T>> {
    const headers = new Headers(init?.headers || {});
    headers.set('Accept', 'application/json');
    if (init?.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.bearerToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${this.bearerToken}`);
    }
    if (init?.idempotencyKey) {
      headers.set('Idempotency-Key', init.idempotencyKey);
    }

    const res = await this.fetchImpl(`${this.baseUrl}/api/sales/v1${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
    return (await res.json()) as SalesEnvelope<T>;
  }

  getCapabilities() {
    return this.request<Record<string, unknown>>('/capabilities');
  }

  listLeads(params?: { q?: string; stage?: string; business_id?: string; cursor?: string; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.stage) qs.set('stage', params.stage);
    if (params?.business_id) qs.set('business_id', params.business_id);
    if (params?.cursor) qs.set('cursor', params.cursor);
    if (params?.limit) qs.set('limit', String(params.limit));
    const qStr = qs.toString();
    return this.request<{ items: SalesLeadProjection[]; next_cursor: string | null }>(
      `/leads${qStr ? `?${qStr}` : ''}`
    );
  }

  exportSnapshot() {
    return this.request<{
      schema: 'sales-snapshot.v1';
      snapshot_id: string;
      generated_at: string;
      expires_at: string;
      leads: SalesLeadProjection[];
    }>('/snapshots/export', { method: 'POST', body: '{}' });
  }

  submitProposalBatch(payload: Record<string, unknown>, idempotencyKey?: string) {
    return this.request<{ batch: SalesReviewBatchRecord }>('/review-batches', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  }

  applyReviewBatch(
    batchId: string,
    payload: { expected_batch_version: number; proposal_ids: string[]; reject_ids?: string[] },
    idempotencyKey?: string
  ) {
    return this.request<Record<string, unknown>>(`/review-batches/${batchId}/apply`, {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  }

  getFounding100Campaign() {
    return this.request<Record<string, unknown>>('/campaigns/founding-100');
  }

  previewFounding100Offer(payload: Record<string, unknown>) {
    return this.request<Record<string, unknown>>('/offers/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createOfferApproval(payload: Record<string, unknown>, idempotencyKey?: string) {
    return this.request<Record<string, unknown>>('/offers/approvals', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  }

  issueOfferHold(payload: { approval_id: string; terms_hash: string }, idempotencyKey?: string) {
    return this.request<Record<string, unknown>>('/offers', {
      method: 'POST',
      body: JSON.stringify(payload),
      idempotencyKey,
    });
  }

  createOfferCheckout(offerId: string, payload?: { success_url?: string }, idempotencyKey?: string) {
    return this.request<Record<string, unknown>>(`/offers/${offerId}/checkout`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
      idempotencyKey,
    });
  }

  revokeOffer(offerId: string, reason: string, idempotencyKey?: string) {
    return this.request<Record<string, unknown>>(`/offers/${offerId}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
      idempotencyKey,
    });
  }

  getReportSummary(from: string, to: string) {
    const qs = new URLSearchParams({ from, to });
    return this.request<Record<string, unknown>>(`/reports/summary?${qs.toString()}`);
  }

  getGovernance() {
    return this.request<Record<string, unknown>>('/governance');
  }

  mutateGovernance(payload: Record<string, unknown>) {
    return this.request<Record<string, unknown>>('/governance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }
}
