/**
 * StarX-Flow QA Test Suite - Domain F: Website Chat Widget
 * Probes widget script delivery, host resolution, CORS headers, preflight OPTIONS,
 * chat session creation, rate limiting, and config security.
 */

import { BusinessProfileService } from '../src/lib/ai/businessProfileService';

// 1. Isolate synthetic widget tests strictly from production Supabase / live AI keys
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
delete process.env.SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'placeholder-key';
delete process.env.GEMINI_API_KEY;
delete process.env.NVIDIA_API_KEY;

async function runDomainFTests() {
  console.log('================================================================');
  console.log(' DOMAIN F: WEBSITE CHAT WIDGET TESTING');
  console.log('================================================================');

  const { NextRequest } = await import('next/server');
  const { GET: getWidgetJs } = await import('../src/app/widget.js/route');
  const { GET: getChatConfig } = await import('../src/app/api/chat/config/route');
  const { POST: postChat, OPTIONS: optionsChat } = await import('../src/app/api/chat/route') as any;

  // Seed deterministic offline test workspace fixture
  await BusinessProfileService.updateProfile('org-widget-test', {
    organizationId: 'org-widget-test',
    businessName: 'Widget QA Studio',
    businessType: 'Wellness Studio',
    services: [{ name: 'Consultation', price: 45, currency: 'EUR', durationMinutes: 30 }],
    openingHours: {
      monday: { open: '09:00', close: '18:00', closed: false },
      tuesday: { open: '09:00', close: '18:00', closed: false },
      wednesday: { open: '09:00', close: '18:00', closed: false },
      thursday: { open: '09:00', close: '18:00', closed: false },
      friday: { open: '09:00', close: '18:00', closed: false },
      saturday: { closed: true },
      sunday: { closed: true },
    },
    timezone: 'Europe/Berlin',
    faqs: [{ question: 'What services do you provide?', answer: 'We offer wellness consultations.' }],
    policies: { cancellation: '24h notice.' },
    isActive: true,
  });

  interface TestResult {
    name: string;
    passed: boolean;
    error?: string;
  }

  const results: TestResult[] = [];

  function check(name: string, condition: boolean, message?: string) {
    if (condition) {
      console.log(`  ✓ ${name}`);
      results.push({ name, passed: true });
    } else {
      console.error(`  ✗ FAIL: ${name} -> ${message || 'Assertion failed'}`);
      results.push({ name, passed: false, error: message || 'Assertion failed' });
    }
  }

  // -------------------------------------------------------------
  // Test 1: GET /widget.js script delivery and script origin resolution
  // -------------------------------------------------------------
  {
    const res = await getWidgetJs();
    const js = await res.text();
    const hasCors = res.headers.get('access-control-allow-origin') === '*';
    const usesScriptSrc =
      (js.includes('document.currentScript') && (js.includes('source.src') || js.includes('currentScript.src'))) &&
      !js.includes('window.location.origin');

    check('GET /widget.js returns 200 with javascript and CORS header', res.status === 200 && hasCors);
    check(
      'widget.js derives host from document.currentScript.src (not window.location.origin)',
      usesScriptSrc,
      `Script snippet must derive host from document.currentScript src without window.location.origin`
    );
  }

  // -------------------------------------------------------------
  // Test 2: CORS Preflight OPTIONS /api/chat
  // -------------------------------------------------------------
  {
    check('OPTIONS handler exists on /api/chat route', typeof optionsChat === 'function');
    if (typeof optionsChat === 'function') {
      const res = await optionsChat(new Request('http://localhost:3000/api/chat', { method: 'OPTIONS' }));
      const allowOrigin = res.headers.get('access-control-allow-origin');
      check('OPTIONS /api/chat returns 200 with Access-Control-Allow-Origin: *', res.status === 200 && allowOrigin === '*');
    } else {
      check('OPTIONS /api/chat returns 200 with Access-Control-Allow-Origin: *', false, 'Handler missing');
    }
  }

  // -------------------------------------------------------------
  // Test 3: POST /api/chat CORS headers
  // -------------------------------------------------------------
  {
    const req = new Request('http://localhost:3000/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Hello, what services do you provide?',
        sessionId: `test-session-${Date.now()}`,
        organizationId: 'org-widget-test',
      }),
    });
    const res = await postChat(req);
    const allowOrigin = res.headers.get('access-control-allow-origin');
    check('POST /api/chat response contains Access-Control-Allow-Origin: *', allowOrigin === '*', `Got: ${allowOrigin}`);

    const data = await res.json();
    check('POST /api/chat returns conversationId and AI reply', Boolean(data.conversationId) && Boolean(data.reply));
  }

  // -------------------------------------------------------------
  // Test 4: POST /api/chat rate limiting (abuse prevention)
  // -------------------------------------------------------------
  {
    const floodSession = `flood-session-${Date.now()}`;
    let hitRateLimit = false;

    // Dispatches 35 concurrent requests from the same session within the 60s window
    const responses = await Promise.all(
      Array.from({ length: 35 }, (_, i) => {
        const req = new Request('http://localhost:3000/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': '203.0.113.195',
          },
          body: JSON.stringify({
            message: `Rapid message ${i}`,
            sessionId: floodSession,
            organizationId: 'org-widget-test',
          }),
        });
        return postChat(req);
      })
    );
    hitRateLimit = responses.some((res) => res.status === 429);

    check('High frequency message flood correctly triggers HTTP 429 Rate Limit', hitRateLimit === true);
  }

  // -------------------------------------------------------------
  // Test 5: GET /api/chat/config security and privacy
  // -------------------------------------------------------------
  {
    const req = new NextRequest('http://localhost:3000/api/chat/config?organizationId=org-widget-test');
    const res = await getChatConfig(req);
    const config = await res.json();

    const noPrivateSecrets = !config.apiKey && !config.supabaseKey && !config.credentials;
    const hasPublicFields = Boolean(config.businessName) && Array.isArray(config.services);

    check('GET /api/chat/config returns public fields and zero secrets', res.status === 200 && noPrivateSecrets && hasPublicFields);
  }

  console.log('----------------------------------------------------------------');
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`DOMAIN F RESULTS: ${passed}/${total} PASSED (${failed} FAILED)`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runDomainFTests().catch((err) => {
  console.error('Fatal error running Domain F tests:', err);
  process.exit(1);
});
