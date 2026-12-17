import { createHash } from 'node:crypto';
import { z } from 'zod';
import { mapPermissionsToAllowedTools } from '@/lib/ai/agentFleetService';
import type { ToolExecutionContext } from '@/lib/ai/tools/toolExecutor';
import type { ToolName } from '@/lib/ai/tools/schemas';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import { CredentialEncryption } from '@/lib/security/encryption';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const snapshotSchema = z.strictObject({
  version: z.literal(1),
  organizationId: z.uuid(),
  actionId: z.uuid(),
  actionName: z.string(),
  requestedBy: z.uuid(),
  planId: z.uuid().nullable(),
  agentId: z.uuid().nullable(),
  sessionType: z.enum(['customer', 'staff', 'system']),
  allowedTools: z.array(z.string()).optional(),
  requiresConsent: z.boolean(),
  params: z.record(z.string(), z.unknown()),
  conversationId: z.uuid().optional(),
  leadId: z.uuid().nullable().optional(),
  bookingTimezone: z.string().optional(),
});

export type ApprovalSnapshot = z.infer<typeof snapshotSchema>;

export function actionSnapshotDigest(params: Record<string, unknown>, actionName: string) {
  return createHash('sha256').update(JSON.stringify({ actionName, params })).digest('hex');
}

export function sealApprovalSnapshot(input: ApprovalSnapshot) {
  const snapshot = snapshotSchema.parse(input);
  const text = JSON.stringify(snapshot);
  if (Buffer.byteLength(text, 'utf8') > 16_000) throw new Error('Approval payload is too large.');
  return CredentialEncryption.encrypt(text);
}

export function unsealApprovalSnapshot(encrypted: string | null) {
  if (!encrypted?.startsWith('enc:v1:')) return null;
  const parsed = snapshotSchema.safeParse(CredentialEncryption.tryDecrypt(encrypted));
  return parsed.success ? parsed.data : null;
}

export async function revalidateApprovalSnapshot(snapshot: ApprovalSnapshot): Promise<ToolExecutionContext | null> {
  if (snapshot.requiresConsent || snapshot.allowedTools && !snapshot.allowedTools.includes(snapshot.actionName)) return null;
  if (snapshot.sessionType === 'customer' && !snapshot.conversationId) return null;
  const entitlements = await loadOrganizationEntitlements(snapshot.organizationId, { requireConfirmedRead: true });
  if (entitlements.isReadOnly) return null;

  const context: ToolExecutionContext = {
    organizationId: snapshot.organizationId,
    userId: snapshot.requestedBy,
    conversationId: snapshot.conversationId,
    leadId: snapshot.leadId,
    bookingTimezone: snapshot.bookingTimezone,
    actorType: snapshot.sessionType === 'staff' ? 'staff' : 'ai_agent',
  };
  if (snapshot.agentId) {
    const { data, error } = await supabaseAdmin.from('agents').select('permissions,is_active')
      .eq('organization_id', snapshot.organizationId).eq('id', snapshot.agentId).maybeSingle();
    if (error || !data || data.is_active !== true || !Array.isArray(data.permissions)) return null;
    const tools = mapPermissionsToAllowedTools(data.permissions);
    if (tools && !tools.includes(snapshot.actionName as ToolName)) return null;
  }
  if (snapshot.conversationId) {
    const { data, error } = await supabaseAdmin.from('conversations')
      .select('control_mode,status,lead_id,customer_phone,customer_email')
      .eq('organization_id', snapshot.organizationId).eq('id', snapshot.conversationId).maybeSingle();
    if (error || !data || data.control_mode === 'human' || data.status === 'human_takeover'
      || snapshot.leadId && snapshot.leadId !== data.lead_id) return null;
    context.leadId = data.lead_id;
    context.customerPhone = data.customer_phone;
    context.customerEmail = data.customer_email;
  }
  if (snapshot.actionName === 'bookAppointment') {
    context.bookingRequest = {
      key: 'approval:' + snapshot.actionId,
      digest: actionSnapshotDigest(snapshot.params, snapshot.actionName),
    };
  }
  return context;
}
