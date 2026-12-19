import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { GEMINI_EMBEDDING_MODEL } from '@/lib/ai/geminiModels';
import { MultiTenantRAG, type IngestionOptions } from '@/lib/rag/multiTenantRAG';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sxieError } from '@/lib/sxie/http/apiContract';
import { isSensitiveInternalContent } from './factExtractor';
import { KnowledgeConflictDetector } from './conflictDetector';
import { extractWave1Facts } from '@/lib/sxie/native/wave1';

const receiptSchema = z.object({
  documentId: z.uuid(),
  version: z.number().int().positive(),
  chunkCount: z.number().int().positive(),
  sourceStatus: z.enum(['draft', 'active', 'stale', 'archived']),
  eventId: z.uuid().nullable(),
});

interface PublicationActor {
  organizationId: string;
  userId: string;
  correlationId: string;
}

export async function storeWorkspaceKnowledge(input: IngestionOptions & PublicationActor & {
  requestId?: string;
  publish: boolean;
  audience?: 'customer' | 'staff';
}) {
  const chunks = await MultiTenantRAG.prepareDocumentChunks(input.title, input.content, input.userId, input.organizationId);
  if (chunks.length === 0 && input.content.trim()) {
    const content = input.content.trim();
    chunks.push({ content, chunkIndex: 0, tokenCount: Math.ceil(content.length / 4), embedding: null });
  }
  const audience = input.audience === 'staff' || isSensitiveInternalContent(input.content, input.title) ? 'staff' : 'customer';
  const facts = audience === 'customer' ? extractWave1Facts(input.content).facts.slice(0, 32) : [];
  const { data, error } = await supabaseAdmin.rpc('sxie_store_workspace_knowledge', {
    p_actor_id: input.userId,
    p_organization_id: input.organizationId,
    p_document_id: input.requestId ?? randomUUID(),
    p_title: input.title,
    p_document_type: input.documentType,
    p_source_url: input.sourceUrl ?? null,
    p_content: input.content,
    p_metadata: { ...input.metadata, sxieAudience: audience, sxieFacts: facts },
    p_chunks: chunks.map((chunk) => ({
      chunk_content: chunk.content,
      token_count: chunk.tokenCount,
      embedding: chunk.embedding ? { model: GEMINI_EMBEDDING_MODEL, values: chunk.embedding } : null,
    })),
    p_publish: input.publish,
    p_correlation_id: input.correlationId,
  });
  if (error) throw error;
  const receipt = receiptSchema.parse(data);
  if (input.publish && audience === 'customer' && receipt.sourceStatus === 'active' && facts.length > 0) {
    await KnowledgeConflictDetector.projectImmediatePublishedConflicts({
      organizationId: input.organizationId,
      documentId: receipt.documentId,
      title: input.title,
      facts,
      content: input.content,
    }).catch(() => {});
  }
  return receipt;
}

export async function publishWorkspaceKnowledge(input: PublicationActor & {
  documentId: string;
  previousDocumentId?: string;
}) {
  const { data, error } = await supabaseAdmin.rpc('sxie_publish_workspace_knowledge', {
    p_actor_id: input.userId,
    p_organization_id: input.organizationId,
    p_document_id: input.documentId,
    p_previous_document_id: input.previousDocumentId ?? null,
    p_correlation_id: input.correlationId,
  });
  if (error) throw error;
  const receipt = receiptSchema.parse(data);
  if (receipt.sourceStatus === 'active') {
    const { data: doc } = await supabaseAdmin
      .from('knowledge_documents')
      .select('title, content, publication_audience, metadata')
      .eq('id', receipt.documentId)
      .eq('organization_id', input.organizationId)
      .maybeSingle();
    if (doc && doc.publication_audience === 'customer') {
      await KnowledgeConflictDetector.projectImmediatePublishedConflicts({
        organizationId: input.organizationId,
        documentId: receipt.documentId,
        title: String(doc.title || 'Knowledge Document'),
        facts: Array.isArray((doc.metadata as any)?.sxieFacts) ? (doc.metadata as any).sxieFacts : undefined,
        content: String(doc.content || ''),
      }).catch(() => {});
    }
  }
  return receipt;
}

export async function replayKnowledgePublication(input: PublicationActor & { eventId: string; requestId: string }) {
  const { data, error } = await supabaseAdmin.rpc('sxie_replay_knowledge_publication', {
    p_actor_id: input.userId,
    p_organization_id: input.organizationId,
    p_event_id: input.eventId,
    p_request_id: input.requestId,
    p_correlation_id: input.correlationId,
  });
  if (error) throw error;
  return z.object({
    eventId: z.uuid(),
    status: z.enum(['pending', 'processing', 'completed', 'dead_letter', 'cancelled']),
  }).parse(data);
}

export function knowledgePublicationError(error: unknown, correlationId: string) {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  switch (code) {
    case '42501':
      return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Workspace administrator access is required.', correlationId);
    case 'P0002':
      return sxieError(404, 'KNOWLEDGE_NOT_FOUND', 'The source or publication event was not found in the selected workspace.', correlationId);
    case '23505':
    case '55000':
      return sxieError(409, 'PUBLICATION_CONFLICT', 'The source state or request ID conflicts with a stored publication.', correlationId);
    case '22023':
      return sxieError(422, 'INVALID_KNOWLEDGE_SOURCE', 'The document or its chunks are invalid.', correlationId);
    default:
      return sxieError(503, 'KNOWLEDGE_UNAVAILABLE', 'Workspace knowledge could not be saved. Retry using the same request ID.', correlationId);
  }
}
