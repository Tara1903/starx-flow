import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';
import {
  EXECUTIVE_REPORT_TYPES,
  canApproveExecutiveAction,
  classifyExecutiveIntent,
  type EpistemicBrief,
  type ExecutiveReportType,
} from '@/lib/command/executive';
import { ModelGateway } from '@/lib/sxie/gateway/modelGateway';
import { getLightweightPqcReadiness } from '@/lib/crypto/pqcAgility';
import { resolveActivePrompt } from '@/lib/command/promptRegistry';
import { resolveFeatureFlag } from '@/lib/command/configResolver';
import { enforceActionContract } from '@/lib/command/enforceActionContract';

async function buildLiveEpistemicSnapshot(): Promise<EpistemicBrief> {
  const [orgsRes, subsRes, incidentsRes, auditRes, leadsRes] = await Promise.all([
    supabaseAdmin.from('organizations').select('id', { count: 'exact', head: true }),
    supabaseAdmin.from('subscriptions').select('plan_id, status, billing_cycle'),
    supabaseAdmin.from('platform_incidents').select('id, severity, status').neq('status', 'resolved'),
    supabaseAdmin.from('platform_audit_logs').select('id', { count: 'exact', head: true }),
    supabaseAdmin.from('demo_requests').select('id, status'),
  ]);

  const facts: string[] = [];
  const estimates: string[] = [];
  const inferences: string[] = [];
  const missing: string[] = [];

  if (!orgsRes.error) facts.push(`Total registered workspaces: ${orgsRes.count ?? 0}.`);
  else missing.push('Workspace count unavailable.');

  if (!subsRes.error) {
    const PRICES: Record<string, { m: number; a: number }> = {
      single_platform: { m: 19, a: 190 },
      starter: { m: 29, a: 290 },
      growth: { m: 59, a: 590 },
      pro: { m: 99, a: 990 },
    };
    let activePaid = 0;
    let estMrr = 0;
    for (const s of subsRes.data || []) {
      const st = String(s.status || '').toLowerCase();
      const pl = String(s.plan_id || '').toLowerCase();
      if (st === 'active' && pl in PRICES) {
        activePaid += 1;
        estMrr += String(s.billing_cycle || '') === 'annual' ? PRICES[pl].a / 12 : PRICES[pl].m;
      }
    }
    facts.push(`Active paid subscriptions: ${activePaid} (total subscription rows: ${subsRes.data?.length ?? 0}).`);
    estimates.push(`List-price run-rate MRR estimate: $${estMrr.toFixed(2)} USD/mo (excludes discounts/refunds until ledger backfill).`);
  } else {
    missing.push('Subscription ledger unavailable.');
  }

  if (!incidentsRes.error) {
    facts.push(`Open platform incidents: ${incidentsRes.data?.length ?? 0}.`);
  } else {
    missing.push('Incident tracker pending migration 20261220050000.');
  }

  if (!leadsRes.error) {
    const open = (leadsRes.data || []).filter((l) => l.status === 'new').length;
    facts.push(`Demo requests tracked: ${leadsRes.data?.length ?? 0} (${open} new/unprocessed).`);
  }

  if (!auditRes.error) facts.push(`Immutable platform audit records logged: ${auditRes.count ?? 0}.`);

  const pqc = getLightweightPqcReadiness();
  facts.push(`Node ${pqc.nodeVersion} · OpenSSL ${pqc.opensslVersion} · Hybrid PQC signatures ready: ${pqc.hybridSignaturesReady}.`);

  missing.push('Historical monthly MRR trend snapshots not yet backfilled; no synthetic curves used.');
  missing.push('Metricool social publishing adapter is not_integrated.');
  inferences.push('Customer billing policy remains flat 1 credit/turn; AI reference costs are tracked strictly for internal margin telemetry.');

  return {
    facts,
    estimates,
    inferences,
    missing,
    recommendedActions: [
      { label: 'Review Commercial Reconciliation', actionClass: 'class_a_read', route: '/command/commercial' },
      { label: 'Inspect Credential Vault Posture', actionClass: 'class_a_read', route: '/command/vault' },
      { label: 'Check Open Incidents & Releases', actionClass: 'class_a_read', route: '/command/infrastructure' },
    ],
  };
}

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'executive.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [autonomyPausedFlag, reportsRes, brief] = await Promise.all([
    resolveFeatureFlag('executive.autonomy_paused', false),
    supabaseAdmin
      .from('executive_reports')
      .select('id, report_type, title, epistemic_json, generation_mode, created_at')
      .order('created_at', { ascending: false })
      .limit(15),
    buildLiveEpistemicSnapshot(),
  ]);

  return commandOk(
    {
      autonomyPaused: autonomyPausedFlag.enabled,
      autonomyPausedSource: autonomyPausedFlag.source,
      reportTypes: EXECUTIVE_REPORT_TYPES,
      reports: reportsRes.error ? [] : reportsRes.data || [],
      reportsUnavailable: Boolean(reportsRes.error),
      liveBrief: brief,
      nonBilledLane: true,
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === 'string' ? body.action.trim() : 'ask';

  if (action === 'approve_proposal') {
    const auth = await enforceActionContract(req, 'executive.proposal.approve', {
      requireStepUp: true,
      stepUpScopeOverride: 'executive.approve',
    });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const requestedByActorType = typeof body?.requestedByActorType === 'string' ? body.requestedByActorType : 'ai_executive';
    const requestedByUserId = typeof body?.requestedByUserId === 'string' ? body.requestedByUserId : null;
    const approverActorType = body?.approverActorType === 'ai_executive' ? 'ai_executive' : 'human';
    const proposalId = typeof body?.proposalId === 'string' ? body.proposalId.trim() : '';

    const decision = canApproveExecutiveAction({
      requestedByActorType,
      requestedByUserId,
      approverActorType,
      approverUserId: actor.userId,
    });

    if (!decision.allowed) {
      await recordCommandAudit({
        actorUserId: actor.userId,
        actorType: approverActorType,
        actorRoles: actor.roles,
        action: 'executive.proposal.approval_denied',
        targetType: 'sxie_action_execution',
        targetId: proposalId || null,
        outcome: 'denied',
        reason: decision.reason || 'Denied by anti-self-approval gate',
        correlationId: actor.correlationId,
      });
      return commandError(403, 'APPROVAL_DENIED', decision.reason || 'Approval denied.', actor.correlationId);
    }

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'executive.proposal.approved',
      targetType: 'sxie_action_execution',
      targetId: proposalId || null,
      outcome: 'succeeded',
      correlationId: actor.correlationId,
    });
    return commandOk({ approved: true, proposalId, approvedBy: actor.userId }, { correlationId: actor.correlationId });
  }

  if (action === 'simulate_scenario') {
    const auth = await verifyCommandPermission(req, 'executive.read', { auditDenied: false });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const monthlyChurnPct = Math.min(50, Math.max(0, Number(body?.monthlyChurnPct ?? 3)));
    const newPaidPerMonth = Math.min(500, Math.max(0, Math.floor(Number(body?.newPaidPerMonth ?? 2))));
    const arpuUsd = Math.min(500, Math.max(19, Number(body?.arpuUsd ?? 29)));
    const months = Math.min(12, Math.max(1, Math.floor(Number(body?.months ?? 6))));

    const subsRes = await supabaseAdmin
      .from('subscriptions')
      .select('plan_id, status, billing_cycle')
      .eq('status', 'active');

    const PRICES: Record<string, { m: number; a: number }> = {
      single_platform: { m: 19, a: 190 },
      starter: { m: 29, a: 290 },
      growth: { m: 59, a: 590 },
      pro: { m: 99, a: 990 },
    };
    let startingMrr = 0;
    let startingPaid = 0;
    for (const s of subsRes.data || []) {
      const pl = String(s.plan_id || '').toLowerCase();
      if (pl in PRICES) {
        startingPaid += 1;
        startingMrr += String(s.billing_cycle || '') === 'annual' ? PRICES[pl].a / 12 : PRICES[pl].m;
      }
    }

    const projection: Array<{ month: number; projectedMrrUsd: number; assumedCustomers: number }> = [];
    let mrr = startingMrr;
    let cust = startingPaid;
    for (let m = 1; m <= months; m++) {
      cust = Math.max(0, cust * (1 - monthlyChurnPct / 100) + newPaidPerMonth);
      mrr = Math.max(0, mrr * (1 - monthlyChurnPct / 100) + newPaidPerMonth * arpuUsd);
      projection.push({
        month: m,
        projectedMrrUsd: Number(mrr.toFixed(2)),
        assumedCustomers: Math.round(cust),
      });
    }

    return commandOk(
      {
        mode: 'assumption_based_digital_twin',
        warning: 'Deterministic scenario simulation using explicit operator assumptions — NOT a forecast.',
        baseline: {
          startingMrrUsd: Number(startingMrr.toFixed(2)),
          startingActivePaid: startingPaid,
          baselineAvailable: !subsRes.error,
        },
        assumptions: { monthlyChurnPct, newPaidPerMonth, arpuUsd, months },
        projection,
      },
      { correlationId: actor.correlationId }
    );
  }

  if (action === 'generate_report') {
    const auth = await verifyCommandPermission(req, 'executive.reports');
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const rawType = typeof body?.reportType === 'string' ? body.reportType : 'daily_ops_brief';
    const reportType: ExecutiveReportType = (EXECUTIVE_REPORT_TYPES as readonly string[]).includes(rawType)
      ? (rawType as ExecutiveReportType)
      : 'daily_ops_brief';

    const brief = await buildLiveEpistemicSnapshot();
    const title = `${reportType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} — ${new Date().toISOString().slice(0, 10)}`;

    const { data, error } = await supabaseAdmin
      .from('executive_reports')
      .insert({
        report_type: reportType,
        title,
        epistemic_json: brief,
        generated_by: actor.userId,
        generation_mode: 'deterministic_aggregate',
      })
      .select('id, report_type, title, epistemic_json, generation_mode, created_at')
      .single();

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'executive.report.generated',
      targetType: 'executive_report',
      targetId: data?.id || null,
      outcome: 'succeeded',
      after: { reportType, persisted: !error },
      correlationId: actor.correlationId,
    });

    return commandOk(
      { report: error ? { report_type: reportType, title, epistemic_json: brief } : data, persisted: !error },
      { correlationId: actor.correlationId }
    );
  }

  const auth = await verifyCommandPermission(req, 'executive.ask');
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 1500) : '';
  if (!prompt) {
    return commandError(400, 'PROMPT_REQUIRED', 'Enter a question for StarX Executive Intelligence.', actor.correlationId);
  }

  const pauseCheck = await resolveFeatureFlag('executive.autonomy_paused', false);

  const intentClass = classifyExecutiveIntent(prompt);
  if (intentClass === 'class_d_prohibited') {
    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'ai_executive',
      actorRoles: actor.roles,
      action: 'executive.intent.blocked_class_d',
      targetType: 'executive_intelligence',
      outcome: 'denied',
      reason: 'Matched Class D prohibited action policy.',
      correlationId: actor.correlationId,
    });
    return commandError(
      403,
      'PROHIBITED_EXECUTIVE_ACTION',
      'Class D safeguard: arbitrary SQL, raw secret access, real charges/refunds, and self-approval are strictly prohibited.',
      actor.correlationId
    );
  }

  if (pauseCheck.enabled && intentClass !== 'class_a_read') {
    return commandError(423, 'EXECUTIVE_AUTONOMY_PAUSED', 'Global emergency pause is active. Only read-only Class A briefings are allowed.', actor.correlationId);
  }

  const brief = await buildLiveEpistemicSnapshot();
  const contextText = `Facts:\n- ${brief.facts.join('\n- ')}\nEstimates:\n- ${brief.estimates.join('\n- ')}\nMissing:\n- ${brief.missing.join('\n- ')}`;

  const resolvedPrompt = await resolveActivePrompt('executive.briefing.system', {
    company_name: 'StarX Flow',
  });

  const aiRes = await ModelGateway.execute({
    organizationId: 'platform_executive_internal',
    correlationId: actor.correlationId,
    capability: 'general_reasoning',
    systemPrompt: resolvedPrompt.text,
    userPrompt: `Live Redacted Platform Snapshot:\n${contextText}\n\nFounder Question: ${prompt}`,
    maxOutputTokens: 320,
    temperature: 0.1,
  });

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'ai_executive',
    actorRoles: actor.roles,
    action: 'executive.briefing.answered',
    targetType: 'executive_intelligence',
    outcome: aiRes.ok ? 'succeeded' : 'failed',
    after: { intentClass, nonBilled: true, aiProvider: aiRes.provider || 'deterministic_fallback' },
    correlationId: actor.correlationId,
  });

  return commandOk(
    {
      intentClass,
      answer: aiRes.ok
        ? aiRes.text
        : `Deterministic briefing (live AI unavailable: ${aiRes.error || 'unconfigured'}):\n• ${brief.facts.join('\n• ')}`,
      aiLive: aiRes.ok,
      provider: aiRes.provider || null,
      model: aiRes.model || null,
      epistemic: brief,
      nonBilled: true,
    },
    { correlationId: actor.correlationId }
  );
}
