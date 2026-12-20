import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';
import { executeDueWebsitePublications, isCmsPayloadSafe } from '@/lib/command/cmsResolver';
import { enforceActionContract } from '@/lib/command/enforceActionContract';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_SLOT_TYPES = new Set(['text', 'cta', 'seo_meta', 'faq_item', 'announcement', 'legal_notice']);

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'website.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [entriesRes, versionsRes, schedulesRes, mediaRes] = await Promise.all([
    supabaseAdmin
      .from('website_content_entries')
      .select('id, route_path, slot_key, slot_type, draft_payload, published_payload, status, current_version, published_version, published_at, updated_at')
      .order('route_path', { ascending: true })
      .limit(100),
    supabaseAdmin
      .from('website_content_versions')
      .select('id, entry_id, version_number, payload, change_note, action, created_at')
      .order('version_number', { ascending: false })
      .limit(100),
    supabaseAdmin
      .from('cms_publication_schedules')
      .select('id, entry_id, version_number, publish_at, expires_at, timezone, target_audience, status, executed_at, expired_at, last_error, created_at')
      .order('publish_at', { ascending: false })
      .limit(50),
    supabaseAdmin
      .from('website_media_assets')
      .select('id, asset_key, public_url, mime_type, alt_text, bytes, reference_count, created_at')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  return commandOk(
    {
      entries: entriesRes.error ? [] : entriesRes.data || [],
      entriesUnavailable: Boolean(entriesRes.error),
      versions: versionsRes.error ? [] : versionsRes.data || [],
      schedules: schedulesRes.error ? [] : schedulesRes.data || [],
      schedulesUnavailable: Boolean(schedulesRes.error),
      media: mediaRes.error ? [] : mediaRes.data || [],
      mediaUnavailable: Boolean(mediaRes.error),
      architecture: 'typed_slot_overlay_cms_adr012',
      protectedRoutes: ['/ (3D WebGL)', '/motion-prototype'],
      llmsTxtAvailable: true,
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === 'string' ? body.action.trim() : 'save_draft';

  if (action === 'save_draft') {
    const auth = await verifyCommandPermission(req, 'website.update');
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const routePath = typeof body?.routePath === 'string' ? body.routePath.trim() : '';
    const slotKey = typeof body?.slotKey === 'string' ? body.slotKey.trim() : '';
    const slotType = typeof body?.slotType === 'string' ? body.slotType.trim() : '';
    const payload = body?.payload && typeof body.payload === 'object' ? (body.payload as Record<string, unknown>) : null;

    if (!routePath.startsWith('/') || !slotKey || !VALID_SLOT_TYPES.has(slotType) || !payload) {
      return commandError(400, 'INVALID_SLOT', 'Provide routePath starting with /, slotKey, valid slotType, and JSON payload.', actor.correlationId);
    }

    if (!isCmsPayloadSafe(payload)) {
      return commandError(400, 'UNSAFE_CONTENT_REJECTED', 'Raw scripts, iframes, and inline event handlers are forbidden in typed-slot CMS.', actor.correlationId);
    }

    const existing = await supabaseAdmin
      .from('website_content_entries')
      .select('id, current_version')
      .eq('route_path', routePath)
      .eq('slot_key', slotKey)
      .maybeSingle();

    const nextVersion = (existing.data?.current_version ?? 0) + 1;

    const upsertRes = await supabaseAdmin
      .from('website_content_entries')
      .upsert(
        {
          route_path: routePath,
          slot_key: slotKey,
          slot_type: slotType,
          draft_payload: payload,
          current_version: nextVersion,
          status: existing.data ? undefined : 'draft',
          updated_by: actor.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'route_path,slot_key' }
      )
      .select('id, route_path, slot_key, slot_type, current_version, status')
      .single();

    if (upsertRes.error || !upsertRes.data) {
      return commandError(500, 'CMS_SAVE_FAILED', 'Could not save draft slot.', actor.correlationId);
    }

    await supabaseAdmin.from('website_content_versions').insert({
      entry_id: upsertRes.data.id,
      version_number: nextVersion,
      payload,
      action: 'draft_saved',
      change_note: typeof body?.changeNote === 'string' ? body.changeNote.slice(0, 200) : null,
      actor_user_id: actor.userId,
    });

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'website.slot.draft_saved',
      targetType: 'website_content_entry',
      targetId: upsertRes.data.id,
      outcome: 'succeeded',
      after: upsertRes.data,
      correlationId: actor.correlationId,
    });

    return commandOk({ entry: upsertRes.data }, { correlationId: actor.correlationId });
  }

  if (action === 'publish' || action === 'restore_version') {
    const auth = await enforceActionContract(req, 'website.slot.publish', { stepUpScopeOverride: 'website.publish' });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const entryId = typeof body?.entryId === 'string' ? body.entryId.trim() : '';
    if (!UUID_RE.test(entryId)) {
      return commandError(400, 'INVALID_ID', 'Valid entryId UUID required.', actor.correlationId);
    }

    const { data: entry } = await supabaseAdmin
      .from('website_content_entries')
      .select('id, route_path, draft_payload, current_version')
      .eq('id', entryId)
      .maybeSingle();

    if (!entry) return commandError(404, 'NOT_FOUND', 'Content slot not found.', actor.correlationId);

    let payloadToPublish = entry.draft_payload;
    let versionToPublish = entry.current_version;

    if (action === 'restore_version') {
      const targetVersion = Number(body?.versionNumber);
      if (!Number.isInteger(targetVersion)) {
        return commandError(400, 'INVALID_VERSION', 'Provide numeric versionNumber to restore.', actor.correlationId);
      }
      const { data: ver } = await supabaseAdmin
        .from('website_content_versions')
        .select('payload')
        .eq('entry_id', entryId)
        .eq('version_number', targetVersion)
        .maybeSingle();
      if (!ver || !isCmsPayloadSafe(ver.payload)) {
        return commandError(404, 'VERSION_NOT_FOUND', 'Target version not found or failed safety validation.', actor.correlationId);
      }
      payloadToPublish = ver.payload;
      versionToPublish = targetVersion;
    }

    const { data: updated, error } = await supabaseAdmin
      .from('website_content_entries')
      .update({
        published_payload: payloadToPublish,
        published_version: versionToPublish,
        status: 'published',
        published_by: actor.userId,
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', entryId)
      .select('id, route_path, slot_key, status, published_version, published_at')
      .single();

    if (error || !updated) {
      return commandError(500, 'PUBLISH_FAILED', 'Failed to publish content slot.', actor.correlationId);
    }

    try {
      revalidatePath(entry.route_path);
    } catch {
      // Safe outside active Next.js cache scope
    }

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: action === 'restore_version' ? 'website.slot.restored' : 'website.slot.published',
      targetType: 'website_content_entry',
      targetId: entryId,
      outcome: action === 'restore_version' ? 'rolled_back' : 'succeeded',
      after: updated,
      correlationId: actor.correlationId,
    });

    return commandOk({ entry: updated }, { correlationId: actor.correlationId });
  }

  if (action === 'schedule_publish') {
    const auth = await enforceActionContract(req, 'website.slot.publish', { stepUpScopeOverride: 'website.publish' });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const entryId = typeof body?.entryId === 'string' ? body.entryId.trim() : '';
    const publishAtRaw = typeof body?.publishAt === 'string' ? body.publishAt.trim() : '';
    const expiresAtRaw = typeof body?.expiresAt === 'string' && body.expiresAt.trim() ? body.expiresAt.trim() : null;
    const timezone = typeof body?.timezone === 'string' ? body.timezone.trim().slice(0, 60) || 'UTC' : 'UTC';
    const targetAudience =
      body?.targetAudience && typeof body.targetAudience === 'object'
        ? (body.targetAudience as Record<string, unknown>)
        : { scope: 'all' };

    if (!UUID_RE.test(entryId) || !Number.isFinite(Date.parse(publishAtRaw))) {
      return commandError(400, 'INVALID_SCHEDULE', 'Valid entryId and ISO publishAt timestamp required.', actor.correlationId);
    }
    if (expiresAtRaw && (!Number.isFinite(Date.parse(expiresAtRaw)) || Date.parse(expiresAtRaw) <= Date.parse(publishAtRaw))) {
      return commandError(400, 'INVALID_EXPIRY', 'expiresAt must be later than publishAt.', actor.correlationId);
    }

    const { data: entry } = await supabaseAdmin
      .from('website_content_entries')
      .select('id, current_version')
      .eq('id', entryId)
      .maybeSingle();

    if (!entry) return commandError(404, 'NOT_FOUND', 'Content slot not found.', actor.correlationId);

    const idempotencyKey = `cms-sched:${entry.id}:v${entry.current_version}:${crypto.createHash('sha256').update(publishAtRaw).digest('hex').slice(0, 12)}`;
    const { data: sched, error } = await supabaseAdmin
      .from('cms_publication_schedules')
      .insert({
        entry_id: entry.id,
        version_number: entry.current_version,
        publish_at: new Date(publishAtRaw).toISOString(),
        expires_at: expiresAtRaw ? new Date(expiresAtRaw).toISOString() : null,
        timezone,
        target_audience: targetAudience,
        status: 'scheduled',
        idempotency_key: idempotencyKey,
        created_by: actor.userId,
      })
      .select('id, entry_id, version_number, publish_at, expires_at, timezone, status')
      .single();

    if (error || !sched) {
      return commandError(error?.code === '23505' ? 409 : 500, 'SCHEDULE_FAILED', 'Could not persist publication schedule.', actor.correlationId);
    }

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'website.slot.scheduled',
      targetType: 'cms_publication_schedule',
      targetId: sched.id,
      outcome: 'succeeded',
      after: sched,
      correlationId: actor.correlationId,
    });
    return commandOk({ schedule: sched }, { correlationId: actor.correlationId, status: 201 });
  }

  if (action === 'run_due_schedules') {
    const auth = await verifyCommandPermission(req, 'website.publish');
    if (!auth.ok) return auth.res;
    const summary = await executeDueWebsitePublications();
    await recordCommandAudit({
      actorUserId: auth.actor.userId,
      actorType: 'human',
      actorRoles: auth.actor.roles,
      action: 'website.schedules.executed',
      targetType: 'cms_publication_schedule',
      outcome: 'succeeded',
      after: summary,
      correlationId: auth.actor.correlationId,
    });
    return commandOk({ summary }, { correlationId: auth.actor.correlationId });
  }

  if (action === 'delete_media') {
    const auth = await verifyCommandPermission(req, 'website.media');
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const mediaId = typeof body?.mediaId === 'string' ? body.mediaId.trim() : '';
    if (!UUID_RE.test(mediaId)) {
      return commandError(400, 'INVALID_ID', 'Valid mediaId UUID required.', actor.correlationId);
    }
    const { data: asset } = await supabaseAdmin
      .from('website_media_assets')
      .select('id, reference_count, asset_key')
      .eq('id', mediaId)
      .maybeSingle();

    if (!asset) return commandError(404, 'NOT_FOUND', 'Media asset not found.', actor.correlationId);
    if (asset.reference_count > 0) {
      return commandError(409, 'MEDIA_IN_USE', `Cannot delete ${asset.asset_key}: still referenced by ${asset.reference_count} slot(s).`, actor.correlationId);
    }

    await supabaseAdmin.from('website_media_assets').delete().eq('id', mediaId);
    return commandOk({ deleted: true, id: mediaId }, { correlationId: actor.correlationId });
  }

  return commandError(400, 'INVALID_ACTION', 'Unsupported website CMS action.', req.headers.get('x-correlation-id') || 'unknown');
}
