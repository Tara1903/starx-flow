import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { escapeCsvCell } from '@/lib/command/csv';

export async function GET(req: NextRequest) {
  const format = req.nextUrl.searchParams.get('format') || 'json';
  const perm = format === 'csv' ? 'billing.export' : 'commercial.read';
  const auth = await verifyCommandPermission(req, perm, { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const statusFilter = (req.nextUrl.searchParams.get('status') || '').trim().toLowerCase();
  const limitRaw = Number.parseInt(req.nextUrl.searchParams.get('limit') || '150', 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 500) : 150;

  let query = supabaseAdmin
    .from('invoices')
    .select(
      'id, organization_id, billing_provider, provider_order_id, provider_invoice_id, amount, currency, status, paid_at, receipt_url, created_at, organizations(name)'
    )
    .order('created_at', { ascending: false })
    .limit(limit);

  if (statusFilter) query = query.eq('status', statusFilter);

  const { data, error } = await query;
  if (error) {
    return commandError(500, 'INVOICES_LOAD_FAILED', 'Failed to load invoices.', actor.correlationId);
  }

  if (format === 'csv') {
    const header = ['Invoice ID', 'Workspace', 'Provider', 'Order ID', 'Amount', 'Currency', 'Status', 'Paid At', 'Created At'].join(',');
    const lines = (data || []).map((row) => {
      const org = Array.isArray(row.organizations) ? row.organizations[0] : row.organizations;
      return [
        row.id,
        org?.name || row.organization_id || '',
        row.billing_provider || '',
        row.provider_order_id || '',
        row.amount ?? 0,
        row.currency || 'USD',
        row.status || '',
        row.paid_at || '',
        row.created_at || '',
      ]
        .map((cell) => escapeCsvCell(cell))
        .join(',');
    });
    return new NextResponse([header, ...lines].join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="starx-invoices-${new Date().toISOString().slice(0, 10)}.csv"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  return commandOk({ invoices: data || [], count: data?.length ?? 0 }, { correlationId: actor.correlationId, freshness: 'realtime' });
}
