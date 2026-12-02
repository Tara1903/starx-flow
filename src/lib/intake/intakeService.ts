/**
 * StarX-Flow Digital Waivers & Health Intake Service
 * Manages versioned waiver/intake templates, appointment-linked tokenized requests,
 * AES-256-GCM encrypted customer submissions, retention policies, and audit trails.
 * Special-category health responses are encrypted at rest and strictly excluded from
 * AI prompts, analytics, marketing segmentation, offline caches, and ordinary logs.
 */

import crypto from 'node:crypto';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { CredentialEncryption } from '../security/encryption';
import { isValidUuid } from '../crm/organizationHelper';

export interface IntakeFieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'boolean' | 'select' | 'date';
  required?: boolean;
  sensitiveHealth?: boolean;
  options?: string[];
}

export interface IntakeTemplateRecord {
  id: string;
  organizationId: string;
  slug: string;
  title: string;
  description: string | null;
  category: 'waiver' | 'health_intake' | 'consent';
  version: number;
  isActive: boolean;
  requiresSignature: boolean;
  containsHealthData: boolean;
  retentionDays: number;
  fields: IntakeFieldDefinition[];
  consentText: string;
  createdAt: string;
}

export interface IntakeRequestRecord {
  id: string;
  organizationId: string;
  templateId: string;
  templateVersion: number;
  appointmentId: string | null;
  leadId: string | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  status: 'pending' | 'submitted' | 'expired' | 'revoked';
  expiresAt: string;
  submittedAt: string | null;
  createdAt: string;
  templateTitle?: string;
  templateCategory?: string;
  containsHealthData?: boolean;
  submissionId?: string | null;
}

export function hashIntakeToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export class HealthIntakeDisabledError extends Error {
  constructor() {
    super('Health intake is unavailable. Contact the business directly.');
  }
}

function assertHealthIntakeAllowed(template: { contains_health_data?: boolean; category?: string }) {
  if ((template.contains_health_data || template.category === 'health_intake') &&
      process.env.ENABLE_HEALTH_INTAKE !== 'true') {
    throw new HealthIntakeDisabledError();
  }
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'intake-form'
  );
}

export class IntakeService {
  static async recordAudit(params: {
    organizationId: string;
    requestId?: string | null;
    submissionId?: string | null;
    actorType: 'staff' | 'customer' | 'system';
    actorId?: string | null;
    action:
      | 'template_created'
      | 'request_issued'
      | 'submission_received'
      | 'submission_viewed'
      | 'submission_erased'
      | 'retention_purged';
    metadata?: Record<string, unknown>;
  }): Promise<boolean> {
    if (!isSupabaseAdminConfigured || !isValidUuid(params.organizationId)) return false;
    try {
      const { error } = await supabaseAdmin.from('intake_audit_logs').insert({
        organization_id: params.organizationId,
        request_id: params.requestId || null,
        submission_id: params.submissionId || null,
        actor_type: params.actorType,
        actor_id: params.actorId || null,
        action: params.action,
        metadata: params.metadata || {},
      });
      return !error;
    } catch {
      return false;
    }
  }

