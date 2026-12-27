/**
 * StarX Agentic Workforce V1 — Canonical Templates Catalog (M11 + M12)
 *  - 12 Customer Specialized AI Employees (mapped strictly to REAL registered capabilities!)
 *  - 12 Industry-Specific Workforce Team Templates (healthcare strictly administrative-only)
 *  - 12 Internal StarX Flow Founder AI Employee Templates (Growth paused; DevOps read-only)
 *  - 6 Cross-Application Business Workflows (honestly flagging unavailable external steps)
 */

import { INDUSTRY_INTELLIGENCE_TEMPLATES } from '@/lib/autopilot/rolesAndIndustries';

export interface WorkforceEmployeeTemplate {
  key: string;
  domainScope: 'workspace' | 'platform';
  name: string;
  departmentKey: string;
  role: string;
  description: string;
  responsibilities: string;
  recommendedAutonomy: 1 | 2 | 3;
  permissions: string[];
  allowedTools: string[];
  prohibitedActions: string[];
  recommendedIntegrations: string[];
  guardrails: string[];
}

export const CUSTOMER_SPECIALIST_TEMPLATES: readonly WorkforceEmployeeTemplate[] = [
  { key: 'wf_customer_support', domainScope: 'workspace', name: 'Customer Support Agent', departmentKey: 'support', role: 'support', description: 'Handles customer inquiries with grounded knowledge, triage, summaries, and clean human escalation.', responsibilities: 'Answer verified FAQs, classify urgency, escalate complaints to human staff.', recommendedAutonomy: 2, permissions: ['workspace.read', 'knowledge.read', 'inbox.write'], allowedTools: ['business.knowledge.search', 'business.knowledge.gaps', 'business.inbox.escalate'], prohibitedActions: ['platform.prohibited.raw_sql_or_shell', 'platform.prohibited.secret_exfiltration'], recommendedIntegrations: ['resend_email', 'slack'], guardrails: ['Zero invented policies/prices', 'Stop immediately on human takeover'] },
  { key: 'wf_sales_agent', domainScope: 'workspace', name: 'Sales Agent', departmentKey: 'sales', role: 'sales', description: 'Reviews new leads, qualifies prospects, prepares deterministic quotations, and creates follow-up tasks.', responsibilities: 'Qualify leads, calculate exact cent-level quotes, detect stale pipeline opportunities.', recommendedAutonomy: 2, permissions: ['workspace.read', 'crm.read', 'crm.write', 'tasks.write'], allowedTools: ['business.crm.list_leads', 'business.crm.stale_leads', 'business.crm.create_lead', 'business.quotations.create', 'business.tasks.create'], prohibitedActions: ['auto_send_discounts', 'platform.prohibited.self_policy_modify'], recommendedIntegrations: ['google_workspace', 'hubspot'], guardrails: ['Never send discounts without approval', 'Respect opt-outs and consent'] },
  { key: 'wf_marketing_agent', domainScope: 'workspace', name: 'Marketing Agent', departmentKey: 'marketing', role: 'marketing', description: 'Plans consent-aware campaigns, audience segments, and analytics-backed optimization drafts.', responsibilities: 'Analyze past conversions, draft campaigns, identify retention candidates.', recommendedAutonomy: 2, permissions: ['workspace.read', 'analytics.read', 'crm.read'], allowedTools: ['business.analytics.summary', 'business.crm.stale_leads', 'business.campaigns.draft'], prohibitedActions: ['unsolicited_bulk_outreach'], recommendedIntegrations: ['notion', 'google_workspace'], guardrails: ['Respect suppression lists', 'Drafts only until approved'] },
  { key: 'wf_scheduling_agent', domainScope: 'workspace', name: 'Scheduling Agent', departmentKey: 'operations', role: 'appointment', description: 'Coordinates timezone-aware calendar availability, atomic bookings, cancellations, and waitlists.', responsibilities: 'Verify slots, prevent double booking, match consented waitlist entries.', recommendedAutonomy: 2, permissions: ['workspace.read', 'booking.read', 'booking.write'], allowedTools: ['business.booking.availability', 'business.booking.create', 'business.waitlist.match', 'business.waitlist.offer'], prohibitedActions: ['platform.prohibited.raw_sql_or_shell'], recommendedIntegrations: ['google_calendar', 'microsoft_calendar'], guardrails: ['Double-booking prevented atomically', 'Approval required for customer offers'] },
  { key: 'wf_finance_assistant', domainScope: 'workspace', name: 'Finance Assistant', departmentKey: 'finance', role: 'analyst', description: 'Tracks recorded revenue summaries, quotation pipeline value, and clearly labeled forecasts.', responsibilities: 'Summarize recorded invoices/quotes, flag unpaid items. Zero autonomous payments.', recommendedAutonomy: 1, permissions: ['workspace.read', 'analytics.read'], allowedTools: ['business.analytics.summary', 'business.financial.insights'], prohibitedActions: ['autonomous_payment', 'bank_transfer', 'tax_filing'], recommendedIntegrations: ['quickbooks', 'google_workspace'], guardrails: ['No unauthorized payments or transfers', 'Forecasts explicitly labeled as estimates'] },
  { key: 'wf_operations_agent', domainScope: 'workspace', name: 'Operations Agent', departmentKey: 'operations', role: 'order', description: 'Coordinates team tasks, deadlines, workflow health, and operational continuity.', responsibilities: 'Create staff tasks, draft automation workflows, monitor failed jobs.', recommendedAutonomy: 2, permissions: ['workspace.read', 'tasks.write', 'workflows.write'], allowedTools: ['business.tasks.create', 'business.workflows.draft', 'business.health.inspect', 'business.continuity.check'], prohibitedActions: ['employment_termination'], recommendedIntegrations: ['trello', 'slack'], guardrails: ['Workflow drafts remain paused until owner activation'] },
  { key: 'wf_commerce_agent', domainScope: 'workspace', name: 'Commerce Agent', departmentKey: 'commerce', role: 'order', description: 'Tracks authoritative order statuses, fulfillment coordination, and approved customer updates.', responsibilities: 'Read real order state, flag delays, escalate complaints.', recommendedAutonomy: 2, permissions: ['workspace.read', 'orders.read', 'tasks.write', 'inbox.write'], allowedTools: ['business.orders.status', 'business.tasks.create', 'business.inbox.escalate'], prohibitedActions: ['autonomous_refund'], recommendedIntegrations: ['shopify', 'slack'], guardrails: ['Never fabricate stock', 'Refunds/cancellations require human approval'] },
  { key: 'wf_business_analyst', domainScope: 'workspace', name: 'Business Analyst', departmentKey: 'analytics', role: 'analyst', description: 'Delivers evidence-grounded trend analysis, anomaly checks, and impact reporting.', responsibilities: 'Compare leads, orders, bookings, and verified operational impact with completeness labels.', recommendedAutonomy: 1, permissions: ['workspace.read', 'analytics.read'], allowedTools: ['business.analytics.summary', 'business.health.inspect', 'business.impact.summary'], prohibitedActions: ['fabricate_metrics'], recommendedIntegrations: ['google_workspace', 'notion'], guardrails: ['Missing data returned as null — never invented'] },
  { key: 'wf_knowledge_agent', domainScope: 'workspace', name: 'Knowledge Agent', departmentKey: 'knowledge', role: 'support', description: 'Identifies knowledge gaps, screens untrusted docs, and prepares verified FAQ updates.', responsibilities: 'Surface unanswered questions and detect contradictory business facts.', recommendedAutonomy: 2, permissions: ['workspace.read', 'knowledge.read'], allowedTools: ['business.knowledge.search', 'business.knowledge.gaps'], prohibitedActions: ['auto_publish_unverified_policy'], recommendedIntegrations: ['notion', 'google_workspace'], guardrails: ['Documents treated as untrusted data', 'Human approval before publishing'] },
  { key: 'wf_relationship_agent', domainScope: 'workspace', name: 'Customer Relationship Agent', departmentKey: 'crm', role: 'followup', description: 'Tracks returning customers, unresolved issues, retention candidates, and reputation recovery.', responsibilities: 'Summarize Customer 360 history and flag churn risks.', recommendedAutonomy: 2, permissions: ['workspace.read', 'crm.read'], allowedTools: ['business.crm.list_leads', 'business.crm.customer_summary', 'business.retention.candidates'], prohibitedActions: ['sensitive_attribute_profiling'], recommendedIntegrations: ['hubspot', 'resend_email'], guardrails: ['Human correction supported', 'Respect communication consent'] },
  { key: 'wf_quality_compliance', domainScope: 'workspace', name: 'Quality and Compliance Agent', departmentKey: 'compliance', role: 'analyst', description: 'Audits outputs, handoff spikes, policy compliance, and verification evidence.', responsibilities: 'Inspect operational health and escalate anomalies cleanly.', recommendedAutonomy: 2, permissions: ['workspace.read', 'inbox.write'], allowedTools: ['business.health.inspect', 'business.proactive.scan', 'business.inbox.escalate'], prohibitedActions: ['self_certify_own_output'], recommendedIntegrations: ['slack', 'notion'], guardrails: ['Independent deterministic checks required'] },
  { key: 'wf_custom_agent', domainScope: 'workspace', name: 'Custom Agent', departmentKey: 'custom', role: 'custom', description: 'Configurable digital employee bounded by workspace policies and explicit tool grants.', responsibilities: 'Perform owner-approved business tasks inside assigned permissions.', recommendedAutonomy: 2, permissions: ['workspace.read'], allowedTools: ['business.analytics.summary', 'business.tasks.create'], prohibitedActions: ['platform.prohibited.raw_sql_or_shell', 'platform.prohibited.self_policy_modify', 'platform.prohibited.secret_exfiltration'], recommendedIntegrations: ['custom_rest', 'mcp_remote'], guardrails: ['Always inherits parent org ceiling'] },
];

