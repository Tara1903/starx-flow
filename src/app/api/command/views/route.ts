import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';

const SaveViewSchema = z.strictObject({
  surface: z.string().trim().min(2).max(60).default('overview_widgets'),
  name: z.string().trim().min(1).max(80),
  filterState: z.record(z.string(), z.unknown()),
  isShared: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const surface = (req.nextUrl.searchParams.get('surface') || 'overview_widgets').trim().slice(0, 60);

  const { data, error } = await supabaseAdmin
    .from('command_saved_views')
    .select('id, surface, name, filter_state, is_shared, created_at')
    .eq('surface', surface)
    .or(`owner_user_id.eq.${auth.actor.userId},is_shared.eq.true`)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    return commandOk({ views: [], unavailable: true }, { correlationId: auth.actor.correlationId, freshness: 'unavailable' });
  }
  return commandOk({ views: data || [], unavailable: false }, { correlationId: auth.actor.correlationId, freshness: 'realtime' });
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read');
  if (!auth.ok) return auth.res;
  const parsed = SaveViewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_SAVED_VIEW', 'Provide a valid view name and layout state.', auth.actor.correlationId);
  }

  const { data, error } = await supabaseAdmin
    .from('command_saved_views')
    .insert({
      owner_user_id: auth.actor.userId,
      surface: parsed.data.surface,
      name: parsed.data.name,
      filter_state: parsed.data.filterState,
      is_shared: Boolean(parsed.data.isShared && auth.actor.roles.includes('founder_owner')),
    })
    .select('id, surface, name, filter_state, is_shared, created_at')
    .single();

  if (error || !data) {
    return commandError(500, 'SAVE_VIEW_FAILED', 'Could not persist saved view.', auth.actor.correlationId);
  }
  return commandOk({ view: data }, { correlationId: auth.actor.correlationId, status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read');
  if (!auth.ok) return auth.res;
  const id = req.nextUrl.searchParams.get('id') || '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return commandError(400, 'INVALID_ID', 'Valid view id UUID required.', auth.actor.correlationId);
  }

  const { error } = await supabaseAdmin
    .from('command_saved_views')
    .delete()
    .eq('id', id)
    .eq('owner_user_id', auth.actor.userId);

  if (error) return commandError(500, 'DELETE_VIEW_FAILED', 'Could not delete saved view.', auth.actor.correlationId);
  return commandOk({ deleted: true, id }, { correlationId: auth.actor.correlationId });
}
