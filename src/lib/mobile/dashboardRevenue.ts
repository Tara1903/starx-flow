export type PaidOrderAmount = {
  payment_status: string | null;
  total_amount: number | string | null;
  currency: string | null;
  created_at: string | null;
};

export function summarizePaidOrderAmounts(orders: PaidOrderAmount[]) {
  const paidOrders = orders.filter(order => order.payment_status === 'paid');
  const totals = new Map<string, number>();
  for (const order of paidOrders) {
    const amount = Number(order.total_amount);
    if (!Number.isFinite(amount)) continue;
    const currency = /^[A-Z]{3}$/.test((order.currency || '').toUpperCase())
      ? (order.currency || '').toUpperCase()
      : 'UNKNOWN';
    totals.set(currency, Math.round(((totals.get(currency) || 0) + amount) * 100) / 100);
  }
  const revenueByCurrency = [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount }));
  const revenueCurrency = revenueByCurrency.length === 1 ? revenueByCurrency[0].currency : null;
  return {
    paidOrders,
    revenueByCurrency,
    revenueCurrency,
    totalRevenue: revenueCurrency ? revenueByCurrency[0].amount : 0,
  };
}