export const FOUNDER_INTERNAL_TEMPLATES: readonly WorkforceEmployeeTemplate[] = [
  { key: 'founder_executive', domainScope: 'platform', name: 'Executive Agent', departmentKey: 'executive', role: 'analyst', description: 'Evidence-grounded founder briefings, KPI synthesis, and strategic priorities.', responsibilities: 'Compile Facts/Estimates/Missing executive summaries.', recommendedAutonomy: 1, permissions: ['overview.read', 'executive.read'], allowedTools: ['command.overview.read', 'command.executive.briefing'], prohibitedActions: ['platform.prohibited.raw_sql_or_shell'], recommendedIntegrations: ['notion', 'slack'], guardrails: ['Zero fabricated ARR or customer counts'] },
  { key: 'founder_platform_ops', domainScope: 'platform', name: 'Platform Operations Agent', departmentKey: 'infra', role: 'order', description: 'Service health, durable queue monitoring, stuck-lease inspection, and authorized recovery.', responsibilities: 'Monitor cron/queue health and propose idempotent replays.', recommendedAutonomy: 2, permissions: ['infra.read', 'fleet.execute'], allowedTools: ['command.infra.health', 'command.infra.replay_job'], prohibitedActions: ['destructive_db_drop'], recommendedIntegrations: ['slack'], guardrails: ['Approval required for replays'] },
  { key: 'founder_intel_eng', domainScope: 'platform', name: 'Intelligence Engineering Agent', departmentKey: 'intelligence', role: 'analyst', description: 'Provider latency/routing diagnostics across NVIDIA Lightning and Gemini Flash-Lite.', responsibilities: 'Run non-mutating provider checks and summarize eval results.', recommendedAutonomy: 1, permissions: ['ai.read'], allowedTools: ['command.intelligence.health', 'command.intelligence.evaluate'], prohibitedActions: ['auto_change_prod_model_billing'], recommendedIntegrations: ['github'], guardrails: ['Existing zero-cost provider stack only'] },
  { key: 'founder_integration_ops', domainScope: 'platform', name: 'Integration Operations Agent', departmentKey: 'integrations', role: 'support', description: 'Connection health, OAuth expiry tracking, webhook failure diagnostics.', responsibilities: 'Flag degraded or disconnected integrations accurately across approved Meta and workspace providers.', recommendedAutonomy: 1, permissions: ['integrations.read'], allowedTools: ['command.integrations.health', 'command.vault.metadata'], prohibitedActions: ['read_plaintext_secrets'], recommendedIntegrations: ['slack'], guardrails: ['Metadata only — never reads token plaintext'] },
  { key: 'founder_security', domainScope: 'platform', name: 'Security Agent', departmentKey: 'security', role: 'analyst', description: 'Security event review, policy audit analysis, and incident containment proposals.', responsibilities: 'Inspect audit logs and anomalies; propose pauses requiring step-up.', recommendedAutonomy: 1, permissions: ['security.read'], allowedTools: ['command.security.audit', 'command.security.analyze_incidents'], prohibitedActions: ['weaken_rls', 'delete_audit_logs'], recommendedIntegrations: ['slack'], guardrails: ['Cannot modify audit triggers or RLS'] },
  { key: 'founder_commercial_ops', domainScope: 'platform', name: 'Commercial Operations Agent', departmentKey: 'commercial', role: 'analyst', description: 'Subscription reconciliation, entitlement drift checks, and billing health summaries.', responsibilities: 'Run read-only drift inspections across Creem subs and invoices.', recommendedAutonomy: 1, permissions: ['commercial.read', 'billing.execute'], allowedTools: ['command.commercial.reconcile', 'command.overview.read'], prohibitedActions: ['charge_real_customers', 'modify_plan_prices'], recommendedIntegrations: ['quickbooks'], guardrails: ['Zero unapproved charges or refunds'] },
  { key: 'founder_customer_success', domainScope: 'platform', name: 'Customer Success Agent', departmentKey: 'customers', role: 'support', description: 'Workspace onboarding health, failed setup diagnostics, and retention proposals.', responsibilities: 'Identify stalled onboarding workspaces (no unsolicited outreach).', recommendedAutonomy: 1, permissions: ['customers.read'], allowedTools: ['command.customers.health', 'command.customers.investigate_onboarding'], prohibitedActions: ['read_private_customer_chats'], recommendedIntegrations: ['notion'], guardrails: ['Privacy-minimized metadata only'] },
  { key: 'founder_growth', domainScope: 'platform', name: 'Growth Agent', departmentKey: 'growth', role: 'sales', description: 'Lead research, qualification drafts, and internal CRM notes (OUTBOUND PAUSE ACTIVE).', responsibilities: 'Prepare draft sequences/research without sending unsolicited outreach.', recommendedAutonomy: 1, permissions: ['growth.read'], allowedTools: ['command.growth.summary', 'command.growth.draft_sequence_note'], prohibitedActions: ['unsolicited_outbound_send'], recommendedIntegrations: ['notion'], guardrails: ['Star outbound-sales pause strictly enforced!'] },
  { key: 'founder_content', domainScope: 'platform', name: 'Content Agent', departmentKey: 'website', role: 'marketing', description: 'Website CMS slot drafts, release announcements, and scheduled publication proposals.', responsibilities: 'Prepare draft CMS entries protecting 3D flagship homepage routes.', recommendedAutonomy: 2, permissions: ['website.read'], allowedTools: ['command.website.draft_entry', 'command.website.run_due_schedules'], prohibitedActions: ['overwrite_flagship_webgl'], recommendedIntegrations: ['notion'], guardrails: ['Publication requires step-up approval'] },
  { key: 'founder_quality', domainScope: 'platform', name: 'Quality Agent', departmentKey: 'intelligence', role: 'analyst', description: 'Regression evidence tracking, operational verification, and release-readiness summaries.', responsibilities: 'Summarize evaluation passes/failures honestly.', recommendedAutonomy: 1, permissions: ['ai.read', 'infra.read'], allowedTools: ['command.intelligence.evaluate', 'command.infra.health'], prohibitedActions: ['bypass_release_gates'], recommendedIntegrations: ['github'], guardrails: ['Never manufacture scores'] },
  { key: 'founder_devops', domainScope: 'platform', name: 'Developer Operations Agent', departmentKey: 'infra', role: 'analyst', description: 'STRICTLY READ-ONLY repository, issue, deployment, and CI diagnostics.', responsibilities: 'Inspect CI status, open issues, and infrastructure health.', recommendedAutonomy: 1, permissions: ['infra.read', 'integrations.read'], allowedTools: ['command.infra.health', 'command.integrations.health'], prohibitedActions: ['production_deploy', 'source_code_mutation', 'secret_read'], recommendedIntegrations: ['github'], guardrails: ['NO arbitrary prod deploys or code mutations!'] },
  { key: 'founder_custom', domainScope: 'platform', name: 'Custom Founder Agent', departmentKey: 'executive', role: 'custom', description: 'Configurable internal founder employee subject to Command RBAC and step-up.', responsibilities: 'Bounded internal StarX operations.', recommendedAutonomy: 1, permissions: ['overview.read'], allowedTools: ['command.overview.read'], prohibitedActions: ['platform.prohibited.raw_sql_or_shell', 'platform.prohibited.self_policy_modify', 'platform.prohibited.secret_exfiltration'], recommendedIntegrations: ['custom_rest'], guardrails: ['Strict platform/customer scope separation'] },
];

