/**
 * StarX-Flow Canonical Billing Plans & Entitlements Registry (v1.0.0)
 * Single authoritative source of truth for all StarX-Flow subscription plans,
 * 7-day trial allowances, single-platform selections, add-ons, AI reference costs,
 * rate limits, feature flags, and Creem product mappings.
 */

export const PLAN_CATALOG_VERSION = '1.0.0';

export type PlanTier = 'trial' | 'single_platform' | 'starter' | 'growth' | 'pro' | 'free';
export type LegacyPlanTier = PlanTier;
export type PaidPlanTier = Exclude<PlanTier, 'trial' | 'free'>;
export type BillingCycle = 'monthly' | 'annual';
export type CreemBillingPeriod = 'every-month' | 'every-year';

export type PlatformChannel = 'whatsapp' | 'instagram' | 'messenger' | 'email' | 'web_chat';

export const PLATFORM_CHANNELS: readonly PlatformChannel[] = [
  'whatsapp',
  'instagram',
  'messenger',
  'email',
  'web_chat',
] as const;

export const PLATFORM_CHANNEL_LABELS: Record<PlatformChannel, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  messenger: 'Messenger',
  email: 'Email',
  web_chat: 'Web Chat',
};

export interface SinglePlatformChannelAvailability {
  channel: PlatformChannel;
  label: string;
  available: boolean;
  statusLabel: string;
  detail: string;
}

export const SINGLE_PLATFORM_CHANNEL_AVAILABILITY: Record<PlatformChannel, SinglePlatformChannelAvailability> = {
  web_chat: {
    channel: 'web_chat',
    label: 'Web Chat',
    available: true,
    statusLabel: 'Available now',
    detail: 'Embeddable website chat widget, AI Receptionist, Playground, and Unified Inbox live today.',
  },
  email: {
    channel: 'email',
    label: 'Email',
    available: true,
    statusLabel: 'Available now',
    detail: 'Verified Resend email inbox, threaded replies, and AI assistance live today.',
  },
  whatsapp: {
    channel: 'whatsapp',
    label: 'WhatsApp',
    available: true,
    statusLabel: 'Available now',
    detail: 'Official WhatsApp Business Cloud API approved via Meta App Review. Connect your business account and phone number; 24-hour window and approved template rules apply.',
  },
  instagram: {
    channel: 'instagram',
    label: 'Instagram',
    available: true,
    statusLabel: 'Available now',
    detail: 'Official Instagram Messaging approved via Meta App Review. Connect an eligible Instagram professional account; standard 24-hour messaging window applies.',
  },
  messenger: {
    channel: 'messenger',
    label: 'Messenger',
    available: true,
    statusLabel: 'Available now',
    detail: 'Official Facebook Messenger API approved via Meta App Review. Connect an authorized Facebook Page; standard 24-hour messaging window applies.',
  },
};

export const AVAILABLE_SINGLE_PLATFORM_CHANNELS: readonly PlatformChannel[] = PLATFORM_CHANNELS.filter(
  (channel) => SINGLE_PLATFORM_CHANNEL_AVAILABILITY[channel].available,
);

export function isSinglePlatformChannelAvailable(channel: PlatformChannel): boolean {
  return Boolean(SINGLE_PLATFORM_CHANNEL_AVAILABILITY[channel]?.available);
}

export interface PlanFeatureFlags {
  ai_workforce: boolean;
  ai_playground: boolean;
  ai_knowledge_base: boolean;
  human_handoff: boolean;
  crm: boolean;
  customer_segmentation: boolean;
  crm_sequences: boolean;
  orders_management: boolean;
  task_management: boolean;
  business_os_overview: boolean;
  appointment_management: boolean;
  google_calendar: boolean;
  outlook_calendar: boolean;
  internal_calendars: boolean;
  reputation_recovery: boolean;
  no_show_recovery: boolean;
  voice_note_transcription: boolean;
  android_application: boolean;
  mobile_offline_sync: boolean;
  push_notifications: boolean;
  standard_analytics: boolean;
  data_export_and_erasure: boolean;
  standard_audit_logs: boolean;
  custom_roles: boolean;
  unified_cross_channel_inbox: boolean;
  cross_platform_automation: boolean;
  digital_waivers: boolean;
  health_intake_forms: boolean;
  multiple_workspaces: boolean;
  advanced_analytics: boolean;
  advanced_permission_policies: boolean;
  extended_audit_history: boolean;
  custom_reporting: boolean;
  widget_branding_customization: boolean;
  remove_widget_branding: boolean;
  priority_support_queue: boolean;
  highest_queue_priority: boolean;
}

export interface PlanLimits {
  // 4.1 Workspace and account limits
  workspaces: number;
  team_members: number;
  platforms: number;
  connected_accounts: number;
  ai_agents: number;
  custom_roles: number;
  active_sessions_per_user: number;
  api_keys: number;

  // 4.2 CRM limits
  crm_contacts: number;
  custom_fields: number;
  customer_segments: number;
  crm_pipelines: number;
  active_crm_sequences: number;
  tags: number;
  contact_imports_per_month: number;

  // 4.3 Business management limits
  products_services: number;
  orders_per_month: number;
  active_internal_tasks: number;
  digital_waiver_templates: number;
  intake_form_templates: number;
  form_submissions_per_month: number;
  reputation_recovery_rules: number;

