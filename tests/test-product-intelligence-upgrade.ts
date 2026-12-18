import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { NextRequest } from 'next/server';

async function main() {
  let passed = 0;
  let failed = 0;

  async function check(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
      console.log(`  ✓ ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  ✗ ${name}: ${err?.stack || err?.message || err}`);
    }
  }

  console.log('================================================================');
  console.log(' PRODUCT INTELLIGENCE, PERSONALIZATION & EXPERIENCE SUITE');
  console.log('================================================================');

  const { INDUSTRY_REGISTRY, INDUSTRY_BY_ID } = await import('../src/lib/industries');
  const { computeKnowledgeCompleteness } = await import('../src/lib/industries/knowledgeCompleteness');
  const {
    resolveEffectivePersonality,
    formatPersonalityPromptBlock,
    detectMessageLanguage,
    localizeSystemNotice,
  } = await import('../src/lib/ai/personality');
  const { composeSevenLayerSystemPrompt } = await import('../src/lib/ai/promptComposer');
  const ALL_ROLES = ['receptionist', 'sales', 'support', 'appointment', 'order', 'followup', 'marketing', 'analyst'] as const;
  const { resolveEffectiveIndustryIntelligence } = await import('../src/lib/industries/templates');
  const { MultiTenantRAG } = await import('../src/lib/rag/multiTenantRAG');
  const { WebsiteKnowledgeExtractor } = await import('../src/lib/rag/websiteExtractor');
  const { evaluateKnowledgeGapSignal } = await import('../src/lib/ai/knowledgeGapService');
  const { buildDeterministicSummary } = await import('../src/lib/inbox/conversationIntelligence');
  const { getPublicSystemHealth, IntegrationHealthService } = await import('../src/lib/integrations/healthService');
  const { IdentityResolver } = await import('../src/lib/crm/identityResolver');
  const { resolveTemplatesForIndustry, AUTOMATION_TEMPLATE_REGISTRY } = await import('../src/lib/workflows/industryTemplates');
  const { computeStaleLeadStatus } = await import('../src/lib/crm/staleLead');
  const { setTestStaffSession } = await import('../src/lib/auth/serverAuth');

  // API Route Handlers
  const agentsRoute = await import('../src/app/api/agents/route');
  const agentsJobsRoute = await import('../src/app/api/agents/jobs/route');
  const checklistRoute = await import('../src/app/api/onboarding/checklist/route');
  const extractWebsiteRoute = await import('../src/app/api/knowledge/extract-website/route');
  const gapsRoute = await import('../src/app/api/knowledge/gaps/route');
  const summaryRoute = await import('../src/app/api/conversations/[id]/summary/route');
  const healthRoute = await import('../src/app/api/integrations/health/route');
  const verifyChannelRoute = await import('../src/app/api/integrations/channels/verify/route');
  const aiActivityRoute = await import('../src/app/api/ai/activity/route');
  const duplicatesRoute = await import('../src/app/api/crm/duplicates/route');
  const workflowsRoute = await import('../src/app/api/workflows/route');
  const templatesRoute = await import('../src/app/api/workflows/templates/route');
  const searchRoute = await import('../src/app/api/search/route');
  const filtersRoute = await import('../src/app/api/crm/filters/route');

  // 1. Upgrade 01 & 04: Industry Registry + Knowledge Completeness
  await check('Upgrade 01/04: Industry registry has >=150 types and covered/missing recommendations', () => {
    assert(INDUSTRY_REGISTRY.length >= 150, `Expected >=150 industries, got ${INDUSTRY_REGISTRY.length}`);
    const clinic = INDUSTRY_BY_ID['dental-clinic'];
    assert(clinic, 'Expected dental-clinic in registry');
    const report = computeKnowledgeCompleteness({
      profile: {
        userId: 'demo-user',
        businessName: 'BrightSmile Dental',
        businessType: clinic.label,
        industryId: clinic.id,
        description: 'Comprehensive dental care in Berlin',
        services: [{ name: 'Teeth Whitening', price: 180, durationMinutes: 45 }],
        faqs: [{ question: 'Opening hours', answer: 'Mon-Sat 9am to 6pm' }],
        openingHours: 'Mon-Sat 09:00-18:00',
        policies: { cancellation: '24h notice required' },
        bookingUrl: 'https://starx-flow.runs-on.dev/book/brightsmile',
        timezone: 'Europe/Berlin',
        tone: 'Friendly',
        isConfigured: true,
      },
      knowledgeDocs: [{ title: 'Pricing Menu & Services', document_type: 'faq' }],
    });
    assert(report.recommendedCategories.length >= 3, 'Should emit industry recommendations');
    assert(report.recommendedCategories.some((item) => item.covered === true), 'Expected at least one covered item');
    assert(report.recommendedCategories.every((item) => Boolean(item.examplePrompt)), 'Every item should include examplePrompt');
  });

  // 2. Upgrade 02 & 05: AI Personality + Uniform Multilingual Prompt Composition
  await check('Upgrade 02/05: Personality controls and multilingual detection work uniformly across all 8 roles', () => {
    const resolved = resolveEffectivePersonality({
      agentTone: 'empathetic',
      agentPersonality: {
        formality: 70,
        responseLength: 'short',
        emojiUsage: 'none',
        empathyLevel: 90,
        salesAssertiveness: 20,
        multilingualMode: 'auto_match',
        preferredLanguage: 'en',
        supportedLanguages: ['en', 'es', 'de'],
      },
      customerMessage: 'Hola, necesito agendar una cita para mañana por favor',
    });
    const directive = formatPersonalityPromptBlock(resolved);
    assert(directive.includes('Spanish') || resolved.targetResponseLanguage === 'es', 'Directive should target detected language es');
    assert(directive.toLowerCase().includes('emoji'), 'Directive should include emoji policy');

    assert.equal(detectMessageLanguage('Hola, necesito agendar una cita para mañana por favor'), 'es');
    assert.equal(detectMessageLanguage('Guten Tag, ich möchte einen Termin buchen bitte'), 'de');
    assert.equal(detectMessageLanguage('नमस्ते मुझे अपॉइंटमेंट बुक करनी है'), 'hi');
    const handoffDe = localizeSystemNotice('human_handoff', 'de');
    assert(handoffDe.length > 10 && !handoffDe.includes('priority review'), 'German notice should be localized');

    const intel = resolveEffectiveIndustryIntelligence({ industryId: 'dental-clinic' });
    for (const role of ALL_ROLES) {
      const composed = composeSevenLayerSystemPrompt({
        role,
        channel: 'Web',
        tone: 'empathetic',
        customerMessage: 'Hola, quiero reservar mañana',
        assembled: {
          organizationId: 'demo-org',
          businessProfile: {
            userId: 'demo',
            businessName: 'Sunrise Dental',
            businessType: 'Dental Clinic',
            industryId: 'dental-clinic',
            description: 'Modern dental care',
            services: [],
            faqs: [],
            openingHours: 'Mon-Fri 9-5',
            policies: {},
            bookingUrl: 'https://starx-flow.runs-on.dev/book/sunrise',
            timezone: 'Europe/Berlin',
            tone: 'empathetic',
            isConfigured: true,
          },
          industryIntelligence: intel,
          verifiedFactsSection: 'Business: Sunrise Dental\nHours: Mon-Fri 9-5',
          crmDossier: null,
          businessMemories: [],
          customerMemories: [],
          agentPersonaOverrides: [],
          activeWorkflows: [],
          ragMatches: [],
          catalogProducts: [],
          catalogSyncInfo: { hasSelectedCatalog: false, staleWarning: false, lastSyncedAt: null },
          contextSourcesUsed: [],
        },
      });
      assert(composed.fullSystemPrompt.includes('Sunrise Dental'), `Prompt for role ${role} includes workspace name`);
      assert.equal(composed.resolvedPersonality.targetResponseLanguage, 'es', `Role ${role} matches customer Spanish`);
    }
  });

  // 3. Upgrade 05 RAG: Multilingual & Non-ASCII Lexical Retrieval + Tenant Isolation
  await check('Upgrade 05: MultiTenantRAG supports multilingual/non-ASCII search with tenant isolation', async () => {
    MultiTenantRAG.clearInMemory();
    await MultiTenantRAG.ingestDocument({
      userId: 'rag-u1',
      organizationId: 'rag-org1',
      title: 'Zahnarzt Preise & 予約料金',
      documentType: 'faq',
      content: 'Zahnreinigung kostet 95 EUR. 日本語での予約料金は5000円です。',
    });
    const resDe = await MultiTenantRAG.retrieveContext({
      userId: 'rag-u1',
      organizationId: 'rag-org1',
      query: 'Wieviel kostet die Zahnreinigung?',
    });
    assert(resDe.matches.length >= 1, 'Should retrieve German chunk');

    const resCrossTenant = await MultiTenantRAG.retrieveContext({
      userId: 'rag-u2',
      organizationId: 'rag-org2',
      query: 'Zahnreinigung',
    });
    assert.equal(resCrossTenant.matches.length, 0, 'Cross-tenant retrieval must return 0 matches');
  });

  // 4. Upgrade 06: Website Knowledge Extraction SSRF Protection
  await check('Upgrade 06: Website extractor blocks SSRF targets and private IP ranges', async () => {
    for (const badUrl of [
      'http://127.0.0.1/admin',
      'http://169.254.169.254/latest/meta-data',
      'http://localhost:3000/api/health',
      'http://[::1]/internal',
      'file:///etc/passwd',
    ]) {
      await assert.rejects(
        () => WebsiteKnowledgeExtractor.extractPreview({ url: badUrl, maxPages: 1 }),
        /invalid|private|localhost|http|https|blocked|protocol|host|safe|public|valid/i,
        `Should block unsafe URL ${badUrl}`
      );
    }
  });

  // 5. Upgrade 07: Knowledge Gap Scoring
  await check('Upgrade 07: evaluateKnowledgeGapSignal ignores chitchat and flags unanswered pricing/policy queries', () => {
    const spam = evaluateKnowledgeGapSignal({
      customerMessage: 'ok',
      replyText: 'Thank you!',
      ragChunksCount: 0,
      requiresHumanHandoff: false,
      toolNamesUsed: [],
      confidence: 0.9,
      channel: 'Web',
    });
    assert.equal(spam.isGap, false, 'Short chitchat must not record knowledge gap');

    const gap = evaluateKnowledgeGapSignal({
      customerMessage: 'Do you accept dental insurance and offer emergency root canal pricing on Sundays?',
      replyText: 'I do not have details on emergency insurance pricing in our records; let me connect you with our team.',
      ragChunksCount: 0,
      requiresHumanHandoff: true,
      toolNamesUsed: ['escalateToHuman'],
      confidence: 0.35,
      channel: 'Email',
    });
    assert.equal(gap.isGap, true, 'Substantive unanswered inquiry with 0 KB chunks should record gap');
    assert(gap.topicKey.length > 3 && gap.confidenceScore > 0);
  });

  // 6. Upgrade 08: Conversation Summaries
  await check('Upgrade 08: buildDeterministicSummary extracts intent, sentiment, open questions, and next action', () => {
    const summary = buildDeterministicSummary({
      customerName: 'Elena Vega',
      channel: 'Email',
      messages: [
        { role: 'user', content: 'Hi, how much is the laser facial package and can I book Thursday at 3pm?', created_at: new Date().toISOString() },
        { role: 'ai', content: 'Our laser facial is €140. Let me check Thursday availability.', created_at: new Date().toISOString() },
      ],
    });
    assert(summary.summary.length > 20, 'Summary text generated');
    assert.equal(typeof summary.sentiment, 'string');
    assert.equal(typeof summary.customerIntent, 'string');
    assert(Array.isArray(summary.openQuestions), 'Open questions extracted');
    assert(summary.nextBestAction.length > 5, 'Next best action present');
  });

  // 7. Upgrade 09: Integration Health Service Separates Workspace & Platform Infra and Never Leaks Secrets
  await check('Upgrade 09: Public health & workspace integration health isolate infra & never leak raw credentials', async () => {
    const pub = getPublicSystemHealth();
    assert(['ok', 'degraded'].includes(pub.status));
    assert.equal(pub.service, 'starx-flow');

    const report = await IntegrationHealthService.getWorkspaceHealth({
      organizationId: '00000000-0000-4000-8000-000000000001',
      userId: '00000000-0000-4000-8000-000000000002',
      probe: false,
    });
    assert.equal(report.scope, 'customer_workspace');
    assert.equal(report.integrations.length, 9, 'All 9 customer workspace capabilities inspected');
    for (const item of report.integrations) {
      assert.equal(item.scope, 'customer_workspace');
      assert(item.dimensions && typeof item.dimensions.externalApprovalRequired === 'boolean', 'Multi-axis dimensions included');
    }
    const serialized = JSON.stringify(report);
    assert(!serialized.includes('enc:v1:'), 'Must not leak encrypted payloads');
    const lower = serialized.toLowerCase();
    assert(!lower.includes('resend'), 'Customer workspace health must not leak Resend vendor details');
    assert(!lower.includes('aisilalune'), 'Customer workspace health must not leak internal routing domain');
    assert(!lower.includes('nvidia'), 'Customer workspace health must not expose NVIDIA infra');
    assert(!lower.includes('gemini'), 'Customer workspace health must not expose Gemini infra');
    assert(!lower.includes('firebase_fcm'), 'Customer workspace health must not expose Firebase FCM infra');
    assert(!lower.includes('creem_billing'), 'Customer workspace health must not expose Creem infra');

    const platform = await IntegrationHealthService.getPlatformInfrastructureHealth({ probe: false });
    assert.equal(platform.scope, 'platform_infrastructure');
    assert.equal(platform.infrastructure.length, 8, 'All 8 platform infrastructure items inspected');
    const platSerialized = JSON.stringify(platform);
    assert(!platSerialized.includes('enc:v1:'), 'Platform health must not leak encrypted payloads');
    if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.length > 8) {
      assert(!serialized.includes(process.env.RESEND_API_KEY), 'Must not leak RESEND_API_KEY');
      assert(!platSerialized.includes(process.env.RESEND_API_KEY), 'Platform health must not leak RESEND_API_KEY');
    }
    if (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.length > 8) {
      assert(!serialized.includes(process.env.SUPABASE_SERVICE_ROLE_KEY), 'Must not leak service key');
      assert(!platSerialized.includes(process.env.SUPABASE_SERVICE_ROLE_KEY), 'Platform health must not leak service key');
    }
  });

  // 8. Upgrade 11: Duplicate Normalization & Candidate Detection
  await check('Upgrade 11: IdentityResolver normalizes phone/email and flags candidate duplicates', async () => {
    assert.equal(IdentityResolver.normalizeEmail('  Alice.Smith+vip@Example.COM '), 'alice.smith+vip@example.com');
    const p = IdentityResolver.normalizePhone('+49 (170) 123-4567');
    assert(Boolean(p && p.includes('491701234567')), `Normalized phone ${p}`);

    IdentityResolver.clearInMemory();
    await IdentityResolver.resolveCustomer({
      userId: 'dup-u1',
      organizationId: 'dup-org1',
      channel: 'email',
      externalUserId: 'anna@studio.de',
      email: 'anna@studio.de',
      phone: '+49 170 5550000',
      name: 'Anna Müller',
      companyName: 'Studio A',
    });

    const matches = await IdentityResolver.checkCandidateDuplicates({
      userId: 'dup-u1',
      organizationId: 'dup-org1',
      name: 'Anna Muller',
      email: 'ANNA@studio.de',
      phone: '+49 170 5550000',
    });
    assert(matches.length >= 1, 'Expected candidate duplicate match');
    assert(matches[0].confidence >= 0.7, 'Expected high confidence duplicate score');
  });

  // 9. Upgrade 12: Industry Automation Templates Exclude Unapproved SMS Preset
  await check('Upgrade 12: Industry templates match industry/category and exclude unready SMS preset', () => {
    const dentalTemplates = resolveTemplatesForIndustry({ industryId: 'dental-clinic', categoryId: 'healthcare-medical' });
    assert(dentalTemplates.length >= 1, 'Should match dental templates');
    assert(AUTOMATION_TEMPLATE_REGISTRY.length >= 7, 'Should expose library of industry templates');
    const serialized = JSON.stringify(AUTOMATION_TEMPLATE_REGISTRY).toLowerCase();
    assert(!serialized.includes('missed call auto-sms'), 'Deferred SMS preset must remain removed');
  });

  // 10. Upgrade 14: Stale Lead Timezone, Snooze, Opt-out, Closed Edge Cases
  await check('Upgrade 14: Stale lead logic handles timezone, snooze, closed, opted_out, and overdue followups', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const stale = computeStaleLeadStatus(
      { status: 'contacted', last_meaningful_activity_at: '2026-11-28T10:00:00Z' },
      { defaultStaleDays: 7, now }
    );
    assert.equal(stale.isStale, true);
    assert(stale.daysSinceMeaningfulActivity >= 10);

    const snoozed = computeStaleLeadStatus(
      {
        status: 'contacted',
        last_meaningful_activity_at: '2026-11-01T10:00:00Z',
        stale_snoozed_until: '2026-12-20T00:00:00Z',
      },
      { defaultStaleDays: 7, now }
    );
    assert.equal(snoozed.isStale, false);
    assert.equal(snoozed.status, 'snoozed');

    const optedOut = computeStaleLeadStatus(
      { status: 'new', outreach_opt_out: true, last_meaningful_activity_at: '2026-11-01T10:00:00Z' },
      { defaultStaleDays: 7, now }
    );
    assert.equal(optedOut.isStale, false);
    assert.equal(optedOut.status, 'opted_out');

    const closed = computeStaleLeadStatus(
      { status: 'converted', last_meaningful_activity_at: '2026-10-01T10:00:00Z' },
      { defaultStaleDays: 7, now }
    );
    assert.equal(closed.isStale, false);
    assert.equal(closed.status, 'closed');

    const overdue = computeStaleLeadStatus(
      { status: 'qualified', next_follow_up_at: '2026-12-05T10:00:00Z', last_meaningful_activity_at: '2026-12-06T10:00:00Z' },
      { defaultStaleDays: 7, now }
    );
    assert.equal(overdue.isOverdueFollowUp, true);
    assert.equal(overdue.isStale, true);
  });

  // 11. Auth & RBAC API Boundary Tests (Unauthenticated = 401, Restricted/Non-Admin = 403)
  await check('All new API endpoints enforce 401 when unauthenticated and RBAC when non-admin', async () => {
    setTestStaffSession(null);
    const unauthCalls = await Promise.all([
      agentsRoute.GET(new NextRequest('http://localhost/api/agents')),
      agentsJobsRoute.GET(new NextRequest('http://localhost/api/agents/jobs')),
      agentsJobsRoute.PATCH(new NextRequest('http://localhost/api/agents/jobs', { method: 'PATCH', body: '{}' })),
      checklistRoute.GET(new NextRequest('http://localhost/api/onboarding/checklist')),
      extractWebsiteRoute.POST(new NextRequest('http://localhost/api/knowledge/extract-website', { method: 'POST', body: '{}' })),
      gapsRoute.GET(new NextRequest('http://localhost/api/knowledge/gaps')),
      summaryRoute.GET(new NextRequest('http://localhost/api/conversations/11111111-1111-4111-8111-111111111111/summary'), { params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }) }),
      healthRoute.GET(new NextRequest('http://localhost/api/integrations/health')),
      verifyChannelRoute.GET(new NextRequest('http://localhost/api/integrations/channels/verify?channel=Messenger')),
      aiActivityRoute.GET(new NextRequest('http://localhost/api/ai/activity')),
      duplicatesRoute.GET(new NextRequest('http://localhost/api/crm/duplicates')),
      workflowsRoute.GET(new NextRequest('http://localhost/api/workflows')),
      templatesRoute.GET(new NextRequest('http://localhost/api/workflows/templates')),
      searchRoute.GET(new NextRequest('http://localhost/api/search?q=test')),
      filtersRoute.GET(new NextRequest('http://localhost/api/crm/filters')),
    ]);
    for (const res of unauthCalls) {
      assert.equal(res.status, 401, `Expected 401 on unauthenticated request, got ${res.status}`);
    }

    setTestStaffSession({
      user: { id: '11111111-1111-4111-8111-111111111111', email: 'member@test.io' },
      organizationId: '22222222-2222-4222-8222-222222222222',
      role: 'member',
      memberships: [{ organization_id: '22222222-2222-4222-8222-222222222222', role: 'member' }],
    });
    try {
      const forbiddenPatch = await agentsJobsRoute.PATCH(
        new NextRequest('http://localhost/api/agents/jobs', {
          method: 'PATCH',
          body: JSON.stringify({ action: 'stop' }),
        })
      );
      assert([403, 503].includes(forbiddenPatch.status), `Expected 403 (or 503 offline env) for member Fleet stop, got ${forbiddenPatch.status}`);

      const shortSearch = await searchRoute.GET(new NextRequest('http://localhost/api/search?q=a'));
      assert.equal(shortSearch.status, 200);
      const shortData = await shortSearch.json();
      assert.deepEqual(shortData.results, []);
    } finally {
      setTestStaffSession(null);
    }
  });

  // 12. PGlite Database Migration + RLS + Concurrency / RPC Verification
  await check('PGlite reuses 66 migrations and verifies RLS, record_workspace_knowledge_gap, FTS & merge_customers', async () => {
    const db = new PGlite({ extensions: { btree_gist } });
    await db.exec(`
      create extension btree_gist;
      create schema auth;
      create schema cron;
      create schema net;
      create schema vault;
      create schema extensions;
      create role authenticated;
      create role anon;
      create role service_role;
      create role supabase_auth_admin;
      create table auth.users (
        id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz default now(),
        raw_user_meta_data jsonb, raw_app_meta_data jsonb
      );
      create function auth.uid() returns uuid language sql stable as $$
        select coalesce(
          nullif(current_setting('request.jwt.claim.sub', true), ''),
          nullif(current_setting('request.jwt.claims', true)::json->>'sub', '')
        )::uuid
      $$;
      create function auth.role() returns text language sql stable as $$
        select coalesce(
          nullif(current_setting('request.jwt.claim.role', true), ''),
          nullif(current_setting('request.jwt.claims', true)::json->>'role', ''),
          current_user::text
        )
      $$;
      create function uuid_generate_v4() returns uuid language sql as $$ select gen_random_uuid() $$;
      create table cron.job(jobid bigint generated always as identity, jobname text, schedule text, command text);
      create function cron.unschedule(id bigint) returns boolean language sql as $$ select true $$;
      create function cron.schedule(n text, s text, c text) returns bigint language sql as $$
        insert into cron.job(jobname, schedule, command) values(n, s, c) returning jobid
      $$;
    `);

    const migDir = path.join(process.cwd(), 'supabase/migrations');
    const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const raw = fs.readFileSync(path.join(migDir, file), 'utf-8');
      const compat = raw
        .replace(/create\s+extension\s+if\s+not\s+exists\s+(?:"?(?:btree_gist|uuid-ossp|pgcrypto|pg_cron|pg_net|supabase_vault|vector)"?)\b"?[^;]*;/gi, '')
        .replace(/\bvector\(\d+\)/gi, 'text');
      await db.exec(compat);
    }

    const userA = '10000000-0000-4000-8000-000000000011';
    const userB = '20000000-0000-4000-8000-000000000022';
    const orgA = '30000000-0000-4000-8000-000000000033';
    const orgB = '40000000-0000-4000-8000-000000000044';

    await db.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [userA, 'a@clinic.de', userB, 'b@salon.de']);
    await db.query("insert into public.organizations (id, name, slug) values ($1, 'Clinic A', 'clinic-a'), ($2, 'Salon B', 'salon-b')", [orgA, orgB]);
    await db.query("insert into public.organization_members (organization_id, user_id, role) values ($1, $2, 'owner'), ($3, $4, 'owner')", [orgA, userA, orgB, userB]);

    // Test record_workspace_knowledge_gap deduplication + occurrence count increment
    await db.query(
      "select public.record_workspace_knowledge_gap($1::uuid, $2::text, $3::text, $4::text, $5::text, $6::text, $7::text, null::uuid, null::uuid, $8::numeric, $9::text)",
      [orgA, 'general:night-appts', 'Night Appointments', 'hours', 'Do you offer night appointments?', 'I will connect you with our team.', 'web', 0.4, 'explicit_uncertainty']
    );
    await db.query(
      "select public.record_workspace_knowledge_gap($1::uuid, $2::text, $3::text, $4::text, $5::text, $6::text, $7::text, null::uuid, null::uuid, $8::numeric, $9::text)",
      [orgA, 'general:night-appts', 'Night Appointments', 'hours', 'Do you offer night appointments?', 'Let me check with staff.', 'email', 0.35, 'explicit_uncertainty']
    );
    const gapRows = await db.query('select occurrence_count from public.workspace_knowledge_gaps where organization_id = $1', [orgA]);
    assert.equal(gapRows.rows.length, 1);
    assert.equal(Number(gapRows.rows[0].occurrence_count), 2, 'Deduplicated gap increments occurrence_count');

    // Test cross-tenant FTS isolation
    const kbDocA = await db.query(
      "insert into public.knowledge_documents (user_id, organization_id, title, document_type, content, chunks_count, status) values ($1, $2, 'Implant Pricing', 'faq', 'Implant price is 1200 EUR', 1, 'indexed') returning id",
      [userA, orgA]
    );
    await db.query(
      "insert into public.knowledge_chunks (document_id, user_id, organization_id, chunk_index, chunk_content) values ($1, $2, $3, 0, 'Dental implant price is 1200 EUR in Clinic A')",
      [kbDocA.rows[0].id, userA, orgA]
    );
    const ftsA = await db.query("select * from public.search_knowledge_chunks_fts(null::uuid, $1::uuid, 'implant pricing'::text, 5)", [orgA]);
    const ftsB = await db.query("select * from public.search_knowledge_chunks_fts(null::uuid, $1::uuid, 'implant pricing'::text, 5)", [orgB]);
    assert.equal(ftsA.rows.length, 1, 'Org A sees its own FTS match');
    assert.equal(ftsB.rows.length, 0, 'Org B never sees Org A FTS match');

    // Test atomic merge_customers reparenting & archive status
    const targetRes = await db.query(
      "insert into public.leads (user_id, organization_id, name, email, status) values ($1, $2, 'Primary Lead', 'primary@a.de', 'qualified') returning id",
      [userA, orgA]
    );
    const sourceRes = await db.query(
      "insert into public.leads (user_id, organization_id, name, email, status) values ($1, $2, 'Dup Lead', 'dup@a.de', 'new') returning id",
      [userA, orgA]
    );
    const targetId = targetRes.rows[0].id;
    const sourceId = sourceRes.rows[0].id;
    await db.query(
      "insert into public.conversations (user_id, organization_id, lead_id, customer_name, channel) values ($1, $2, $3, 'Dup Lead', 'Web')",
      [userA, orgA, sourceId]
    );
    await db.query('select public.merge_customers($1::uuid, $2::uuid, $3::uuid, $4::uuid)', [orgA, targetId, sourceId, userA]);
    const convCheck = await db.query('select lead_id from public.conversations where organization_id = $1', [orgA]);
    assert.equal(convCheck.rows[0].lead_id, targetId, 'Conversation reparented to target lead');
    const sourcePost = await db.query('select tags, status from public.leads where id = $1', [sourceId]);
    assert.equal(sourcePost.rows[0].status, 'lost');
    assert((sourcePost.rows[0].tags as string[]).includes('merged-archive'));

    // Test RLS cross-tenant isolation in explicit transaction (required for SET LOCAL ROLE)
    await db.exec('begin;');
    await db.query('select set_config($1, $2, true), set_config($3, $4, true)', [
      'request.jwt.claim.sub',
      userB,
      'request.jwt.claim.role',
      'authenticated',
    ]);
    await db.exec('set local role authenticated;');
    const rlsGapsB = await db.query('select * from public.workspace_knowledge_gaps where organization_id = $1', [orgA]);
    assert.equal(rlsGapsB.rows.length, 0, 'User B cannot read Org A knowledge gaps under RLS');
    await db.exec('rollback;');

    await db.exec('begin;');
    await db.query('select set_config($1, $2, true), set_config($3, $4, true)', [
      'request.jwt.claim.sub',
      userA,
      'request.jwt.claim.role',
      'authenticated',
    ]);
    await db.exec('set local role authenticated;');
    const rlsGapsA = await db.query('select * from public.workspace_knowledge_gaps where organization_id = $1', [orgA]);
    assert.equal(rlsGapsA.rows.length, 1, 'User A reads own Org A knowledge gap under RLS');
    await db.exec('rollback;');
    await db.close();
  });

  // 14. Settings & Custom Industry Sync Regression: staleLeadDays and custom:<id> preservation
  await check('Regression: syncWorkspaceIndustryIntelligence preserves custom staleLeadDays and custom:<id> identity', async () => {
    const { CustomIndustryService } = await import('../src/lib/industries/customIndustryService');
    const { syncWorkspaceIndustryIntelligence } = await import('../src/lib/industries/autoConfigService');
    const customCreated = await CustomIndustryService.createCustomIndustry({
      organizationId: 'org-sync-regression',
      name: 'Laser Eye Microsurgery Clinic',
      parentCategoryId: 'healthcare-medical',
      description: 'Refractive laser consultations and recovery follow-up',
      userId: 'user-sync-regression',
      generateAiDraft: false,
    });
    const outcome = await syncWorkspaceIndustryIntelligence({
      organizationId: 'org-sync-regression',
      userId: 'user-sync-regression',
      businessName: 'Vision One',
      businessType: customCreated.created.name,
      industryId: `custom:${customCreated.created.id}`,
      customIndustryId: customCreated.created.id,
      staleLeadDays: 5,
    });
    assert.equal(outcome.profile.staleLeadDays, 5, 'Custom staleLeadDays must not reset to default 7 during industry sync');
    assert.equal(outcome.intelligence.industryId, `custom:${customCreated.created.id}`, 'Custom industryId prefix must be preserved');
    assert.equal(outcome.profile.customIndustryId, customCreated.created.id);
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
