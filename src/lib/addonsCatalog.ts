/**
 * StarX Flow — Final Add-ons & Additional Usage Policy v1.0.0
 * Authoritative catalog for all one-time consumption packs and recurring capacity upgrades.
 * Decimal storage accounting: 1 MB = 1,000,000 bytes, 1 GB = 1,000 MB, 1 TB = 1,000 GB.
 */

import type { PaidPlanTier, PlatformChannel, PlanFeatureFlags } from './plans';

export const ADDONS_CATALOG_VERSION = '1.0.0';
export const MIN_STANDALONE_PURCHASE_CENTS = 500; // $5.00 USD
export const BYTES_PER_MB = 1_000_000;
export const MB_PER_GB = 1_000;
export const GB_PER_TB = 1_000;

export type AddonLaunchTier = 'initial' | 'demand' | 'infra_dependent';

export interface AddonProduct {
  id: string;
  version: string;
  name: string;
  category:
    | 'ai_credits'
    | 'automation_executions'
    | 'automated_messages'
    | 'email_delivery'
    | 'bandwidth'
    | 'appointments'
    | 'orders'
    | 'form_submissions'
    | 'campaigns'
    | 'team_workspace'
    | 'storage_kb'
    | 'crm'
    | 'calendar_booking'
    | 'business_os'
    | 'automation_comms';
  kind: 'consumption_pack' | 'recurring_capacity';
  resource: string;
  quantity: number;
  unitLabel: string;
  priceUsd: number;
  priceInCents: number;
  annualPriceUsd?: number; // 12x monthly (no additional annual discount)
  annualPriceInCents?: number;
  expiryMonths?: number; // 12 for consumption packs
  eligiblePlans: PaidPlanTier[];
  eligibleChannels?: PlatformChannel[];
  requiredFeature?: keyof PlanFeatureFlags;
  samePlatformOnlyOnSingle?: boolean;
  maxPurchaseQuantity: number;
  launchTier: AddonLaunchTier;
  enabled: boolean;
  effectiveDate: string;
  creemExternalId: string;
  creemProductId?: string;
  creemAnnualProductId?: string;
}

const ALL_PAID: PaidPlanTier[] = ['single_platform', 'starter', 'growth', 'pro'];
const ALL_IN_ONE: PaidPlanTier[] = ['starter', 'growth', 'pro'];
const GROWTH_PRO: PaidPlanTier[] = ['growth', 'pro'];
const EFFECTIVE_DATE = '2026-12-06';

function pack(
  id: string,
  name: string,
  category: AddonProduct['category'],
  resource: string,
  quantity: number,
  unitLabel: string,
  priceUsd: number,
  launchTier: AddonLaunchTier,
  enabled: boolean,
  opts: Partial<AddonProduct> = {},
): AddonProduct {
  return {
    id,
    version: ADDONS_CATALOG_VERSION,
    name,
    category,
    kind: 'consumption_pack',
    resource,
    quantity,
    unitLabel,
    priceUsd,
    priceInCents: priceUsd * 100,
    expiryMonths: 12,
    eligiblePlans: ALL_PAID,
    maxPurchaseQuantity: 10,
    launchTier,
    enabled,
    effectiveDate: EFFECTIVE_DATE,
    creemExternalId: `starx-flow-${id.replace(/_/g, '-')}`,
    ...opts,
  };
}

function recurring(
  id: string,
  name: string,
  category: AddonProduct['category'],
  resource: string,
  quantity: number,
  unitLabel: string,
  monthlyUsd: number,
  launchTier: AddonLaunchTier,
  enabled: boolean,
  opts: Partial<AddonProduct> = {},
): AddonProduct {
  return {
    id,
    version: ADDONS_CATALOG_VERSION,
    name,
    category,
    kind: 'recurring_capacity',
    resource,
    quantity,
    unitLabel,
    priceUsd: monthlyUsd,
    priceInCents: monthlyUsd * 100,
    annualPriceUsd: monthlyUsd * 12,
    annualPriceInCents: monthlyUsd * 12 * 100,
    eligiblePlans: ALL_PAID,
    maxPurchaseQuantity: 20,
    launchTier,
    enabled,
    effectiveDate: EFFECTIVE_DATE,
    creemExternalId: `starx-flow-${id.replace(/_/g, '-')}`,
    ...opts,
  };
}

