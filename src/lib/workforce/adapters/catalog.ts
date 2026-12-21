/**
 * StarX Agentic Workforce V1 — Integration Adapter Catalog (D-03 Tier 1 & Tier 2)
 * Real authentication contracts, least-privilege scopes, tool schemas, rate limits,
 * canonical readiness states, and setup instructions.
 * ZERO fake success stubs: unconfigured providers return honest canonical states.
 */

import { z } from 'zod';
import type { ExecutiveActionClass } from '@/lib/command/executive';
import type { ExternalConnectionState } from '../types';

export interface ProviderOperationSpec {
  id: string; // e.g. 'ext.slack.post_message'
  name: string;
  description: string;
  method: 'GET' | 'POST' | 'PATCH' | 'PUT';
  pathTemplate: string;
  requiredScope: string;
  riskClass: Exclude<ExecutiveActionClass, 'class_d_prohibited'>;
  inputSchema: z.ZodType<any>;
  isReadOnly: boolean;
}

export interface ProviderAdapterSpec {
  providerKey: string;
  displayName: string;
  tier: 'tier1_live' | 'tier1_extensible' | 'tier2_contract';
  category: 'internal' | 'email' | 'calendar' | 'workspace_suite' | 'collaboration' | 'commerce_crm' | 'accounting' | 'development' | 'custom';
  authKind: 'oauth2' | 'oauth2_pkce' | 'api_key' | 'bearer_token' | 'internal' | 'none';
  authorizeUrl?: string;
  tokenUrl?: string;
  apiBaseUrl?: string;
  envClientId?: string;
  envClientSecret?: string;
  leastPrivilegeScopes: string[];
  rateLimitRpm: number;
  requiresExternalReview: boolean;
  externalReviewNote?: string;
  setupChecklist: string[];
  operations: ProviderOperationSpec[];
}

