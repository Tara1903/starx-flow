import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export type AIActivityMode = 'live' | 'sandbox' | 'simulated' | 'proposed' | 'failed';

export interface AIActivityEntry {
  id: string;
  source: 'trace' | 'fleet_job';
  executionMode: AIActivityMode;
  agentName: string;
  intent: string;
  channel: string;
  provider: string;
  model: string;
  status: string;
  latencyMs: number;
  estimatedCostUsd: number;
  ragChunksCount: number;
  memoriesCount: number;
  toolNamesUsed: string[];
  requiresHandoff: boolean;
  summary: string;
  createdAt: string;
}

function classifyTraceMode(row: any): AIActivityMode {
  const explicit = String(row.execution_mode || '').toLowerCase();
  if (
    explicit === 'live' ||
    explicit === 'sandbox' ||
    explicit === 'simulated' ||
    explicit === 'proposed' ||
    explicit === 'failed'
  ) {
    return explicit as AIActivityMode;
  }
  const channelLower = String(row.channel || '').toLowerCase();
  const statusLower = String(row.status || '').toLowerCase();
  const providerLower = String(row.provider || '').toLowerCase();
  if (statusLower === 'failed' || statusLower === 'error') return 'failed';
  if (row.requires_handoff && channelLower === 'fleet') return 'proposed';
  if (channelLower === 'sandbox') return 'sandbox';
  if (providerLower === 'fallback' || row.metadata?.simulated === true) return 'simulated';
  return 'live';
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const orgId =
      (await lookupExistingOrganizationId(auth.session.user.id, auth.session.organizationId)) ||
      auth.session.organizationId;

    const modeFilter = (req.nextUrl.searchParams.get('mode') || 'all').trim().toLowerCase();
    const channelFilter = (req.nextUrl.searchParams.get('channel') || 'all').trim().toLowerCase();

    if (!isSupabaseAdminConfigured || !isValidUuid(orgId)) {
      return NextResponse.json({
        success: true,
        entries: [],
        summary: {
          total: 0,
          liveCount: 0,
          sandboxCount: 0,
          proposedCount: 0,
          failedCount: 0,
          handoffCount: 0,
          totalEstimatedCostUsd: 0,
          monthlyAiRequests: 0,
        },
      });
    }

    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const [tracesRes, jobsRes, usageRes] = await Promise.all([
      supabaseAdmin
        .from('ai_intelligence_traces')
        .select(
          'id,agent_name,intent,channel,provider,model,tool_names_used,rag_chunks_count,memories_count,requires_handoff,latency_ms,estimated_cost_usd,execution_mode,status,metadata,created_at'
        )
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(40),
      supabaseAdmin
        .from('receptionist_jobs')
        .select(
          'id,target_id,status,last_error,created_at,completed_at,fleet_trigger,fleet_outcome,fleet_result,fleet_approval_status,payload'
        )
        .eq('organization_id', orgId)
        .eq('job_type', 'agent_execution')
        .order('created_at', { ascending: false })
        .limit(20),
      supabaseAdmin
        .from('usage_records')
        .select('metric_type,quantity')
        .eq('organization_id', orgId)
        .in('metric_type', ['ai_requests', 'workflow_executions'])
        .gte('recorded_at', monthStart.toISOString()),
    ]);

    const seenJobIds = new Set<string>();
    const entries: AIActivityEntry[] = [];

    for (const row of tracesRes.data || []) {
      const durableJobId = row.metadata?.durableJobId;
      if (typeof durableJobId === 'string' && durableJobId) {
        seenJobIds.add(durableJobId);
      }
      const mode = classifyTraceMode(row);
      const tools = Array.isArray(row.tool_names_used) ? row.tool_names_used : [];
      const agentLabel = row.agent_name || row.intent || 'AI Specialist';
      const chLabel = row.channel || 'Web';
      const replyPreview =
        typeof row.metadata?.replyText === 'string'
          ? row.metadata.replyText.slice(0, 140)
          : `${agentLabel} handled ${chLabel} turn (${row.status || 'completed'}).`;

      entries.push({
        id: row.id,
        source: 'trace',
        executionMode: mode,
        agentName: agentLabel,
        intent: row.intent || 'general',
        channel: chLabel,
        provider: row.provider || 'fallback',
        model: row.model || 'deterministic',
        status: row.status || 'completed',
        latencyMs: Number(row.latency_ms || 0),
        estimatedCostUsd: Number(row.estimated_cost_usd || 0),
        ragChunksCount: Number(row.rag_chunks_count || 0),
        memoriesCount: Number(row.memories_count || 0),
        toolNamesUsed: tools,
        requiresHandoff: Boolean(row.requires_handoff),
        summary: replyPreview,
        createdAt: row.created_at,
      });
    }

    for (const job of jobsRes.data || []) {
      if (seenJobIds.has(job.id)) continue;
      const isPendingApproval =
        job.status === 'pending' && job.fleet_approval_status === 'pending';
      const isFailed = job.status === 'failed';
      const mode: AIActivityMode = isPendingApproval
        ? 'proposed'
        : isFailed
          ? 'failed'
          : 'live';
      const fleetRes =
        job.fleet_result && typeof job.fleet_result === 'object' ? job.fleet_result : null;
      const toolNames = Array.isArray(fleetRes?.toolOutcomes)
        ? fleetRes.toolOutcomes.map((t: any) => String(t?.tool || 'tool'))
        : [];
      const summary = isFailed
        ? `Fleet execution failed: ${String(job.last_error || 'Error occurred').slice(0, 140)}`
        : isPendingApproval
          ? 'Draft awaiting manager approval before completion.'
          : String(job.payload?.message || 'Autonomous Fleet execution').slice(0, 140);

      entries.push({
        id: `job:${job.id}`,
        source: 'fleet_job',
        executionMode: mode,
        agentName: 'Fleet Agent',
        intent: job.fleet_trigger || 'fleet',
        channel: 'Fleet',
        provider: fleetRes?.provider || 'queued',
        model: fleetRes?.model || 'worker',
        status: isPendingApproval ? 'waiting_for_approval' : job.status,
        latencyMs: Number(fleetRes?.latencyMs || 0),
        estimatedCostUsd: 0,
        ragChunksCount: Number(fleetRes?.ragChunksCount || 0),
        memoriesCount: Number(fleetRes?.memoriesCount || 0),
        toolNamesUsed: toolNames,
        requiresHandoff: isPendingApproval,
        summary,
        createdAt: job.completed_at || job.created_at,
      });
    }

    entries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const summary = {
      total: entries.length,
      liveCount: entries.filter((e) => e.executionMode === 'live').length,
      sandboxCount: entries.filter(
        (e) => e.executionMode === 'sandbox' || e.executionMode === 'simulated'
      ).length,
      proposedCount: entries.filter((e) => e.executionMode === 'proposed').length,
      failedCount: entries.filter((e) => e.executionMode === 'failed').length,
      handoffCount: entries.filter((e) => e.requiresHandoff).length,
      totalEstimatedCostUsd: Number(
        entries.reduce((sum, e) => sum + e.estimatedCostUsd, 0).toFixed(4)
      ),
      monthlyAiRequests: (usageRes.data || [])
        .filter((u: any) => u.metric_type === 'ai_requests')
        .reduce((sum: number, u: any) => sum + Number(u.quantity || 0), 0),
    };

    const filtered = entries.filter((entry) => {
      if (modeFilter !== 'all') {
        if (modeFilter === 'sandbox') {
          if (entry.executionMode !== 'sandbox' && entry.executionMode !== 'simulated') return false;
        } else if (entry.executionMode !== modeFilter) {
          return false;
        }
      }
      if (channelFilter !== 'all' && entry.channel.toLowerCase() !== channelFilter) {
        return false;
      }
      return true;
    });

    return NextResponse.json(
      {
        success: true,
        entries: filtered.slice(0, 40),
        summary,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load AI activity feed');
  }
}