  // 4.4 Calendar & booking limits
  connected_calendars: number;
  appointments_per_month: number;
  booking_pages: number;
  appointment_types: number;
  reminder_rules: number;

  // 5.1 & 5.3 AI limits
  ai_credits_per_month: number;
  ai_requests_per_min: number;
  concurrent_ai_jobs: number;
  max_input_tokens: number;
  max_output_tokens: number;
  max_agent_steps: number;
  ai_knowledge_sources: number;
  kb_storage_mb: number;
  max_ai_duration_sec: number;

  // 6.1 & 6.3 Messaging & Web Chat limits
  automated_outbound_messages_per_month: number;
  campaigns_per_month: number;
  saved_reply_templates: number;
  concurrent_campaigns: number;
  platform_funded_emails_per_month: number;
  web_chat_widgets: number;
  web_chat_allowed_domains: number;

  // 7. Automation limits
  active_workflows: number;
  automation_executions_per_month: number;
  max_workflow_steps: number;
  concurrent_workflow_executions: number;
  min_scheduled_interval_min: number;
  max_workflow_duration_sec: number;

  // 8. Storage, bandwidth and retention
  total_storage_mb: number;
  monthly_bandwidth_mb: number;
  max_upload_mb: number;
  export_max_mb: number;
  automation_log_retention_days: number;
  analytics_history_days: number;
  audit_history_days: number;

  // 9.1 Distributed rate limits
  api_requests_per_min: number;
  db_writes_per_min: number;
  search_requests_per_min: number;
  outbound_sends_per_min: number;
  file_uploads_per_min: number;
  calendar_ops_per_min: number;
  data_imports_per_hour: number;
  data_exports_per_hour: number;
  campaign_launches_per_hour: number;
  api_requests_per_user_per_min: number;

  // Legacy compatibility aliases (mapped from canonical limits)
  ai_conversations: number;
  contacts: number;
  calendars: number;
  workflows: number;
  ai_requests: number;
  ai_tokens: number;
  whatsapp_messages: number;
  email_messages: number;
  instagram_messages: number;
  messenger_messages: number;
  web_chat_messages: number;
  knowledge_ingestion_mb: number;
  workflow_executions: number;
  sms_messages: number;
  voice_minutes: number;
  receptionist_jobs: number;
  lead_finder_searches: number;
}

export interface CanonicalPlan {
  id: PlanTier;
  version: string;
  name: string;
  price: number; // Monthly USD dollars
  priceInCents: number;
  annualPrice: number; // Annual USD dollars (2 months free)
  annualPriceInCents: number;
  annualSavings: number;
  interval: 'month';
  currency: 'USD';
  trialDays?: number;
  description: string;
  popular?: boolean;
  externalProductIds: {
    monthly: string;
    annual: string;
  };
  features: string[];
  featureFlags: PlanFeatureFlags;
  limits: PlanLimits;
}

export interface PlanBillingSpec {
  plan: CanonicalPlan;
  planId: PaidPlanTier;
  billingCycle: BillingCycle;
  billingPeriod: CreemBillingPeriod;
  price: number;
  priceInCents: number;
  currency: 'USD';
  externalProductId: string;
  configuredProductId?: string;
}

export const CREEM_EXTERNAL_PRODUCT_IDS: Record<PaidPlanTier, Record<BillingCycle, string>> = {
  single_platform: {
    monthly: 'starx-flow-single-platform-monthly',
    annual: 'starx-flow-single-platform-annual',
  },
  starter: {
    monthly: 'starx-flow-starter-monthly',
    annual: 'starx-flow-starter-annual',
  },
  growth: {
    monthly: 'starx-flow-growth-monthly',
    annual: 'starx-flow-growth-annual',
  },
  pro: {
    monthly: 'starx-flow-pro-monthly',
    annual: 'starx-flow-pro-annual',
  },
};

const BASE_FLAGS: PlanFeatureFlags = {
  ai_workforce: true,
  ai_playground: true,
  ai_knowledge_base: true,
  human_handoff: true,
  crm: true,
  customer_segmentation: true,
  crm_sequences: true,
  orders_management: true,
  task_management: true,
  business_os_overview: true,
  appointment_management: true,
  google_calendar: true,
  outlook_calendar: true,
  internal_calendars: true,
  reputation_recovery: true,
  no_show_recovery: true,
  voice_note_transcription: true,
  android_application: true,
  mobile_offline_sync: true,
  push_notifications: true,
  standard_analytics: true,
  data_export_and_erasure: true,
  standard_audit_logs: true,
  custom_roles: true,
  unified_cross_channel_inbox: false,
  cross_platform_automation: false,
  digital_waivers: false,
  health_intake_forms: false,
  multiple_workspaces: false,
  advanced_analytics: false,
  advanced_permission_policies: false,
  extended_audit_history: false,
  custom_reporting: false,
  widget_branding_customization: true,
  remove_widget_branding: true,
  priority_support_queue: false,
  highest_queue_priority: false,
};

