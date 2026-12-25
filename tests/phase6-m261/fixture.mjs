// Isolated disposable PGlite + HTTP Supabase boundary for Phase 6 M26.1 runtime acceptance.
// Zero upstream forwarding, zero production data, zero live provider credentials.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { PGlite } from '@electric-sql/pglite';

export const FIXTURE_PORT = 3252;
export const APP_PORT = 3253;
export const PASSWORD = 'Disposable-M261-Password!';

export const ORG_A_ID = '11111111-1111-4111-8111-111111111111'; // BrightSmile Dental (USD, America/New_York)
export const ORG_B_ID = '22222222-2222-4222-8222-222222222222'; // Apex Fabrication (INR, Asia/Kolkata)
export const ORG_C_ID = '33333333-3333-4333-8333-333333333333'; // NorthStar Studio (EUR, Europe/Berlin) — Tenant 2

export const USERS = {
  owner: {
    id: 'aaaa1111-1111-4111-8111-111111111111',
    email: 'owner@fixture.test',
    name: 'Dr. Maya Patel',
    businessName: 'BrightSmile Dental Clinic',
    role: 'owner',
    orgId: ORG_A_ID,
  },
  admin: {
    id: 'aaaa2222-2222-4222-8222-222222222222',
    email: 'admin@fixture.test',
    name: 'Liam Carter',
    businessName: 'BrightSmile Dental Clinic',
    role: 'admin',
    orgId: ORG_A_ID,
  },
  staff: {
    id: 'aaaa3333-3333-4333-8333-333333333333',
    email: 'staff@fixture.test',
    name: 'Sofia Reyes',
    businessName: 'BrightSmile Dental Clinic',
    role: 'member',
    orgId: ORG_A_ID,
  },
  restricted: {
    id: 'aaaa4444-4444-4444-8444-444444444444',
    email: 'sales@fixture.test',
    name: 'Noah Bennett',
    businessName: 'BrightSmile Dental Clinic',
    role: 'member',
    orgId: ORG_A_ID,
    salesRestricted: true,
  },
  tenant2: {
    id: 'bbbb1111-1111-4111-8111-111111111111',
    email: 'other@fixture.test',
    name: 'Elena Weber',
    businessName: 'NorthStar Studio',
    role: 'owner',
    orgId: ORG_C_ID,
  },
};

export const IDS = {
  leadDental: '50000000-0000-4000-8000-000000000001',
  leadFab: '50000000-0000-4000-8000-000000000002',
  leadTenant2: '50000000-0000-4000-8000-000000000003',
  convDental: '51000000-0000-4000-8000-000000000001',
  convFab: '51000000-0000-4000-8000-000000000002',
  convTenant2: '51000000-0000-4000-8000-000000000003',
  kbDental: '52000000-0000-4000-8000-000000000001',
  kbFab: '52000000-0000-4000-8000-000000000002',
  agentDental: '53000000-0000-4000-8000-000000000001',
  agentFab: '53000000-0000-4000-8000-000000000002',
  wfDental: '54000000-0000-4000-8000-000000000001',
  wfFab: '54000000-0000-4000-8000-000000000002',
  aptDental: '55000000-0000-4000-8000-000000000001',
  taskDental: '56000000-0000-4000-8000-000000000001',
  orderDental: '57000000-0000-4000-8000-000000000001',
  orderFab: '57000000-0000-4000-8000-000000000002',
  notifDental: '58000000-0000-4000-8000-000000000001',
  insightDental: '59000000-0000-4000-8000-000000000001',
  approvalDental: '60000000-0000-4000-8000-000000000001',
  goalDental: '61000000-0000-4000-8000-000000000001',
  memDental: '62000000-0000-4000-8000-000000000001',
  grantDental: '63000000-0000-4000-8000-000000000001',
  apiKeyDental: '64000000-0000-4000-8000-000000000001',
};

const tokenPart = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
export function makeToken(userKey) {
  const u = USERS[userKey];
  const now = Math.floor(Date.now() / 1000);
  return [
    tokenPart({ alg: 'HS256', typ: 'JWT' }),
    tokenPart({ sub: u.id, email: u.email, role: 'authenticated', exp: now + 86400, iat: now }),
    'bG9jYWw',
  ].join('.');
}

function userFromToken(tok) {
  if (!tok) return null;
  const parts = tok.split('.');
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return Object.values(USERS).find((u) => u.id === payload.sub) || null;
  } catch {
    return null;
  }
}