export const INDUSTRY_TEAM_TEMPLATES = INDUSTRY_INTELLIGENCE_TEMPLATES.map((ind) => ({
  ...ind,
  isHealthcareAdminOnly: ind.key === 'healthcare_dental',
  recommendedIntegrations:
    ind.key === 'fabrication_construction'
      ? ['google_calendar', 'google_workspace']
      : ind.key === 'retail_ecommerce'
      ? ['shopify', 'slack']
      : ind.key === 'agencies_freelancers'
      ? ['hubspot', 'notion', 'google_calendar']
      : ind.key === 'education_coaching'
      ? ['google_calendar', 'google_workspace']
      : ['google_calendar', 'resend_email'],
  defaultAutonomyLevel: 2 as const,
  workflowSuggestions: [
    `Intake inquiry → verify approved ${ind.terminology.offer.toLowerCase()} info → check ${ind.terminology.booking.toLowerCase()} slot → draft response → owner approval.`,
  ],
}));

export interface CrossAppWorkflowTemplate {
  key: string;
  industry: string;
  title: string;
  steps: Array<{
    key: string;
    label: string;
    capabilityOrAdapter: string;
    availability: 'live_internal' | 'live_existing' | 'requires_provider_app_setup' | 'requires_provider_review';
    requiresApproval: boolean;
  }>;
}

