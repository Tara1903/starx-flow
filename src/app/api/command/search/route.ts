import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandOk, verifyCommandPermission } from '@/lib/command/auth';

interface SearchResult {
  type: string;
  id: string;
  title: string;
  subtitle?: string;
  href: string;
}

const NAV_COMMANDS: Array<{ label: string; subtitle: string; href: string; perm: string }> = [
  { label: '01 · Global Command Center', subtitle: 'Overview, attention queue & health', href: '/command', perm: 'overview.read' },
  { label: '02 · Intelligence Control', subtitle: 'Providers, models, eval, Fleet & SXIE', href: '/command/intelligence-control', perm: 'ai.read' },
  { label: '03 · Secure Credential Vault', subtitle: 'Masked inventory & zero-redeploy rotation', href: '/command/vault', perm: 'vault.read' },
  { label: '04 · Website & Content', subtitle: 'Typed CMS, SEO/AEO/GEO/LLMO & media', href: '/command/website', perm: 'website.read' },
  { label: '05 · Commercial & Financial', subtitle: 'Catalog, pricing, subs, offers & ledger', href: '/command/commercial', perm: 'commercial.read' },
  { label: '06 · Customer & Workspace', subtitle: 'Identities, workspaces, suspend & support grants', href: '/command/customers', perm: 'customers.read' },
  { label: '07 · Growth, Sales & Marketing', subtitle: 'Sales Ops, Star, marketing calendar & funnel', href: '/command/growth', perm: 'growth.read' },
  { label: '08 · Infrastructure & Reliability', subtitle: 'Deployments, schedulers, incidents & recovery', href: '/command/infrastructure', perm: 'infra.read' },
  { label: '09 · Integration & Developer Platform', subtitle: '8-state integrations, webhooks & API keys', href: '/command/integrations', perm: 'integrations.read' },
  { label: '10 · Platform Config & Automation', subtitle: '9-stage config registry, flags & schedules', href: '/command/platform-config', perm: 'config.read' },
  { label: '11 · Security, Governance & Compliance', subtitle: 'RBAC, immutable audit, PQC & GDPR', href: '/command/security', perm: 'security.read' },
  { label: '12 · StarX Executive Intelligence', subtitle: 'Grounded briefing, reports & Class A-D tools', href: '/command/executive', perm: 'executive.read' },
];

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const q = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 80);
  const safeQ = q.replace(/[%_,()]/g, '');
  const results: SearchResult[] = [];

  for (const item of NAV_COMMANDS) {
    if (!actor.permissions.has(item.perm as Parameters<typeof actor.permissions.has>[0])) continue;
    if (!q || item.label.toLowerCase().includes(q.toLowerCase()) || item.subtitle.toLowerCase().includes(q.toLowerCase())) {
      results.push({ type: 'division', id: item.href, title: item.label, subtitle: item.subtitle, href: item.href });
    }
  }

  if (safeQ.length >= 2) {
    const tasks: Promise<void>[] = [];

    if (actor.permissions.has('customers.read')) {
      tasks.push(
        (async () => {
          const { data } = await supabaseAdmin
            .from('profiles')
            .select('id, email, owner_name, business_name')
            .or(`email.ilike.%${safeQ}%,business_name.ilike.%${safeQ}%,owner_name.ilike.%${safeQ}%`)
            .limit(5);
          for (const row of data || []) {
            results.push({
              type: 'customer',
              id: row.id,
              title: row.owner_name || row.business_name || row.email || row.id,
              subtitle: row.email || row.business_name || 'Customer',
              href: `/command/customers/${row.id}`,
            });
          }
        })()
      );
    }

    if (actor.permissions.has('workspaces.read')) {
      tasks.push(
        (async () => {
          const { data } = await supabaseAdmin
            .from('organizations')
            .select('id, name, plan, status')
            .ilike('name', `%${safeQ}%`)
            .limit(5);
          for (const row of data || []) {
            results.push({
              type: 'workspace',
              id: row.id,
              title: row.name,
              subtitle: `${row.plan} · ${row.status || 'active'}`,
              href: `/command/customers/workspaces/${row.id}`,
            });
          }
        })()
      );
    }

    if (actor.permissions.has('incidents.read')) {
      tasks.push(
        (async () => {
          const { data, error } = await supabaseAdmin
            .from('platform_incidents')
            .select('id, title, severity, status')
            .ilike('title', `%${safeQ}%`)
            .limit(5);
          if (!error) {
            for (const row of data || []) {
              results.push({
                type: 'incident',
                id: row.id,
                title: row.title,
                subtitle: `${row.severity.toUpperCase()} · ${row.status}`,
                href: `/command/infrastructure?tab=incidents&id=${row.id}`,
              });
            }
          }
        })()
      );
    }

    if (actor.permissions.has('website.read')) {
      tasks.push(
        (async () => {
          const { data, error } = await supabaseAdmin
            .from('website_content_entries')
            .select('id, page_key, schema_key, status')
            .or(`page_key.ilike.%${safeQ}%,schema_key.ilike.%${safeQ}%`)
            .limit(5);
          if (!error) {
            for (const row of data || []) {
              results.push({
                type: 'website',
                id: row.id,
                title: `${row.page_key} (${row.schema_key})`,
                subtitle: row.status,
                href: `/command/website?entry=${row.id}`,
              });
            }
          }
        })()
      );
    }

    if (actor.permissions.has('fleet.read') && /^[0-9a-f-]{6,36}$/i.test(safeQ)) {
      tasks.push(
        (async () => {
          const { data, error } = await supabaseAdmin
            .from('receptionist_jobs')
            .select('id, job_type, status')
            .eq('id', safeQ)
            .limit(1);
          if (!error && data?.[0]) {
            results.push({
              type: 'fleet_job',
              id: data[0].id,
              title: `Job ${data[0].id.slice(0, 8)}`,
              subtitle: `${data[0].job_type} · ${data[0].status}`,
              href: `/command/intelligence-control?tab=fleet&job=${data[0].id}`,
            });
          }
        })()
      );
    }

    await Promise.all(tasks);
  }

  return commandOk({ query: q, results: results.slice(0, 30) }, { correlationId: actor.correlationId });
}
