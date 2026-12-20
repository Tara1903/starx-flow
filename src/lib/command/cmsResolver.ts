/**
 * StarX Command 2.0 — Typed-Slot CMS Resolver & Scheduled Publisher (Division 04)
 * Enforces XSS safety, publish/expire windows, targeting, idempotency, and compile-time fallback.
 */

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export interface CmsTargetContext {
  plan?: string;
  region?: string;
  language?: string;
}

const UNSAFE_HTML_RE = /<script|<iframe|javascript:|onerror=|onload=/i;

export function isCmsPayloadSafe(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  return !UNSAFE_HTML_RE.test(JSON.stringify(payload));
}

export function matchesCmsAudience(
  targetAudience: Record<string, unknown> | null | undefined,
  ctx: CmsTargetContext
): boolean {
  if (!targetAudience || targetAudience.scope === 'all' || !targetAudience.scope) return true;
  if (typeof targetAudience.plan === 'string' && ctx.plan && targetAudience.plan !== ctx.plan) return false;
  if (typeof targetAudience.region === 'string' && ctx.region && targetAudience.region !== ctx.region) return false;
  if (typeof targetAudience.language === 'string' && ctx.language && targetAudience.language !== ctx.language) return false;
  return true;
}

export async function resolvePublishedSlot<T extends Record<string, unknown>>(
  routePath: string,
  slotKey: string,
  fallback: T,
  ctx: CmsTargetContext = {}
): Promise<{ payload: T; source: 'cms_published' | 'compile_time_fallback'; version: number | null }> {
  try {
    const { data: entry } = await supabaseAdmin
      .from('website_content_entries')
      .select('id, published_payload, published_version, status')
      .eq('route_path', routePath)
      .eq('slot_key', slotKey)
      .eq('status', 'published')
      .maybeSingle();

    if (!entry?.published_payload || !isCmsPayloadSafe(entry.published_payload)) {
      return { payload: fallback, source: 'compile_time_fallback', version: null };
    }

    const { data: activeSchedule } = await supabaseAdmin
      .from('cms_publication_schedules')
      .select('target_audience, expires_at, status')
      .eq('entry_id', entry.id)
      .eq('version_number', entry.published_version)
      .eq('status', 'published')
      .maybeSingle();

    if (activeSchedule) {
      if (activeSchedule.expires_at && Date.parse(activeSchedule.expires_at) <= Date.now()) {
        return { payload: fallback, source: 'compile_time_fallback', version: null };
      }
      if (!matchesCmsAudience(activeSchedule.target_audience as Record<string, unknown>, ctx)) {
        return { payload: fallback, source: 'compile_time_fallback', version: null };
      }
    }

    return {
      payload: entry.published_payload as T,
      source: 'cms_published',
      version: entry.published_version,
    };
  } catch {
    return { payload: fallback, source: 'compile_time_fallback', version: null };
  }
}

/**
 * Idempotently publishes due scheduled CMS slots and automatically expires elapsed ones.
 * Safe for repeated invocation by scheduled cron workers or authorized manual runs.
 */
export async function executeDueWebsitePublications(nowIso = new Date().toISOString()): Promise<{
  publishedCount: number;
  expiredCount: number;
  failedCount: number;
}> {
  let publishedCount = 0;
  let expiredCount = 0;
  let failedCount = 0;

  // 1. Publish due 'scheduled' items
  const dueRes = await supabaseAdmin
    .from('cms_publication_schedules')
    .select('id, entry_id, version_number, expires_at, attempts')
    .eq('status', 'scheduled')
    .lte('publish_at', nowIso)
    .limit(25);

  for (const sched of dueRes.data || []) {
    try {
      const { data: ver } = await supabaseAdmin
        .from('website_content_versions')
        .select('payload')
        .eq('entry_id', sched.entry_id)
        .eq('version_number', sched.version_number)
        .maybeSingle();

      const { data: entry } = await supabaseAdmin
        .from('website_content_entries')
        .select('id, route_path')
        .eq('id', sched.entry_id)
        .maybeSingle();

      if (!ver || !entry || !isCmsPayloadSafe(ver.payload)) {
        await supabaseAdmin
          .from('cms_publication_schedules')
          .update({ status: 'failed', last_error: 'Missing or unsafe payload', attempts: (sched.attempts || 0) + 1, updated_at: nowIso })
          .eq('id', sched.id);
        failedCount += 1;
        continue;
      }

      await supabaseAdmin
        .from('website_content_entries')
        .update({
          published_payload: ver.payload,
          published_version: sched.version_number,
          status: 'published',
          published_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', entry.id);

      await supabaseAdmin
        .from('cms_publication_schedules')
        .update({ status: 'published', executed_at: nowIso, attempts: (sched.attempts || 0) + 1, updated_at: nowIso })
        .eq('id', sched.id)
        .eq('status', 'scheduled');

      try {
        revalidatePath(entry.route_path);
      } catch {
        // Safe outside active Next.js cache scope
      }
      publishedCount += 1;
    } catch (err) {
      await supabaseAdmin
        .from('cms_publication_schedules')
        .update({
          status: 'failed',
          last_error: err instanceof Error ? err.message.slice(0, 300) : 'execution_error',
          attempts: (sched.attempts || 0) + 1,
          updated_at: nowIso,
        })
        .eq('id', sched.id);
      failedCount += 1;
    }
  }

  // 2. Expire elapsed 'published' schedules cleanly
  const expRes = await supabaseAdmin
    .from('cms_publication_schedules')
    .select('id, entry_id, version_number')
    .eq('status', 'published')
    .not('expires_at', 'is', null)
    .lte('expires_at', nowIso)
    .limit(25);

  for (const sched of expRes.data || []) {
    const { data: entry } = await supabaseAdmin
      .from('website_content_entries')
      .select('id, route_path, published_version')
      .eq('id', sched.entry_id)
      .maybeSingle();

    if (entry && entry.published_version === sched.version_number) {
      await supabaseAdmin
        .from('website_content_entries')
        .update({ status: 'archived', updated_at: nowIso })
        .eq('id', entry.id);
      try {
        revalidatePath(entry.route_path);
      } catch {
        // Safe outside Next.js cache scope
      }
    }

    await supabaseAdmin
      .from('cms_publication_schedules')
      .update({ status: 'expired', expired_at: nowIso, updated_at: nowIso })
      .eq('id', sched.id)
      .eq('status', 'published');
    expiredCount += 1;
  }

  return { publishedCount, expiredCount, failedCount };
}
