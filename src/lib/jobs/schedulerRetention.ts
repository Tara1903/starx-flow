import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const batchResult = z.object({
  busy: z.boolean(),
  cronDeleted: z.number().int().min(0).max(1000),
  receiptsDeleted: z.number().int().min(0).max(1000),
});

/** At most three independent transactions. A partial batch for each table means that backlog is clear. */
export async function runSchedulerRetention(deadlineMs: number) {
  const result = { pruned: false, cronDeleted: 0, receiptsDeleted: 0 };
  let cronDone = false;
  let receiptsDone = false;
  for (let batch = 0; batch < 3; batch++) {
    const remainingMs = deadlineMs - Date.now() - 1000;
    if (remainingMs <= 0) return result;
    const includeReceipts = !receiptsDone;
    const { data, error } = await supabaseAdmin
      .rpc('phase522_prune_scheduler_batch', { p_include_receipts: includeReceipts })
      .abortSignal(AbortSignal.timeout(Math.min(remainingMs, 2500)));
    if (error) throw error;
    const receipt = batchResult.parse(data);
    if (receipt.busy) return result;
    result.cronDeleted += receipt.cronDeleted;
    result.receiptsDeleted += receipt.receiptsDeleted;
    if (receipt.cronDeleted < 1000) cronDone = true;
    if (includeReceipts && receipt.receiptsDeleted < 1000) receiptsDone = true;
    if (cronDone && receiptsDone) break;
  }
  return { ...result, pruned: cronDone && receiptsDone };
}
