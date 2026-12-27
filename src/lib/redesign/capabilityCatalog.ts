export interface CapabilityModule {
  id: string;
  code: string;
  title: string;
  category: string;
  summary: string;
  detail: string;
  availability: 'Live Today' | 'Meta Approved' | 'Included in All Plans';
  href: string;
  hrefLabel: string;
  accentHex: string;
  highlights: readonly string[];
}

export const CONNECTED_CAPABILITIES: readonly CapabilityModule[] = [
  {
    id: 'unified-inbox',
    code: '01 · INBOX',
    title: 'Unified Conversations',
    category: 'Customer Messaging',
    summary: 'Web chat and business email threads unified into one continuous workspace queue.',
    detail:
      'Every customer enquiry lands in one shared inbox with persistent contact history, channel badges, and instant AI drafting or manual staff replies.',
    availability: 'Live Today',
    href: '/ai-customer-support',
    hrefLabel: 'Explore unified inbox',
    accentHex: '#34D399',
    highlights: [
      'Embeddable Web Chat widget + verified Email intake',
      'WhatsApp, Instagram & Messenger approved via Meta App Review (account connection required)',
      'Full search across customer threads and notes',
    ],
  },
  {
    id: 'ai-workforce',
    code: '02 · AI AGENTS',
    title: 'Grounded AI Workforce',
    category: 'Autonomous Assistants',
    summary: 'Receptionist and specialized assistants grounded directly in your workspace knowledge.',
    detail:
      'Configure your industry preset, tone, and service catalog once. StarX AI answers only from verified knowledge boundaries and flags gaps instead of guessing.',
    availability: 'Included in All Plans',
    href: '/ai-agents',
    hrefLabel: 'Explore AI workforce',
    accentHex: '#19B583',
    highlights: [
      'Layered safety & industry-aware system instructions',
      'Multilingual customer detection out of the box',
      'Activity trace & credit usage ledger visibility',
    ],
  },
  {
    id: 'human-takeover',
    code: '03 · CONTROL',
    title: 'Instant Human Takeover',
    category: 'Operator Oversight',
    summary: 'Claim any thread cleanly—AI pauses immediately while your team steps in.',
    detail:
      'Built for real accountability. Clicking Take Over silences automated replies on that conversation at once, generates an operator summary, and keeps human control explicit.',
    availability: 'Live Today',
    href: '/how-it-works',
    hrefLabel: 'See human handoff workflow',
    accentHex: '#F2D6A0',
    highlights: [
      'One-click AI pause per conversation thread',
      'Conversation summaries & smart reply suggestions',
      'Clear handoff audit trail across staff roles',
    ],
  },
  {
    id: 'scheduling',
    code: '04 · CALENDAR',
    title: 'Live Booking & Sync',
    category: 'Scheduling Operations',
    summary: 'Conflict-checked appointments synced with Google Calendar and Microsoft Outlook.',
    detail:
      'Check real slot availability, prevent overlapping bookings with PostgreSQL exclusion constraints, and confirm customer bookings directly from chat.',
    availability: 'Live Today',
    href: '/features',
    hrefLabel: 'View scheduling features',
    accentHex: '#34D399',
    highlights: [
      'Verified Google Calendar OAuth integration',
      'Automated conflict prevention & reschedule links',
      'Customer timezone & service duration matching',
    ],
  },
  {
    id: 'crm-pipeline',
    code: '05 · CRM',
    title: 'CRM & Lead Intelligence',
    category: 'Pipeline Management',
    summary: 'Track contacts, saved filters, duplicate detection, and stale-lead alerts.',
    detail:
      'Every enquiry automatically enriches or matches existing workspace contacts so teams avoid duplicate follow-ups and spot stalled opportunities early.',
    availability: 'Included in All Plans',
    href: '/product',
    hrefLabel: 'See CRM workspace',
    accentHex: '#20C58E',
    highlights: [
      'Workspace-scoped saved views & stage tracking',
      'Automated duplicate contact detection',
      'Stale-lead flagging with follow-up context',
    ],
  },
  {
    id: 'knowledge-base',
    code: '06 · KNOWLEDGE',
    title: 'Website & Doc Indexing',
    category: 'Grounded Retrieval',
    summary: 'Extract services, FAQs, and hours from your website with AI gap detection.',
    detail:
      'Point StarX Flow at your public site or upload workspace policies. When customers ask questions outside your documented policies, gap alerts prompt you to fill them.',
    availability: 'Live Today',
    href: '/ai-automation',
    hrefLabel: 'Explore knowledge automation',
    accentHex: '#A5E8CF',
    highlights: [
      'Website content extraction & review queue',
      'Industry-recommended knowledge checklists',
      'Unanswered question gap detection loop',
    ],
  },
  {
    id: 'workflows',
    code: '07 · WORKFLOWS',
    title: 'Industry Automations',
    category: 'Execution Engine',
    summary: 'Deploy pre-tested reminder, intake, and follow-up templates matched to your trade.',
    detail:
      'Start from structured automation recipes tailored to clinics, salons, automotive, real estate, or agencies without wiring webhooks from scratch.',
    availability: 'Included in All Plans',
    href: '/business-workflow-automation',
    hrefLabel: 'Browse automation flows',
    accentHex: '#19B583',
    highlights: [
      'Industry-specific blueprint installation',
      'Post-booking intake & follow-up sequences',
      'Per-step execution logs & retry visibility',
    ],
  },
  {
    id: 'integrations',
    code: '08 · CHANNELS',
    title: 'Channel Readiness Matrix',
    category: 'Connected Ecosystem',
    summary: 'Transparent integration health monitor across web, email, calendar, and Meta.',
    detail:
      'Inspect live channel connectivity at a glance across Web Chat, Email, Calendar, and Meta-approved WhatsApp, Instagram, and Messenger — clearly separating platform approval from workspace account connections.',
    availability: 'Meta Approved',
    href: '/integrations',
    hrefLabel: 'Inspect all integrations',
    accentHex: '#34D399',
    highlights: [
      'Real-time health indicators inside workspace setup',
      'Creem Merchant of Record subscription billing',
      'Honest channel readiness boundaries',
    ],
  },
  {
    id: 'security',
    code: '09 · SECURITY',
    title: 'Isolation & Hybrid Auth',
    category: 'Trust & Governance',
    summary: 'Strict row-level tenant isolation, passkey login, and post-quantum worker auth.',
    detail:
      'Workspace data stays sealed behind verified PostgreSQL Row-Level Security policies, cryptographic session checks, and audited worker boundaries.',
    availability: 'Included in All Plans',
    href: '/security',
    hrefLabel: 'Read security architecture',
    accentHex: '#A5E8CF',
    highlights: [
      'Strict multi-tenant Postgres RLS enforcement',
      'WebAuthn Passkeys + 8-character OTP signup',
      'Hybrid Ed25519 + ML-DSA-65 worker signing',
    ],
  },
] as const;
