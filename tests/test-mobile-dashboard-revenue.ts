import assert from 'node:assert/strict';
import { summarizePaidOrderAmounts } from '../src/lib/mobile/dashboardRevenue';

const order = (currency: string, amount: number, paymentStatus = 'paid') => ({
  currency, total_amount: amount, payment_status: paymentStatus, created_at: '2026-12-01T00:00:00Z',
});

const single = summarizePaidOrderAmounts([
  order('EUR', 12.25), order('eur', 7.75), order('USD', 999, 'unpaid'),
]);
assert.deepEqual(single.revenueByCurrency, [{ currency: 'EUR', amount: 20 }]);
assert.equal(single.revenueCurrency, 'EUR');
assert.equal(single.totalRevenue, 20);

const mixed = summarizePaidOrderAmounts([order('EUR', 20), order('USD', 15)]);
assert.deepEqual(mixed.revenueByCurrency, [
  { currency: 'EUR', amount: 20 }, { currency: 'USD', amount: 15 },
]);
assert.equal(mixed.revenueCurrency, null);
assert.equal(mixed.totalRevenue, 0);

const empty = summarizePaidOrderAmounts([]);
assert.deepEqual(empty.revenueByCurrency, []);
assert.equal(empty.totalRevenue, 0);

console.log('Mobile dashboard currency grouping passed');
