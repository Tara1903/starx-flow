import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { MultiTenantRAG } from '@/lib/rag/multiTenantRAG';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { isValidUuid } from '@/lib/crm/organizationHelper';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId;
    const hasWorkspace = auth.session.memberships?.some((membership) => membership.organization_id === orgId);
    const canManage = auth.session.role === 'owner' || auth.session.role === 'admin';

    const baseQuery = supabaseAdmin
      .from('knowledge_documents')
      .select('id, user_id, organization_id, title, document_type, source_url, content, chunks_count, status, source_status, version, superseded_by, publication_audience, metadata, created_at, updated_at')
      .order('created_at', { ascending: false });

    const scoped = hasWorkspace
      ? baseQuery.eq('organization_id', orgId)
      : baseQuery.eq('user_id', userId).is('organization_id', null);
    const { data: docs, error } = await (canManage ? scoped : scoped.eq('source_status', 'active').is('superseded_by', null));

    if (error) {
      throw error;
    }

    return NextResponse.json({ documents: docs || [], canManagePublication: Boolean(canManage && hasWorkspace) });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to load knowledge documents') },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.organizationId;
    const hasWorkspace = auth.session.memberships?.some((membership) => membership.organization_id === orgId);
    const { searchParams } = new URL(req.url);
    const documentId = searchParams.get('id')?.trim();

    if (!isValidUuid(documentId)) {
      return NextResponse.json({ error: 'A valid document ID is required' }, { status: 400 });
    }

    // Verify ownership/org access by deleting the tenant-scoped document row first
    const deleteDocQuery = supabaseAdmin.from('knowledge_documents').delete().eq('id', documentId);
    const { data: deletedDoc, error: docErr } = await (hasWorkspace
      ? deleteDocQuery.eq('organization_id', orgId)
      : deleteDocQuery.eq('user_id', userId).is('organization_id', null)
    )
      .select('id')
      .maybeSingle();

    if (docErr) {
      return NextResponse.json(
        { error: sanitizeClientError(docErr, 'Failed to remove knowledge document') },
        { status: 500 }
      );
    }

    if (!deletedDoc) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    MultiTenantRAG.forgetCachedDocument(documentId);

    return NextResponse.json({ success: true, message: 'Document and vectorized chunks removed' });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to delete knowledge document') },
      { status: 500 }
    );
  }
}
