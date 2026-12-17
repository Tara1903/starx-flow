import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { isSensitiveInternalContent } from '@/lib/sxie/knowledge/factExtractor';
import {
  assessWave1Request, buildWave1Context, decideWave1, extractWave1Facts,
  forecastWave1, utilizationWave1,
} from '@/lib/sxie/native/wave1';
import type { HybridRetrievalResult } from '@/lib/sxie/retrieval/hybridRetrievalEngine';

const previewSchema = z.strictObject({
  message: z.string().min(1).max(1000),
  title: z.string().max(160).default('Preview source'),
  document: z.string().max(16000).default(''),
  bookingSeries: z.array(z.number().finite().min(0).max(1e9)).max(120).default([]),
  bookedSlots: z.number().int().min(0).max(1e9).default(0),
  capacitySlots: z.number().int().min(0).max(1e9).default(0),
});

export async function POST(request: NextRequest) {
  const correlationId = resolveCorrelationId(request);
  const auth = await authenticateStaffRequest(request, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return sxieError(auth.status, 'WORKSPACE_FORBIDDEN', auth.error, correlationId);
  }
  if (!auth.session.memberships?.some(member => member.organization_id === auth.session.organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }
  const body = await parseJsonBody(request, previewSchema, correlationId);
  if (!body.ok) return body.response;

  const { message, title, document, bookingSeries, bookedSlots, capacitySlots } = body.data;
  const privateSource = isSensitiveInternalContent(document, title);
  const facts = privateSource ? { facts: [], entities: [] } : extractWave1Facts(document, title);
  const evidence: HybridRetrievalResult = {
    contextText: '', matches: [], sourcesCited: [], graphFacts: [], openConflicts: [],
    excludedSensitiveCount: privateSource ? 1 : 0, excludedNonActiveCount: 0,
    evidenceConfidence: 0, shouldAbstain: true, hasSufficientContext: false,
  };
  const assessment = assessWave1Request({ message, role: 'receptionist', hybridRetrieval: evidence });
  const decision = decideWave1({
    assessment, hybridRetrieval: evidence, humanTakeoverActive: false, allowedTools: [],
    strictGroundingRequired: true,
  });
  const context = buildWave1Context({
    trustedRules: ['This preview cannot send messages, run tools, or modify workspace data.'],
    verifiedBusinessFacts: '', hybridRetrieval: evidence, memories: [],
    recentMessages: [{ role: 'user', content: message }], availableToolNames: [],
  });
  return sxieJson({
    success: true, facts, assessment, decision, context,
    forecast: forecastWave1({ metric: 'booking_demand', dailySeries: bookingSeries }),
    utilization: utilizationWave1({ bookedSlots, totalCapacitySlots: capacitySlots }),
  }, { correlationId });
}