export const PROVIDER_ADAPTER_CATALOG: readonly ProviderAdapterSpec[] = [
  // ── TIER 1: Existing / Live Targets ───────────────────────────────────────
  {
    providerKey: 'google_calendar',
    displayName: 'Google Calendar',
    tier: 'tier1_live',
    category: 'calendar',
    authKind: 'oauth2_pkce',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    apiBaseUrl: 'https://www.googleapis.com/calendar/v3',
    envClientId: 'GOOGLE_CALENDAR_CLIENT_ID',
    envClientSecret: 'GOOGLE_CALENDAR_CLIENT_SECRET',
    leastPrivilegeScopes: ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly', 'openid', 'email'],
    rateLimitRpm: 60,
    requiresExternalReview: false,
    setupChecklist: ['Reuse existing /api/integrations/google/oauth/authorize', 'Grant per-agent calendar scopes explicitly'],
    operations: [
      { id: 'ext.google_calendar.list_events', name: 'List Calendar Events', description: 'Reads calendar events within bounded window.', method: 'GET', pathTemplate: '/calendars/primary/events', requiredScope: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly', riskClass: 'class_a_read', inputSchema: z.object({ timeMin: z.string(), timeMax: z.string() }), isReadOnly: true },
      { id: 'ext.google_calendar.create_event', name: 'Create Calendar Event', description: 'Creates an approved calendar event.', method: 'POST', pathTemplate: '/calendars/primary/events', requiredScope: 'https://www.googleapis.com/auth/calendar.events', riskClass: 'class_c_approval', inputSchema: z.object({ summary: z.string().min(1), start: z.string(), end: z.string() }), isReadOnly: false },
    ],
  },
  {
    providerKey: 'microsoft_calendar',
    displayName: 'Microsoft Outlook Calendar',
    tier: 'tier1_live',
    category: 'calendar',
    authKind: 'oauth2_pkce',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    apiBaseUrl: 'https://graph.microsoft.com/v1.0',
    envClientId: 'MICROSOFT_CLIENT_ID',
    envClientSecret: 'MICROSOFT_CLIENT_SECRET',
    leastPrivilegeScopes: ['Calendars.ReadWrite', 'offline_access', 'User.Read', 'openid', 'email'],
    rateLimitRpm: 60,
    requiresExternalReview: false,
    setupChecklist: ['Reuse existing /api/integrations/microsoft/oauth/authorize', 'Verify tenant CRUD in staff session'],
    operations: [
      { id: 'ext.microsoft_calendar.list_events', name: 'List Outlook Events', description: 'Reads Microsoft Graph calendar events.', method: 'GET', pathTemplate: '/me/events', requiredScope: 'Calendars.ReadWrite', riskClass: 'class_a_read', inputSchema: z.object({ top: z.number().int().min(1).max(25).default(10) }), isReadOnly: true },
      { id: 'ext.microsoft_calendar.create_event', name: 'Create Outlook Event', description: 'Creates an approved Outlook calendar event.', method: 'POST', pathTemplate: '/me/events', requiredScope: 'Calendars.ReadWrite', riskClass: 'class_c_approval', inputSchema: z.object({ subject: z.string().min(1), start: z.string(), end: z.string() }), isReadOnly: false },
    ],
  },
  {
    providerKey: 'custom_rest',
    displayName: 'Custom REST HTTPS API',
    tier: 'tier1_extensible',
    category: 'custom',
    authKind: 'bearer_token',
    leastPrivilegeScopes: ['rest.read', 'rest.write'],
    rateLimitRpm: 30,
    requiresExternalReview: false,
    setupChecklist: ['Provide HTTPS base URL (no private/metadata IPs)', 'Specify explicit allowed path prefixes', 'Encrypt API key or Bearer token via enc:v2:'],
    operations: [
      { id: 'ext.custom_rest.request', name: 'Allowlisted REST Request', description: 'Calls an explicitly allowlisted path via egressGuard.', method: 'GET', pathTemplate: '/', requiredScope: 'rest.read', riskClass: 'class_c_approval', inputSchema: z.object({ method: z.enum(['GET', 'POST', 'PATCH', 'PUT']).default('GET'), path: z.string().startsWith('/').max(200), body: z.record(z.string(), z.unknown()).optional() }), isReadOnly: false },
    ],
  },
  {
    providerKey: 'mcp_remote',
    displayName: 'Remote HTTPS MCP Server',
    tier: 'tier1_extensible',
    category: 'custom',
    authKind: 'bearer_token',
    leastPrivilegeScopes: ['mcp.discover', 'mcp.invoke_approved'],
    rateLimitRpm: 30,
    requiresExternalReview: false,
    setupChecklist: ['Provide HTTPS Streamable-HTTP endpoint (NO local stdio)', 'Run tool discovery (all tools start quarantined)', 'Pin SHA-256 schema/description hashes via explicit approval'],
    operations: [],
  },

  // ── TIER 2: Full Provider-Specific Contracts (No Fake Success Stubs) ──────
  {
    providerKey: 'google_workspace',
    displayName: 'Google Workspace (Gmail, Drive, Docs, Sheets)',
    tier: 'tier2_contract',
    category: 'workspace_suite',
    authKind: 'oauth2_pkce',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    apiBaseUrl: 'https://www.googleapis.com',
    envClientId: 'GOOGLE_WORKSPACE_CLIENT_ID',
    envClientSecret: 'GOOGLE_WORKSPACE_CLIENT_SECRET',
    leastPrivilegeScopes: ['https://www.googleapis.com/auth/drive.file', 'https://www.googleapis.com/auth/spreadsheets.readonly', 'https://www.googleapis.com/auth/documents', 'https://www.googleapis.com/auth/gmail.compose'],
    rateLimitRpm: 60,
    requiresExternalReview: true,
    externalReviewNote: 'Google OAuth sensitive/restricted scope verification required for public users. Gmail restricted scopes may require CASA assessment; start with test-user allowlist and drive.file/spreadsheets.readonly.',
    setupChecklist: ['Configure GOOGLE_WORKSPACE_CLIENT_ID/SECRET', 'Complete Google Cloud OAuth Consent Screen & sensitive-scope verification', 'Keep test-user mode until approved'],
    operations: [
      { id: 'ext.google_workspace.sheets_read_range', name: 'Read Google Sheet Range', description: 'Reads approved pricing/catalog range from Google Sheets.', method: 'GET', pathTemplate: '/sheets/v4/spreadsheets/{spreadsheetId}/values/{range}', requiredScope: 'https://www.googleapis.com/auth/spreadsheets.readonly', riskClass: 'class_a_read', inputSchema: z.object({ spreadsheetId: z.string().min(5), range: z.string().min(1) }), isReadOnly: true },
      { id: 'ext.google_workspace.docs_create_draft', name: 'Create Google Doc Draft', description: 'Creates a quotation or proposal document in user Drive.', method: 'POST', pathTemplate: '/docs/v1/documents', requiredScope: 'https://www.googleapis.com/auth/documents', riskClass: 'class_c_approval', inputSchema: z.object({ title: z.string().min(1).max(160) }), isReadOnly: false },
      { id: 'ext.google_workspace.gmail_draft', name: 'Create Gmail Draft', description: 'Saves a draft reply without sending automatically.', method: 'POST', pathTemplate: '/gmail/v1/users/me/drafts', requiredScope: 'https://www.googleapis.com/auth/gmail.compose', riskClass: 'class_b_draft', inputSchema: z.object({ to: z.string().email(), subject: z.string().min(1), bodyText: z.string().min(1) }), isReadOnly: false },
      { id: 'ext.google_workspace.drive_list', name: 'List Drive Files', description: 'Lists files explicitly created or shared with app.', method: 'GET', pathTemplate: '/drive/v3/files', requiredScope: 'https://www.googleapis.com/auth/drive.file', riskClass: 'class_a_read', inputSchema: z.object({ pageSize: z.number().int().min(1).max(25).default(10) }), isReadOnly: true },
    ],
  },
  {
    providerKey: 'microsoft_365',
    displayName: 'Microsoft 365 (Mail, OneDrive, Excel, Teams)',
    tier: 'tier2_contract',
    category: 'workspace_suite',
    authKind: 'oauth2_pkce',
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    apiBaseUrl: 'https://graph.microsoft.com/v1.0',
    envClientId: 'MICROSOFT_365_CLIENT_ID',
    envClientSecret: 'MICROSOFT_365_CLIENT_SECRET',
    leastPrivilegeScopes: ['Mail.Read', 'Files.ReadWrite', 'Chat.ReadWrite', 'offline_access'],
    rateLimitRpm: 60,
    requiresExternalReview: true,
    externalReviewNote: 'Azure app scope expansion and tenant admin consent / Microsoft publisher verification required for enterprise tenants.',
    setupChecklist: ['Configure MICROSOFT_365_CLIENT_ID/SECRET', 'Add delegated Graph permissions in Entra ID', 'Verify redirect URI allowlist'],
    operations: [
      { id: 'ext.microsoft_365.mail_list', name: 'List Outlook Messages', description: 'Reads recent mailbox messages (read-only).', method: 'GET', pathTemplate: '/me/messages', requiredScope: 'Mail.Read', riskClass: 'class_a_read', inputSchema: z.object({ top: z.number().int().min(1).max(25).default(10) }), isReadOnly: true },
      { id: 'ext.microsoft_365.excel_read_range', name: 'Read Excel Worksheet', description: 'Reads a bounded workbook range via OneDrive Graph.', method: 'GET', pathTemplate: '/me/drive/items/{itemId}/workbook/worksheets/{sheet}/usedRange', requiredScope: 'Files.ReadWrite', riskClass: 'class_a_read', inputSchema: z.object({ itemId: z.string().min(3), sheet: z.string().min(1) }), isReadOnly: true },
      { id: 'ext.microsoft_365.teams_post', name: 'Post Teams Message', description: 'Posts an approved notification to a Teams chat.', method: 'POST', pathTemplate: '/chats/{chatId}/messages', requiredScope: 'Chat.ReadWrite', riskClass: 'class_c_approval', inputSchema: z.object({ chatId: z.string().min(3), content: z.string().min(1).max(2000) }), isReadOnly: false },
    ],
  },
  {
    providerKey: 'slack',
    displayName: 'Slack',
    tier: 'tier2_contract',
    category: 'collaboration',
    authKind: 'oauth2',
    authorizeUrl: 'https://slack.com/oauth/v2/authorize',
    tokenUrl: 'https://slack.com/api/oauth.v2.access',
    apiBaseUrl: 'https://slack.com/api',
    envClientId: 'SLACK_CLIENT_ID',
    envClientSecret: 'SLACK_CLIENT_SECRET',
    leastPrivilegeScopes: ['channels:read', 'chat:write', 'users:read'],
    rateLimitRpm: 50,
    requiresExternalReview: true,
    externalReviewNote: 'Free Slack App required; Slack Marketplace review needed only for public distribution.',
    setupChecklist: ['Create Slack App & set SLACK_CLIENT_ID/SECRET', 'Configure exact OAuth redirect URI'],
    operations: [
      { id: 'ext.slack.list_channels', name: 'List Slack Channels', description: 'Lists visible public channels.', method: 'GET', pathTemplate: '/conversations.list', requiredScope: 'channels:read', riskClass: 'class_a_read', inputSchema: z.object({ limit: z.number().int().min(1).max(50).default(20) }), isReadOnly: true },
      { id: 'ext.slack.post_message', name: 'Post Slack Message', description: 'Posts an approved team alert to a Slack channel.', method: 'POST', pathTemplate: '/chat.postMessage', requiredScope: 'chat:write', riskClass: 'class_c_approval', inputSchema: z.object({ channel: z.string().min(2), text: z.string().min(1).max(3000) }), isReadOnly: false },
    ],
  },
  {
    providerKey: 'notion',
    displayName: 'Notion',
    tier: 'tier2_contract',
    category: 'collaboration',
    authKind: 'oauth2',
    authorizeUrl: 'https://api.notion.com/v1/oauth/authorize',
    tokenUrl: 'https://api.notion.com/v1/oauth/token',
    apiBaseUrl: 'https://api.notion.com/v1',
    envClientId: 'NOTION_CLIENT_ID',
    envClientSecret: 'NOTION_CLIENT_SECRET',
    leastPrivilegeScopes: ['read_content', 'insert_content'],
    rateLimitRpm: 30,
    requiresExternalReview: true,
    externalReviewNote: 'Public Notion integration review required for general customer installs.',
    setupChecklist: ['Create Notion Public Integration', 'Set NOTION_CLIENT_ID/SECRET'],
    operations: [
      { id: 'ext.notion.search', name: 'Search Notion Pages', description: 'Searches user-shared Notion pages/databases.', method: 'POST', pathTemplate: '/search', requiredScope: 'read_content', riskClass: 'class_a_read', inputSchema: z.object({ query: z.string().min(1).max(200) }), isReadOnly: true },
      { id: 'ext.notion.create_page', name: 'Create Notion Page', description: 'Creates an approved page under a shared parent.', method: 'POST', pathTemplate: '/pages', requiredScope: 'insert_content', riskClass: 'class_c_approval', inputSchema: z.object({ parentPageId: z.string().min(5), title: z.string().min(1).max(200), content: z.string().max(4000) }), isReadOnly: false },
    ],
  },
  {
    providerKey: 'trello',
    displayName: 'Trello',
    tier: 'tier2_contract',
    category: 'collaboration',
    authKind: 'api_key',
    apiBaseUrl: 'https://api.trello.com/1',
    envClientId: 'TRELLO_API_KEY',
    envClientSecret: 'TRELLO_API_SECRET',
    leastPrivilegeScopes: ['read', 'write'],
    rateLimitRpm: 60,
    requiresExternalReview: false,
    setupChecklist: ['Register free Trello Power-Up key', 'Set TRELLO_API_KEY/SECRET'],
    operations: [
      { id: 'ext.trello.list_boards', name: 'List Trello Boards', description: 'Lists accessible boards.', method: 'GET', pathTemplate: '/members/me/boards', requiredScope: 'read', riskClass: 'class_a_read', inputSchema: z.object({}), isReadOnly: true },
      { id: 'ext.trello.create_card', name: 'Create Trello Card', description: 'Creates an approved card in a list.', method: 'POST', pathTemplate: '/cards', requiredScope: 'write', riskClass: 'class_c_approval', inputSchema: z.object({ idList: z.string().min(5), name: z.string().min(1).max(200), desc: z.string().max(2000).optional() }), isReadOnly: false },
    ],
  },
  {
    providerKey: 'shopify',
    displayName: 'Shopify',
    tier: 'tier2_contract',
    category: 'commerce_crm',
    authKind: 'oauth2',
    apiBaseUrl: 'https://admin.shopify.com/admin/api/2025-01',
    envClientId: 'SHOPIFY_CLIENT_ID',
    envClientSecret: 'SHOPIFY_CLIENT_SECRET',
    leastPrivilegeScopes: ['read_orders', 'read_products', 'read_customers'],
    rateLimitRpm: 40,
    requiresExternalReview: true,
    externalReviewNote: 'Shopify Partners App Store review required for public merchants (dev store free). Automated refunds strictly prohibited.',
    setupChecklist: ['Create Shopify Partners App', 'Set SHOPIFY_CLIENT_ID/SECRET', 'Keep read-only scopes until merchant authorizes writes'],
    operations: [
      { id: 'ext.shopify.list_orders', name: 'List Shopify Orders', description: 'Reads store order statuses (zero auto-refunds).', method: 'GET', pathTemplate: '/orders.json', requiredScope: 'read_orders', riskClass: 'class_a_read', inputSchema: z.object({ status: z.enum(['open', 'closed', 'any']).default('any'), limit: z.number().int().min(1).max(25).default(10) }), isReadOnly: true },
      { id: 'ext.shopify.list_products', name: 'List Shopify Products', description: 'Reads catalog products and pricing.', method: 'GET', pathTemplate: '/products.json', requiredScope: 'read_products', riskClass: 'class_a_read', inputSchema: z.object({ limit: z.number().int().min(1).max(25).default(10) }), isReadOnly: true },
    ],
  },
  {
    providerKey: 'hubspot',
    displayName: 'HubSpot',
    tier: 'tier2_contract',
    category: 'commerce_crm',
    authKind: 'oauth2_pkce',
    authorizeUrl: 'https://app.hubspot.com/oauth/authorize',
    tokenUrl: 'https://api.hubapi.com/oauth/v1/token',
    apiBaseUrl: 'https://api.hubapi.com',
    envClientId: 'HUBSPOT_CLIENT_ID',
    envClientSecret: 'HUBSPOT_CLIENT_SECRET',
    leastPrivilegeScopes: ['crm.objects.contacts.read', 'crm.objects.contacts.write', 'crm.objects.deals.read'],
    rateLimitRpm: 50,
    requiresExternalReview: true,
    externalReviewNote: 'Free HubSpot developer app required; marketplace review for public listing.',
    setupChecklist: ['Create HubSpot Developer App', 'Set HUBSPOT_CLIENT_ID/SECRET'],
    operations: [
      { id: 'ext.hubspot.list_contacts', name: 'List HubSpot Contacts', description: 'Reads CRM contacts.', method: 'GET', pathTemplate: '/crm/v3/objects/contacts', requiredScope: 'crm.objects.contacts.read', riskClass: 'class_a_read', inputSchema: z.object({ limit: z.number().int().min(1).max(25).default(10) }), isReadOnly: true },
      { id: 'ext.hubspot.create_contact', name: 'Create HubSpot Contact', description: 'Creates an approved contact record.', method: 'POST', pathTemplate: '/crm/v3/objects/contacts', requiredScope: 'crm.objects.contacts.write', riskClass: 'class_c_approval', inputSchema: z.object({ email: z.string().email(), firstname: z.string().optional(), lastname: z.string().optional() }), isReadOnly: false },
    ],
  },
  {
    providerKey: 'quickbooks',
    displayName: 'QuickBooks Online',
    tier: 'tier2_contract',
    category: 'accounting',
    authKind: 'oauth2',
    authorizeUrl: 'https://appcenter.intuit.com/connect/oauth2',
    tokenUrl: 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer',
    apiBaseUrl: 'https://quickbooks.api.intuit.com/v3',
    envClientId: 'QUICKBOOKS_CLIENT_ID',
    envClientSecret: 'QUICKBOOKS_CLIENT_SECRET',
    leastPrivilegeScopes: ['com.intuit.quickbooks.accounting'],
    rateLimitRpm: 40,
    requiresExternalReview: true,
    externalReviewNote: 'Intuit Developer review & compliance questionnaire required for production. Read-only reporting first; zero autonomous payments/transfers.',
    setupChecklist: ['Create Intuit Developer App (free sandbox)', 'Set QUICKBOOKS_CLIENT_ID/SECRET'],
    operations: [
      { id: 'ext.quickbooks.query_invoices', name: 'Query QuickBooks Invoices', description: 'Reads invoice balances (read-only; never initiates payments).', method: 'GET', pathTemplate: '/company/{realmId}/query', requiredScope: 'com.intuit.quickbooks.accounting', riskClass: 'class_a_read', inputSchema: z.object({ realmId: z.string().min(3), query: z.string().max(200) }), isReadOnly: true },
    ],
  },
  {
    providerKey: 'github',
    displayName: 'GitHub',
    tier: 'tier2_contract',
    category: 'development',
    authKind: 'oauth2',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    apiBaseUrl: 'https://api.github.com',
    envClientId: 'GITHUB_OAUTH_CLIENT_ID',
    envClientSecret: 'GITHUB_OAUTH_CLIENT_SECRET',
    leastPrivilegeScopes: ['read:user', 'repo:status'],
    rateLimitRpm: 60,
    requiresExternalReview: false,
    externalReviewNote: 'Founder DevOps Agent is strictly READ-ONLY (no production deploys or source-code mutations!).',
    setupChecklist: ['Create free GitHub OAuth/Fine-grained App', 'Set GITHUB_OAUTH_CLIENT_ID/SECRET'],
    operations: [
      { id: 'ext.github.list_issues', name: 'List GitHub Issues (Read-Only)', description: 'Reads open issues for diagnostics.', method: 'GET', pathTemplate: '/repos/{owner}/{repo}/issues', requiredScope: 'repo:status', riskClass: 'class_a_read', inputSchema: z.object({ owner: z.string().min(1), repo: z.string().min(1), state: z.enum(['open', 'closed', 'all']).default('open') }), isReadOnly: true },
    ],
  },
];

export function resolveProviderAdapterSpec(providerKey: string): ProviderAdapterSpec | undefined {
  return PROVIDER_ADAPTER_CATALOG.find((p) => p.providerKey === providerKey);
}

/**
 * Computes honest canonical D-03 readiness state for any catalog provider.
 * Never fabricates connected/live state when env app credentials are missing.
 */
export function resolveProviderReadinessState(spec: ProviderAdapterSpec): {
  state: ExternalConnectionState;
  configured: boolean;
  note: string;
} {
  if (spec.tier === 'tier1_extensible') {
    return {
      state: 'not_configured',
      configured: true,
      note: 'Runtime adapter ready; tenant provides HTTPS endpoint and encrypted credentials.',
    };
  }
  const idOk = spec.envClientId ? Boolean(process.env[spec.envClientId]?.trim() && !process.env[spec.envClientId]?.includes('placeholder')) : false;
  const secOk = spec.envClientSecret ? Boolean(process.env[spec.envClientSecret]?.trim() && !process.env[spec.envClientSecret]?.includes('placeholder')) : false;
  if (!idOk || !secOk) {
    return {
      state: 'requires_provider_app_setup',
      configured: false,
      note: `Missing ${spec.envClientId} / ${spec.envClientSecret}. Contract implemented; not live-verified.`,
    };
  }
  if (spec.requiresExternalReview) {
    return {
      state: 'requires_provider_review',
      configured: true,
      note: spec.externalReviewNote || 'Provider review required before public customer onboarding.',
    };
  }
  return {
    state: 'requires_customer_authorization',
    configured: true,
    note: 'Provider app configured; workspace must complete OAuth authorization.',
  };
}
