import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type { WorkspaceEventRecord } from '@/lib/sxie/types';

export interface OutboxEnqueueInput {
  organizationId: string;
  eventType: string;
  idempotencyKey: string;
  correlationId: string;
  payload: Record<string, unknown>;
  payloadVersion?: number;
  maxAttempts?: number;
}

export interface ClaimedOutboxEvent extends WorkspaceEventRecord {
  leaseToken: string;
  leaseExpiresAt: string;
}

export class OutboxStorageError extends Error {
  constructor() {
    super('Durable outbox storage could not confirm the operation.');
    this.name = 'OutboxStorageError';
  }
}

function allowMemoryFixture() {
  return !isSupabaseAdminConfigured && process.env.NODE_ENV === 'test';
}

/**
 * Generalized Transactional Event Outbox & Dead-Letter Replay Manager backed by
 * `workspace_event_outbox` RPCs (`sxie_enqueue_event`, `sxie_claim_events`, `sxie_settle_event`,
 * `sxie_cancel_outbox_event`). In-memory behavior is available only to isolated tests.
 */
export class EventOutboxService {
  private static memoryEvents = new Map<string, ClaimedOutboxEvent[]>();

  static clearMemoryForTests(organizationId?: string): void {
    if (organizationId) {
      this.memoryEvents.delete(organizationId);
      return;
    }
    this.memoryEvents.clear();
  }

  static listMemoryEvents(organizationId: string): ClaimedOutboxEvent[] {
    return [...(this.memoryEvents.get(organizationId) || [])];
  }

  static async enqueue(input: OutboxEnqueueInput): Promise<{ eventId: string; deduplicated: boolean }> {
    const payloadVersion = input.payloadVersion ?? 1;
    if (!allowMemoryFixture()) {
      if (!isSupabaseAdminConfigured) throw new OutboxStorageError();
      let result;
      try {
        result = await supabaseAdmin.rpc('sxie_enqueue_event', {
          p_organization_id: input.organizationId,
          p_event_type: input.eventType,
          p_key: input.idempotencyKey,
          p_correlation_id: input.correlationId,
          p_payload: input.payload,
          p_payload_version: payloadVersion,
        });
      } catch {
        throw new OutboxStorageError();
      }
      if (!result.error && typeof result.data === 'string' && result.data) {
        return { eventId: result.data, deduplicated: false };
      }
      if (result.error?.code === '23505') throw new Error('Outbox event key already assigned to different content');
      if (result.error?.code === '22023') throw new Error('Invalid outbox event');
      throw new OutboxStorageError();
    }

    const stableSig = JSON.stringify({ eventType: input.eventType, payloadVersion, payload: input.payload });
    const list = this.memoryEvents.get(input.organizationId) || [];
    const existing = list.find((e) => e.idempotencyKey === input.idempotencyKey);
    if (existing) {
      const priorSig = JSON.stringify({
        eventType: existing.eventType,
        payloadVersion: existing.payloadVersion,
        payload: existing.payload,
      });
      if (priorSig !== stableSig) {
        throw new Error('Outbox event key already assigned to different content');
      }
      return { eventId: existing.id, deduplicated: true };
    }

    const now = new Date().toISOString();
    const record: ClaimedOutboxEvent = {
      id: globalThis.crypto.randomUUID(),
      organizationId: input.organizationId,
      eventType: input.eventType,
      payloadVersion,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      payload: input.payload,
      status: 'pending',
      attempts: 0,
      maxAttempts: input.maxAttempts ?? 5,
      nextAttemptAt: now,
      deadLetterReason: null,
      processedAt: null,
      createdAt: now,
      leaseToken: '',
      leaseExpiresAt: now,
    };
    list.push(record);
    this.memoryEvents.set(input.organizationId, list);
    return { eventId: record.id, deduplicated: false };
  }