export const CANONICAL_PLANS: Record<PlanTier, CanonicalPlan> = {
  trial: {
    id: 'trial',
    version: PLAN_CATALOG_VERSION,
    name: '7-Day Free Trial',
    price: 0,
    priceInCents: 0,
    annualPrice: 0,
    annualPriceInCents: 0,
    annualSavings: 0,
    interval: 'month',
    currency: 'USD',
    trialDays: 7,
    description: '7-day evaluation with fixed, non-renewable usage allowances. No credit card required.',
    externalProductIds: { monthly: '', annual: '' },
    features: [
      'All 5 platforms (1 connected account each)',
      '100 non-renewable AI credits',
      '2 team members & 1 AI agent',
      '100 CRM contacts & 100 automation runs',
      '100 MB storage & 500 MB bandwidth',
    ],
    featureFlags: {
      ...BASE_FLAGS,
      unified_cross_channel_inbox: true,
      cross_platform_automation: true,
      remove_widget_branding: false,
    },
    limits: {
      workspaces: 1,
      team_members: 2,
      platforms: 5,
      connected_accounts: 5,
      ai_agents: 1,
      custom_roles: 1,
      active_sessions_per_user: 3,
      api_keys: 1,
      crm_contacts: 100,
      custom_fields: 5,
      customer_segments: 3,
      crm_pipelines: 1,
      active_crm_sequences: 2,
      tags: 25,
      contact_imports_per_month: 2,
      products_services: 25,
      orders_per_month: 50,
      active_internal_tasks: 100,
      digital_waiver_templates: 0,
      intake_form_templates: 0,
      form_submissions_per_month: 0,
      reputation_recovery_rules: 1,
      connected_calendars: 1,
      appointments_per_month: 25,
      booking_pages: 1,
      appointment_types: 5,
      reminder_rules: 2,
      ai_credits_per_month: 100,
      ai_requests_per_min: 3,
      concurrent_ai_jobs: 1,
      max_input_tokens: 8192,
      max_output_tokens: 1024,
      max_agent_steps: 3,
      ai_knowledge_sources: 3,
      kb_storage_mb: 25,
      max_ai_duration_sec: 30,
      automated_outbound_messages_per_month: 100,
      campaigns_per_month: 1,
      saved_reply_templates: 5,
      concurrent_campaigns: 1,
      platform_funded_emails_per_month: 25,
      web_chat_widgets: 1,
      web_chat_allowed_domains: 1,
      active_workflows: 3,
      automation_executions_per_month: 100,
      max_workflow_steps: 5,
      concurrent_workflow_executions: 1,
      min_scheduled_interval_min: 60,
      max_workflow_duration_sec: 30,
      total_storage_mb: 100,
      monthly_bandwidth_mb: 500,
      max_upload_mb: 5,
      export_max_mb: 25,
      automation_log_retention_days: 7,
      analytics_history_days: 7,
      audit_history_days: 7,
      api_requests_per_min: 60,
      db_writes_per_min: 20,
      search_requests_per_min: 15,
      outbound_sends_per_min: 10,
      file_uploads_per_min: 2,
      calendar_ops_per_min: 10,
      data_imports_per_hour: 1,
      data_exports_per_hour: 1,
      campaign_launches_per_hour: 1,
      api_requests_per_user_per_min: 30,
      ai_conversations: 100,
      contacts: 100,
      calendars: 1,
      workflows: 3,
      ai_requests: 100,
      ai_tokens: 100000,
      whatsapp_messages: 100,
      email_messages: 25,
      instagram_messages: 100,
      messenger_messages: 100,
      web_chat_messages: 100,
      knowledge_ingestion_mb: 25,
      workflow_executions: 100,
      sms_messages: 0,
      voice_minutes: 0,
      receptionist_jobs: 0,
      lead_finder_searches: 0,
    },
  },
  single_platform: {
    id: 'single_platform',
    version: PLAN_CATALOG_VERSION,
    name: 'Single Platform',
    price: 19,
    priceInCents: 1900,
    annualPrice: 190,
    annualPriceInCents: 19000,
    annualSavings: 38,
    interval: 'month',
    currency: 'USD',
    description: 'For single-channel businesses (WhatsApp, Instagram, Messenger, Email, or Web Chat).',
    externalProductIds: CREEM_EXTERNAL_PRODUCT_IDS.single_platform,
    features: [
      '1 chosen platform (WhatsApp, Instagram, Messenger, Email, or Web Chat)',
      '2,000 monthly AI credits',
      '3 team members & 1 workspace',
      '2,500 CRM contacts',
      '1 GB storage & 5 GB bandwidth/mo',
      'AI Workforce, Business OS & Android app',
    ],
    featureFlags: { ...BASE_FLAGS },
    limits: {
      workspaces: 1,
      team_members: 3,
      platforms: 1,
      connected_accounts: 1,
      ai_agents: 3,
      custom_roles: 2,
      active_sessions_per_user: 5,
      api_keys: 2,
      crm_contacts: 2500,
      custom_fields: 15,
      customer_segments: 10,
      crm_pipelines: 2,
      active_crm_sequences: 5,
      tags: 100,
      contact_imports_per_month: 10,
      products_services: 100,
      orders_per_month: 1000,
      active_internal_tasks: 2500,
      digital_waiver_templates: 0,
      intake_form_templates: 0,
      form_submissions_per_month: 0,
      reputation_recovery_rules: 5,
      connected_calendars: 2,
      appointments_per_month: 250,
      booking_pages: 2,
      appointment_types: 15,
      reminder_rules: 5,
      ai_credits_per_month: 2000,
      ai_requests_per_min: 10,
      concurrent_ai_jobs: 2,
      max_input_tokens: 16384,
      max_output_tokens: 2048,
      max_agent_steps: 5,
      ai_knowledge_sources: 10,
      kb_storage_mb: 50,
      max_ai_duration_sec: 60,
      automated_outbound_messages_per_month: 3000,
      campaigns_per_month: 10,
      saved_reply_templates: 25,
      concurrent_campaigns: 1,
      platform_funded_emails_per_month: 250,
      web_chat_widgets: 1,
      web_chat_allowed_domains: 2,
      active_workflows: 10,
      automation_executions_per_month: 5000,
      max_workflow_steps: 15,
      concurrent_workflow_executions: 3,
      min_scheduled_interval_min: 15,
      max_workflow_duration_sec: 60,
      total_storage_mb: 1024,
      monthly_bandwidth_mb: 5120,
      max_upload_mb: 10,
      export_max_mb: 50,
      automation_log_retention_days: 30,
      analytics_history_days: 90,
      audit_history_days: 30,
      api_requests_per_min: 120,
      db_writes_per_min: 60,
      search_requests_per_min: 30,
      outbound_sends_per_min: 30,
      file_uploads_per_min: 5,
      calendar_ops_per_min: 20,
      data_imports_per_hour: 3,
      data_exports_per_hour: 3,
      campaign_launches_per_hour: 3,
      api_requests_per_user_per_min: 60,
      ai_conversations: 2000,
      contacts: 2500,
      calendars: 2,
      workflows: 10,
      ai_requests: 2000,
      ai_tokens: 2000000,
      whatsapp_messages: 3000,
      email_messages: 250,
      instagram_messages: 3000,
      messenger_messages: 3000,
      web_chat_messages: 3000,
      knowledge_ingestion_mb: 50,
      workflow_executions: 5000,
      sms_messages: 0,
      voice_minutes: 0,
      receptionist_jobs: 0,
      lead_finder_searches: 0,
    },
  },
  starter: {
    id: 'starter',
    version: PLAN_CATALOG_VERSION,
    name: 'Starter',
    price: 29,
    priceInCents: 2900,
    annualPrice: 290,
    annualPriceInCents: 29000,
    annualSavings: 58,
    interval: 'month',
    currency: 'USD',
    description: 'For small businesses operating across all five communication platforms.',
    externalProductIds: CREEM_EXTERNAL_PRODUCT_IDS.starter,
    features: [
      'All 5 platforms & unified inbox',
      '4,000 monthly AI credits',
      '5 team members & 1 workspace',
      '5,000 CRM contacts',
      '5 GB storage & 15 GB bandwidth/mo',
      'Non-clinical intake checklists & forms',
    ],
    featureFlags: {
      ...BASE_FLAGS,
      unified_cross_channel_inbox: true,
      cross_platform_automation: true,
      digital_waivers: true,
      health_intake_forms: true,
    },
    limits: {
      workspaces: 1,
      team_members: 5,
      platforms: 5,
      connected_accounts: 5,
      ai_agents: 5,
      custom_roles: 5,
      active_sessions_per_user: 5,
      api_keys: 5,
      crm_contacts: 5000,
      custom_fields: 30,
      customer_segments: 25,
      crm_pipelines: 5,
      active_crm_sequences: 15,
      tags: 250,
      contact_imports_per_month: 25,
      products_services: 250,
      orders_per_month: 2500,
      active_internal_tasks: 5000,
      digital_waiver_templates: 10,
      intake_form_templates: 10,
      form_submissions_per_month: 1000,
      reputation_recovery_rules: 15,
      connected_calendars: 5,
      appointments_per_month: 1000,
      booking_pages: 5,
      appointment_types: 30,
      reminder_rules: 10,
      ai_credits_per_month: 4000,
      ai_requests_per_min: 20,
      concurrent_ai_jobs: 3,
      max_input_tokens: 32768,
      max_output_tokens: 4096,
      max_agent_steps: 10,
      ai_knowledge_sources: 25,
      kb_storage_mb: 200,
      max_ai_duration_sec: 120,
      automated_outbound_messages_per_month: 10000,
      campaigns_per_month: 25,
      saved_reply_templates: 100,
      concurrent_campaigns: 3,
      platform_funded_emails_per_month: 500,
      web_chat_widgets: 3,
      web_chat_allowed_domains: 5,
      active_workflows: 25,
      automation_executions_per_month: 15000,
      max_workflow_steps: 25,
      concurrent_workflow_executions: 5,
      min_scheduled_interval_min: 5,
      max_workflow_duration_sec: 120,
      total_storage_mb: 5120,
      monthly_bandwidth_mb: 15360,
      max_upload_mb: 25,
      export_max_mb: 100,
      automation_log_retention_days: 90,
      analytics_history_days: 180,
      audit_history_days: 90,
      api_requests_per_min: 300,
      db_writes_per_min: 120,
      search_requests_per_min: 60,
      outbound_sends_per_min: 60,
      file_uploads_per_min: 10,
      calendar_ops_per_min: 60,
      data_imports_per_hour: 5,
      data_exports_per_hour: 5,
      campaign_launches_per_hour: 5,
      api_requests_per_user_per_min: 90,
      ai_conversations: 4000,
      contacts: 5000,
      calendars: 5,
      workflows: 25,
      ai_requests: 4000,
      ai_tokens: 4000000,
      whatsapp_messages: 10000,
      email_messages: 500,
      instagram_messages: 10000,
      messenger_messages: 10000,
      web_chat_messages: 10000,
      knowledge_ingestion_mb: 200,
      workflow_executions: 15000,
      sms_messages: 0,
      voice_minutes: 0,
      receptionist_jobs: 0,
      lead_finder_searches: 0,
    },
  },
  growth: {
    id: 'growth',
    version: PLAN_CATALOG_VERSION,
    name: 'Growth',
    price: 59,
    priceInCents: 5900,
    annualPrice: 590,
    annualPriceInCents: 59000,
    annualSavings: 118,
    interval: 'month',
    currency: 'USD',
    popular: true,
    description: 'For growing businesses needing multiple workspaces and advanced analytics.',
    externalProductIds: CREEM_EXTERNAL_PRODUCT_IDS.growth,
    features: [
      'All 5 platforms & unified inbox',
      '10,000 monthly AI credits',
      '15 team members & 3 workspaces',
      '25,000 CRM contacts',
      '20 GB storage & 50 GB bandwidth/mo',
      'Advanced analytics, policies & priority support',
    ],
    featureFlags: {
      ...BASE_FLAGS,
      unified_cross_channel_inbox: true,
      cross_platform_automation: true,
      digital_waivers: true,
      health_intake_forms: true,
      multiple_workspaces: true,
      advanced_analytics: true,
      advanced_permission_policies: true,
      extended_audit_history: true,
      priority_support_queue: true,
    },
    limits: {
      workspaces: 3,
      team_members: 15,
      platforms: 5,
      connected_accounts: 15,
      ai_agents: 15,
      custom_roles: 15,
      active_sessions_per_user: 10,
      api_keys: 15,
      crm_contacts: 25000,
      custom_fields: 100,
      customer_segments: 100,
      crm_pipelines: 15,
      active_crm_sequences: 50,
      tags: 1000,
      contact_imports_per_month: 100,
      products_services: 1000,
      orders_per_month: 10000,
      active_internal_tasks: 25000,
      digital_waiver_templates: 50,
      intake_form_templates: 50,
      form_submissions_per_month: 5000,
      reputation_recovery_rules: 50,
      connected_calendars: 15,
      appointments_per_month: 5000,
      booking_pages: 15,
      appointment_types: 100,
      reminder_rules: 30,
      ai_credits_per_month: 10000,
      ai_requests_per_min: 40,
      concurrent_ai_jobs: 8,
      max_input_tokens: 65536,
      max_output_tokens: 8192,
      max_agent_steps: 15,
      ai_knowledge_sources: 100,
      kb_storage_mb: 1024,
      max_ai_duration_sec: 300,
      automated_outbound_messages_per_month: 50000,
      campaigns_per_month: 100,
      saved_reply_templates: 250,
      concurrent_campaigns: 5,
      platform_funded_emails_per_month: 2000,
      web_chat_widgets: 10,
      web_chat_allowed_domains: 20,
      active_workflows: 100,
      automation_executions_per_month: 75000,
      max_workflow_steps: 50,
      concurrent_workflow_executions: 15,
      min_scheduled_interval_min: 1,
      max_workflow_duration_sec: 300,
      total_storage_mb: 20480,
      monthly_bandwidth_mb: 51200,
      max_upload_mb: 50,
      export_max_mb: 250,
      automation_log_retention_days: 180,
      analytics_history_days: 365,
      audit_history_days: 180,
      api_requests_per_min: 600,
      db_writes_per_min: 240,
      search_requests_per_min: 120,
      outbound_sends_per_min: 120,
      file_uploads_per_min: 20,
      calendar_ops_per_min: 120,
      data_imports_per_hour: 10,
      data_exports_per_hour: 10,
      campaign_launches_per_hour: 10,
      api_requests_per_user_per_min: 120,
      ai_conversations: 10000,
      contacts: 25000,
      calendars: 15,
      workflows: 100,
      ai_requests: 10000,
      ai_tokens: 10000000,
      whatsapp_messages: 50000,
      email_messages: 2000,
      instagram_messages: 50000,
      messenger_messages: 50000,
      web_chat_messages: 50000,
      knowledge_ingestion_mb: 1024,
      workflow_executions: 75000,
      sms_messages: 0,
      voice_minutes: 0,
      receptionist_jobs: 0,
      lead_finder_searches: 0,
    },
  },
  pro: {
    id: 'pro',
    version: PLAN_CATALOG_VERSION,
    name: 'Pro',
    price: 99,
    priceInCents: 9900,
    annualPrice: 990,
    annualPriceInCents: 99000,
    annualSavings: 198,
    interval: 'month',
    currency: 'USD',
    description: 'For advanced business operations requiring maximum scale and custom reporting.',
    externalProductIds: CREEM_EXTERNAL_PRODUCT_IDS.pro,
    features: [
      'All 5 platforms & unified inbox',
      '20,000 monthly AI credits',
      '30 team members & 5 workspaces',
      '100,000 CRM contacts',
      '50 GB storage & 150 GB bandwidth/mo',
      'Custom reporting & highest support priority',
    ],
    featureFlags: {
      ...BASE_FLAGS,
      unified_cross_channel_inbox: true,
      cross_platform_automation: true,
      digital_waivers: true,
      health_intake_forms: true,
      multiple_workspaces: true,
      advanced_analytics: true,
      advanced_permission_policies: true,
      extended_audit_history: true,
      custom_reporting: true,
      priority_support_queue: true,
      highest_queue_priority: true,
    },
    limits: {
      workspaces: 5,
      team_members: 30,
      platforms: 5,
      connected_accounts: 30,
      ai_agents: 30,
      custom_roles: 30,
      active_sessions_per_user: 10,
      api_keys: 30,
      crm_contacts: 100000,
      custom_fields: 250,
      customer_segments: 250,
      crm_pipelines: 30,
      active_crm_sequences: 100,
      tags: 5000,
      contact_imports_per_month: 250,
      products_services: 5000,
      orders_per_month: 50000,
      active_internal_tasks: 100000,
      digital_waiver_templates: 250,
      intake_form_templates: 250,
      form_submissions_per_month: 20000,
      reputation_recovery_rules: 100,
      connected_calendars: 30,
      appointments_per_month: 20000,
      booking_pages: 30,
      appointment_types: 250,
      reminder_rules: 50,
      ai_credits_per_month: 20000,
      ai_requests_per_min: 80,
      concurrent_ai_jobs: 15,
      max_input_tokens: 131072,
      max_output_tokens: 8192,
      max_agent_steps: 25,
      ai_knowledge_sources: 250,
      kb_storage_mb: 5120,
      max_ai_duration_sec: 600,
      automated_outbound_messages_per_month: 150000,
      campaigns_per_month: 250,
      saved_reply_templates: 1000,
      concurrent_campaigns: 10,
      platform_funded_emails_per_month: 5000,
      web_chat_widgets: 25,
      web_chat_allowed_domains: 50,
      active_workflows: 250,
      automation_executions_per_month: 200000,
      max_workflow_steps: 100,
      concurrent_workflow_executions: 30,
      min_scheduled_interval_min: 1,
      max_workflow_duration_sec: 600,
      total_storage_mb: 51200,
      monthly_bandwidth_mb: 153600,
      max_upload_mb: 100,
      export_max_mb: 500,
      automation_log_retention_days: 365,
      analytics_history_days: 730,
      audit_history_days: 365,
      api_requests_per_min: 1200,
      db_writes_per_min: 600,
      search_requests_per_min: 240,
      outbound_sends_per_min: 240,
      file_uploads_per_min: 40,
      calendar_ops_per_min: 240,
      data_imports_per_hour: 20,
      data_exports_per_hour: 20,
      campaign_launches_per_hour: 20,
      api_requests_per_user_per_min: 180,
      ai_conversations: 20000,
      contacts: 100000,
      calendars: 30,
      workflows: 250,
      ai_requests: 20000,
      ai_tokens: 20000000,
      whatsapp_messages: 150000,
      email_messages: 5000,
      instagram_messages: 150000,
      messenger_messages: 150000,
      web_chat_messages: 150000,
      knowledge_ingestion_mb: 5120,
      workflow_executions: 200000,
      sms_messages: 0,
      voice_minutes: 0,
      receptionist_jobs: 0,
      lead_finder_searches: 0,
    },
  },
  free: {
    id: 'trial',
    version: PLAN_CATALOG_VERSION,
    name: '7-Day Free Trial',
    price: 0,
    priceInCents: 0,
    annualPrice: 0,
    annualPriceInCents: 0,
    annualSavings: 0,
    interval: 'month',
    currency: 'USD',
    trialDays: 7,
    description: '7-day evaluation with fixed, non-renewable usage allowances. No credit card required.',
    externalProductIds: { monthly: '', annual: '' },
    features: [
      'All 5 platforms (1 connected account each)',
      '100 non-renewable AI credits',
      '2 team members & 1 AI agent',
      '100 CRM contacts & 100 automation runs',
      '100 MB storage & 500 MB bandwidth',
    ],
    featureFlags: {
      ...BASE_FLAGS,
      unified_cross_channel_inbox: true,
      cross_platform_automation: true,
      remove_widget_branding: false,
    },
    limits: {
      workspaces: 1,
      team_members: 2,
      platforms: 5,
      connected_accounts: 5,
      ai_agents: 1,
      custom_roles: 1,
      active_sessions_per_user: 3,
      api_keys: 1,
      crm_contacts: 100,
      custom_fields: 5,
      customer_segments: 3,
      crm_pipelines: 1,
      active_crm_sequences: 2,
      tags: 25,
      contact_imports_per_month: 2,
      products_services: 25,
      orders_per_month: 50,
      active_internal_tasks: 100,
      digital_waiver_templates: 0,
      intake_form_templates: 0,
      form_submissions_per_month: 0,
      reputation_recovery_rules: 1,
      connected_calendars: 1,
      appointments_per_month: 25,
      booking_pages: 1,
      appointment_types: 5,
      reminder_rules: 2,
      ai_credits_per_month: 100,
      ai_requests_per_min: 3,
      concurrent_ai_jobs: 1,
      max_input_tokens: 8192,
      max_output_tokens: 1024,
      max_agent_steps: 3,
      ai_knowledge_sources: 3,
      kb_storage_mb: 25,
      max_ai_duration_sec: 30,
      automated_outbound_messages_per_month: 100,
      campaigns_per_month: 1,
      saved_reply_templates: 5,
      concurrent_campaigns: 1,
      platform_funded_emails_per_month: 25,
      web_chat_widgets: 1,
      web_chat_allowed_domains: 1,
      active_workflows: 3,
      automation_executions_per_month: 100,
      max_workflow_steps: 5,
      concurrent_workflow_executions: 1,
      min_scheduled_interval_min: 60,
      max_workflow_duration_sec: 30,
      total_storage_mb: 100,
      monthly_bandwidth_mb: 500,
      max_upload_mb: 5,
      export_max_mb: 25,
      automation_log_retention_days: 7,
      analytics_history_days: 7,
      audit_history_days: 7,
      api_requests_per_min: 60,
      db_writes_per_min: 20,
      search_requests_per_min: 15,
      outbound_sends_per_min: 10,
      file_uploads_per_min: 2,
      calendar_ops_per_min: 10,
      data_imports_per_hour: 1,
      data_exports_per_hour: 1,
      campaign_launches_per_hour: 1,
      api_requests_per_user_per_min: 30,
      ai_conversations: 100,
      contacts: 100,
      calendars: 1,
      workflows: 3,
      ai_requests: 100,
      ai_tokens: 100000,
      whatsapp_messages: 100,
      email_messages: 25,
      instagram_messages: 100,
      messenger_messages: 100,
      web_chat_messages: 100,
      knowledge_ingestion_mb: 25,
      workflow_executions: 100,
      sms_messages: 0,
      voice_minutes: 0,
      receptionist_jobs: 0,
      lead_finder_searches: 0,
    },
  },
};