  static async listTemplates(organizationId: string): Promise<IntakeTemplateRecord[]> {
    if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) return [];
    const { data, error } = await supabaseAdmin
      .from('intake_templates')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error || !Array.isArray(data)) return [];
    return data.map((row: any) => ({
      id: String(row.id),
      organizationId: String(row.organization_id),
      slug: String(row.slug),
      title: String(row.title),
      description: row.description ? String(row.description) : null,
      category: row.category,
      version: Number(row.version || 1),
      isActive: row.is_active !== false,
      requiresSignature: row.requires_signature !== false,
      containsHealthData: Boolean(row.contains_health_data),
      retentionDays: Number(row.retention_days || 365),
      fields: Array.isArray(row.fields) ? row.fields : [],
      consentText: String(row.consent_text || ''),
      createdAt: String(row.created_at),
    }));
  }

  static async createTemplateVersion(params: {
    organizationId: string;
    userId: string;
    title: string;
    slug?: string;
    description?: string | null;
    category: 'waiver' | 'health_intake' | 'consent';
    requiresSignature?: boolean;
    containsHealthData?: boolean;
    retentionDays?: number;
    fields: IntakeFieldDefinition[];
    consentText: string;
  }): Promise<IntakeTemplateRecord> {
    const slug = slugify(params.slug || params.title);

    const { data: latest } = await supabaseAdmin
      .from('intake_templates')
      .select('version')
      .eq('organization_id', params.organizationId)
      .eq('slug', slug)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = Number(latest?.version || 0) + 1;
    const containsHealth =
      Boolean(params.containsHealthData) ||
      params.category === 'health_intake' ||
      params.fields.some((f) => Boolean(f.sensitiveHealth));

    // Mark prior versions inactive when publishing a new version of the same slug
    if (nextVersion > 1) {
      await supabaseAdmin
        .from('intake_templates')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('organization_id', params.organizationId)
        .eq('slug', slug);
    }

    const { data, error } = await supabaseAdmin
      .from('intake_templates')
      .insert({
        organization_id: params.organizationId,
        slug,
        title: params.title.trim(),
        description: params.description?.trim() || null,
        category: params.category,
        version: nextVersion,
        is_active: true,
        requires_signature: params.requiresSignature !== false,
        contains_health_data: containsHealth,
        retention_days: Math.min(3650, Math.max(1, Number(params.retentionDays || 365))),
        fields: params.fields,
        consent_text: params.consentText.trim(),
        created_by: isValidUuid(params.userId) ? params.userId : null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create intake template');
    }

    await this.recordAudit({
      organizationId: params.organizationId,
      actorType: 'staff',
      actorId: params.userId,
      action: 'template_created',
      metadata: { templateId: data.id, slug, version: nextVersion, containsHealthData: containsHealth },
    });

    return {
      id: String(data.id),
      organizationId: String(data.organization_id),
      slug: String(data.slug),
      title: String(data.title),
      description: data.description ? String(data.description) : null,
      category: data.category,
      version: Number(data.version),
      isActive: Boolean(data.is_active),
      requiresSignature: Boolean(data.requires_signature),
      containsHealthData: Boolean(data.contains_health_data),
      retentionDays: Number(data.retention_days),
      fields: Array.isArray(data.fields) ? data.fields : [],
      consentText: String(data.consent_text),
      createdAt: String(data.created_at),
    };
  }

  static async listRequests(organizationId: string): Promise<IntakeRequestRecord[]> {
    if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) return [];
    const [{ data: reqRows }, { data: tplRows }, { data: subRows }] = await Promise.all([
      supabaseAdmin
        .from('intake_requests')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(100),
      supabaseAdmin
        .from('intake_templates')
        .select('id, title, category, contains_health_data')
        .eq('organization_id', organizationId)
        .limit(200),
      supabaseAdmin
        .from('intake_submissions')
        .select('id, request_id, erased_at')
        .eq('organization_id', organizationId)
        .limit(200),
    ]);

    const tplMap = new Map<string, any>();
    for (const t of tplRows || []) {
      tplMap.set(String(t.id), t);
    }
    const subMap = new Map<string, string>();
    for (const s of subRows || []) {
      if (!s.erased_at) subMap.set(String(s.request_id), String(s.id));
    }

    return (reqRows || []).map((r: any) => {
      const tpl = tplMap.get(String(r.template_id));
      return {
        id: String(r.id),
        organizationId: String(r.organization_id),
        templateId: String(r.template_id),
        templateVersion: Number(r.template_version),
        appointmentId: r.appointment_id ? String(r.appointment_id) : null,
        leadId: r.lead_id ? String(r.lead_id) : null,
        customerName: String(r.customer_name),
        customerEmail: r.customer_email ? String(r.customer_email) : null,
        customerPhone: r.customer_phone ? String(r.customer_phone) : null,
        status: r.status,
        expiresAt: String(r.expires_at),
        submittedAt: r.submitted_at ? String(r.submitted_at) : null,
        createdAt: String(r.created_at),
        templateTitle: tpl?.title ? String(tpl.title) : undefined,
        templateCategory: tpl?.category ? String(tpl.category) : undefined,
        containsHealthData: Boolean(tpl?.contains_health_data),
        submissionId: subMap.get(String(r.id)) || null,
      };
    });
  }

  static async createRequest(params: {
    organizationId: string;
    userId: string;
    templateId: string;
    appointmentId?: string | null;
    leadId?: string | null;
    customerName: string;
    customerEmail?: string | null;
    customerPhone?: string | null;
    expiresInHours?: number;
  }): Promise<{ request: IntakeRequestRecord; token: string; intakePath: string }> {
    const { data: template, error: tplErr } = await supabaseAdmin
      .from('intake_templates')
      .select('id, version, title, category, contains_health_data')
      .eq('id', params.templateId)
      .eq('organization_id', params.organizationId)
      .maybeSingle();

    if (tplErr || !template) {
      throw new Error('Intake template not found in selected workspace');
    }
    assertHealthIntakeAllowed(template);

    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = hashIntakeToken(rawToken);
    const expiresAt = new Date(
      Date.now() + Math.min(720, Math.max(1, params.expiresInHours ?? 168)) * 3600 * 1000
    ).toISOString();

    const { data, error } = await supabaseAdmin
      .from('intake_requests')
      .insert({
        organization_id: params.organizationId,
        template_id: template.id,
        template_version: template.version,
        appointment_id: params.appointmentId || null,
        lead_id: params.leadId || null,
        customer_name: params.customerName.trim(),
        customer_email: params.customerEmail?.trim() || null,
        customer_phone: params.customerPhone?.trim() || null,
        token_hash: tokenHash,
        status: 'pending',
        expires_at: expiresAt,
        created_by: isValidUuid(params.userId) ? params.userId : null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create intake request');
    }

    await this.recordAudit({
      organizationId: params.organizationId,
      requestId: data.id,
      actorType: 'staff',
      actorId: params.userId,
      action: 'request_issued',
      metadata: {
        templateId: template.id,
        templateVersion: template.version,
        appointmentId: params.appointmentId || null,
        leadId: params.leadId || null,
      },
    });

    return {
      token: rawToken,
      intakePath: `/intake/${rawToken}`,
      request: {
        id: String(data.id),
        organizationId: String(data.organization_id),
        templateId: String(data.template_id),
        templateVersion: Number(data.template_version),
        appointmentId: data.appointment_id ? String(data.appointment_id) : null,
        leadId: data.lead_id ? String(data.lead_id) : null,
        customerName: String(data.customer_name),
        customerEmail: data.customer_email ? String(data.customer_email) : null,
        customerPhone: data.customer_phone ? String(data.customer_phone) : null,
        status: data.status,
        expiresAt: String(data.expires_at),
        submittedAt: null,
        createdAt: String(data.created_at),
        templateTitle: String(template.title),
        templateCategory: String(template.category),
        containsHealthData: Boolean(template.contains_health_data),
      },
    };
  }

  static async getPublicRequestByToken(rawToken: string) {
    if (!isSupabaseAdminConfigured || !rawToken || rawToken.length < 16) return null;
    const tokenHash = hashIntakeToken(rawToken);
    const { data, error } = await supabaseAdmin
      .from('intake_requests')
      .select('id, organization_id, template_id, template_version, customer_name, status, expires_at, submitted_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (error || !data) return null;
    const { data: tpl } = await supabaseAdmin
      .from('intake_templates')
      .select('id, title, description, category, requires_signature, contains_health_data, fields, consent_text')
      .eq('id', data.template_id)
      .eq('organization_id', data.organization_id)
      .eq('version', data.template_version)
      .maybeSingle();
    if (!tpl) return null;
    assertHealthIntakeAllowed(tpl);

    const expired = Date.parse(data.expires_at) < Date.now();

    return {
      requestId: String(data.id),
      customerName: String(data.customer_name),
      status: expired && data.status === 'pending' ? 'expired' : String(data.status),
      expiresAt: String(data.expires_at),
      submittedAt: data.submitted_at ? String(data.submitted_at) : null,
      template: {
        id: String(data.template_id),
        version: Number(data.template_version),
        title: String(tpl.title || 'Digital Intake & Waiver'),
        description: tpl.description ? String(tpl.description) : null,
        category: String(tpl.category || 'waiver'),
        requiresSignature: tpl.requires_signature !== false,
        containsHealthData: Boolean(tpl.contains_health_data),
        fields: Array.isArray(tpl.fields) ? (tpl.fields as IntakeFieldDefinition[]) : [],
        consentText: String(tpl.consent_text || ''),
      },
    };
  }

  static async submitPublicIntake(params: {
    rawToken: string;
    responses: Record<string, string | boolean>;
    consentAcknowledged: boolean;
    signatureValue: string;
    signatureType?: 'typed_attestation' | 'drawn_svg';
  }): Promise<{ submissionId: string; signedAt: string }> {
    if (!params.consentAcknowledged) {
      throw new Error('Explicit consent acknowledgment is required.');
    }

    const tokenHash = hashIntakeToken(params.rawToken);
    const { data: reqRow, error: reqErr } = await supabaseAdmin
      .from('intake_requests')
      .select('*')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (reqErr || !reqRow) {
      throw new Error('Intake link not found.');
    }
    if (reqRow.status === 'submitted') {
      throw new Error('This intake form has already been submitted.');
    }
    if (reqRow.status !== 'pending' || Date.parse(reqRow.expires_at) < Date.now()) {
      throw new Error('This intake link has expired or been revoked.');
    }

    const { data: tpl, error: tplErr } = await supabaseAdmin
      .from('intake_templates')
      .select('id, version, category, requires_signature, contains_health_data, retention_days, fields, consent_text')
      .eq('id', reqRow.template_id)
      .eq('organization_id', reqRow.organization_id)
      .eq('version', reqRow.template_version)
      .maybeSingle();

    if (tplErr || !tpl) {
      throw new Error('Associated intake template could not be loaded.');
    }
    assertHealthIntakeAllowed(tpl);

    const fields: IntakeFieldDefinition[] = Array.isArray(tpl.fields) ? tpl.fields : [];
    if (Object.keys(params.responses).some(key => !fields.some(field => field.key === key))) {
      throw new Error('Intake responses contain an unknown field.');
    }
    for (const f of fields) {
      if (f.required) {
        const val = params.responses[f.key];
        if (val === undefined || val === null || String(val).trim() === '') {
          throw new Error(`Required field missing: ${f.label}`);
        }
      }
    }

    const cleanSig = params.signatureValue.trim();
    if (tpl?.requires_signature !== false && cleanSig.length < 2) {
      throw new Error('Signature or full legal name attestation is required.');
    }

    const encrypted = CredentialEncryption.encrypt({
      payload: JSON.stringify(params.responses),
    });
    const signedAt = new Date().toISOString();
    const retainDays = Math.min(3650, Math.max(1, Number(tpl?.retention_days || 365)));
    const retainUntil = new Date(Date.now() + retainDays * 86400 * 1000).toISOString();

    const { data: sub, error: subErr } = await supabaseAdmin
      .from('intake_submissions')
      .insert({
        request_id: reqRow.id,
        organization_id: reqRow.organization_id,
        template_id: reqRow.template_id,
        template_version: reqRow.template_version,
        appointment_id: reqRow.appointment_id,
        lead_id: reqRow.lead_id,
        encrypted_responses: encrypted,
        contains_health_data: Boolean(tpl?.contains_health_data),
        consent_acknowledged: true,
        consent_text_snapshot: String(tpl?.consent_text || ''),
        signature_type: params.signatureType || 'typed_attestation',
        signature_value: CredentialEncryption.encrypt({ signature: cleanSig.slice(0, 4000) }),
        signed_at: signedAt,
        retain_until: retainUntil,
      })
      .select('id')
      .single();

    if (subErr || !sub) {
      throw new Error(subErr?.message || 'Failed to persist intake submission');
    }

    await supabaseAdmin
      .from('intake_requests')
      .update({ status: 'submitted', submitted_at: signedAt })
      .eq('id', reqRow.id);

    await this.recordAudit({
      organizationId: reqRow.organization_id,
      requestId: reqRow.id,
      submissionId: sub.id,
      actorType: 'customer',
      action: 'submission_received',
      metadata: {
        templateVersion: reqRow.template_version,
        containsHealthData: Boolean(tpl?.contains_health_data),
      },
    });

    return { submissionId: String(sub.id), signedAt };
  }

  static async getDecryptedSubmission(params: {
    organizationId: string;
    actorId: string;
    submissionId: string;
  }) {
    const { data, error } = await supabaseAdmin
      .from('intake_submissions')
      .select('*, template:intake_templates(title, category, organization_id, version), request:intake_requests(customer_name, appointment_id, organization_id)')
      .eq('id', params.submissionId)
      .eq('organization_id', params.organizationId)
      .maybeSingle();

    if (error || !data || data.template?.organization_id !== params.organizationId ||
        data.request?.organization_id !== params.organizationId || data.template?.version !== data.template_version) return null;
    if (data.erased_at) {
      return {
        id: String(data.id),
        erased: true,
        erasedAt: String(data.erased_at),
        responses: null,
      };
    }

    if (!(Date.parse(data.retain_until) > Date.now())) return null;

    const audited = await this.recordAudit({
      organizationId: params.organizationId,
      requestId: data.request_id,
      submissionId: data.id,
      actorType: 'staff',
      actorId: params.actorId,
      action: 'submission_viewed',
      metadata: { containsHealthData: Boolean(data.contains_health_data) },
    });
    if (!audited) throw new Error('Could not audit access to this intake submission.');

    const encryptedResponses = String(data.encrypted_responses);
    if (!encryptedResponses.startsWith('enc:v1:')) throw new Error('Intake responses are not encrypted.');
    const decrypted = CredentialEncryption.decrypt<{ payload: string }>(encryptedResponses);
    const parsedResponses = JSON.parse(decrypted.payload) as Record<string, unknown>;
    const storedSignature = String(data.signature_value);
    const signatureValue = storedSignature.startsWith('enc:v1:')
      ? CredentialEncryption.decrypt<{ signature: string }>(storedSignature).signature
      : storedSignature;

    return {
      id: String(data.id),
      requestId: String(data.request_id),
      templateVersion: Number(data.template_version),
      templateTitle: (data as any).template?.title || 'Intake Form',
      templateCategory: (data as any).template?.category || 'waiver',
      containsHealthData: Boolean(data.contains_health_data),
      customerName: (data as any).request?.customer_name || 'Customer',
      appointmentId: data.appointment_id || (data as any).request?.appointment_id || null,
      consentAcknowledged: Boolean(data.consent_acknowledged),
      consentTextSnapshot: String(data.consent_text_snapshot),
      signatureType: String(data.signature_type),
      signatureValue,
      signedAt: String(data.signed_at),
      retainUntil: String(data.retain_until),
      responses: parsedResponses,
      erased: false,
    };
  }

  static async eraseSubmission(params: {
    organizationId: string;
    actorId: string;
    submissionId: string;
  }): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from('intake_submissions')
      .update({
        encrypted_responses: '[ERASED]',
        signature_value: '[ERASED]',
        erased_at: nowIso,
      })
      .eq('id', params.submissionId)
      .eq('organization_id', params.organizationId)
      .select('id, request_id')
      .maybeSingle();

    if (error || !data) return false;

    await this.recordAudit({
      organizationId: params.organizationId,
      requestId: data.request_id,
      submissionId: data.id,
      actorType: 'staff',
      actorId: params.actorId,
      action: 'submission_erased',
    });

    return true;
  }
}
