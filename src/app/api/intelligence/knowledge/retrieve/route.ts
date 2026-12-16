import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';

const searchSchema = z.object({
  query: z.string().trim().min(2).max(500),
  limit: z.number().int().min(1).max(15).default(5),
  includeEvidence: z.boolean().default(false),
}).strict();

const searchRowsSchema = z.array(z.object({
  chunk_id: z.uuid(),
  document_id: z.uuid(),
  title: z.string(),
  source_url: z.string().nullable(),
  content: z.string(),
  version: z.number().int().positive(),
  verified_at: z.string().nullable(),
  rank: z.number().nonnegative(),
}));

const evidenceSchema = z.array(z.object({
  document_id: z.uuid(),
  source_version: z.number().int().positive(),
  fact_key: z.string(),
  evidence: z.string(),
  normalized_value: z.string(),
  has_conflict: z.boolean(),
}));

export async function POST(req: NextRequest) {
  const correlationId = resolveCorrelationId(req);
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    const code = auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN';
    return sxieError(auth.status, code, auth.error, correlationId);
  }

  const { organizationId, memberships, user } = auth.session;
  if (!memberships?.some((membership) => membership.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Select a workspace with an active membership.', correlationId);
  }

  const body = await parseJsonBody(req, searchSchema, correlationId);
  if (!body.ok) return body.response;

  try {
    const { data, error } = await supabaseAdmin.rpc('sxie_search_workspace_knowledge', {
      p_organization_id: organizationId,
      p_actor_id: user.id,
      p_query: body.data.query,
      p_limit: body.data.limit,
    });

    if (error?.code === '42501') {
      return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Workspace search access was denied.', correlationId);
    }
    if (error) throw error;

    const matches = searchRowsSchema.parse(data).map((row) => ({
      chunkId: row.chunk_id,
      documentId: row.document_id,
      documentTitle: row.title,
      sourceUrl: row.source_url,
      content: row.content,
      version: row.version,
      verifiedAt: row.verified_at,
      rank: row.rank,
    }));
    let supportingFacts: Array<{ documentId: string; version: number; factKey: string; evidence: string; normalizedValue: string; hasConflict: boolean }> = [];
    if (body.data.includeEvidence && matches.length > 0) {
      const result = await supabaseAdmin.rpc('sxie_workspace_knowledge_evidence', {
        p_organization_id: organizationId,
        p_actor_id: user.id,
        p_document_ids: [...new Set(matches.map((match) => match.documentId))],
      });
      if (result.error?.code === '42501') {
        return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Workspace search access was denied.', correlationId);
      }
      if (result.error) throw result.error;
      supportingFacts = evidenceSchema.parse(result.data).map((row) => ({
        documentId: row.document_id,
        version: row.source_version,
        factKey: row.fact_key,
        evidence: row.evidence,
        normalizedValue: row.normalized_value,
        hasConflict: row.has_conflict,
      }));
    }
    return sxieJson({
      success: true,
      matches,
      shouldAbstain: matches.length === 0,
      retrievalMode: 'workspace_lexical',
      ...(body.data.includeEvidence ? { supportingFacts } : {}),
    }, { correlationId });
  } catch {
    return sxieError(503, 'KNOWLEDGE_UNAVAILABLE', 'Workspace knowledge search is temporarily unavailable.', correlationId);
  }
}