// Re-export authoritative Add-ons v1.0 catalog (supersedes earlier add-on pricing)
export {
  ADDON_PRODUCTS,
  ADDON_PRODUCTS_BY_ID,
  ADDONS_CATALOG_VERSION,
  MIN_STANDALONE_PURCHASE_CENTS,
  BYTES_PER_MB,
  MB_PER_GB,
  GB_PER_TB,
  type AddonProduct,
  type AddonLaunchTier,
} from './addonsCatalog';

export const CREDIT_UNIT_USD = 0.001;

export interface ModelReferenceCost {
  provider: 'gemini' | 'nvidia';
  model: string;
  inputPer1MTokensUsd: number;
  outputPer1MTokensUsd: number;
  audioPerMinuteUsd?: number;
}

export const AI_REFERENCE_COSTS: Record<string, ModelReferenceCost> = {
  // Active production models — internal estimated infra cost telemetry ONLY (never alters live flat 1-credit charging policy)
  'nvidia/nemotron-3.5-lightning-30b-a3b': {
    provider: 'nvidia',
    model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    inputPer1MTokensUsd: 0.15,
    outputPer1MTokensUsd: 0.60,
  },
  'nvidia/nemotron-3.5-bolt-e4b': {
    provider: 'nvidia',
    model: 'nvidia/nemotron-3.5-bolt-e4b',
    inputPer1MTokensUsd: 0.08,
    outputPer1MTokensUsd: 0.24,
  },
  'gemini-flash-lite-latest': {
    provider: 'gemini',
    model: 'gemini-flash-lite-latest',
    inputPer1MTokensUsd: 0.10,
    outputPer1MTokensUsd: 0.40,
    audioPerMinuteUsd: 0.002,
  },
  'gemini-3.8-flash': {
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    inputPer1MTokensUsd: 0.15,
    outputPer1MTokensUsd: 0.60,
    audioPerMinuteUsd: 0.002,
  },
  'gemini-2.5-flash': {
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    inputPer1MTokensUsd: 0.15,
    outputPer1MTokensUsd: 0.60,
    audioPerMinuteUsd: 0.002,
  },
  'gemini-2.5-pro': {
    provider: 'gemini',
    model: 'gemini-2.5-pro',
    inputPer1MTokensUsd: 1.25,
    outputPer1MTokensUsd: 5.00,
    audioPerMinuteUsd: 0.006,
  },
  'nvidia/llama-3.3-70b-instruct': {
    provider: 'nvidia',
    model: 'nvidia/llama-3.3-70b-instruct',
    inputPer1MTokensUsd: 0.20,
    outputPer1MTokensUsd: 0.60,
  },
  'meta/llama-3.1-8b-instruct': {
    provider: 'nvidia',
    model: 'meta/llama-3.1-8b-instruct',
    inputPer1MTokensUsd: 0.05,
    outputPer1MTokensUsd: 0.10,
  },
};