  static async claimDueEvents(input: {
    organizationId: string;
    eventTypes: string[];
    limit?: number;
    leaseSeconds?: number;
    nowMs?: number;
  }): Promise<ClaimedOutboxEvent[]> {
    const limit = Math.min(50, Math.max(1, input.limit ?? 10));
    const leaseSeconds = Math.min(300, Math.max(5, input.leaseSeconds ?? 60));

    if (!allowMemoryFixture()) {
      if (!isSupabaseAdminConfigured) throw new OutboxStorageError();
      try {
        const { data, error } = await supabaseAdmin.rpc('sxie_claim_events', {
          p_organization_id: input.organizationId,
          p_event_types: input.eventTypes,
          p_limit: limit,
          p_lease_seconds: leaseSeconds,
        });
        if (!error && Array.isArray(data)) {
          return data.map((row) => ({
            id: String(row.id),
            organizationId: String(row.organization_id),
            eventType: String(row.event_type),
            payloadVersion: Number(row.payload_version ?? 1),
            correlationId: String(row.correlation_id),
            idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
            payload: (row.payload as Record<string, unknown>) ?? {},
            status: row.status as WorkspaceEventRecord['status'],
            attempts: Number(row.attempts ?? 1),
            maxAttempts: Number(row.max_attempts ?? 5),
            nextAttemptAt: String(row.next_attempt_at),
            deadLetterReason: row.dead_letter_reason ? String(row.dead_letter_reason) : null,
            processedAt: row.processed_at ? String(row.processed_at) : null,
            createdAt: String(row.created_at),
            leaseToken: String(row.lease_token || ''),
            leaseExpiresAt: String(row.lease_expires_at || ''),
          }));
        }
      } catch {
        throw new OutboxStorageError();
      }
      throw new OutboxStorageError();
    }

    const nowMs = input.nowMs ?? Date.now();
    const list = this.memoryEvents.get(input.organizationId) || [];
    const claimed: ClaimedOutboxEvent[] = [];

    for (const ev of list) {
      if (!input.eventTypes.includes(ev.eventType)) continue;
      if (ev.status === 'processing' && Date.parse(ev.leaseExpiresAt) <= nowMs && ev.attempts >= ev.maxAttempts) {
        ev.status = 'dead_letter';
        ev.deadLetterReason = 'lease_exhausted';
        ev.leaseToken = '';
        continue;
      }

      const isDuePending = ev.status === 'pending' && Date.parse(ev.nextAttemptAt) <= nowMs;
      const isExpiredLease =
        ev.status === 'processing' && Date.parse(ev.leaseExpiresAt) <= nowMs && ev.attempts < ev.maxAttempts;

      if ((isDuePending || isExpiredLease) && claimed.length < limit && ev.attempts < ev.maxAttempts) {
        ev.status = 'processing';
        ev.attempts += 1;
        ev.leaseToken = globalThis.crypto.randomUUID();
        ev.leaseExpiresAt = new Date(nowMs + leaseSeconds * 1000).toISOString();
        claimed.push({ ...ev });
      }
    }

    return claimed;
  }

  static async settleEvent(input: {
    organizationId: string;
    eventId: string;
    leaseToken: string;
    succeeded: boolean;
    errorReason?: string;
    nowMs?: number;
  }): Promise<WorkspaceEventRecord['status'] | null> {
    if (!allowMemoryFixture()) {
      if (!isSupabaseAdminConfigured) throw new OutboxStorageError();
      try {
        const { data, error } = await supabaseAdmin.rpc('sxie_settle_event', {
          p_organization_id: input.organizationId,
          p_event_id: input.eventId,
          p_lease_token: input.leaseToken,
          p_succeeded: input.succeeded,
        });
        if (!error) return (data as WorkspaceEventRecord['status']) ?? null;
      } catch {
        throw new OutboxStorageError();
      }
      throw new OutboxStorageError();
    }

    const nowMs = input.nowMs ?? Date.now();
    const list = this.memoryEvents.get(input.organizationId) || [];
    const ev = list.find(
      (item) =>
        item.id === input.eventId &&
        item.status === 'processing' &&
        item.leaseToken === input.leaseToken &&
        Date.parse(item.leaseExpiresAt) > nowMs
    );
    if (!ev) return null;

    if (input.succeeded) {
      ev.status = 'completed';
      ev.processedAt = new Date(nowMs).toISOString();
      ev.deadLetterReason = null;
    } else if (ev.attempts >= ev.maxAttempts) {
      ev.status = 'dead_letter';
      ev.deadLetterReason = input.errorReason || 'retry_exhausted';
    } else {
      ev.status = 'pending';
      // Exponential backoff (5s * 2^(attempt-1)) + deterministic jitter bounded [0..1500ms]
      const backoffSec = 5 * Math.pow(2, Math.min(ev.attempts - 1, 6));
      const jitterMs = (ev.id.charCodeAt(0) % 15) * 100;
      ev.nextAttemptAt = new Date(nowMs + backoffSec * 1000 + jitterMs).toISOString();
    }
    ev.leaseToken = '';
    return ev.status;
  }