export const ADDON_PRODUCTS: AddonProduct[] = [
  // 1. AI credit packs (7)
  pack('ai_credits_1000', '1,000 AI Credits', 'ai_credits', 'ai_credits', 1000, 'credits', 5, 'initial', true, { creemProductId: 'prod_3b7UG40hHsh1tQLsLKiYES' }),
  pack('ai_credits_2000', '2,000 AI Credits', 'ai_credits', 'ai_credits', 2000, 'credits', 8, 'initial', true, { creemProductId: 'prod_4sYIG9RnR2HmAE6rdpiD2n' }),
  pack('ai_credits_5000', '5,000 AI Credits', 'ai_credits', 'ai_credits', 5000, 'credits', 18, 'initial', true, { creemProductId: 'prod_3d7e5rIHWYibPwDBGbztT0' }),
  pack('ai_credits_10000', '10,000 AI Credits', 'ai_credits', 'ai_credits', 10000, 'credits', 34, 'initial', true, { creemProductId: 'prod_S1Lsxw7LYbcXhR2Vg2q97' }),
  pack('ai_credits_25000', '25,000 AI Credits', 'ai_credits', 'ai_credits', 25000, 'credits', 79, 'infra_dependent', false),
  pack('ai_credits_50000', '50,000 AI Credits', 'ai_credits', 'ai_credits', 50000, 'credits', 149, 'infra_dependent', false),
  pack('ai_credits_100000', '100,000 AI Credits', 'ai_credits', 'ai_credits', 100000, 'credits', 279, 'infra_dependent', false),

  // 2. Automation execution packs (8)
  pack('automation_2500', '2,500 Automation Executions', 'automation_executions', 'automation_executions', 2500, 'executions', 5, 'initial', true, { creemProductId: 'prod_7GqXq3mLdCNFpEVYUMe2zA' }),
  pack('automation_5000', '5,000 Automation Executions', 'automation_executions', 'automation_executions', 5000, 'executions', 8, 'initial', true, { creemProductId: 'prod_5giO4g9tvMzb9lA5DZuNS8' }),
  pack('automation_10000', '10,000 Automation Executions', 'automation_executions', 'automation_executions', 10000, 'executions', 12, 'initial', true, { creemProductId: 'prod_wnfyws7M7d5f40iaRRkmM' }),
  pack('automation_25000', '25,000 Automation Executions', 'automation_executions', 'automation_executions', 25000, 'executions', 27, 'infra_dependent', false),
  pack('automation_50000', '50,000 Automation Executions', 'automation_executions', 'automation_executions', 50000, 'executions', 49, 'infra_dependent', false),
  pack('automation_100000', '100,000 Automation Executions', 'automation_executions', 'automation_executions', 100000, 'executions', 89, 'infra_dependent', false),
  pack('automation_250000', '250,000 Automation Executions', 'automation_executions', 'automation_executions', 250000, 'executions', 199, 'infra_dependent', false),
  pack('automation_500000', '500,000 Automation Executions', 'automation_executions', 'automation_executions', 500000, 'executions', 369, 'infra_dependent', false),

  // 3. Automated messaging packs (7)
  pack('messages_5000', '5,000 Automated Messages', 'automated_messages', 'automated_outbound_messages', 5000, 'messages', 5, 'initial', true, { creemProductId: 'prod_6zSCplYgRMUxIw07L97CvG' }),
  pack('messages_10000', '10,000 Automated Messages', 'automated_messages', 'automated_outbound_messages', 10000, 'messages', 9, 'initial', true, { creemProductId: 'prod_5iUWA2UJAPudwZesACWSUT' }),
  pack('messages_25000', '25,000 Automated Messages', 'automated_messages', 'automated_outbound_messages', 25000, 'messages', 19, 'infra_dependent', false),
  pack('messages_50000', '50,000 Automated Messages', 'automated_messages', 'automated_outbound_messages', 50000, 'messages', 35, 'infra_dependent', false),
  pack('messages_100000', '100,000 Automated Messages', 'automated_messages', 'automated_outbound_messages', 100000, 'messages', 65, 'infra_dependent', false),
  pack('messages_250000', '250,000 Automated Messages', 'automated_messages', 'automated_outbound_messages', 250000, 'messages', 149, 'infra_dependent', false),
  pack('messages_500000', '500,000 Automated Messages', 'automated_messages', 'automated_outbound_messages', 500000, 'messages', 279, 'infra_dependent', false),

  // 4. Email delivery packs (7) - requires Email channel
  pack('emails_1000', '1,000 Platform-Funded Emails', 'email_delivery', 'platform_funded_emails', 1000, 'emails', 5, 'initial', false, { eligibleChannels: ['email'] }),
  pack('emails_2500', '2,500 Platform-Funded Emails', 'email_delivery', 'platform_funded_emails', 2500, 'emails', 8, 'initial', false, { eligibleChannels: ['email'] }),
  pack('emails_5000', '5,000 Platform-Funded Emails', 'email_delivery', 'platform_funded_emails', 5000, 'emails', 15, 'infra_dependent', false, { eligibleChannels: ['email'] }),
  pack('emails_10000', '10,000 Platform-Funded Emails', 'email_delivery', 'platform_funded_emails', 10000, 'emails', 28, 'infra_dependent', false, { eligibleChannels: ['email'] }),
  pack('emails_25000', '25,000 Platform-Funded Emails', 'email_delivery', 'platform_funded_emails', 25000, 'emails', 65, 'infra_dependent', false, { eligibleChannels: ['email'] }),
  pack('emails_50000', '50,000 Platform-Funded Emails', 'email_delivery', 'platform_funded_emails', 50000, 'emails', 119, 'infra_dependent', false, { eligibleChannels: ['email'] }),
  pack('emails_100000', '100,000 Platform-Funded Emails', 'email_delivery', 'platform_funded_emails', 100000, 'emails', 219, 'infra_dependent', false, { eligibleChannels: ['email'] }),

  // 5. Team and workspace recurring add-ons (5)
  recurring('team_members_2', '2 Additional Team Members', 'team_workspace', 'team_members', 2, 'members', 9, 'initial', true, { creemProductId: 'prod_vcy7yQqOtpuDCDu1Bb5nt', creemAnnualProductId: 'prod_2s1RJo9hsNs5UJhvbM4uvh' }),
  recurring('connected_account_1', '1 Additional Connected Account', 'team_workspace', 'connected_accounts', 1, 'account', 7, 'initial', true, { samePlatformOnlyOnSingle: true, creemProductId: 'prod_6fEecUfIjxpQUdPPDGZnnQ', creemAnnualProductId: 'prod_76GCJKHlPvwdzjwzuZZiZh' }),
  recurring('ai_agents_3', '3 Additional AI Workforce Agents', 'team_workspace', 'ai_agents', 3, 'agents', 9, 'initial', true, { creemProductId: 'prod_1t6DebOVngK8t5lB2hqZlw', creemAnnualProductId: 'prod_1TVwoxNT0YeoV9Ca5TDAx4' }),
  recurring('workspace_1', '1 Additional Workspace', 'team_workspace', 'workspaces', 1, 'workspace', 15, 'demand', false, { eligiblePlans: GROWTH_PRO, requiredFeature: 'multiple_workspaces' }),
  recurring('custom_roles_10', '10 Additional Custom Team Roles', 'team_workspace', 'custom_roles', 10, 'roles', 5, 'demand', false),

  // 6. Storage (5), Bandwidth (5), Knowledge-base capacity (4) - Decimal storage (1 GB = 1,000 MB)
  recurring('storage_20gb', '20 GB Additional Storage', 'storage_kb', 'total_storage_mb', 20_000, 'MB', 9, 'initial', true, { creemProductId: 'prod_5fQygmteXerTcZYgecEe36', creemAnnualProductId: 'prod_5U6lYY1Mfg90cNJh6jqHNC' }),
  recurring('storage_50gb', '50 GB Additional Storage', 'storage_kb', 'total_storage_mb', 50_000, 'MB', 19, 'demand', false),
  recurring('storage_100gb', '100 GB Additional Storage', 'storage_kb', 'total_storage_mb', 100_000, 'MB', 35, 'infra_dependent', false),
  recurring('storage_250gb', '250 GB Additional Storage', 'storage_kb', 'total_storage_mb', 250_000, 'MB', 79, 'infra_dependent', false),
  recurring('storage_500gb', '500 GB Additional Storage', 'storage_kb', 'total_storage_mb', 500_000, 'MB', 149, 'infra_dependent', false),

  pack('bandwidth_25gb', '25 GB Additional Bandwidth', 'bandwidth', 'monthly_bandwidth_mb', 25_000, 'MB', 7, 'demand', false),
  pack('bandwidth_100gb', '100 GB Additional Bandwidth', 'bandwidth', 'monthly_bandwidth_mb', 100_000, 'MB', 25, 'infra_dependent', false),
  pack('bandwidth_250gb', '250 GB Additional Bandwidth', 'bandwidth', 'monthly_bandwidth_mb', 250_000, 'MB', 55, 'infra_dependent', false),
  pack('bandwidth_500gb', '500 GB Additional Bandwidth', 'bandwidth', 'monthly_bandwidth_mb', 500_000, 'MB', 105, 'infra_dependent', false),
  pack('bandwidth_1tb', '1 TB Additional Bandwidth', 'bandwidth', 'monthly_bandwidth_mb', 1_000_000, 'MB', 199, 'infra_dependent', false),

  recurring('kb_2gb', '2 GB Knowledge-Base Capacity', 'storage_kb', 'kb_storage_mb', 2_000, 'MB', 7, 'demand', false),
  recurring('kb_5gb', '5 GB Knowledge-Base Capacity', 'storage_kb', 'kb_storage_mb', 5_000, 'MB', 15, 'demand', false),
  recurring('kb_10gb', '10 GB Knowledge-Base Capacity', 'storage_kb', 'kb_storage_mb', 10_000, 'MB', 25, 'infra_dependent', false),
  recurring('kb_25gb', '25 GB Knowledge-Base Capacity', 'storage_kb', 'kb_storage_mb', 25_000, 'MB', 55, 'infra_dependent', false),

  // 7. CRM add-ons (9)
  recurring('crm_contacts_10k', '10,000 Additional CRM Contacts', 'crm', 'crm_contacts', 10_000, 'contacts', 12, 'initial', true, { creemProductId: 'prod_1Fj1m7JGDG8sIIBlSeijeo', creemAnnualProductId: 'prod_2QZWUi3THhujBLLokYpNtN' }),
  recurring('crm_contacts_25k', '25,000 Additional CRM Contacts', 'crm', 'crm_contacts', 25_000, 'contacts', 25, 'demand', false),
  recurring('crm_contacts_50k', '50,000 Additional CRM Contacts', 'crm', 'crm_contacts', 50_000, 'contacts', 45, 'infra_dependent', false),
  recurring('crm_contacts_100k', '100,000 Additional CRM Contacts', 'crm', 'crm_contacts', 100_000, 'contacts', 79, 'infra_dependent', false),
  recurring('crm_fields_50', '50 Additional Custom CRM Fields', 'crm', 'custom_fields', 50, 'fields', 5, 'demand', false),
  recurring('crm_segments_50', '50 Additional Customer Segments', 'crm', 'customer_segments', 50, 'segments', 7, 'demand', false),
  recurring('crm_pipelines_10', '10 Additional CRM Pipelines', 'crm', 'crm_pipelines', 10, 'pipelines', 7, 'demand', false),
  recurring('crm_sequences_20', '20 Additional Active CRM Sequences', 'crm', 'active_crm_sequences', 20, 'sequences', 9, 'demand', false),
  recurring('crm_tags_1000', '1,000 Additional CRM Tags', 'crm', 'tags', 1000, 'tags', 5, 'demand', false),

  // 8. Calendar & Appointment add-ons (4 recurring + 6 packs)
  recurring('calendars_10', '10 Additional Connected Calendars', 'calendar_booking', 'connected_calendars', 10, 'calendars', 7, 'demand', false),
  recurring('booking_pages_10', '10 Additional Booking Pages', 'calendar_booking', 'booking_pages', 10, 'pages', 7, 'demand', false),
  recurring('appointment_types_50', '50 Additional Appointment Types', 'calendar_booking', 'appointment_types', 50, 'types', 7, 'demand', false),
  recurring('reminder_rules_20', '20 Additional Reminder Rules', 'calendar_booking', 'reminder_rules', 20, 'rules', 5, 'demand', false),

  pack('appointments_1000', '1,000 Additional Appointments', 'appointments', 'appointments_per_month', 1000, 'appointments', 5, 'demand', false),
  pack('appointments_2500', '2,500 Additional Appointments', 'appointments', 'appointments_per_month', 2500, 'appointments', 11, 'demand', false),
  pack('appointments_5000', '5,000 Additional Appointments', 'appointments', 'appointments_per_month', 5000, 'appointments', 19, 'demand', false),
  pack('appointments_10000', '10,000 Additional Appointments', 'appointments', 'appointments_per_month', 10000, 'appointments', 35, 'infra_dependent', false),
  pack('appointments_25000', '25,000 Additional Appointments', 'appointments', 'appointments_per_month', 25000, 'appointments', 79, 'infra_dependent', false),
  pack('appointments_50000', '50,000 Additional Appointments', 'appointments', 'appointments_per_month', 50000, 'appointments', 149, 'infra_dependent', false),

  // 9. Business OS add-ons (5 recurring + 5 order packs + 5 form submission packs)
  recurring('products_2000', '2,000 Additional Products & Services', 'business_os', 'products_services', 2000, 'items', 7, 'demand', false),
  recurring('tasks_10000', '10,000 Additional Active Internal Tasks', 'business_os', 'active_internal_tasks', 10000, 'tasks', 7, 'demand', false),
  recurring('waiver_templates_25', '25 Additional Digital Waiver Templates', 'business_os', 'digital_waiver_templates', 25, 'templates', 7, 'demand', false, { eligiblePlans: ALL_IN_ONE, requiredFeature: 'digital_waivers' }),
  recurring('intake_templates_25', '25 Additional Intake Form Templates', 'business_os', 'intake_form_templates', 25, 'templates', 7, 'demand', false, { eligiblePlans: ALL_IN_ONE, requiredFeature: 'health_intake_forms' }),
  recurring('reputation_rules_25', '25 Additional Reputation Recovery Rules', 'business_os', 'reputation_recovery_rules', 25, 'rules', 7, 'demand', false),

  pack('orders_2500', '2,500 Additional Orders', 'orders', 'orders_per_month', 2500, 'orders', 5, 'demand', false),
  pack('orders_10000', '10,000 Additional Orders', 'orders', 'orders_per_month', 10000, 'orders', 15, 'demand', false),
  pack('orders_25000', '25,000 Additional Orders', 'orders', 'orders_per_month', 25000, 'orders', 35, 'infra_dependent', false),
  pack('orders_50000', '50,000 Additional Orders', 'orders', 'orders_per_month', 50000, 'orders', 59, 'infra_dependent', false),
  pack('orders_100000', '100,000 Additional Orders', 'orders', 'orders_per_month', 100000, 'orders', 109, 'infra_dependent', false),

  pack('form_submissions_2500', '2,500 Additional Form Submissions', 'form_submissions', 'form_submissions_per_month', 2500, 'submissions', 5, 'demand', false, { eligiblePlans: ALL_IN_ONE, requiredFeature: 'health_intake_forms' }),
  pack('form_submissions_10000', '10,000 Additional Form Submissions', 'form_submissions', 'form_submissions_per_month', 10000, 'submissions', 15, 'demand', false, { eligiblePlans: ALL_IN_ONE, requiredFeature: 'health_intake_forms' }),
  pack('form_submissions_25000', '25,000 Additional Form Submissions', 'form_submissions', 'form_submissions_per_month', 25000, 'submissions', 35, 'infra_dependent', false, { eligiblePlans: ALL_IN_ONE, requiredFeature: 'health_intake_forms' }),
  pack('form_submissions_50000', '50,000 Additional Form Submissions', 'form_submissions', 'form_submissions_per_month', 50000, 'submissions', 59, 'infra_dependent', false, { eligiblePlans: ALL_IN_ONE, requiredFeature: 'health_intake_forms' }),
  pack('form_submissions_100000', '100,000 Additional Form Submissions', 'form_submissions', 'form_submissions_per_month', 100000, 'submissions', 109, 'infra_dependent', false, { eligiblePlans: ALL_IN_ONE, requiredFeature: 'health_intake_forms' }),

  // 10. Automation & communication capacity (5 recurring + 5 campaign packs)
  recurring('workflows_20', '20 Additional Active Workflows', 'automation_comms', 'active_workflows', 20, 'workflows', 9, 'demand', false),
  recurring('web_chat_widgets_5', '5 Additional Web Chat Widgets', 'automation_comms', 'web_chat_widgets', 5, 'widgets', 9, 'demand', false, { eligibleChannels: ['web_chat'] }),
  recurring('web_chat_domains_10', '10 Additional Allowed Website Domains', 'automation_comms', 'web_chat_allowed_domains', 10, 'domains', 7, 'demand', false, { eligibleChannels: ['web_chat'] }),
  recurring('saved_replies_250', '250 Additional Saved Reply Templates', 'automation_comms', 'saved_reply_templates', 250, 'templates', 5, 'demand', false),
  recurring('ai_knowledge_sources_50', '50 Additional AI Knowledge Sources', 'automation_comms', 'ai_knowledge_sources', 50, 'sources', 7, 'demand', false),

  pack('campaigns_25', '25 Additional Campaigns', 'campaigns', 'campaigns_per_month', 25, 'campaigns', 5, 'demand', false),
  pack('campaigns_100', '100 Additional Campaigns', 'campaigns', 'campaigns_per_month', 100, 'campaigns', 15, 'demand', false),
  pack('campaigns_250', '250 Additional Campaigns', 'campaigns', 'campaigns_per_month', 250, 'campaigns', 29, 'infra_dependent', false),
  pack('campaigns_500', '500 Additional Campaigns', 'campaigns', 'campaigns_per_month', 500, 'campaigns', 49, 'infra_dependent', false),
  pack('campaigns_1000', '1,000 Additional Campaigns', 'campaigns', 'campaigns_per_month', 1000, 'campaigns', 89, 'infra_dependent', false),
];

export const ADDON_PRODUCTS_BY_ID: Record<string, AddonProduct> = Object.fromEntries(
  ADDON_PRODUCTS.map((p) => [p.id, p]),
);
