import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export type GlobalSearchEntityType =
  | 'lead'
  | 'conversation'
  | 'knowledge'
  | 'agent'
  | 'workflow'
  | 'appointment'
  | 'task'
  | 'order';

export interface GlobalSearchResultItem {
  id: string;
  type: GlobalSearchEntityType;
  title: string;
  subtitle: string;
  badge?: string;
  path: string;
}

function sanitizePostgrestLike(raw: string): string {
  return raw
    .trim()
    .slice(0, 80)
    .replace(/[(),]/g, ' ')
    .replace(/[\\%_]/g, '\\$&');
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(
        auth.status,
        auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED',
        auth.error
      );
    }

    const qRaw = (req.nextUrl.searchParams.get('q') || '').trim();
    const role = auth.session.role;
    const isAdmin = role === 'owner' || role === 'admin';
    const crmDenial = await guardRestrictedSalesAccess(req, auth.session, 'routine_crm');
    const canSearchCrm = !crmDenial;

    if (qRaw.length < 2) {
      return NextResponse.json(
        {
          success: true,
          query: qRaw,
          results: [] as GlobalSearchResultItem[],
          capabilities: { canSearchCrm, isAdmin },
        },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const orgId =
      (await lookupExistingOrganizationId(auth.session.user.id, auth.session.organizationId)) ||
      auth.session.organizationId;

    if (!isSupabaseAdminConfigured || !isValidUuid(orgId)) {
      return NextResponse.json(
        {
          success: true,
          query: qRaw,
          results: [] as GlobalSearchResultItem[],
          capabilities: { canSearchCrm, isAdmin },
        },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const clean = sanitizePostgrestLike(qRaw);
    if (!clean) {
      return NextResponse.json(
        {
          success: true,
          query: qRaw,
          results: [] as GlobalSearchResultItem[],
          capabilities: { canSearchCrm, isAdmin },
        },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const pattern = `%${clean}%`;

    const [
      orgRes,
      leadsRes,
      convRes,
      kbRes,
      agentsRes,
      workflowsRes,
      apptsRes,
      tasksRes,
      ordersRes,
    ] = await Promise.all([
      supabaseAdmin.from('organizations').select('settings').eq('id', orgId).maybeSingle(),
      canSearchCrm
        ? supabaseAdmin
            .from('leads')
            .select('id, name, email, phone, company_name, status')
            .eq('organization_id', orgId)
            .or(
              `name.ilike.${pattern},email.ilike.${pattern},phone.ilike.${pattern},company_name.ilike.${pattern}`
            )
            .limit(5)
        : Promise.resolve({ data: [] }),
      supabaseAdmin
        .from('conversations')
        .select('id, customer_name, channel, status, last_message')
        .eq('organization_id', orgId)
        .or(`customer_name.ilike.${pattern},last_message.ilike.${pattern}`)
        .limit(5),
      supabaseAdmin
        .from('knowledge_documents')
        .select('id, title, document_type, status')
        .eq('organization_id', orgId)
        .eq('status', 'indexed')
        .eq('source_status', 'active')
        .is('superseded_by', null)
        .ilike('title', pattern)
        .limit(5),
      supabaseAdmin
        .from('agents')
        .select('id, name, role, is_active')
        .eq('organization_id', orgId)
        .or(`name.ilike.${pattern},role.ilike.${pattern}`)
        .limit(5),
      supabaseAdmin
        .from('workflows')
        .select('id, name, trigger, is_active')
        .eq('organization_id', orgId)
        .ilike('name', pattern)
        .limit(5),
      supabaseAdmin
        .from('appointments')
        .select('id, customer_name, service_name, start_time, status')
        .eq('organization_id', orgId)
        .or(`customer_name.ilike.${pattern},service_name.ilike.${pattern}`)
        .limit(5),
      canSearchCrm
        ? supabaseAdmin
            .from('tasks')
            .select('id, title, status, priority')
            .eq('organization_id', orgId)
            .ilike('title', pattern)
            .limit(5)
        : Promise.resolve({ data: [] }),
      supabaseAdmin
        .from('orders')
        .select('id, order_number, customer_name, status, total_amount')
        .eq('organization_id', orgId)
        .or(`order_number.ilike.${pattern},customer_name.ilike.${pattern}`)
        .limit(5),
    ]);

    const results: GlobalSearchResultItem[] = [];

    for (const lead of leadsRes.data || []) {
      results.push({
        id: `lead:${lead.id}`,
        type: 'lead',
        title: lead.name || 'Unnamed contact',
        subtitle:
          [lead.company_name, lead.email || lead.phone].filter(Boolean).join(' · ') ||
          'CRM Contact',
        badge: lead.status || 'new',
        path: `/dashboard?section=crm&leadId=${encodeURIComponent(lead.id)}`,
      });
    }

    for (const conv of convRes.data || []) {
      results.push({
        id: `conv:${conv.id}`,
        type: 'conversation',
        title: conv.customer_name || 'Customer Thread',
        subtitle: String(conv.last_message || conv.channel || '').slice(0, 90),
        badge: conv.channel || 'Web',
        path: `/dashboard?section=conversations&conversationId=${encodeURIComponent(conv.id)}`,
      });
    }

    for (const doc of kbRes.data || []) {
      results.push({
        id: `kb:${doc.id}`,
        type: 'knowledge',
        title: doc.title || 'Knowledge entry',
        subtitle: `Knowledge Base (${String(doc.document_type || 'text').toUpperCase()})`,
        badge: doc.status || 'indexed',
        path: `/dashboard?section=knowledge&docId=${encodeURIComponent(doc.id)}`,
      });
    }

    for (const agent of agentsRes.data || []) {
      results.push({
        id: `agent:${agent.id}`,
        type: 'agent',
        title: agent.name || 'AI Specialist',
        subtitle: `AI Workforce · ${agent.role || 'receptionist'}`,
        badge: agent.is_active ? 'active' : 'paused',
        path: `/dashboard/workforce?view=employees&agentId=${encodeURIComponent(agent.id)}`,
      });
    }

    for (const wf of workflowsRes.data || []) {
      results.push({
        id: `wf:${wf.id}`,
        type: 'workflow',
        title: wf.name || 'Automation workflow',
        subtitle: `Trigger: ${wf.trigger || 'event'}`,
        badge: wf.is_active ? 'active' : 'draft',
        path: `/dashboard?section=workflow_editor&workflow=${encodeURIComponent(wf.id)}`,
      });
    }

    for (const apt of apptsRes.data || []) {
      results.push({
        id: `apt:${apt.id}`,
        type: 'appointment',
        title: `${apt.customer_name || 'Client'} — ${apt.service_name || 'Appointment'}`,
        subtitle: apt.start_time ? new Date(apt.start_time).toLocaleString() : 'Booking',
        badge: apt.status || 'scheduled',
        path: `/dashboard?section=calendar&appointmentId=${encodeURIComponent(apt.id)}`,
      });
    }

    for (const task of tasksRes.data || []) {
      results.push({
        id: `task:${task.id}`,
        type: 'task',
        title: task.title || 'Task',
        subtitle: `Priority: ${task.priority || 'medium'}`,
        badge: task.status || 'todo',
        path: `/dashboard?section=tasks&taskId=${encodeURIComponent(task.id)}`,
      });
    }

    const orgSettings = ((orgRes?.data as { settings?: Record<string, unknown> } | null)?.settings || {}) as Record<string, unknown>;
    const workspaceCurrency =
      typeof orgSettings.currency === 'string' && /^[A-Z]{3}$/.test(orgSettings.currency)
        ? orgSettings.currency
        : 'USD';

    for (const order of ordersRes.data || []) {
      const amount = Number(order.total_amount || 0);
      let formattedAmount = `${workspaceCurrency} ${amount.toFixed(2)}`;
      try {
        formattedAmount = new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: workspaceCurrency,
        }).format(amount);
      } catch {
        // Keep safe currency code fallback
      }
      results.push({
        id: `order:${order.id}`,
        type: 'order',
        title: `${order.order_number || 'Order'} · ${order.customer_name || 'Customer'}`,
        subtitle: `Amount: ${formattedAmount}`,
        badge: order.status || 'pending',
        path: `/dashboard?section=orders&orderId=${encodeURIComponent(order.id)}`,
      });
    }

    return NextResponse.json(
      {
        success: true,
        query: qRaw,
        results,
        capabilities: { canSearchCrm, isAdmin },
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to search workspace records');
  }
}