  static async cancelEvent(input: {
    organizationId: string;
    actorUserId: string;
    eventId: string;
    reason?: string;
  }): Promise<{ ok: boolean; status?: string; error?: string }> {
    if (!allowMemoryFixture()) {
      if (!isSupabaseAdminConfigured) throw new OutboxStorageError();
      try {
        const { data, error } = await supabaseAdmin.rpc('sxie_cancel_outbox_event', {
          p_organization_id: input.organizationId,
          p_actor_id: input.actorUserId,
          p_event_id: input.eventId,
          p_reason: input.reason ?? 'cancelled_by_admin',
        });
        if (!error && data) {
          return { ok: true, status: String((data as { status?: string }).status ?? 'cancelled') };
        }
        if (error && ['22023', '42501', 'P0002', '55000'].includes(error.code)) {
          return { ok: false, error: 'Outbox event cannot be cancelled.' };
        }
      } catch {
        throw new OutboxStorageError();
      }
      throw new OutboxStorageError();
    }

    const list = this.memoryEvents.get(input.organizationId) || [];
    const ev = list.find((e) => e.id === input.eventId);
    if (!ev) return { ok: false, error: 'Outbox event not found' };
    if (ev.status !== 'pending' && ev.status !== 'dead_letter') {
      return { ok: false, error: 'Only pending or dead_letter events can be cancelled safely' };
    }
    ev.status = 'cancelled';
    ev.deadLetterReason = input.reason ?? 'cancelled_by_admin';
    return { ok: true, status: 'cancelled' };
  }

  static async replayDeadLetterEvent(input: {
    organizationId: string;
    actorUserId: string;
    eventId: string;
    nowMs?: number;
  }): Promise<{ ok: boolean; status?: string; error?: string }> {
    if (!allowMemoryFixture()) {
      if (!isSupabaseAdminConfigured) throw new OutboxStorageError();
      try {
        const { data, error } = await supabaseAdmin.from('workspace_event_outbox')
          .update({
            status: 'pending', attempts: 0, dead_letter_reason: null, next_attempt_at: new Date().toISOString(),
            lease_token: null, lease_expires_at: null,
          })
          .eq('organization_id', input.organizationId).eq('id', input.eventId)
          .eq('status', 'dead_letter').neq('event_type', 'knowledge.published')
          .select('status').maybeSingle();
        if (!error) return data ? { ok: true, status: data.status } : { ok: false, error: 'Dead-letter event not found' };
      } catch {
        throw new OutboxStorageError();
      }
      throw new OutboxStorageError();
    }
    const list = this.memoryEvents.get(input.organizationId) || [];
    const ev = list.find((e) => e.id === input.eventId);
    if (!ev) return { ok: false, error: 'Dead-letter event not found' };
    if (ev.status !== 'dead_letter') {
      return { ok: false, error: 'Only dead-letter events can be replayed' };
    }
    const nowMs = input.nowMs ?? Date.now();
    ev.status = 'pending';
    ev.attempts = 0;
    ev.deadLetterReason = null;
    ev.nextAttemptAt = new Date(nowMs).toISOString();
    ev.leaseToken = '';
    return { ok: true, status: 'pending' };
  }
}