export function calculateCreditsFromCostUsd(referenceCostUsd: number): number {
  if (!Number.isFinite(referenceCostUsd) || referenceCostUsd <= 0) return 1;
  return Math.max(1, Math.ceil(referenceCostUsd / CREDIT_UNIT_USD));
}

export function calculateModelCredits(
  modelId: string,
  inputTokens: number,
  outputTokens: number,
  audioMinutes = 0,
): { credits: number; referenceCostUsd: number } {
  const spec = AI_REFERENCE_COSTS[modelId] || AI_REFERENCE_COSTS['gemini-2.5-flash'];
  const cost =
    (Math.max(0, inputTokens) / 1_000_000) * spec.inputPer1MTokensUsd +
    (Math.max(0, outputTokens) / 1_000_000) * spec.outputPer1MTokensUsd +
    Math.max(0, audioMinutes) * (spec.audioPerMinuteUsd ?? 0);
  return {
    referenceCostUsd: Number(cost.toFixed(6)),
    credits: calculateCreditsFromCostUsd(cost),
  };
}

export function normalizeBillingCycle(cycle?: string | null): BillingCycle {
  if (!cycle) return 'monthly';
  const cleaned = cycle.trim().toLowerCase();
  if (cleaned === 'annual' || cleaned === 'yearly' || cleaned === 'every-year' || cleaned === 'year') {
    return 'annual';
  }
  return 'monthly';
}

