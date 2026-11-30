import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

export const BOOKING_DEPOSIT_UNAVAILABLE_MESSAGE =
  'Online booking payments are unavailable. Contact the business for payment options.';

export class BookingPaymentService {
  static async getPaymentLink(token: string) {
    if (!isSupabaseAdminConfigured || !token) return null;

    const { data, error } = await supabaseAdmin
      .from('booking_payment_links')
      .select('service_name, amount_eur, currency, status')
      .eq('token', token)
      .maybeSingle();

    if (error) throw new Error('Unable to load deposit link');
    if (!data) return null;

    return {
      serviceName: data.service_name,
      amountEur: Number(data.amount_eur),
      currency: data.currency,
      status: data.status === 'cancelled' || data.status === 'expired' ? 'inactive' : 'unavailable',
    };
  }
}
