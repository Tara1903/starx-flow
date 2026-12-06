/**
 * Cost-Weighted AI Credit Accounting Service (v1.0.0)
 * - 1 AI credit = $0.001 internal reference inference cost
 * - Pre-execution reservation, atomic settlement, and failure release
 * - Consumes included monthly credits before purchased packs (in expiry order)
 * - Idempotent by idempotencyKey
 */

import { calculateModelCredits } from '../plans';

export interface CreditWalletState {
  includedRemaining: number;
  purchasedPacks: Array<{ id: string; remaining: number; expiresAt: string }>;
}

export interface CreditReservation {
  idempotencyKey: string;
  organizationId: string;
  modelId: string;
  reservedCredits: number;
  status: 'reserved' | 'settled' | 'released';
  settledCredits?: number;
  referenceCostUsd?: number;
}

export class InMemoryCreditLedger {
  private reservations = new Map<string, CreditReservation>();

  reserve(
    wallet: CreditWalletState,
    organizationId: string,
    idempotencyKey: string,
    modelId: string,
    estimatedCredits: number,
  ): { ok: boolean; reservation?: CreditReservation; error?: string } {
    const existing = this.reservations.get(idempotencyKey);
    if (existing) {
      return { ok: true, reservation: existing };
    }

    const totalAvailable =
      wallet.includedRemaining +
      wallet.purchasedPacks.reduce((sum, p) => sum + Math.max(0, p.remaining), 0);

    const needed = Math.max(1, Math.ceil(estimatedCredits));
    if (totalAvailable < needed) {
      return { ok: false, error: 'AI credit allowance exhausted' };
    }

    const reservation: CreditReservation = {
      idempotencyKey,
      organizationId,
      modelId,
      reservedCredits: needed,
      status: 'reserved',
    };
    this.reservations.set(idempotencyKey, reservation);
    return { ok: true, reservation };
  }

  settle(
    wallet: CreditWalletState,
    idempotencyKey: string,
    inputTokens: number,
    outputTokens: number,
    audioMinutes = 0,
  ): { ok: boolean; creditsDeducted: number; referenceCostUsd: number } {
    const res = this.reservations.get(idempotencyKey);
    if (!res) {
      return { ok: false, creditsDeducted: 0, referenceCostUsd: 0 };
    }
    if (res.status === 'settled') {
      return {
        ok: true,
        creditsDeducted: res.settledCredits ?? 0,
        referenceCostUsd: res.referenceCostUsd ?? 0,
      };
    }
    if (res.status === 'released') {
      return { ok: false, creditsDeducted: 0, referenceCostUsd: 0 };
    }

    const { credits, referenceCostUsd } = calculateModelCredits(
      res.modelId,
      inputTokens,
      outputTokens,
      audioMinutes,
    );

    let remainingToDeduct = credits;

    // 1. Consume included monthly credits first
    if (wallet.includedRemaining > 0) {
      const take = Math.min(wallet.includedRemaining, remainingToDeduct);
      wallet.includedRemaining -= take;
      remainingToDeduct -= take;
    }

    // 2. Consume purchased packs in earliest-expiry order
    if (remainingToDeduct > 0) {
      const sorted = [...wallet.purchasedPacks].sort(
        (a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
      );
      for (const pack of sorted) {
        if (remainingToDeduct <= 0) break;
        if (pack.remaining <= 0) continue;
        const take = Math.min(pack.remaining, remainingToDeduct);
        pack.remaining -= take;
        remainingToDeduct -= take;
      }
    }

    res.status = 'settled';
    res.settledCredits = credits;
    res.referenceCostUsd = referenceCostUsd;

    return { ok: true, creditsDeducted: credits, referenceCostUsd };
  }

  release(idempotencyKey: string): boolean {
    const res = this.reservations.get(idempotencyKey);
    if (!res || res.status !== 'reserved') return false;
    res.status = 'released';
    res.settledCredits = 0;
    return true;
  }
}