export function normalizePlanId(planId?: string | null): PlanTier {
  if (!planId) return 'trial';
  const cleaned = planId.trim().toLowerCase();
  if (cleaned === 'free' || cleaned === 'trial') return 'trial';
  if (cleaned === 'single_platform' || cleaned === 'single' || cleaned === 'single-platform') {
    return 'single_platform';
  }
  if (cleaned === 'starter' || cleaned === 'growth' || cleaned === 'pro') return cleaned;
  return 'trial';
}

export function getPlanById(planId?: string | null): CanonicalPlan {
  return CANONICAL_PLANS[normalizePlanId(planId)];
}

export function getConfiguredCreemProductId(
  planId: PaidPlanTier,
  billingCycle: BillingCycle = 'monthly',
): string | undefined {
  const envMap: Record<PaidPlanTier, Record<BillingCycle, string | undefined>> = {
    single_platform: {
      monthly: process.env.CREEM_SINGLE_PLATFORM_MONTHLY_PRODUCT_ID || process.env.CREEM_PRODUCT_SINGLE_PLATFORM_MONTHLY,
      annual: process.env.CREEM_SINGLE_PLATFORM_ANNUAL_PRODUCT_ID || process.env.CREEM_PRODUCT_SINGLE_PLATFORM_ANNUAL,
    },
    starter: {
      monthly: process.env.CREEM_STARTER_MONTHLY_PRODUCT_ID || process.env.CREEM_STARTER_PRODUCT_ID || process.env.CREEM_PRODUCT_STARTER_MONTHLY,
      annual: process.env.CREEM_STARTER_ANNUAL_PRODUCT_ID || process.env.CREEM_PRODUCT_STARTER_ANNUAL,
    },
    growth: {
      monthly: process.env.CREEM_GROWTH_MONTHLY_PRODUCT_ID || process.env.CREEM_GROWTH_PRODUCT_ID || process.env.CREEM_PRODUCT_GROWTH_MONTHLY,
      annual: process.env.CREEM_GROWTH_ANNUAL_PRODUCT_ID || process.env.CREEM_PRODUCT_GROWTH_ANNUAL,
    },
    pro: {
      monthly: process.env.CREEM_PRO_MONTHLY_PRODUCT_ID || process.env.CREEM_PRO_PRODUCT_ID || process.env.CREEM_PRODUCT_PRO_MONTHLY,
      annual: process.env.CREEM_PRO_ANNUAL_PRODUCT_ID || process.env.CREEM_PRODUCT_PRO_ANNUAL,
    },
  };
  return envMap[planId][billingCycle]?.trim() || undefined;
}

