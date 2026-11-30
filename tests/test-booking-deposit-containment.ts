import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

// Route imports must see an isolated mock server configuration.
process.env.SUPABASE_URL = 'https://starx-payment-fixture.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';
globalThis.fetch = async () => {
  throw new Error('Payment regressions must run without network access');
};

const { supabaseAdmin } = await import('../src/lib/supabaseAdmin');
const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');
const { GEMINI_TOOL_DECLARATIONS, OPENAI_TOOL_DECLARATIONS } = await import('../src/lib/ai/tools/schemas');
const { ToolExecutor } = await import('../src/lib/ai/tools/toolExecutor');
const { POST: requestRecovery } = await import('../src/app/api/automation/recovery/route');
const paymentRoute = await import('../src/app/api/payments/[token]/route');

const token = 'legacy-deposit-link';
const calls: string[] = [];
let rowStatus = 'paid';
let missing = false;

Object.assign(supabaseAdmin, {
  from(table: string) {
    calls.push(table);
    assert.equal(table, 'booking_payment_links');
    return {
      select(fields: string) {
        assert.equal(fields, 'service_name, amount_eur, currency, status');
        return {
          eq(column: string, value: string) {
            assert.equal(column, 'token');
            assert.equal(value, token);
            return {
              async maybeSingle() {
                return {
                  data: missing ? null : {
                    service_name: 'Example appointment',
                    amount_eur: '12.50',
                    currency: 'EUR',
                    status: rowStatus,
                  },
                  error: null,
                };
              },
            };
          },
        };
      },
    };
  },
});

setTestStaffSession({ user: { id: 'user-example' }, organizationId: 'org-example', role: 'owner' });

const response = await requestRecovery(new NextRequest('http://localhost/api/automation/recovery', {
  method: 'POST',
  body: JSON.stringify({
    mode: 'deposit_link',
    appointmentId: 'example-appointment',
    customerName: 'Example Customer',
    serviceName: 'Example appointment',
    amountEur: 12.5,
  }),
}));
assert.equal(response.status, 503);
assert.equal((await response.json()).error.code, 'DEPOSIT_CHECKOUT_UNAVAILABLE');
assert.deepEqual(calls, []);

const requestedTool = 'createBookingPaymentLink';
assert.equal(GEMINI_TOOL_DECLARATIONS.some(tool => tool.name === requestedTool), false);
assert.equal(OPENAI_TOOL_DECLARATIONS.some(tool => tool.function.name === requestedTool), false);
assert.deepEqual(await ToolExecutor.executeTool(requestedTool, {
  customerName: 'Example Customer',
  serviceName: 'Example appointment',
  amountEur: 12.5,
}, { userId: 'user-example', organizationId: 'org-example' }), {
  success: false,
  tool: requestedTool,
  error: 'Online booking payments are unavailable. Contact the business for payment options.',
});
assert.deepEqual(calls, []);

function readLink() {
  return paymentRoute.GET(new NextRequest(`http://localhost/api/payments/${token}`), {
    params: Promise.resolve({ token }),
  });
}

assert.equal('POST' in paymentRoute, false);
const legacyPaid = await readLink();
assert.equal(legacyPaid.status, 200);
assert.match(legacyPaid.headers.get('cache-control') || '', /no-store/);
assert.deepEqual(await legacyPaid.json(), {
  success: true,
  payment: { serviceName: 'Example appointment', amountEur: 12.5, currency: 'EUR', status: 'unavailable' },
});

rowStatus = 'expired';
assert.equal((await (await readLink()).json()).payment.status, 'inactive');

missing = true;
assert.equal((await readLink()).status, 404);
assert.deepEqual(calls, ['booking_payment_links', 'booking_payment_links', 'booking_payment_links']);

setTestStaffSession(null);
console.log('Booking deposit containment passed');
