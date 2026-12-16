import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const projectionResult = z.object({
  attempted: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
});

export async function drainKnowledgePublications(limit: number) {
  try {
    const { data, error } = await supabaseAdmin
      .rpc('sxie_drain_knowledge_publications', { p_limit: limit })
      .abortSignal(AbortSignal.timeout(5000));
    if (error) throw error;
    const result = projectionResult.parse(data);
    if (result.failed > 0) console.warn('[Cron] Knowledge projections scheduled for retry or dead letter:', result.failed);
    return { ...result, available: true };
  } catch {
    console.warn('[Cron] Knowledge publication worker unavailable.');
    return { attempted: 0, completed: 0, failed: 0, available: false };
  }
}
