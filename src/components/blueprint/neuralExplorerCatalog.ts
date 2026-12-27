export type JunctionId =
  | "core"
  | "channels"
  | "conversations"
  | "ai-workforce"
  | "human-team"
  | "crm-leads"
  | "calendar"
  | "orders-tasks"
  | "workflows"
  | "knowledge"
  | "analytics";

export interface JunctionDetailSpec {
  id: JunctionId;
  title: string;
  eyebrow: string;
  shortPurpose: string;
  summary: string;
  layoutVariant:
    | "orchestration-hub"
    | "channel-matrix"
    | "inbox-stream"
    | "ai-pipeline"
    | "handoff-timeline"
    | "crm-records"
    | "booking-flow"
    | "task-board"
    | "rule-builder"
    | "knowledge-grounding"
    | "telemetry-grid";
  workflowSteps: ReadonlyArray<{ label: string; detail: string }>;
  subCapabilities: ReadonlyArray<{ name: string; status?: string; note: string }>;
  connectedIds: ReadonlyArray<JunctionId>;
  learnMoreHref: string;
  learnMoreLabel: string;
}

export const JUNCTION_DETAILS: Record<JunctionId, JunctionDetailSpec> = {
  core: {
    id: "core",
    title: "StarX Intelligence Core",
    eyebrow: "One intelligence. Connected operations.",
    shortPurpose: "Routes inquiries across knowledge, calendar, CRM & staff.",
    summary:
      "Unifies inbound customer messages, 19-category / 153-type industry intelligence presets, calendar locks, CRM updates, and operator overrides inside one tenant-isolated workspace.",
    layoutVariant: "orchestration-hub",
    workflowSteps: [
      { label: "Signal intake", detail: "Normalize Web Chat and verified Email threads into one workspace queue" },
      { label: "Industry & KB grounding", detail: "Apply industry presets, personality controls, and verified policy files" },
      { label: "Action & handoff routing", detail: "Lock bookings, update CRM leads, or escalate directly to staff" },
    ],
    subCapabilities: [
      { name: "Workspace isolation", note: "PostgreSQL RLS scoping per organization with activity logs" },
      { name: "AI Playground sandbox", note: "Simulated environment to test prompts without customer delivery" },
      { name: "Instant operator pause", note: "One-click switch from automated replies to manual staff control" },
    ],
    connectedIds: ["ai-workforce", "conversations", "workflows", "knowledge"],
    learnMoreHref: "/product",
    learnMoreLabel: "Explore platform overview",
  },
  channels: {
    id: "channels",
    title: "Communication Channels",
    eyebrow: "Be present where your customers are.",
    shortPurpose: "Web Chat, Email, WhatsApp, Instagram & Messenger in one queue.",
    summary:
      "Brings Website Chat Widget, verified Business Email, and Meta-approved WhatsApp, Instagram & Messenger into one inbox — each workspace connects its own authorized accounts.",
    layoutVariant: "channel-matrix",
    workflowSteps: [
      { label: "Verified intake", detail: "Accept Web Chat, verified DNS Email, and connected Meta inquiries per workspace" },
      { label: "Identity resolution", detail: "Link incoming messages cleanly to CRM customer records" },
      { label: "Account authorization", detail: "Workspaces connect authorized WhatsApp, Instagram & Messenger accounts" },
    ],
    subCapabilities: [
      { name: "Website Chat Widget", status: "Available", note: "Embeddable /widget.js script for authorized domains" },
      { name: "Business Email (Resend)", status: "Available", note: "Requires workspace DNS DKIM/SPF & inbound routing verification" },
      { name: "WhatsApp Business", status: "Available (Meta approved)", note: "Official Cloud API v25.0 flow with voice-note transcription & templates" },
      { name: "Instagram Direct", status: "Available (Meta approved)", note: "Official Graph API DM workflow (24-hour window rules apply)" },
      { name: "Messenger", status: "Available (Meta approved)", note: "Official Page messaging with webhooks & human takeover" },
    ],
    connectedIds: ["conversations", "core"],
    learnMoreHref: "/integrations",
    learnMoreLabel: "Inspect integration readiness",
  },
  conversations: {
    id: "conversations",
    title: "Customer Conversations",
    eyebrow: "Every conversation. One clear view.",
    shortPurpose: "Unified threads with AI summaries & smart reply drafts.",
    summary:
      "Combines inbound Web Chat and Email threads with AI conversation summaries, context-aware smart reply drafts, and automatic multilingual adaptation.",
    layoutVariant: "inbox-stream",
    workflowSteps: [
      { label: "Unified Inbox", detail: "Manage active threads across web and Android from one shared queue" },
      { label: "AI thread summary", detail: "Review concise bulleted recaps before jumping into any thread" },
      { label: "Smart replies & pause", detail: "Generate grounded reply drafts or pause AI in one click" },
    ],
    subCapabilities: [
      { name: "Multilingual adaptation", note: "Matches customer language automatically across supported locales" },
      { name: "Conversation summaries", note: "Structured thread digests for faster staff context pickup" },
      { name: "Smart reply drafts", note: "Suggested operator responses grounded in workspace policies" },
    ],
    connectedIds: ["channels", "ai-workforce", "human-team", "crm-leads"],
    learnMoreHref: "/ai-customer-support",
    learnMoreLabel: "Inspect unified inbox",
  },
  "ai-workforce": {
    id: "ai-workforce",
    title: "AI Workforce",
    eyebrow: "AI that understands your business.",
    shortPurpose: "Role-scoped AI workers grounded in your rules.",
    summary:
      "Configure role-scoped AI employees across 19 categories and 153 business types with tone controls, step limits, Gemini + NVIDIA inference fallback, and sandbox testing.",
    layoutVariant: "ai-pipeline",
    workflowSteps: [
      { label: "Customer inquiry", detail: "Parses intent and preferred language from incoming thread" },
      { label: "Personality & KB grounding", detail: "Applies workspace tone sliders and verified knowledge docs" },
      { label: "Tool & policy gate", detail: "Executes only allowlisted booking or CRM actions within step limits" },
      { label: "Activity trace", detail: "Logs every turn and tool check transparently inside AI Activity" },
      { label: "Human handoff", detail: "Yields immediately when confidence drops or staff step in" },
    ],
    subCapabilities: [
      { name: "Personality controls", note: "Adjustable formality, warmth, conciseness, and industry guardrails" },
      { name: "AI Playground sandbox", note: "Test behavior safely without sending live customer messages" },
      { name: "AI activity trace", note: "Inspectable decision, tool execution, and quota logs" },
      { name: "Autonomous job limits", note: "Configurable step caps and emergency workspace pause" },
    ],
    connectedIds: ["knowledge", "workflows", "human-team", "conversations"],
    learnMoreHref: "/ai-agents",
    learnMoreLabel: "Explore AI workforce",
  },
  "human-team": {
    id: "human-team",
    title: "Human Team",
    eyebrow: "Your team stays in command.",
    shortPurpose: "Pause AI per thread in 1 click without losing context.",
    summary:
      "Keeps human staff in charge at every turn. Pause AI replies per conversation in one click, collaborate with internal notes, and coordinate across web and Android.",
    layoutVariant: "handoff-timeline",
    workflowSteps: [
      { label: "AI context recap", detail: "Displays thread summary and checked facts before handoff" },
      { label: "One-click AI pause", detail: "Stops automated generation on the thread immediately" },
      { label: "Team resolution", detail: "Operators reply with internal notes, tasks, and booking links intact" },
    ],
    subCapabilities: [
      { name: "Human Takeover", note: "Instant thread-level manual mode overriding automation" },
      { name: "Internal staff notes", note: "Private team coordination kept out of customer view" },
      { name: "Android companion", note: "Review threads, leads, and day-ahead schedule on mobile" },
    ],
    connectedIds: ["ai-workforce", "conversations", "core"],
    learnMoreHref: "/how-it-works",
    learnMoreLabel: "See team handoff model",
  },
  "crm-leads": {
    id: "crm-leads",
    title: "CRM & Leads",
    eyebrow: "Turn inquiries into relationships.",
    shortPurpose: "Deduplicated profiles, pipeline stages & stale-lead alerts.",
    summary:
      "Organizes customer identities and pipeline deals with automatic duplicate contact detection, stale lead alerts, saved filters, and workspace Lead Finder import.",
    layoutVariant: "crm-records",
    workflowSteps: [
      { label: "Contact deduplication", detail: "Detect matching customer profiles and merge duplicate records safely" },
      { label: "Saved filter views", detail: "Filter pipelines by stage, source, owner, or inactivity" },
      { label: "Stale lead detection", detail: "Flag stalled prospects automatically for timely team follow-up" },
    ],
    subCapabilities: [
      { name: "Duplicate merge", note: "Resolves split conversation and CRM contact records cleanly" },
      { name: "Stale lead alerts", note: "Highlights unengaged opportunities needing staff action" },
      { name: "Saved CRM filters", note: "Instant workspace views saved per operational workflow" },
      { name: "Lead Finder", note: "Targeted B2B prospect discovery and direct CRM import" },
    ],
    connectedIds: ["conversations", "calendar", "analytics", "core"],
    learnMoreHref: "/features",
    learnMoreLabel: "Explore CRM capabilities",
  },
  calendar: {
    id: "calendar",
    title: "Calendar & Bookings",
    eyebrow: "Make every appointment count.",
    shortPurpose: "Google & Outlook busy checks with overlap protection.",
    summary:
      "Checks working hours, service durations, Google Calendar (approved OAuth), and Microsoft Outlook availability using PostgreSQL exclusion locks before confirming bookings.",
    layoutVariant: "booking-flow",
    workflowSteps: [
      { label: "Service & time request", detail: "Matches requested duration and staff working hours" },
      { label: "Calendar conflict check", detail: "Reads live Google & configurable Outlook busy intervals" },
      { label: "Exclusion lock", detail: "Prevents overlapping database writes on concurrent booking requests" },
      { label: "Public booking link", detail: "Supports conversational scheduling and /book/[orgId] self-serve slots" },
    ],
    subCapabilities: [
      { name: "Google Calendar sync", note: "Owner-verified OAuth 2.0 under Limited Use policy" },
      { name: "Outlook Calendar", note: "Configurable Microsoft Graph OAuth synchronization per tenant" },
      { name: "PostgreSQL slot lock", note: "Engine-level exclusion constraints prevent overlapping slots" },
    ],
    connectedIds: ["crm-leads", "workflows", "analytics", "core"],
    learnMoreHref: "/integrations",
    learnMoreLabel: "Review calendar sync",
  },
  "orders-tasks": {
    id: "orders-tasks",
    title: "Orders & Tasks",
    eyebrow: "Keep commitments moving.",
    shortPurpose: "Track service orders, intake checklists & staff tasks.",
    summary:
      "Connects service orders, non-clinical intake checklists, and follow-up tasks directly to CRM leads and conversation threads for clean team handoff.",
    layoutVariant: "task-board",
    workflowSteps: [
      { label: "Order or task logged", detail: "Records line items and due dates inside workspace tables" },
      { label: "Owner & lead linked", detail: "Connects internal fulfillment tasks directly to customer profiles" },
      { label: "Status tracked", detail: "Updates workspace timeline without unverified settlement claims" },
    ],
    subCapabilities: [
      { name: "Service tasks", note: "Team action checklist linked to customer conversations" },
      { name: "Order tracking", note: "Structured line items with clear payment status separation" },
      { name: "Non-clinical intake", note: "Structured pre-visit forms (health PHI remains excluded)" },
    ],
    connectedIds: ["workflows", "analytics", "core"],
    learnMoreHref: "/features",
    learnMoreLabel: "Explore operations suite",
  },
  workflows: {
    id: "workflows",
    title: "Workflow Automation",
    eyebrow: "Less repetition. More progress.",
    shortPurpose: "Industry templates for confirmations & follow-ups.",
    summary:
      "Deploys industry-specific automation templates and automated failure recovery rules for confirmations, lead routing, tasks, and follow-ups within monthly workspace limits.",
    layoutVariant: "rule-builder",
    workflowSteps: [
      { label: "Trigger event", detail: "Conversation opened, booking scheduled, or stale lead detected" },
      { label: "Industry template check", detail: "Evaluates workspace rules, quiet hours, and remaining plan quota" },
      { label: "Guarded action", detail: "Updates CRM, creates staff tasks, or retries failed webhook deliveries" },
    ],
    subCapabilities: [
      { name: "Industry templates", note: "Ready-made starter rules tailored to your business category" },
      { name: "Failure recovery", note: "Transient automation error detection and retry visibility" },
      { name: "Quota-safe execution", note: "Strictly governed by monthly workspace automation allowances" },
    ],
    connectedIds: ["ai-workforce", "orders-tasks", "calendar", "core"],
    learnMoreHref: "/business-workflow-automation",
    learnMoreLabel: "Explore automation engine",
  },
  knowledge: {
    id: "knowledge",
    title: "Knowledge & Intelligence",
    eyebrow: "Ground intelligence in your business.",
    shortPurpose: "Website extraction, policy docs & gap detection.",
    summary:
      "Builds your workspace knowledge base from public website extraction, uploaded policy docs, industry recommendations (19 categories / 153 types), and unanswered question alerts.",
    layoutVariant: "knowledge-grounding",
    workflowSteps: [
      { label: "Extract & ingest", detail: "Pull structured services and FAQs from your website and uploaded docs" },
      { label: "Policy grounding", detail: "Restrict AI replies to approved workspace facts without guessing" },
      { label: "Knowledge gap alert", detail: "Log unanswered customer topics for one-click staff resolution" },
    ],
    subCapabilities: [
      { name: "Website extraction", note: "Turn existing public service pages into structured QA facts" },
      { name: "Gap detection", note: "Surfaces uncovered inquiries rather than inventing answers" },
      { name: "Industry recommendations", note: "Suggested FAQs pre-mapped to 153 business types" },
    ],
    connectedIds: ["ai-workforce", "core", "analytics"],
    learnMoreHref: "/features",
    learnMoreLabel: "See knowledge grounding",
  },
  analytics: {
    id: "analytics",
    title: "Analytics & AI Activity",
    eyebrow: "See how your operations flow.",
    shortPurpose: "Audit logs, integration health & plan quota visibility.",
    summary:
      "Provides transparent AI execution logs, integration health status indicators, global workspace command search, and clear monthly AI credit tracking without auto-overages.",
    layoutVariant: "telemetry-grid",
    workflowSteps: [
      { label: "AI activity trace", detail: "Inspect every AI turn, retrieved doc source, and tool execution" },
      { label: "Integration health", detail: "Monitor Web Chat, Email DNS, Calendar sync, and webhook state" },
      { label: "Quota clarity", detail: "Track included monthly credits and fixed consumption pack balance" },
    ],
    subCapabilities: [
      { name: "AI activity logs", note: "Audit visibility across receptionist and agent execution turns" },
      { name: "Health indicators", note: "Live diagnostics for channels, calendar tokens, and webhooks" },
      { name: "Global search", note: "Command-palette lookup across conversations, CRM leads, and tasks" },
    ],
    connectedIds: ["crm-leads", "orders-tasks", "calendar", "core"],
    learnMoreHref: "/pricing",
    learnMoreLabel: "Inspect plans & quotas",
  },
};

export const JUNCTION_ORDER: JunctionId[] = [
  "core",
  "ai-workforce",
  "channels",
  "conversations",
  "crm-leads",
  "calendar",
  "orders-tasks",
  "workflows",
  "human-team",
  "knowledge",
  "analytics",
];