export function getPlanBillingSpec(
  planId?: string | null,
  billingCycle: BillingCycle = 'monthly',
): PlanBillingSpec | undefined {
  const normalized = normalizePlanId(planId);
  if (normalized === 'trial' || normalized === 'free') return undefined;
  const plan = CANONICAL_PLANS[normalized];
  const price = billingCycle === 'annual' ? plan.annualPrice : plan.price;
  const priceInCents = billingCycle === 'annual' ? plan.annualPriceInCents : plan.priceInCents;
  return {
    plan,
    planId: normalized,
    billingCycle,
    billingPeriod: billingCycle === 'annual' ? 'every-year' : 'every-month',
    price,
    priceInCents,
    currency: 'USD',
    externalProductId: plan.externalProductIds[billingCycle],
    configuredProductId: getConfiguredCreemProductId(normalized, billingCycle),
  };
}

export function getPlanByExternalId(
  externalId?: string | null,
): { plan: CanonicalPlan; billingCycle: BillingCycle } | undefined {
  if (!externalId) return undefined;
  const cleaned = externalId.trim().toLowerCase();
  for (const tier of ['single_platform', 'starter', 'growth', 'pro'] as const) {
    for (const cycle of ['monthly', 'annual'] as const) {
      if (CREEM_EXTERNAL_PRODUCT_IDS[tier][cycle] === cleaned) {
        return { plan: CANONICAL_PLANS[tier], billingCycle: cycle };
      }
    }
  }
  return undefined;
}

export function getPlanByCreemProductId(
  productId?: string | null,
  externalId?: string | null,
): { plan: CanonicalPlan; billingCycle: BillingCycle } | undefined {
  const byExternal = getPlanByExternalId(externalId);
  if (byExternal) return byExternal;
  if (!productId) return undefined;
  const cleanedProductId = productId.trim();
  for (const tier of ['single_platform', 'starter', 'growth', 'pro'] as const) {
    for (const cycle of ['monthly', 'annual'] as const) {
      const configured = getConfiguredCreemProductId(tier, cycle);
      if (configured && configured === cleanedProductId) {
        return { plan: CANONICAL_PLANS[tier], billingCycle: cycle };
      }
    }
  }
  return undefined;
}

export function isPaidPlan(planId?: string | null): boolean {
  return normalizePlanId(planId) !== 'trial';
}

export function formatPlanPrice(planId?: string | null, billingCycle: BillingCycle = 'monthly'): string {
  const plan = getPlanById(planId);
  if (billingCycle === 'annual' && plan.id !== 'trial') {
    return `$${plan.annualPrice}/year`;
  }
  return `$${plan.price}/month`;
}
