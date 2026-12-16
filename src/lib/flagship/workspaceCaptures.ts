import type { WorkspaceModuleId } from "./demoCatalog";

export const WORKSPACE_CAPTURES = {
  overview: { label: "Overview", image: "/motion-v3/overview.webp", alt: "StarX Flow workspace overview rendered with sample business data" },
  inbox: { label: "Unified Inbox", image: "/motion-v3/inbox.webp", alt: "StarX Flow Unified Inbox with sample conversations", width: 760, height: 760 },
  "ai-workforce": { label: "AI Workforce", image: "/motion-v3/workforce.webp", alt: "StarX Flow AI Workforce with sample agents" },
  crm: { label: "CRM", image: "/motion-v3/crm.webp", alt: "StarX Flow CRM with sample leads" },
  calendar: { label: "Calendar", image: "/motion-v3/calendar.webp", alt: "StarX Flow calendar integration with a sample event" },
  automation: { label: "Automation", image: "/motion-v3/automation.webp", alt: "StarX Flow workflow automation with sample rules" },
  "orders-tasks": { label: "Orders and tasks", image: "/motion-v3/orders.webp", alt: "StarX Flow orders with sample service records" },
  analytics: { label: "Analytics", image: "/motion-v3/analytics.webp", alt: "StarX Flow CRM analytics with sample pipeline data" },
} satisfies Record<WorkspaceModuleId, { label: string; image: string; alt: string; width?: number; height?: number }>;

export const WORKSPACE_MODULES = Object.keys(WORKSPACE_CAPTURES) as WorkspaceModuleId[];
