import crypto from 'crypto';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, resolveValidOrganizationId } from '@/lib/crm/organizationHelper';
import { CrmService } from '@/lib/crm/crmService';

export interface BookingPaymentLinkRecord {
  id: string;
  organizationId: string;
  appointmentId?: string | null;
  leadId?: string | null;
  orderId?: string | null;
  token: string;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  serviceName: string;
  amountEur: number;
  currency: string;
  status: 'pending' | 'paid' | 'cancelled' | 'expired';
  payUrl: string;
  paidAt?: string | null;
  createdAt: string;
}

const inMemoryPaymentLinks = new Map<string, BookingPaymentLinkRecord>();
const dbBackedTokens = new Set<string>();

export class BookingPaymentService {
  static clearInMemory(): void {
    inMemoryPaymentLinks.clear();
    dbBackedTokens.clear();
  }

  static buildPayUrl(token: string): string {
    const appUrl = (
      process.env.APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://starx-flow.runs-on.dev'
    ).replace(/\/+$/, '');
    return `${appUrl}/pay/${token}`;
  }

  static async createPaymentLink(params: {
    userId: string;
    organizationId?: string | null;
    appointmentId?: string | null;
    leadId?: string | null;
    customerName: string;
    customerEmail?: string | null;
    customerPhone?: string | null;
    serviceName: string;
    amountEur: number;
  }): Promise<BookingPaymentLinkRecord> {
    const token = crypto.randomBytes(16).toString('hex');
    const payUrl = this.buildPayUrl(token);
    const nowIso = new Date().toISOString();
    const safeAmount = Math.max(0, Number(params.amountEur || 0));

    const validOrgId = await resolveValidOrganizationId(params.userId, params.organizationId);
    const effectiveOrg = validOrgId || params.organizationId || params.userId;

    let createdOrderId: string | null = null;
    if (isSupabaseAdminConfigured && isValidUuid(params.userId)) {
      try {
        const { data: orderRow } = await supabaseAdmin
          .from('orders')
          .insert({
            user_id: params.userId,
            organization_id: validOrgId || null,
            lead_id: isValidUuid(params.leadId) ? params.leadId : null,
            order_number: `SX-DEP-${token.slice(0, 6).toUpperCase()}`,
            customer_name: params.customerName,
            customer_phone: params.customerPhone || null,
            customer_email: params.customerEmail || null,
            status: 'pending',
            payment_status: 'unpaid',
            total_amount: safeAmount,
            currency: 'EUR',
            items: [{ name: params.serviceName, quantity: 1, price: safeAmount }],
            invoice_url: payUrl,
          })
          .select('id')
          .single();
        if (orderRow?.id) createdOrderId = orderRow.id;
      } catch {
        // Non-blocking order link
      }
    }

    const record: BookingPaymentLinkRecord = {
      id: crypto.randomUUID(),
      organizationId: effectiveOrg,
      appointmentId: params.appointmentId || null,
      leadId: params.leadId || null,
      orderId: createdOrderId,
      token,
      customerName: params.customerName,
      customerEmail: params.customerEmail || null,
      customerPhone: params.customerPhone || null,
      serviceName: params.serviceName,
      amountEur: safeAmount,
      currency: 'EUR',
      status: 'pending',
      payUrl,
      createdAt: nowIso,
    };

    if (isSupabaseAdminConfigured && isValidUuid(effectiveOrg)) {
      try {
        const { data: inserted } = await supabaseAdmin
          .from('booking_payment_links')
          .insert({
            organization_id: effectiveOrg,
            appointment_id: isValidUuid(params.appointmentId) ? params.appointmentId : null,
            lead_id: isValidUuid(params.leadId) ? params.leadId : null,
            order_id: isValidUuid(createdOrderId) ? createdOrderId : null,
            token,
            customer_name: params.customerName,
            customer_email: params.customerEmail || null,
            customer_phone: params.customerPhone || null,
            service_name: params.serviceName,
            amount_eur: safeAmount,
            currency: 'EUR',
            status: 'pending',
            checkout_url: payUrl,
          })
          .select('id, created_at')
          .single();

        if (inserted) {
          record.id = inserted.id;
          record.createdAt = inserted.created_at;
          dbBackedTokens.add(token);
        }
        if (isValidUuid(params.appointmentId)) {
          await supabaseAdmin
            .from('appointments')
            .update({ deposit_amount_eur: safeAmount, payment_status: 'pending', booking_token: token })
            .eq('id', params.appointmentId);
        }
      } catch {
        // Fallback preserved in memory
      }
    }

    inMemoryPaymentLinks.set(token, record);
    return record;
  }

