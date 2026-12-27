export type IntegrationCategory = "All" | "Channels" | "Calendars" | "AI & Billing";

export interface IntegrationItem {
  id: string;
  name: string;
  shortName: string;
  category: Exclude<IntegrationCategory, "All">;
  status: string;
  live: boolean;
  authModel: string;
  summary: string;
  details: string;
  nodeCoords: { x: number; y: number };
}

export const integrationItems: readonly IntegrationItem[] = [
  {
    id: "web-chat",
    name: "Website Chat Widget",
    shortName: "Web Chat",
    category: "Channels",
    status: "Available",
    live: true,
    authModel: "Workspace script key + allowed origin domains",
    summary:
      "Embeddable website chat widget with continuous guest history and direct Unified Inbox routing.",
    details: "Authorized website domains and guest message metering per workspace.",
    nodeCoords: { x: 84, y: 56 },
  },
  {
    id: "email-resend",
    name: "Business Email (Resend)",
    shortName: "Business Email",
    category: "Channels",
    status: "Available (Verified DNS)",
    live: true,
    authModel: "Verified DNS DKIM/SPF & Svix-signed inbound webhook",
    summary:
      "Verified inbound email intake and workspace-scoped staff replies with delivery receipts when DNS is verified.",
    details: "Requires verified workspace domain DNS records and email routing setup.",
    nodeCoords: { x: 84, y: 122 },
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business Cloud API",
    shortName: "WhatsApp",
    category: "Channels",
    status: "Available (Meta approved)",
    live: true,
    authModel: "Meta OAuth / Cloud API & HMAC-SHA256 webhook verification",
    summary:
      "Official WhatsApp Business Cloud API connection approved via Meta App Review. Connect your business account and phone number for Unified Inbox messaging and templates.",
    details: "Meta App Review approved (whatsapp_business_management & whatsapp_business_messaging live); customer WABA connection, 24-hour window, and approved template rules apply.",
    nodeCoords: { x: 84, y: 204 },
  },
  {
    id: "instagram-messenger",
    name: "Instagram Direct & Messenger",
    shortName: "Instagram / FB",
    category: "Channels",
    status: "Available (Meta approved)",
    live: true,
    authModel: "Meta Page/IG OAuth & 24-hour customer service window rules",
    summary:
      "Official inbox routing for eligible Instagram professional accounts and Facebook Pages, approved via Meta App Review with real-time webhooks and human takeover.",
    details: "Meta App Review approved (instagram_basic, instagram_manage_messages, pages_messaging, pages_show_list, pages_manage_metadata & pages_read_engagement live); standard 24-hour messaging window applies (7-day HUMAN_AGENT tag requires separate approval).",
    nodeCoords: { x: 84, y: 270 },
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    shortName: "Google Calendar",
    category: "Calendars",
    status: "Available",
    live: true,
    authModel: "Google OAuth 2.0 (calendar.events + calendarlist.readonly), AES-256-GCM tokens",
    summary:
      "Approved Google Calendar sync checking real-time busy slots and creating, updating, or cancelling synced bookings.",
    details: "Limited Use policy enforced; encrypted OAuth tokens isolated per workspace.",
    nodeCoords: { x: 436, y: 56 },
  },
  {
    id: "outlook-calendar",
    name: "Microsoft Outlook Calendar",
    shortName: "Outlook Sync",
    category: "Calendars",
    status: "Available (OAuth setup)",
    live: true,
    authModel: "Microsoft Graph OAuth 2.0 (Calendars.ReadWrite) with session state binding",
    summary:
      "Microsoft 365 / Outlook calendar synchronization connecting external availability with StarX Flow bookings.",
    details: "Subject to tenant Microsoft OAuth consent, Graph credentials, and throttling limits.",
    nodeCoords: { x: 436, y: 122 },
  },
  {
    id: "ai-orchestrator",
    name: "Google Gemini & NVIDIA AI",
    shortName: "Gemini + NVIDIA",
    category: "AI & Billing",
    status: "Available",
    live: true,
    authModel: "Server-side AI orchestrator with KB grounding guardrails",
    summary:
      "Multi-provider AI inference engine powering grounded Knowledge Base answers, scheduling tools, and Playground testing.",
    details: "Governed by monthly workspace AI credits and external provider quota availability.",
    nodeCoords: { x: 436, y: 204 },
  },
  {
    id: "creem-billing",
    name: "Creem Subscriptions",
    shortName: "Creem Billing",
    category: "AI & Billing",
    status: "Merchant of Record",
    live: true,
    authModel: "HMAC webhook signature verification + signed customer portal",
    summary:
      "Manages Single Platform, Starter, Growth, and Pro USD subscriptions (monthly & annual) and add-on packs.",
    details: "Live checkout availability depends on merchant billing configuration.",
    nodeCoords: { x: 436, y: 270 },
  },
] as const;

