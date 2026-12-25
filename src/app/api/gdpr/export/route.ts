import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

/**
 * GDPR Article 20: Right to Data Portability (Export)
 * Supports Bearer token or cookie session via authenticateStaffRequest,
 * isolates internal staff commentary, and excludes special-category health payloads from
 * unverified exports while surfacing intake metadata for the verified user/workspace.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(request);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId;
    const scopeOrg = isValidUuid(orgId) && orgId !== userId ? orgId : null;
    if (scopeOrg && auth.session.role === 'agent') {
      return NextResponse.json({ error: 'A workspace administrator is required for this export.' }, { status: 403 });
    }

    if (!isSupabaseAdminConfigured || !isValidUuid(userId)) {
      return NextResponse.json({
        gdpr_compliance: 'EU General Data Protection Regulation (GDPR) Art. 20',
        legal_notice: 'Technical data export mechanism only; does not independently establish legal compliance.',
        exported_at: new Date().toISOString(),
        user_id: userId,
        organization_id: orgId,
        email: auth.session.user.email || null,
        profile: null,
        leads: [],
        conversations: [],
        appointments: [],
        tasks: [],
        workflows: [],
        orders: [],
        consent_logs: [],
        intake_requests: [],
        execution_logs: [],
      });
    }

    const [profile, leads, convos, appointments, tasks, workflows, orders, consentLogs, intakeRequests, logs, scopedLogs, sxieMemories] =
      await Promise.all([
        supabaseAdmin.from('profiles').select('*').eq('id', userId).maybeSingle(),
        scopeOrg
          ? supabaseAdmin.from('leads').select('*').eq('organization_id', scopeOrg).limit(1000)
          : supabaseAdmin.from('leads').select('*').eq('user_id', userId).is('organization_id', null).limit(1000),
        scopeOrg
          ? supabaseAdmin.from('conversations').select('*, messages(*)').eq('organization_id', scopeOrg).limit(500)
          : supabaseAdmin.from('conversations').select('*, messages(*)').eq('user_id', userId).is('organization_id', null).limit(500),
        scopeOrg
          ? supabaseAdmin.from('appointments').select('*').eq('organization_id', scopeOrg).limit(1000)
          : supabaseAdmin.from('appointments').select('*').eq('user_id', userId).is('organization_id', null).limit(1000),
        scopeOrg
          ? supabaseAdmin.from('tasks').select('*').eq('organization_id', scopeOrg).limit(1000)
          : supabaseAdmin.from('tasks').select('*').eq('user_id', userId).is('organization_id', null).limit(1000),
        scopeOrg
          ? supabaseAdmin.from('workflows').select('*').eq('organization_id', scopeOrg).limit(200)
          : supabaseAdmin.from('workflows').select('*').eq('user_id', userId).is('organization_id', null).limit(200),
        scopeOrg
          ? supabaseAdmin.from('orders').select('*').eq('organization_id', scopeOrg).limit(1000)
          : supabaseAdmin.from('orders').select('*').eq('user_id', userId).is('organization_id', null).limit(1000),
        scopeOrg
          ? supabaseAdmin.from('consent_logs').select('*, leads!inner(organization_id)').eq('leads.organization_id', scopeOrg).limit(1000)
          : supabaseAdmin.from('consent_logs').select('*, leads!inner(organization_id)').eq('user_id', userId)
              .is('leads.organization_id', null).limit(1000),
        scopeOrg
          ? supabaseAdmin
              .from('intake_requests')
              .select('id, template_id, template_version, appointment_id, lead_id, customer_name, status, expires_at, submitted_at, created_at')
              .eq('organization_id', scopeOrg)
              .limit(1000)
          : Promise.resolve({ data: [] as any[], error: null }),
        // Legacy records require a verified workflow link. New records carry scope directly.
        scopeOrg
          ? supabaseAdmin.from('execution_logs').select('*, workflows!inner(organization_id)').eq('workflows.organization_id', scopeOrg).is('organization_id', null).limit(500)
          : supabaseAdmin.from('execution_logs').select('*, workflows!inner(organization_id)').eq('user_id', userId).eq('workflows.user_id', userId).is('workflows.organization_id', null).is('organization_id', null).limit(500),
        scopeOrg
          ? supabaseAdmin.from('execution_logs').select('id, type, channel, message, timestamp, workflow_id')
              .eq('organization_id', scopeOrg).order('timestamp', { ascending: false }).limit(500)
          : Promise.resolve({ data: [], error: null }),
        scopeOrg
          ? supabaseAdmin.from('sxie_memories').select('id, tier, lead_id, memory_key, content, confidence, source_ref, expires_at, created_at').eq('organization_id', scopeOrg).is('invalidated_at', null).limit(500)
          : Promise.resolve({ data: [] as any[], error: null }),
      ]);

    if ([profile, leads, convos, appointments, tasks, workflows, orders, consentLogs, intakeRequests, logs, scopedLogs, sxieMemories].some(result => result.error)) {
      return NextResponse.json({ error: 'The export could not read all required records. Try again.' }, { status: 503 });
    }

    // Sanitize conversations to strictly exclude staff-only internal commentary (GDPR privacy isolation)
    const sanitizedConvos = (convos.data || []).map((c: any) => ({
      ...c,
      messages: Array.isArray(c.messages) ? c.messages.filter((m: any) => !m.is_internal) : [],
    }));

    const exportData = {
      gdpr_compliance: 'EU General Data Protection Regulation (GDPR) Art. 20',
      legal_notice: 'Technical data export mechanism only; does not independently establish legal compliance.',
      exported_at: new Date().toISOString(),
      user_id: userId,
      organization_id: orgId,
      email: auth.session.user.email || null,
      profile: profile.data,
      leads: leads.data || [],
      conversations: sanitizedConvos,
      appointments: appointments.data || [],
      tasks: tasks.data || [],
      workflows: workflows.data || [],
      orders: orders.data || [],
      consent_logs: (consentLogs.data || []).map(({ leads: _scope, ...consent }) => consent),
      intake_requests: intakeRequests.data || [],
      execution_logs: [
        ...(scopedLogs.data || []),
        ...(logs.data || []).map(({ workflows: _scope, ...log }) => log),
      ].slice(0, 500),
      sxie_memories: sxieMemories.data || [],
    };

    return new NextResponse(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
        'Content-Disposition': `attachment; filename="starx_gdpr_export_${userId}.json"`,
      },
    });
  } catch (err: unknown) {
    console.error('[GDPR Export error]:', err);
    return NextResponse.json({ error: sanitizeClientError(err, 'GDPR export failed') }, { status: 500 });
  }
}