export function authUserPayload(u) {
  return {
    id: u.id,
    email: u.email,
    email_confirmed_at: '2026-01-01T00:00:00Z',
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: {},
    user_metadata: { full_name: u.name },
  };
}

export function createInitialTables() {
  const futureIso = new Date(Date.now() + 2 * 86400_000).toISOString();
  const nowIso = new Date().toISOString();
  const recentIso = new Date(Date.now() - 3600_000).toISOString();

  return new Map([
    [
      'profiles',
      Object.values(USERS).map((u) => ({
        id: u.id,
        email: u.email,
        owner_name: u.name,
        business_name: u.businessName,
        business_type: u.orgId === ORG_C_ID ? 'Creative Studio' : 'Healthcare / Dental',
        role: 'owner',
        onboarding_complete: true,
        sales_access_restricted: Boolean(u.salesRestricted),
      })),
    ],
    [
      'organizations',
      [
        {
          id: ORG_A_ID,
          name: 'BrightSmile Dental Clinic',
          slug: 'brightsmile-dental',
          plan: 'pro',
          settings: { timezone: 'America/New_York', currency: 'USD', industry: 'dental' },
          monthly_ai_messages_used: 12,
          monthly_voice_minutes_used: 0,
        },
        {
          id: ORG_B_ID,
          name: 'Apex Steel Fabrication',
          slug: 'apex-steel-fab',
          plan: 'starter',
          settings: { timezone: 'Asia/Kolkata', currency: 'INR', industry: 'manufacturing' },
          monthly_ai_messages_used: 4,
          monthly_voice_minutes_used: 0,
        },
        {
          id: ORG_C_ID,
          name: 'NorthStar Studio',
          slug: 'northstar-studio',
          plan: 'trial',
          settings: { timezone: 'Europe/Berlin', currency: 'EUR', industry: 'agency' },
          monthly_ai_messages_used: 0,
          monthly_voice_minutes_used: 0,
        },
      ],
    ],
    [
      'organization_members',
      [
        { organization_id: ORG_A_ID, user_id: USERS.owner.id, role: 'owner', created_at: '2026-01-01T00:00:00Z' },
        { organization_id: ORG_B_ID, user_id: USERS.owner.id, role: 'owner', created_at: '2026-02-01T00:00:00Z' },
        { organization_id: ORG_A_ID, user_id: USERS.admin.id, role: 'admin', created_at: '2026-01-02T00:00:00Z' },
        { organization_id: ORG_A_ID, user_id: USERS.staff.id, role: 'member', created_at: '2026-01-03T00:00:00Z' },
        { organization_id: ORG_A_ID, user_id: USERS.restricted.id, role: 'member', created_at: '2026-01-04T00:00:00Z' },
        { organization_id: ORG_C_ID, user_id: USERS.tenant2.id, role: 'owner', created_at: '2026-01-05T00:00:00Z' },
      ],
    ],
    [
      'subscriptions',
      [
        {
          id: '70000000-0000-4000-8000-000000000001',
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          plan_id: 'pro',
          status: 'active',
          billing_cycle: 'monthly',
          current_period_start: '2026-12-01T00:00:00Z',
          current_period_end: '2027-01-01T00:00:00Z',
          updated_at: nowIso,
        },
        {
          id: '70000000-0000-4000-8000-000000000002',
          organization_id: ORG_B_ID,
          user_id: USERS.owner.id,
          plan_id: 'starter',
          status: 'active',
          billing_cycle: 'monthly',
          current_period_start: '2026-12-01T00:00:00Z',
          current_period_end: '2027-01-01T00:00:00Z',
          updated_at: nowIso,
        },
        {
          id: '70000000-0000-4000-8000-000000000003',
          organization_id: ORG_C_ID,
          user_id: USERS.tenant2.id,
          plan_id: 'trial',
          status: 'trialing',
          billing_cycle: 'monthly',
          current_period_start: '2026-12-15T00:00:00Z',
          current_period_end: '2026-12-29T00:00:00Z',
          updated_at: nowIso,
        },
      ],
    ],
    [
      'invoices',
      [
        {
          id: '71000000-0000-4000-8000-000000000001',
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          amount: 14900,
          currency: 'USD',
          status: 'paid',
          created_at: recentIso,
        },
      ],
    ],
    [
      'leads',
      [
        {
          id: IDS.leadDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          name: 'Aurora Dental Inquiry',
          email: 'aurora.patient@example.test',
          phone: '+1 212 555 0144',
          company_name: 'Self',
          status: 'qualified',
          source: 'WhatsApp',
          created_at: recentIso,
        },
        {
          id: IDS.leadFab,
          organization_id: ORG_B_ID,
          user_id: USERS.owner.id,
          name: 'Bharat Steel RFQ',
          email: 'rfq@bharatsteel.example.test',
          phone: '+91 98200 11223',
          company_name: 'Bharat Steel',
          status: 'new',
          source: 'Email',
          created_at: recentIso,
        },
        {
          id: IDS.leadTenant2,
          organization_id: ORG_C_ID,
          user_id: USERS.tenant2.id,
          name: 'Secret Tenant2 Lead',
          email: 'secret@northstar.example.test',
          phone: '+49 30 999999',
          company_name: 'NorthStar Client',
          status: 'new',
          source: 'Web',
          created_at: recentIso,
        },
      ],
    ],
    [
      'conversations',
      [
        {
          id: IDS.convDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          lead_id: IDS.leadDental,
          customer_name: 'Aurora Patient',
          customer_phone: '+1 212 555 0144',
          channel: 'WhatsApp',
          status: 'needs_attention',
          unread: true,
          last_message: 'Can I confirm a Friday teeth cleaning slot?',
          last_message_at: recentIso,
          created_at: recentIso,
        },
        {
          id: IDS.convFab,
          organization_id: ORG_B_ID,
          user_id: USERS.owner.id,
          lead_id: IDS.leadFab,
          customer_name: 'Bharat Steel Buyer',
          customer_phone: '+91 98200 11223',
          channel: 'Email',
          status: 'open',
          unread: false,
          last_message: 'Please send quotation for 200 steel beams.',
          last_message_at: recentIso,
          created_at: recentIso,
        },
        {
          id: IDS.convTenant2,
          organization_id: ORG_C_ID,
          user_id: USERS.tenant2.id,
          lead_id: IDS.leadTenant2,
          customer_name: 'Secret Tenant2 Thread',
          channel: 'Web',
          status: 'needs_attention',
          unread: true,
          last_message: 'Confidential Tenant2 message',
          last_message_at: recentIso,
          created_at: recentIso,
        },
      ],
    ],
    [
      'messages',
      [
        {
          id: '72000000-0000-4000-8000-000000000001',
          organization_id: ORG_A_ID,
          conversation_id: IDS.convDental,
          sender: 'customer',
          content: 'Can I confirm a Friday teeth cleaning slot?',
          is_internal: false,
          created_at: recentIso,
        },
      ],
    ],
    [
      'appointments',
      [
        {
          id: IDS.aptDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          customer_name: 'Aurora Patient',
          customer_email: 'aurora.patient@example.test',
          customer_phone: '+1 212 555 0144',
          service_name: 'Routine Teeth Cleaning',
          start_time: futureIso,
          end_time: new Date(Date.parse(futureIso) + 3600_000).toISOString(),
          timezone: 'America/New_York',
          status: 'confirmed',
          notes: 'Prefers morning slots',
          created_at: recentIso,
        },
      ],
    ],
    [
      'tasks',
      [
        {
          id: IDS.taskDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          title: 'Aurora insurance pre-check',
          priority: 'high',
          status: 'todo',
          due_date: futureIso,
          created_at: recentIso,
        },
      ],
    ],
    [
      'orders',
      [
        {
          id: IDS.orderDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          order_number: 'ORD-DEN-101',
          customer_name: 'Aurora Patient',
          status: 'pending',
          total_amount: 240,
          currency: 'USD',
          items: [{ name: 'Whitening Kit', qty: 1, price: 240 }],
          created_at: recentIso,
        },
        {
          id: IDS.orderFab,
          organization_id: ORG_B_ID,
          user_id: USERS.owner.id,
          order_number: 'ORD-FAB-502',
          customer_name: 'Bharat Steel',
          status: 'processing',
          total_amount: 85000,
          currency: 'INR',
          items: [{ name: 'Steel Beams Batch', qty: 20, price: 4250 }],
          created_at: recentIso,
        },
      ],
    ],
    [
      'knowledge_documents',
      [
        {
          id: IDS.kbDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          title: 'Aurora Clinic Hours & Insurance Policy',
          document_type: 'policy',
          status: 'indexed',
          source_status: 'active',
          superseded_by: null,
          content: 'Open Mon-Fri 08:30-17:30 ET. Standard cleaning $120.',
          created_at: recentIso,
        },
        {
          id: IDS.kbFab,
          organization_id: ORG_B_ID,
          user_id: USERS.owner.id,
          title: 'Apex Steel Lead Times',
          document_type: 'faq',
          status: 'indexed',
          source_status: 'active',
          superseded_by: null,
          content: 'Custom beam fabrication lead time is 10 business days.',
          created_at: recentIso,
        },
      ],
    ],
    [
      'workspace_knowledge_gaps',
      [
        {
          id: '73000000-0000-4000-8000-000000000001',
          organization_id: ORG_A_ID,
          status: 'open',
          question: 'Do you accept weekend emergency walk-ins?',
          created_at: recentIso,
        },
      ],
    ],
    [
      'agents',
      [
        {
          id: IDS.agentDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          name: 'Aurora Front Desk AI',
          role: 'receptionist',
          description: 'Books dental cleanings and answers insurance FAQs.',
          is_active: true,
          system_prompt: 'Always stay concise and polite.',
          permissions: ['calendar.read', 'crm.read'],
          created_at: recentIso,
        },
        {
          id: IDS.agentFab,
          organization_id: ORG_B_ID,
          user_id: USERS.owner.id,
          name: 'Apex Quote Estimator',
          role: 'sales',
          description: 'Prepares fabrication RFQs.',
          is_active: true,
          system_prompt: 'Quote in INR only.',
          permissions: ['crm.read'],
          created_at: recentIso,
        },
      ],
    ],
    [
      'workflows',
      [
        {
          id: IDS.wfDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          name: 'Aurora Booking Follow-Up',
          description: 'Sends reminder 24h before appointment.',
          trigger: 'Appointment booked',
          action: 'Send reminder',
          channel: 'WhatsApp',
          ai_tone: 'Friendly',
          is_active: true,
          executions_count: 14,
          success_rate: 100,
          saved_hours: 3.5,
          edit_version: 1,
          created_at: recentIso,
          updated_at: recentIso,
        },
        {
          id: IDS.wfFab,
          organization_id: ORG_B_ID,
          user_id: USERS.owner.id,
          name: 'Apex RFQ Triage',
          description: 'Categorizes steel orders.',
          trigger: 'Inbound email',
          action: 'Create task',
          channel: 'Email',
          ai_tone: 'Professional',
          is_active: true,
          executions_count: 7,
          success_rate: 100,
          saved_hours: 1.8,
          edit_version: 0,
          created_at: recentIso,
          updated_at: recentIso,
        },
      ],
    ],
    [
      'execution_logs',
      [
        {
          id: '74000000-0000-4000-8000-000000000001',
          user_id: USERS.owner.id,
          organization_id: ORG_A_ID,
          workflow_id: IDS.wfDental,
          type: 'success',
          channel: 'WhatsApp',
          message: 'Reminder queued for Aurora Patient',
          timestamp: recentIso,
        },
      ],
    ],
    [
      'connected_channels',
      [
        {
          id: '75000000-0000-4000-8000-000000000001',
          user_id: USERS.owner.id,
          channel_key: 'WhatsApp',
          is_connected: true,
          credentials: { phone_number_id: '100200300400', mode: 'test', token_masked: 'EAA...99' },
          last_synced: recentIso,
        },
      ],
    ],
    [
      'autopilot_notifications',
      [
        {
          id: IDS.notifDental,
          organization_id: ORG_A_ID,
          domain_scope: 'workspace',
          title: 'Aurora cleaning slot follow-up queued',
          body: 'Confirm Friday 09:00 ET slot before noon.',
          severity: 'info',
          read_at: null,
          created_at: recentIso,
        },
      ],
    ],
    [
      'workspace_insights',
      [
        {
          id: IDS.insightDental,
          organization_id: ORG_A_ID,
          category: 'knowledge_gap',
          dedupe_key: 'dental-weekend-gap',
          severity: 'medium',
          title: 'Patients asked about weekend emergency walk-ins',
          evidence_json: { occurrences: 3 },
          metric_value: 3,
          suggested_action: 'Add weekend emergency policy to Knowledge Library.',
          requires_approval: false,
          status: 'open',
          first_detected_at: recentIso,
          last_detected_at: nowIso,
        },
      ],
    ],
    [
      'sxie_action_executions',
      [
        {
          id: IDS.approvalDental,
          organization_id: ORG_A_ID,
          plan_id: null,
          correlation_id: 'corr-m261-1',
          action_name: 'send_refund_offer',
          risk_tier: 'financial',
          idempotency_key: 'idem-m261-1',
          input_digest: 'sha256:fixture',
          status: 'awaiting_approval',
          approval_status: 'pending',
          approval_expires_at: futureIso,
          created_at: recentIso,
        },
      ],
    ],
    [
      'business_goals',
      [
        {
          id: IDS.goalDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          title: 'Monthly Dental Checkups',
          description: 'Target booked cleanings this month',
          target_value: 120,
          current_value: 68,
          unit: 'bookings',
          target_date: futureIso,
          status: 'active',
          created_at: recentIso,
        },
      ],
    ],
    [
      'business_memories',
      [
        {
          id: IDS.memDental,
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          key: 'Cancellation Window',
          value: '24 hours notice required to avoid $25 fee.',
          category: 'policy',
          created_at: recentIso,
        },
      ],
    ],
    [
      'agent_memories',
      [
        {
          id: '76000000-0000-4000-8000-000000000001',
          organization_id: ORG_A_ID,
          user_id: USERS.owner.id,
          lead_id: IDS.leadDental,
          key: 'preferred_time',
          value: 'Friday mornings',
          created_at: recentIso,
        },
      ],
    ],
    [
      'onboarding_progress',
      [
        {
          user_id: USERS.owner.id,
          completed_steps: ['account', 'ai'],
          skipped_steps: [],
          current_step: 'whatsapp',
          last_active_step: 'whatsapp',
          is_complete: true,
          readiness_score: 75,
          ai_business_name: 'BrightSmile Dental Clinic',
          ai_tone: 'Friendly',
          ai_faqs: [],
          ai_response_style: 'conversational',
          ai_business_hours: { start: '08:30', end: '17:30', timezone: 'America/New_York', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
          ai_handoff_rules: 'Transfer emergency pain calls immediately.',
          test_whatsapp_sent: true,
          test_instagram_sent: false,
          test_sms_sent: false,
        },
      ],
    ],
    ['connect_oauth_grants', [{ id: IDS.grantDental, organization_id: ORG_A_ID, client_id: 'cursor-local', approved_scopes: ['workspace:read', 'crm:read'], revoked_at: null, last_used_at: recentIso, created_at: recentIso }]],
    ['connect_api_keys', [{ id: IDS.apiKeyDental, organization_id: ORG_A_ID, name: 'Fixture SDK Key', key_prefix: 'stx_fx_', scopes: ['workspace:read'], status: 'active', expires_at: futureIso, last_used_at: recentIso, created_at: recentIso }]],
    [
      'sales_agent_profiles',
      [
        {
          id: '77000000-0000-4000-8000-000000000001',
          organization_id: ORG_A_ID,
          user_id: USERS.restricted.id,
          profile_role: 'sales_reader',
          is_active: true,
          allow_crm_read: true,
          allow_proposals: false,
          allow_apply_changes: false,
          allow_routine_crm: false,
          allow_outbound_messaging: false,
          allow_sequence_execution: false,
          allow_calendar_writes: false,
          allow_offer_preview: false,
          allow_offer_approval: false,
          allow_offer_issuance: false,
          allow_billing_checkout: false,
          allow_team_invites: false,
          max_discount_bps: 0,
          daily_action_mode: 'limited',
          daily_action_limit: 5,
          emergency_kill_switch: false,
        },
      ],
    ],
    ['workforce_agents', []],
    ['workforce_teams', []],
    ['workforce_connections', []],
    ['workforce_mcp_servers', []],
    ['workforce_mcp_tools', []],
    ['workforce_memory_entries', []],
    ['autopilot_objectives', []],
    ['autopilot_quotations', []],
    ['autopilot_policies', []],
    ['autopilot_role_profiles', []],
    ['autopilot_detection_events', []],
    ['autopilot_action_executions', []],
    ['autopilot_waitlist_entries', []],
    ['connected_accounts', [{
      id: '75000000-0000-4000-8000-000000000002', organization_id: ORG_A_ID,
      user_id: USERS.owner.id, provider: 'whatsapp', status: 'connected',
      metadata: { phone_number_id: '100200300400', mode: 'test', access_token: 'fixture-private' },
      updated_at: recentIso,
    }]],
    ['usage_records', []],
    ['ai_credit_reservations', []],
  ]);
}

export async function startFixture(port = FIXTURE_PORT) {
  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create role authenticated;
    create role anon;
    create role service_role;
    create table auth.users(id uuid primary key);
    create table public.workflows (
      id uuid primary key, user_id uuid, name text, description text,
      trigger text, action text, is_active boolean, channel text,
      ai_tone text, custom_prompt text, config jsonb
    );
  `);
  for (const u of Object.values(USERS)) {
    await db.query('insert into auth.users values ($1)', [u.id]);
  }
  for (const name of [
    '20261122214758_mobile_push_devices',
    '20261122214915_workflow_edit_version',
    '20261130160955_persist_owner_onboarding_progress',
  ]) {
    await db.exec(await readFile(`supabase/migrations/${name}.sql`, 'utf8'));
  }
  // Verify PGlite actually created onboarding_progress & workflow edit_version guard
  const opCheck = await db.query(`select to_regclass('public.onboarding_progress') as tbl`);
  if (!opCheck.rows[0]?.tbl) throw new Error('onboarding_progress migration failed in PGlite');
  await db.query(`insert into workflows(id, user_id, name) values($1,$2,'initial')`, [randomUUID(), USERS.owner.id]);
  const r1 = await db.query(`update workflows set name='first' where edit_version=0 returning edit_version`);
  const r2 = await db.query(`update workflows set name='stale' where edit_version=0 returning edit_version`);
  if (Number(r1.rows[0]?.edit_version) !== 1 || r2.rows.length) {
    throw new Error('PGlite workflow edit_version guard failed');
  }

  const tables = createInitialTables();
  // Exercise the real Phase 5.1 snapshot function over synthetic billing rows.
  await db.exec(`
    CREATE TABLE organizations(id uuid primary key, status text, plan text, settings jsonb);
    CREATE TABLE organization_members(organization_id uuid, user_id uuid, role text);
    CREATE TABLE subscriptions(organization_id uuid, plan_id text, selected_platform text, status text,
      trial_ends_at timestamptz, grace_period_ends_at timestamptz, current_period_end timestamptz,
      is_reviewer_exempt boolean, updated_at timestamptz);
    CREATE TABLE subscription_addons(organization_id uuid, addon_id text, kind text, resource text,
      remaining_quantity int, expires_at timestamptz, status text);
    CREATE TABLE entitlement_overrides(organization_id uuid, resource text, override_value int,
      expires_at timestamptz, revoked_at timestamptz);
    CREATE TABLE internal_business_entitlements(organization_id uuid, plan_equivalent text,
      is_non_revenue boolean, status text, track_internal_usage boolean);
  `);
  const snapshotSql = await readFile('supabase/migrations/20261223060000_phase51_connect_and_entitlements_atomic.sql', 'utf8');
  await db.exec(snapshotSql.slice(0, snapshotSql.indexOf('$$;', snapshotSql.indexOf('CREATE OR REPLACE FUNCTION public.get_organization_entitlements_snapshot')) + 3));
  for (const org of tables.get('organizations')) {
    await db.query('INSERT INTO organizations VALUES ($1,$2,$3,$4)', [org.id, 'active', org.plan, org.settings]);
  }
  for (const member of tables.get('organization_members')) {
    await db.query('INSERT INTO organization_members VALUES ($1,$2,$3)', [member.organization_id, member.user_id, member.role]);
  }
  for (const sub of tables.get('subscriptions')) {
    await db.query('INSERT INTO subscriptions(organization_id,plan_id,status,current_period_end,updated_at) VALUES ($1,$2,$3,$4,$5)',
      [sub.organization_id, sub.plan_id, sub.status, sub.current_period_end, sub.updated_at]);
  }
  const requests = [];
  const failures = new Set();
  const delays = new Map();

  function parseOrClause(row, clause) {
    // Handles simple PostgREST or=(field.ilike.%q%,field2.eq.val)
    const inner = clause.replace(/^\(|\)$/g, '');
    const parts = inner.split(',');
    return parts.some((part) => {
      const m = part.match(/^([a-z0-9_]+)\.(ilike|eq|neq|is)\.(.+)$/i);
      if (!m) return false;
      const [, col, op, rawVal] = m;
      const val = rawVal.replace(/^"|"$/g, '');
      if (op === 'eq') return String(row[col]) === val;
      if (op === 'neq') return String(row[col]) !== val;
      if (op === 'is') return val === 'null' ? row[col] == null : String(row[col]) === val;
      if (op === 'ilike') {
        const needle = val.replace(/^%|%$/g, '').toLowerCase();
        return String(row[col] ?? '').toLowerCase().includes(needle);
      }
      return false;
    });
  }

  function matchesFilter(row, key, value) {
    if (key === 'select' || key === 'order' || key === 'limit' || key === 'offset' || key === 'on_conflict' || key === 'columns') return true;
    if (key === 'or') return parseOrClause(row, value);
    if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
    if (value.startsWith('neq.')) return String(row[key]) !== value.slice(4);
    if (value.startsWith('gte.')) return Date.parse(row[key]) >= Date.parse(value.slice(4));
    if (value.startsWith('gt.')) return Date.parse(row[key]) > Date.parse(value.slice(3));
    if (value.startsWith('lt.')) return Date.parse(row[key]) < Date.parse(value.slice(3));
    if (value.startsWith('lte.')) return Date.parse(row[key]) <= Date.parse(value.slice(4));
    if (value.startsWith('ilike.')) {
      const needle = value.slice(6).replace(/^%|%$/g, '').toLowerCase();
      return String(row[key] ?? '').toLowerCase().includes(needle);
    }
    if (value === 'is.null') return row[key] == null;
    if (value === 'not.is.null') return row[key] != null;
    if (value.startsWith('in.(')) {
      const list = value.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, ''));
      return list.includes(String(row[key]));
    }
    return true;
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    const pathname = url.pathname;
    res.setHeader('Access-Control-Allow-Origin', `http://127.0.0.1:${APP_PORT}`);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS,POST,PATCH,DELETE,PUT');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range');
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    if (req.method === 'OPTIONS') return send(204);

    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body;
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return send(400, { message: 'Invalid JSON' });
    }

    // Control plane (test runner only)
    if (pathname === '/__fixture/stats' && req.method === 'GET') {
      return send(200, { requests: requests.length, byOp: requests.reduce((acc, r) => ((acc[r.op] = (acc[r.op] || 0) + 1), acc), {}) });
    }
    if (pathname === '/__fixture/reset-stats' && req.method === 'POST') {
      requests.length = 0;
      return send(200, { ok: true });
    }
    if (pathname === '/__fixture/inject-failure' && req.method === 'POST') {
      if (body.clear) failures.clear();
      else if (body.op) {
        if (body.enabled) failures.add(body.op);
        else failures.delete(body.op);
      }
      return send(200, { failures: [...failures] });
    }
    if (pathname === '/__fixture/inject-delay' && req.method === 'POST') {
      if (body.clear) delays.clear();
      else if (body.op && typeof body.ms === 'number') delays.set(body.op, body.ms);
      return send(200, { delays: Object.fromEntries(delays) });
    }
    if (pathname === '/__fixture/table' && req.method === 'GET') {
      const t = url.searchParams.get('name');
      return send(200, { rows: tables.get(t) || [] });
    }

    // Auth endpoints
    if (pathname === '/auth/v1/token') {
      const matchUser =
        body.refresh_token?.startsWith('refresh-')
          ? USERS[body.refresh_token.replace('refresh-', '')]
          : Object.values(USERS).find((u) => u.email === body.email && body.password === PASSWORD);
      if (!matchUser) {
        return send(400, { error: 'invalid_grant', message: 'Invalid login credentials' });
      }
      const key = Object.entries(USERS).find(([, u]) => u.id === matchUser.id)[0];
      return send(200, {
        access_token: makeToken(key),
        refresh_token: `refresh-${key}`,
        expires_in: 86400,
        token_type: 'bearer',
        user: authUserPayload(matchUser),
      });
    }
    if (pathname === '/auth/v1/user') {
      const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      const u = userFromToken(bearer);
      if (!u) return send(401, { message: 'Invalid JWT' });
      return send(200, authUserPayload(u));
    }
    if (pathname === '/auth/v1/logout') return send(204);

    if (!pathname.startsWith('/rest/v1/')) {
      return send(404, { message: 'Fixture endpoint unavailable' });
    }

    const table = pathname.slice('/rest/v1/'.length);
    const op = `${req.method} ${table}`;
    requests.push({ op, ts: Date.now() });
    if (delays.has(op)) await sleep(delays.get(op));
    if (failures.has(op) || failures.has(`* ${table}`)) {
      return send(500, { code: 'XX000', message: 'Injected database outage — relation details redacted' });
    }

    // Minimal RPC support
    if (table.startsWith('rpc/')) {
      const rpcName = table.slice(4);
      if (rpcName === 'get_organization_entitlements_snapshot') {
        const result = await db.query('SELECT public.get_organization_entitlements_snapshot($1) AS snapshot', [body.p_organization_id]);
        return send(200, result.rows[0].snapshot);
      }
      if (rpcName === 'sxie_booking_demand_series') {
        return send(200, [{ day: '2026-12-20', bookings: 2 }, { day: '2026-12-21', bookings: 4 }]);
      }
      if (rpcName === 'get_usage_period_totals' || rpcName === 'get_billed_ai_period_totals') {
        return send(200, []);
      }
      if (rpcName === 'get_billed_ai_reservation_totals') {
        return send(200, [{ reserved_total: 0, reserved_included: 0, legacy_unmetered: 0 }]);
      }
      if (rpcName === 'record_usage_event') return send(200, true);
      if (rpcName === 'admit_workspace_ai_turn' || rpcName === 'admit_billed_ai_turn') return send(200, 'admitted');
      if (rpcName === 'admit_bundled_ai_operation') return send(200, 'admitted');
      if (rpcName === 'begin_billed_ai_attempt' || rpcName === 'finish_billed_ai_attempt') return send(200, true);
      if (rpcName === 'begin_billed_ai_execution') return send(200, 'started');
      if (rpcName === 'settle_billed_ai_turn') return send(200, 'settled');
      if (rpcName === 'book_appointment_atomic') {
        const list = tables.get('appointments') || [];
        const row = {
          id: randomUUID(),
          organization_id: body.p_org_id,
          user_id: body.p_user_id,
          customer_name: body.p_customer_name,
          customer_email: body.p_customer_email,
          customer_phone: body.p_customer_phone,
          service_name: body.p_service_name,
          start_time: body.p_start_time,
          end_time: body.p_end_time,
          timezone: body.p_timezone,
          status: body.p_status || 'scheduled',
          notes: body.p_notes || '',
          created_at: new Date().toISOString(),
        };
        list.push(row);
        tables.set('appointments', list);
        return send(200, { success: true, appointment: row });
      }
      return send(200, []);
    }

    const rows = tables.get(table) ?? [];
    tables.set(table, rows);

    let selected = rows.filter((row) =>
      [...url.searchParams].every(([k, v]) => matchesFilter(row, k, v))
    );

    const orderParam = url.searchParams.get('order');
    if (orderParam) {
      const [col, dir] = orderParam.split(',')[0].split('.');
      selected = [...selected].sort((a, b) => {
        const av = a[col] ?? '';
        const bv = b[col] ?? '';
        const cmp = String(av).localeCompare(String(bv));
        return dir === 'desc' ? -cmp : cmp;
      });
    }
    const limitParam = url.searchParams.get('limit');
    if (limitParam && Number.isFinite(Number(limitParam))) {
      selected = selected.slice(0, Math.max(0, Number(limitParam)));
    }

    if (req.method === 'HEAD') {
      res.setHeader('Content-Range', `0-${Math.max(0, selected.length - 1)}/${selected.length}`);
      if (url.searchParams.get('limit') === '0' || selected.length === 0) {
        res.setHeader('Content-Range', `*/${selected.length}`);
      }
      return send(200);
    }

    if (req.method === 'POST') {
      const incoming = Array.isArray(body) ? body : [body];
      const onConflict = url.searchParams.get('on_conflict');
      const created = [];
      for (const item of incoming) {
        if (onConflict) {
          const cols = onConflict.split(',').map((c) => c.trim());
          const existing = rows.find((r) => cols.every((c) => String(r[c]) === String(item[c])));
          if (existing) {
            Object.assign(existing, item);
            created.push(existing);
            continue;
          }
        }
        const row = { id: randomUUID(), created_at: new Date().toISOString(), ...item };
        rows.push(row);
        created.push(row);
      }
      if (req.headers.accept?.includes('vnd.pgrst.object')) {
        return send(201, created[0] ?? null);
      }
      return send(201, created);
    }

    if (req.method === 'PATCH') {
      for (const row of selected) {
        Object.assign(row, body);
        if (table === 'workflows') row.edit_version = Number(row.edit_version || 0) + 1;
      }
      if (req.headers.accept?.includes('vnd.pgrst.object')) {
        return selected.length === 1 ? send(200, selected[0]) : send(406, { code: 'PGRST116', message: 'Expected one row' });
      }
      return send(200, selected);
    }

    if (req.method === 'DELETE') {
      tables.set(table, rows.filter((r) => !selected.includes(r)));
      return send(200, selected);
    }

    if (req.headers.accept?.includes('vnd.pgrst.object')) {
      if (selected.length === 1) return send(200, selected[0]);
      if (selected.length === 0 && req.headers.prefer?.includes('return=representation')) return send(200, null);
      return send(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
    }
    return send(200, selected);
  });

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return {
    server,
    db,
    tables,
    requests,
    failures,
    delays,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      await db.close();
    },
  };
}

// Allow standalone execution if needed
if (process.argv[1] && process.argv[1].endsWith('fixture.mjs')) {
  const f = await startFixture(FIXTURE_PORT);
  console.log(`M26.1 PGlite fixture listening on http://127.0.0.1:${FIXTURE_PORT}`);
  const stop = async () => {
    await f.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