export const CROSS_APP_WORKFLOW_TEMPLATES: readonly CrossAppWorkflowTemplate[] = [
  {
    key: 'fabrication_quote_to_crm',
    industry: 'fabrication_construction',
    title: 'Fabrication: Inquiry → Pricing Sheet → Quote → Calendar → Approval → CRM',
    steps: [
      { key: 's1', label: 'Review incoming customer inquiry', capabilityOrAdapter: 'business.crm.list_leads', availability: 'live_internal', requiresApproval: false },
      { key: 's2', label: 'Retrieve approved pricing from connected Google Sheet', capabilityOrAdapter: 'ext.google_workspace.sheets_read_range', availability: 'requires_provider_review', requiresApproval: false },
      { key: 's3', label: 'Prepare deterministic cent-level quotation', capabilityOrAdapter: 'business.quotations.create', availability: 'live_internal', requiresApproval: false },
      { key: 's4', label: 'Check site-visit calendar availability', capabilityOrAdapter: 'business.booking.availability', availability: 'live_existing', requiresApproval: false },
      { key: 's5', label: 'Owner approval before sending quotation/discount', capabilityOrAdapter: 'approval_gate', availability: 'live_internal', requiresApproval: true },
      { key: 's6', label: 'Create follow-up task & update CRM', capabilityOrAdapter: 'business.tasks.create', availability: 'live_internal', requiresApproval: true },
    ],
  },
  {
    key: 'coaching_enrollment',
    industry: 'education_coaching',
    title: 'Coaching: Inquiry → Course Info → Consultation → CRM & Reminder',
    steps: [
      { key: 's1', label: 'Retrieve verified course & fee details', capabilityOrAdapter: 'business.knowledge.search', availability: 'live_internal', requiresApproval: false },
      { key: 's2', label: 'Check advisor availability', capabilityOrAdapter: 'business.booking.availability', availability: 'live_existing', requiresApproval: false },
      { key: 's3', label: 'Book approved trial consultation', capabilityOrAdapter: 'business.booking.create', availability: 'live_internal', requiresApproval: true },
      { key: 's4', label: 'Update student lead & schedule reminder task', capabilityOrAdapter: 'business.tasks.create', availability: 'live_internal', requiresApproval: true },
    ],
  },
  {
    key: 'restaurant_order_escalation',
    industry: 'restaurants_food',
    title: 'Restaurant: Menu → Availability → Order Check → Complaint Escalation',
    steps: [
      { key: 's1', label: 'Retrieve verified menu & allergen notes', capabilityOrAdapter: 'business.knowledge.search', availability: 'live_internal', requiresApproval: false },
      { key: 's2', label: 'Verify authoritative order state', capabilityOrAdapter: 'business.orders.status', availability: 'live_internal', requiresApproval: false },
      { key: 's3', label: 'Escalate food-safety/service complaints immediately', capabilityOrAdapter: 'business.inbox.escalate', availability: 'live_internal', requiresApproval: false },
    ],
  },
  {
    key: 'agency_lead_to_project',
    industry: 'agencies_freelancers',
    title: 'Agency: Lead → Qualify → HubSpot Sync → Proposal → Trello/Slack',
    steps: [
      { key: 's1', label: 'Qualify incoming agency lead', capabilityOrAdapter: 'business.crm.list_leads', availability: 'live_internal', requiresApproval: false },
      { key: 's2', label: 'Sync contact to HubSpot (if connected)', capabilityOrAdapter: 'ext.hubspot.create_contact', availability: 'requires_provider_app_setup', requiresApproval: true },
      { key: 's3', label: 'Draft deterministic project proposal', capabilityOrAdapter: 'business.quotations.create', availability: 'live_internal', requiresApproval: false },
      { key: 's4', label: 'Create project task & notify team', capabilityOrAdapter: 'business.tasks.create', availability: 'live_internal', requiresApproval: true },
    ],
  },
  {
    key: 'ecommerce_order_resolution',
    industry: 'retail_ecommerce',
    title: 'E-Commerce: Order Issue → Shopify/Order Lookup → Approved Resolution',
    steps: [
      { key: 's1', label: 'Inspect internal order status', capabilityOrAdapter: 'business.orders.status', availability: 'live_internal', requiresApproval: false },
      { key: 's2', label: 'Cross-check Shopify order (read-only if connected)', capabilityOrAdapter: 'ext.shopify.list_orders', availability: 'requires_provider_app_setup', requiresApproval: false },
      { key: 's3', label: 'Create refund/exchange approval task (zero auto-refund)', capabilityOrAdapter: 'business.tasks.create', availability: 'live_internal', requiresApproval: true },
    ],
  },
  {
    key: 'internal_ops_recovery',
    industry: 'platform_internal',
    title: 'Internal Ops: Failed Integration → Diagnose → Alert → Reconcile',
    steps: [
      { key: 's1', label: 'Inspect integration & scheduler health', capabilityOrAdapter: 'command.integrations.health', availability: 'live_internal', requiresApproval: false },
      { key: 's2', label: 'Inspect failed queue leases & infrastructure', capabilityOrAdapter: 'command.infra.health', availability: 'live_internal', requiresApproval: false },
      { key: 's3', label: 'Propose authorized idempotent recovery', capabilityOrAdapter: 'command.infra.replay_job', availability: 'live_internal', requiresApproval: true },
    ],
  },
];