  static async getPaymentLink(token: string): Promise<BookingPaymentLinkRecord | null> {
    const clean = token.trim();
    if (inMemoryPaymentLinks.has(clean)) {
      return inMemoryPaymentLinks.get(clean) || null;
    }

    if (!isSupabaseAdminConfigured || !clean) return null;
    const { data } = await supabaseAdmin
      .from('booking_payment_links')
      .select('*')
      .eq('token', clean)
      .maybeSingle();

    if (!data) return null;
    dbBackedTokens.add(clean);
    return {
      id: data.id,
      organizationId: data.organization_id,
      appointmentId: data.appointment_id,
      leadId: data.lead_id,
      orderId: data.order_id,
      token: data.token,
      customerName: data.customer_name,
      customerEmail: data.customer_email,
      customerPhone: data.customer_phone,
      serviceName: data.service_name,
      amountEur: Number(data.amount_eur || 0),
      currency: data.currency || 'EUR',
      status: data.status,
      payUrl: data.checkout_url || this.buildPayUrl(data.token),
      paidAt: data.paid_at,
      createdAt: data.created_at,
    };
  }

  static async confirmPayment(
    token: string
  ): Promise<{
    success: boolean;
    alreadyPaid?: boolean;
    link?: BookingPaymentLinkRecord;
    errorCode?: 'NOT_FOUND' | 'INVALID_STATE';
    error?: string;
  }> {
    const clean = token.trim();
    const link = await this.getPaymentLink(clean);
    if (!link) return { success: false, errorCode: 'NOT_FOUND', error: 'Payment link not found' };
    if (link.status === 'cancelled' || link.status === 'expired') {
      return { success: false, errorCode: 'INVALID_STATE', error: `Payment link is ${link.status}` };
    }
    if (link.status === 'paid') {
      return { success: true, alreadyPaid: true, link };
    }

    const paidAt = new Date().toISOString();

    if (isSupabaseAdminConfigured && dbBackedTokens.has(clean) && isValidUuid(link.id)) {
      const { data: claimed } = await supabaseAdmin
        .from('booking_payment_links')
        .update({ status: 'paid', paid_at: paidAt, updated_at: paidAt })
        .eq('token', clean)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();

      if (!claimed) {
        const refreshed = await this.getPaymentLink(clean);
        if (refreshed?.status === 'paid') {
          inMemoryPaymentLinks.set(clean, refreshed);
          return { success: true, alreadyPaid: true, link: refreshed };
        }
        return { success: false, errorCode: 'INVALID_STATE', error: 'Payment link could not be settled' };
      }

      if (isValidUuid(link.orderId)) {
        await supabaseAdmin
          .from('orders')
          .update({ payment_status: 'paid', status: 'completed', updated_at: paidAt })
          .eq('id', link.orderId);
      }

      if (isValidUuid(link.appointmentId)) {
        await supabaseAdmin
          .from('appointments')
          .update({ payment_status: 'paid', status: 'confirmed', updated_at: paidAt })
          .eq('id', link.appointmentId);
      }

      if (isValidUuid(link.organizationId) && isValidUuid(link.leadId)) {
        await CrmService.advanceLeadOnEvent({
          organizationId: link.organizationId,
          leadId: link.leadId,
          event: 'order_created',
          title: `Paid EUR ${link.amountEur} for ${link.serviceName}`,
          body: `Booking deposit settled online (${clean.slice(0, 8)}).`,
        }).catch(() => {});
      }
    }

    link.status = 'paid';
    link.paidAt = paidAt;
    inMemoryPaymentLinks.set(clean, link);

    return { success: true, alreadyPaid: false, link };
  }
}
