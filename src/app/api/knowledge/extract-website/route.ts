import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { WebsiteKnowledgeExtractor } from '@/lib/rag/websiteExtractor';
import { MultiTenantRAG } from '@/lib/rag/multiTenantRAG';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { resolveCorrelationId } from '@/lib/sxie/http/apiContract';
import { knowledgePublicationError, storeWorkspaceKnowledge } from '@/lib/sxie/knowledge/publication';

const PreviewSchema = z
  .object({
    action: z.literal('preview'),
    url: z.string().trim().min(4).max(400),
    maxPages: z.number().int().min(1).max(8).optional().default(5),
  })
  .strict();

const CommitDraftSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    documentType: z.enum(['url', 'text', 'faq']).default('url'),
    sourceUrl: z.string().trim().max(500).optional(),
    content: z.string().trim().min(20).max(40000),
    category: z.string().trim().max(40).optional(),
    requestId: z.uuid().optional(),
  })
  .strict();

const CommitSchema = z
  .object({
    action: z.literal('commit'),
    rootUrl: z.string().trim().max(500).optional(),
    drafts: z.array(CommitDraftSchema).min(1).max(10),
    applyProfileUpdates: z.boolean().optional().default(false),
    profileUpdates: z
      .object({
        description: z.string().trim().max(1000).optional(),
        contactEmail: z.string().trim().max(160).optional(),
        contactPhone: z.string().trim().max(60).optional(),
        faqs: z
          .array(
            z.object({
              question: z.string().trim().min(4).max(300),
              answer: z.string().trim().min(4).max(1200),
            })
          )
          .max(15)
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const RequestSchema = z.discriminatedUnion('action', [PreviewSchema, CommitSchema]);

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const userId = auth.session.user.id;
    const organizationId = auth.session.organizationId || userId;
    const hasWorkspace = auth.session.memberships?.some((membership) => membership.organization_id === organizationId);
    const entCheck = await enforceEntitlement({
      organizationId,
      userId,
      category: 'file_uploads_per_min',
      requireWriteAccess: true,
      requireConfirmedRead: Boolean(hasWorkspace),
    });
    if (!entCheck.allowed) return entCheck.response;

    const rawBody = await req.json().catch(() => null);
    const parsed = RequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid website extraction payload');
    }

    if (parsed.data.action === 'preview') {
      try {
        const preview = await WebsiteKnowledgeExtractor.extractPreview({
          url: parsed.data.url,
          maxPages: parsed.data.maxPages,
        });
        return NextResponse.json({ success: true, preview });
      } catch (err: any) {
        const msg = String(err?.message || 'Could not extract website content');
        const isSecurityOrValidation =
          msg.includes('SSRF protection') ||
          msg.includes('Invalid URL') ||
          msg.includes('protocol') ||
          msg.includes('Unsupported content') ||
          msg.includes('insufficient extractable') ||
          msg.includes('Failed to fetch URL') ||
          msg.includes('timed out');
        return apiErrorResponse(isSecurityOrValidation ? 422 : 500, 'EXTRACTION_ERROR', msg);
      }
    }

    // Commit reviewed drafts to Knowledge Base
    const { drafts, rootUrl, applyProfileUpdates, profileUpdates } = parsed.data;
    for (const draft of drafts) {
      if (
        evaluateProhibitedSexualContent(draft.title).blocked ||
        evaluateProhibitedSexualContent(draft.content).blocked
      ) {
        return apiErrorResponse(
          400,
          'POLICY_VIOLATION',
          'Extracted content contains policy-prohibited wording and cannot be indexed.'
        );
      }
    }

    const createdDocuments: Array<{ documentId: string; title: string; chunkCount: number }> = [];
    const correlationId = resolveCorrelationId(req);
    for (const draft of drafts) {
      const document = {
        userId,
        title: draft.title,
        documentType: draft.documentType,
        content: draft.content,
        sourceUrl: draft.sourceUrl || rootUrl,
        metadata: {
          extractedFromWebsite: true,
          extractionRootUrl: rootUrl || draft.sourceUrl || null,
          extractionCategory: draft.category || 'page',
        },
      };
      let ingested;
      try {
        ingested = hasWorkspace
          ? await storeWorkspaceKnowledge({ ...document, organizationId, correlationId, publish: true, requestId: draft.requestId })
          : await MultiTenantRAG.ingestDocument({ ...document, organizationId: null });
      } catch (error) {
        return knowledgePublicationError(error, correlationId);
      }
      createdDocuments.push({
        documentId: ingested.documentId,
        title: draft.title,
        chunkCount: ingested.chunkCount,
      });
    }

    let updatedProfile: Awaited<ReturnType<typeof BusinessProfileService.updateProfile>> | null = null;
    if (applyProfileUpdates && profileUpdates) {
      const existing = await BusinessProfileService.getProfile(organizationId, userId);
      const nextFaqs = Array.isArray(profileUpdates.faqs) && profileUpdates.faqs.length > 0
        ? Array.from(
            new Map(
              [...existing.faqs, ...profileUpdates.faqs].map((f) => [f.question.toLowerCase(), f])
            ).values()
          ).slice(0, 50)
        : existing.faqs;

      updatedProfile = await BusinessProfileService.updateProfile(
        organizationId,
        {
          ...(profileUpdates.description && (!existing.description || existing.description.endsWith('AI Receptionist & Customer Operations'))
            ? { description: profileUpdates.description }
            : {}),
          ...(profileUpdates.contactEmail && !existing.contactEmail
            ? { contactEmail: profileUpdates.contactEmail }
            : {}),
          ...(profileUpdates.contactPhone && !existing.contactPhone
            ? { contactPhone: profileUpdates.contactPhone }
            : {}),
          faqs: nextFaqs,
        },
        {
          requirePersistence: process.env.NODE_ENV === 'production',
          userId,
        }
      );
    }

    return NextResponse.json(
      {
        success: true,
        ingestedCount: createdDocuments.length,
        documents: createdDocuments,
        profileUpdated: Boolean(updatedProfile),
      },
      { status: 201 }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to extract website knowledge');
  }
}
