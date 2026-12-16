import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { MultiTenantRAG } from '@/lib/rag/multiTenantRAG';
import type { LearningProposalRecord } from '@/lib/sxie/types';

export interface LearningSignalInput {
  organizationId: string;
  staffCorrections?: Array<{
    conversationId: string;
    question: string;
    aiDraft: string;
    staffFinalReply: string;
  }>;
  recurringKnowledgeGaps?: Array<{
    topic: string;
    count: number;
    sampleQuestion: string;
  }>;
}

/**
 * Controlled Business Learning Engine: turns recurring staff corrections and
 * unmet customer questions into explicit owner-reviewable proposals (`pending`)
 * with versioned application and clean rollback.
 */
export class LearningEngine {
  private static proposalsByOrg = new Map<string, LearningProposalRecord[]>();

  static clearMemoryForTests(organizationId?: string): void {
    if (organizationId) {
      this.proposalsByOrg.delete(organizationId);
      return;
    }
    this.proposalsByOrg.clear();
  }

  static async listProposals(organizationId: string): Promise<LearningProposalRecord[]> {
    const local = [...(this.proposalsByOrg.get(organizationId) || [])];
    if (!isSupabaseAdminConfigured) return local;
    try {
      const { data, error } = await supabaseAdmin
        .from('learning_proposals')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (!error && Array.isArray(data) && data.length > 0) {
        const dbMapped: LearningProposalRecord[] = data.map((r) => ({
          id: String(r.id),
          organizationId: String(r.organization_id),
          proposalType: r.proposal_type as LearningProposalRecord['proposalType'],
          title: String(r.title),
          evidenceRefs: Array.isArray(r.evidence_refs) ? r.evidence_refs.map(String) : [],
          proposedPatch: (r.proposed_patch as Record<string, unknown>) ?? {},
          evaluationScore: Number(r.evaluation_score ?? 0.5),
          status: r.status as LearningProposalRecord['status'],
          reviewedBy: r.reviewed_by ? String(r.reviewed_by) : null,
          appliedVersion: typeof r.applied_version === 'number' ? r.applied_version : null,
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at),
        }));
        const byId = new Map<string, LearningProposalRecord>();
        for (const item of [...dbMapped, ...local]) byId.set(item.id, item);
        return Array.from(byId.values());
      }
    } catch {
      // Offline / migration fallback
    }
    return local;
  }

  static async generateProposalsFromSignals(
    input: LearningSignalInput
  ): Promise<LearningProposalRecord[]> {
    const existing = this.proposalsByOrg.get(input.organizationId) || [];
    const created: LearningProposalRecord[] = [];
    const now = new Date().toISOString();

    for (const corr of input.staffCorrections || []) {
      const normalizedKey = corr.question.toLowerCase().trim().slice(0, 60);
      if (
        corr.staffFinalReply.trim() === corr.aiDraft.trim() ||
        existing.some((p) => p.proposedPatch?.normalizedKey === normalizedKey && p.status === 'pending')
      ) {
        continue;
      }

      const proposal: LearningProposalRecord = {
        id: globalThis.crypto.randomUUID(),
        organizationId: input.organizationId,
        proposalType: 'faq_draft',
        title: `Staff correction FAQ draft: "${corr.question.slice(0, 72)}"`,
        evidenceRefs: [`conversation:${corr.conversationId}`],
        proposedPatch: {
          normalizedKey,
          question: corr.question,
          suggestedAnswer: corr.staffFinalReply,
          previousAiDraft: corr.aiDraft,
        },
        evaluationScore: 0.84,
        status: 'pending',
        reviewedBy: null,
        appliedVersion: null,
        createdAt: now,
        updatedAt: now,
      };
      existing.push(proposal);
      created.push(proposal);
    }

    for (const gap of input.recurringKnowledgeGaps || []) {
      if (gap.count < 2) continue;
      const normalizedKey = `gap:${gap.topic.toLowerCase().trim()}`;
      if (existing.some((p) => p.proposedPatch?.normalizedKey === normalizedKey && p.status === 'pending')) {
        continue;
      }

      const proposal: LearningProposalRecord = {
        id: globalThis.crypto.randomUUID(),
        organizationId: input.organizationId,
        proposalType: 'knowledge_update',
        title: `Add verified knowledge for recurring gap: "${gap.topic}" (${gap.count} unanswered asks)`,
        evidenceRefs: [`gap:${gap.topic}`, `sample:${gap.sampleQuestion.slice(0, 80)}`],
        proposedPatch: {
          normalizedKey,
          topic: gap.topic,
          sampleQuestion: gap.sampleQuestion,
          requiresManualAnswer: true,
        },
        evaluationScore: Math.min(0.95, 0.65 + gap.count * 0.05),
        status: 'pending',
        reviewedBy: null,
        appliedVersion: null,
        createdAt: now,
        updatedAt: now,
      };
      existing.push(proposal);
      created.push(proposal);
    }

    this.proposalsByOrg.set(input.organizationId, existing);
    await this.persistProposalsBestEffort(created);
    return created;
  }

  static async reviewProposal(input: {
    organizationId: string;
    proposalId: string;
    reviewerUserId: string;
    decision: 'approved' | 'rejected' | 'rolled_back';
  }): Promise<LearningProposalRecord | null> {
    const list = this.proposalsByOrg.get(input.organizationId) || [];
    const proposal = list.find(
      (p) => p.id === input.proposalId && p.organizationId === input.organizationId
    );
    if (!proposal) return null;

    const now = new Date().toISOString();
    proposal.reviewedBy = input.reviewerUserId;
    proposal.updatedAt = now;

    if (input.decision === 'approved' && proposal.status === 'pending') {
      proposal.status = 'approved';
      const suggested = String(proposal.proposedPatch?.suggestedAnswer || '').trim();
      const question = String(proposal.proposedPatch?.question || proposal.title).trim();
      if (suggested) {
        const ingested = await MultiTenantRAG.ingestDocument({
          userId: input.reviewerUserId,
          organizationId: input.organizationId,
          title: `Approved FAQ: ${question.slice(0, 64)}`,
          documentType: 'faq',
          content: `Q: ${question}\nA: ${suggested}`,
          metadata: {
            sourceStatus: 'active',
            verified: true,
            sxieAudience: 'customer',
            learningProposalId: proposal.id,
          },
        });
        proposal.appliedVersion = (proposal.appliedVersion ?? 0) + 1;
        proposal.proposedPatch = {
          ...proposal.proposedPatch,
          appliedDocumentId: ingested.documentId,
        };
      }
    } else if (input.decision === 'rejected' && proposal.status === 'pending') {
      proposal.status = 'rejected';
    } else if (input.decision === 'rolled_back' && proposal.status === 'approved') {
      proposal.status = 'rolled_back';
      const appliedDocId = proposal.proposedPatch?.appliedDocumentId
        ? String(proposal.proposedPatch.appliedDocumentId)
        : null;
      if (appliedDocId) {
        await MultiTenantRAG.deleteDocument(input.reviewerUserId, appliedDocId);
      }
    }

    await this.persistProposalsBestEffort([proposal]);
    return proposal;
  }

  private static async persistProposalsBestEffort(proposals: LearningProposalRecord[]): Promise<void> {
    if (!isSupabaseAdminConfigured || proposals.length === 0) return;
    try {
      await supabaseAdmin.from('learning_proposals').upsert(
        proposals.map((p) => ({
          id: p.id,
          organization_id: p.organizationId,
          proposal_type: p.proposalType,
          title: p.title,
          evidence_refs: p.evidenceRefs,
          proposed_patch: p.proposedPatch,
          evaluation_score: p.evaluationScore,
          status: p.status,
          reviewed_by: p.reviewedBy ?? null,
          applied_version: p.appliedVersion ?? null,
          created_at: p.createdAt,
          updated_at: p.updatedAt,
        }))
      );
    } catch {
      // Offline tolerance
    }
  }
}
