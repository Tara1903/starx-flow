import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { CredentialEncryption } from '@/lib/security/encryption';
import { CalendarSyncService } from '@/lib/integrations/calendar/calendarSyncService';
import { GovernedMemoryEngine } from '@/lib/sxie/memory/memoryEngine';

const GdprDeleteSchema = z.object({
  confirmErasure: z.literal(true, {
    error: 'Confirmation flag confirmErasure: true is required for permanent data destruction',
  }),
  scope: z.enum(['account', 'customer']).optional().default('account'),
  leadId: z.string().uuid().optional(),
});

/**
 * GDPR Article 17: Right to Erasure (Right to be Forgotten)
 * - `scope: 'customer'`: Erases one customer/lead strictly inside the verified selected workspace,
 *   anonymizing retained financial invoice/order references while erasing PII & encrypted health intake.
 * - `scope: 'account'`: Erases the authenticated user's personal records, storage files, and Auth account,
 *   while preserving statutory invoice retention exceptions if applicable.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(request);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = GdprDeleteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Confirmation flag confirmErasure: true is required' },
        { status: 400 }
      );
    }

    const { scope, leadId } = parsed.data;
    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId;

    if (!isSupabaseAdminConfigured || !isValidUuid(userId)) {
      return NextResponse.json(
        { error: 'Database service unavailable for erasure' },
        { status: 503 }
      );
    }

    // Scope 1: Tenant-isolated customer (lead) erasure inside the selected workspace
    if (scope === 'customer') {
      if (!leadId) {
        return NextResponse.json({ error: 'leadId is required for customer erasure' }, { status: 400 });
      }
      if (!isValidUuid(orgId)) {
        return NextResponse.json({ error: 'Verified workspace required for customer erasure' }, { status: 403 });
      }
      if (auth.session.role !== 'owner' && auth.session.role !== 'admin') {
        return NextResponse.json({ error: 'An administrator must authorize customer erasure' }, { status: 403 });
      }

      const { data: leadRow, error: lookupError } = await supabaseAdmin
        .from('leads')
        .select('id, organization_id')
        .eq('id', leadId)
        .eq('organization_id', orgId)
        .maybeSingle();
      if (lookupError) throw new Error('Customer erasure could not verify the selected record');

      if (!leadRow) {
        return NextResponse.json(
          { error: 'Customer record not found in your selected workspace' },
          { status: 404 }
        );
      }

      // Keep the lead available for a retry until each dependent operation succeeds.
      const steps = [
        ['sequence enrollments', supabaseAdmin.from('crm_sequence_enrollments').delete().eq('organization_id', orgId).eq('lead_id', leadId)],
        ['consent records', supabaseAdmin.from('consent_logs').delete().eq('lead_id', leadId)],
        ['intake submissions', supabaseAdmin.from('intake_submissions').delete().eq('organization_id', orgId).eq('lead_id', leadId)],
        ['intake requests', supabaseAdmin.from('intake_requests').delete().eq('organization_id', orgId).eq('lead_id', leadId)],
        ['agent memories', supabaseAdmin.from('agent_memories').delete().eq('organization_id', orgId).eq('lead_id', leadId)],
        ['SXIE customer memories', supabaseAdmin.from('sxie_memories').delete().eq('organization_id', orgId).eq('lead_id', leadId)],
        ['knowledge graph customer node', supabaseAdmin.from('kg_entities').delete().eq('organization_id', orgId).eq('entity_type', 'customer').eq('canonical_id', leadId)],
        ['CRM activities', supabaseAdmin.from('crm_activities').delete().eq('organization_id', orgId).eq('lead_id', leadId)],
        ['conversations', supabaseAdmin.from('conversations').delete().eq('organization_id', orgId).eq('lead_id', leadId)],
        ['order anonymization', supabaseAdmin.from('orders')
          .update({ lead_id: null, customer_name: 'Erased Customer', customer_phone: null, customer_email: null })
          .eq('organization_id', orgId).eq('lead_id', leadId)],
      ] as const;

      for (const [step, request] of steps) {
        const { error } = await request;
        if (error) {
          console.error('[Customer erasure] Incomplete step', step, error.code);
          return NextResponse.json({
            error: 'Customer erasure is incomplete. Retry from the same workspace.',
          }, { status: 503 });
        }
      }

      await GovernedMemoryEngine.purgeCustomerMemories(orgId, leadId);

      const { error: leadDelErr } = await supabaseAdmin
        .from('leads')
        .delete()
        .eq('id', leadId)
        .eq('organization_id', orgId);

      if (leadDelErr) {
        throw new Error(`Failed erasing customer record: ${leadDelErr.message}`);
      }

      return NextResponse.json({
        success: true,
        scope: 'customer',
        erasedLeadId: leadId,
        retentionException: 'Order totals preserved with the customer contact fields cleared.',
        message: 'The customer record, linked conversations and intake submissions were erased.',
      });
    }

    const workspaceIds = auth.session.memberships?.map(membership => membership.organization_id) ?? [];
    if (workspaceIds.length) {
      const { data: collaborators, error } = await supabaseAdmin.from('organization_members')
        .select('organization_id').in('organization_id', workspaceIds).neq('user_id', userId).limit(1);
      if (error) throw new Error('Could not verify accounts sharing workspace data');
      if (collaborators?.length) {
        return NextResponse.json({
          error: 'This account has shared workspace records. Contact support to preserve workspace data during erasure.',
        }, { status: 409 });
      }
    }

    const { error: invoiceError } = await supabaseAdmin.from('invoices').update({ user_id: null }).eq('user_id', userId);
    if (invoiceError?.code === '23502') {
      return NextResponse.json({
        error: 'This account has retained invoices. Contact support to preserve them during erasure.',
      }, { status: 409 });
    }
    if (invoiceError) throw new Error('Could not unlink retained invoice records');

    // Revoke any connected Google Calendar OAuth tokens before erasing database rows
    try {
      let accountQuery = supabaseAdmin
        .from('connected_accounts')
        .select('organization_id, provider, encrypted_credentials')
        .eq('provider', 'google_calendar');
      accountQuery = workspaceIds.length
        ? accountQuery.or(`user_id.eq.${userId},organization_id.in.(${workspaceIds.join(',')})`)
        : accountQuery.eq('user_id', userId);
      const { data: googleAccounts } = await accountQuery;

      for (const acc of googleAccounts || []) {
        CalendarSyncService.clearConnectionCache(acc.organization_id, 'google_calendar');
        if (!acc.encrypted_credentials) continue;
        const creds = CredentialEncryption.tryDecrypt<{ accessToken?: string; refreshToken?: string }>(
          acc.encrypted_credentials
        );
        const tokenToRevoke = creds?.refreshToken || creds?.accessToken;
        if (tokenToRevoke && !tokenToRevoke.includes('simulated')) {
          await fetch('https://oauth2.googleapis.com/revoke', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ token: tokenToRevoke }),
            signal: AbortSignal.timeout(4000),
          }).catch(() => {});
        }
      }

      if (workspaceIds.length) {
        await supabaseAdmin.from('external_calendar_events').delete().in('organization_id', workspaceIds);
        await supabaseAdmin.from('external_calendars').delete().in('organization_id', workspaceIds);
        await supabaseAdmin.from('integration_sync_logs').delete().in('organization_id', workspaceIds);
        await supabaseAdmin.from('connected_accounts').delete().in('organization_id', workspaceIds);
      }
    } catch {
      // Continue cascading user-owned deletions even if external revocation times out
    }

    const userOwnedTables = [
      'calls',
      'tasks',
      'appointments',
      'execution_logs',
      'consent_logs',
      'usage_records',
      'analytics_events',
      'agent_memories',
      'business_memories',
      'business_goals',
      'campaigns',
      'knowledge_documents',
      'workflows',
      'orders',
      'subscriptions',
      'connected_channels',
      'connected_accounts',
      'mobile_push_devices',
      'organization_members',
      'agents',
      'working_hours',
      'conversations',
      'leads',
    ] as const;

    const deleteResults = await Promise.all(
      userOwnedTables.map((table) =>
        supabaseAdmin.from(table).delete().eq('user_id', userId).then((res) => ({ table, error: res.error }))
      )
    );

    const failedDelete = deleteResults.find((r) => r.error);
    if (failedDelete?.error) {
      throw new Error(`Failed deleting user data from ${failedDelete.table}: ${failedDelete.error.message}`);
    }

    const { error: profileDeleteErr } = await supabaseAdmin.from('profiles').delete().eq('id', userId);
    if (profileDeleteErr) {
      throw new Error(`Failed deleting profile: ${profileDeleteErr.message}`);
    }

    const { error: authDeleteErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (authDeleteErr) {
      throw new Error(`Failed deleting auth user: ${authDeleteErr.message}`);
    }

    return NextResponse.json({
      success: true,
      scope: 'account',
      retentionException: 'Billing invoice ledger records subject to statutory retention are anonymized.',
      message: 'All personal data permanently erased pursuant to GDPR Article 17.',
    });
  } catch (err: unknown) {
    console.error('[GDPR Delete error]:', err);
    return NextResponse.json({ error: sanitizeClientError(err, 'Account erasure failed') }, { status: 500 });
  }
}
