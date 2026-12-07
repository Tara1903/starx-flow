import 'dotenv/config';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { STAGING_SYNTHETIC_LEADS } from '../src/lib/sales/stagingFixtures';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const stagingOrgId = process.env.STAGING_SALES_ORG_ID;
const founderUserId = process.env.STAGING_FOUNDER_USER_ID;
const starUserId = process.env.STAGING_STAR_USER_ID;

if (!url || !serviceKey || !stagingOrgId || !founderUserId) {
  console.error('Required env vars: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, STAGING_SALES_ORG_ID, STAGING_FOUNDER_USER_ID');
  process.exit(1);
}

async function main() {
  const supabase = createClient(url!, serviceKey!, { auth: { persistSession: false } });

  // 1. Ensure isolated staging workspace policy (all live switches OFF)
  await supabase.from('sales_workspace_policies').upsert({
    organization_id: stagingOrgId,
    environment: 'staging',
    allow_external_actions: false,
    founding100_live: false,
    checkout_live: false,
    emergency_kill_switch: false,
    autonomous_routine_crm: false,
    max_discount_bps: 2000,
    default_daily_action_limit: 100,
    updated_by: founderUserId,
  });

  // 2. Bind founder_approver & optional restricted Star sales_proposer profile
  await supabase.from('sales_agent_profiles').upsert(
    {
      organization_id: stagingOrgId,
      user_id: founderUserId,
      profile_role: 'founder_approver',
      is_active: true,
      allow_crm_read: true,
      allow_proposals: true,
      allow_apply_changes: true,
      allow_routine_crm: true,
      allow_outbound_messaging: false,
      allow_sequence_execution: false,
      allow_calendar_writes: false,
      allow_offer_preview: true,
      allow_offer_approval: true,
      allow_offer_issuance: true,
      allow_billing_checkout: true,
      allow_team_invites: false,
      max_discount_bps: 2000,
      daily_action_limit: 250,
      emergency_kill_switch: false,
      created_by: founderUserId,
    },
    { onConflict: 'organization_id,user_id' }
  );

  if (starUserId) {
    await supabase.from('sales_agent_profiles').upsert(
      {
        organization_id: stagingOrgId,
        user_id: starUserId,
        profile_role: 'sales_proposer',
        is_active: true,
        allow_crm_read: true,
        allow_proposals: true,
        allow_apply_changes: false,
        allow_routine_crm: false,
        allow_outbound_messaging: false,
        allow_sequence_execution: false,
        allow_calendar_writes: false,
        allow_offer_preview: true,
        allow_offer_approval: false,
        allow_offer_issuance: false,
        allow_billing_checkout: false,
        allow_team_invites: false,
        max_discount_bps: 1500,
        daily_action_limit: 50,
        emergency_kill_switch: false,
        notes: 'Restricted staging sales-agent profile for Star (propose + preview only)',
        created_by: founderUserId,
      },
      { onConflict: 'organization_id,user_id' }
    );
  }

  // 3. Seed synthetic leads only (zero production customer PII)
  for (const lead of STAGING_SYNTHETIC_LEADS) {
    await supabase.from('leads').upsert({
      id: lead.id,
      user_id: founderUserId,
      organization_id: stagingOrgId,
      business_id: lead.business_id,
      name: lead.name,
      company_name: lead.company_name,
      website: lead.company_domain ? `https://${lead.company_domain}` : null,
      email: lead.email,
      phone: lead.phone,
      status: lead.status,
      source: 'manual',
      source_ref: lead.source_ref,
      score: lead.score,
      version: lead.version,
      contactability: lead.contactability,
      suppression_reason: lead.suppression_reason,
      qualification_note: lead.qualification_note,
    });
  }

  // 4. Seed Staging Founding 100 campaign in draft/staging or test-active window
  await supabase.from('founding100_campaigns').upsert(
    {
      id: '00000000-0000-4000-8000-00000000f100',
      environment: 'staging',
      state: 'active',
      campaign_zone: 'UTC',
      starts_at: new Date(Date.now() - 3600_000).toISOString(),
      ends_at: new Date(Date.now() + 90 * 86400_000).toISOString(),
      total_slots: 100,
      committed_count: 0,
      reserved_count: 0,
      policy_version: 'f100-policy-v1',
      kill_switch_engaged: false,
      metadata: { seeded_by: crypto.randomUUID(), staging_only: true },
    },
    { onConflict: 'environment' }
  );

  console.log(`Seeded staging workspace ${stagingOrgId} with synthetic leads, F100 campaign, and restricted profiles.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
