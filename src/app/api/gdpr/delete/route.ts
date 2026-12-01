import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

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

      const { data: leadRow } = await supabaseAdmin
        .from('leads')
        .select('id, organization_id')
        .eq('id', leadId)
        .eq('organization_id', orgId)
        .maybeSingle();

      if (!leadRow) {
        return NextResponse.json(
          { error: 'Customer record not found in your selected workspace' },
          { status: 404 }
        );
      }

      // Erase special-category intake submissions & requests, memories, consents, conversations & lead
      await supabaseAdmin
        .from('intake_submissions')
        .update({ encrypted_responses: '[ERASED]', signature_value: '[ERASED]', erased_at: new Date().toISOString() })
        .eq('organization_id', orgId)
        .eq('lead_id', leadId);
      await supabaseAdmin.from('intake_requests').delete().eq('organization_id', orgId).eq('lead_id', leadId);
      await supabaseAdmin.from('agent_memories').delete().eq('organization_id', orgId).eq('lead_id', leadId);
      await supabaseAdmin.from('consent_logs').delete().eq('lead_id', leadId);
      await supabaseAdmin.from('crm_sequence_enrollments').delete().eq('organization_id', orgId).eq('lead_id', leadId);
      await supabaseAdmin.from('crm_activities').delete().eq('organization_id', orgId).eq('lead_id', leadId);
      await supabaseAdmin.from('conversations').delete().eq('organization_id', orgId).eq('lead_id', leadId);

      // Retain statutory financial order/invoice rows while unlinking customer PII reference
      await supabaseAdmin.from('orders').update({ lead_id: null, customer_name: 'Erased Customer', customer_phone: null, customer_email: null }).eq('organization_id', orgId).eq('lead_id', leadId);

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
        retentionException: 'Statutory order/invoice totals preserved without customer PII.',
        message: 'Customer personal records and encrypted intake submissions permanently erased.',
      });
    }

    // Scope 2: Full authenticated account erasure
    // Clean up knowledge storage objects owned by user if present
    try {
      const { data: docs } = await supabaseAdmin
        .from('knowledge_documents')
        .select('storage_path')
        .eq('user_id', userId);
      const paths = (docs || [])
        .map((d: any) => d.storage_path)
        .filter((p: any): p is string => typeof p === 'string' && p.length > 0);
      if (paths.length > 0) {
        await supabaseAdmin.storage.from('knowledge').remove(paths);
      }
    } catch {
      // Non-blocking storage bucket cleanup when bucket is unconfigured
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

    // Preserve statutory invoice ledger while unlinking user_id if invoices exist
    await supabaseAdmin.from('invoices').update({ user_id: null }).eq('user_id', userId).then(() => {});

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
