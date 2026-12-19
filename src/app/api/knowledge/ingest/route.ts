import { NextRequest, NextResponse } from 'next/server';
import { MultiTenantRAG } from '@/lib/rag/multiTenantRAG';
import { DocumentParser } from '@/lib/rag/documentParser';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { BYTES_PER_MB } from '@/lib/addonsCatalog';
import { z } from 'zod';
import { parseJsonBody, resolveCorrelationId, sxieError } from '@/lib/sxie/http/apiContract';
import { knowledgePublicationError, storeWorkspaceKnowledge } from '@/lib/sxie/knowledge/publication';

const ingestSchema = z.object({
  title: z.string().trim().min(1).max(240),
  documentType: z.enum(['text', 'faq', 'url', 'pdf', 'docx']),
  content: z.string().optional(),
  sourceUrl: z.string().optional(),
  fileBase64: z.string().optional(),
  publication: z.enum(['draft', 'publish']).default('publish'),
  audience: z.enum(['customer', 'staff']).default('customer'),
  requestId: z.uuid().optional(),
});

export async function POST(req: NextRequest) {
  const correlationId = resolveCorrelationId(req);
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await parseJsonBody(req, ingestSchema, correlationId);
    if (!body.ok) return body.response;
    const { title, documentType, content, sourceUrl, fileBase64, publication, audience, requestId } = body.data;
    const userId = auth.session.user.id;
    const organizationId = auth.session.organizationId;
    const hasWorkspace = auth.session.memberships?.some((membership) => membership.organization_id === organizationId);
    if (!hasWorkspace && (publication === 'draft' || audience === 'staff')) {
      return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Select a workspace to use publishing controls.', correlationId);
    }
    const entCheck = await enforceEntitlement({
      organizationId,
      userId,
      category: 'file_uploads_per_min',
      requiredFeature: 'ai_knowledge_base',
      requireWriteAccess: true,
      requireConfirmedRead: Boolean(hasWorkspace),
      resourceLimit: {
        resource: 'ai_knowledge_sources',
        entityLabel: 'knowledge base sources',
        currentCount: async () => {
          if (!isValidUuid(organizationId)) return 0;
          const { supabaseAdmin } = await import('@/lib/supabaseAdmin');
          const { count, error } = await supabaseAdmin
            .from('knowledge_documents')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', organizationId)
            .is('superseded_by', null);
          if (error) throw new Error('Knowledge source allowance could not be verified.');
          return Number(count || 0);
        },
      },
    });
    if (!entCheck.allowed) return entCheck.response;
    if (fileBase64) {
      const approxBytes = Math.ceil((String(fileBase64).length * 3) / 4);
      if (approxBytes > entCheck.entitlements.limits.max_upload_mb * BYTES_PER_MB) {
        return NextResponse.json(
          { error: `Upload exceeds your plan maximum of ${entCheck.entitlements.limits.max_upload_mb} MB.` },
          { status: 413 },
        );
      }
    }

    let parsedContent = content || '';
    let extractedMetadata: Record<string, any> = {};

    // 1. Process based on documentType
    if (documentType === 'url') {
      if (!sourceUrl) {
        return NextResponse.json({ error: 'sourceUrl is required for URL document ingestion.' }, { status: 400 });
      }
      try {
        const parsed = await DocumentParser.parseUrl(sourceUrl, title);
        parsedContent = parsed.content;
        extractedMetadata = parsed.metadata || {};
      } catch (urlErr: any) {
        return NextResponse.json({ error: `URL Ingestion Error: ${urlErr.message}` }, { status: 422 });
      }
    } else if (documentType === 'pdf') {
      if (fileBase64) {
        try {
          const buffer = Buffer.from(fileBase64, 'base64');
          const parsed = await DocumentParser.parsePdf(buffer, title);
          parsedContent = parsed.content;
        } catch (pdfErr: any) {
          return NextResponse.json({ error: `PDF Ingestion Error: ${pdfErr.message}` }, { status: 422 });
        }
      }
    } else if (documentType === 'docx') {
      if (fileBase64) {
        try {
          const buffer = Buffer.from(fileBase64, 'base64');
          const parsed = await DocumentParser.parseDocx(buffer, title);
          parsedContent = parsed.content;
        } catch (docxErr: any) {
          return NextResponse.json({ error: `DOCX Ingestion Error: ${docxErr.message}` }, { status: 422 });
        }
      }
    } else {
      // Text or FAQ
      if (parsedContent) {
        const parsed = DocumentParser.parseText(parsedContent, title);
        parsedContent = parsed.content;
      }
    }

    if (!parsedContent || parsedContent.trim().length === 0) {
      return NextResponse.json(
        { error: 'Document contains no readable text content to index.' },
        { status: 400 }
      );
    }

    // 2. Ingest into Multi-Tenant RAG
    const document = {
      userId,
      organizationId: hasWorkspace ? organizationId : null,
      title,
      documentType,
      content: parsedContent,
      sourceUrl,
      metadata: extractedMetadata,
    };
    if (hasWorkspace) {
      try {
        const receipt = await storeWorkspaceKnowledge({
          ...document, organizationId, correlationId, requestId, audience, publish: publication === 'publish',
        });
        return NextResponse.json({
          success: true,
          ...receipt,
          message: receipt.sourceStatus === 'draft' ? 'Knowledge draft saved.' : 'Knowledge source saved.',
        });
      } catch (error) {
        return knowledgePublicationError(error, correlationId);
      }
    }
    const { documentId, chunkCount } = await MultiTenantRAG.ingestDocument(document);

    return NextResponse.json({
      success: true,
      documentId,
      chunkCount,
      message: `Document "${title}" successfully ingested and indexed into ${chunkCount} chunks.`,
    });
  } catch (err: unknown) {
    console.error('[API /api/knowledge/ingest error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to ingest knowledge document') },
      { status: 500 }
    );
  }
}
