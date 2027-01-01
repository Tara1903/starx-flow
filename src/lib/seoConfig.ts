/**
 * Centralized SEO Configuration for StarX Flow
 * All metadata, site constants, and helper functions for SEO live here.
 */

const siteUrl = "https://starx-flow.runs-on.dev";
const siteName = "StarX Flow";
const positioning =
  "StarX Flow is an AI-powered Business Operating System designed for service businesses worldwide.";

export const SEO_CONFIG = {
  siteName,
  siteUrl,
  defaultTitle: `${siteName} | AI Business Operating System`,
  defaultDescription: positioning,
  defaultOgImage: `${siteUrl}/og-image.png`,
  twitterHandle: "@starxflow",
  locale: "en_US",
  themeColor: "#10b981",
} as const;

export interface PageMeta {
  title: string;
  description: string;
  ogType?: "website" | "article" | "product";
  ogImage?: string;
  noindex?: boolean;
}

/**
 * Per-route metadata map.
 * Every public route must have a unique title and description.
 */
export const PAGE_META: Record<string, PageMeta> = {
  "/": {
    title: "StarX Flow | AI Business Operating System & Receptionist",
    description:
      "AI-powered Business Operating System & AI receptionist for service businesses. Web Chat, Email, Meta-approved WhatsApp/Instagram, calendar sync & CRM from $19/mo.",
  },
  "/app": {
    title: "Android Companion App (Direct APK Sideload)",
    description:
      "Install the signed StarX Flow Android APK directly. Manage your unified inbox, AI receptionist, CRM leads, bookings, push alerts, and offline outbox.",
  },
  "/download": {
    title: "Download Windows, Android, TV & Web Apps",
    description:
      "Download verified StarX Flow builds for Windows (.exe/.msi), Android APK, Android TV & Wear OS Beta, or launch the live Web App/PWA with push alerts.",
  },
  "/product": {
    title: "AI Business Operating System & Receptionist",
    description:
      "See how StarX Flow connects an AI receptionist, unified inbox, booking engine, Google & Outlook Calendar sync, CRM, and workflows for service teams.",
  },
  "/features": {
    title: "AI Receptionist, Inbox & Booking Features",
    description:
      "Explore StarX Flow's AI receptionist, shared inbox, appointment booking, real-time Google and Outlook sync, CRM deduplication, and workflow automation.",
  },
  "/security": {
    title: "Security, RLS Tenant Isolation & Privacy",
    description:
      "How StarX Flow protects business data with PostgreSQL Row Level Security, TLS 1.3, AES-256-GCM OAuth token custody, concurrency locks, and GDPR export.",
  },
  "/integrations": {
    title: "Google Calendar, Outlook & Meta Integrations",
    description:
      "Connect Google Calendar, Microsoft Outlook, Meta-approved WhatsApp Cloud API, Instagram DM, Messenger, Resend Email, and Creem billing in one workspace.",
  },
  "/how-it-works": {
    title: "How It Works — Real-Time Calendar & AI Engine",
    description:
      "Inside StarX Flow's booking engine: multi-channel webhooks, grounded RAG retrieval, and PostgreSQL exclusion constraints that stop double-bookings.",
  },
  "/resources/articles/calendar-integration": {
    title: "Why Polling APIs Cause Double-Bookings",
    description:
      "Why polling interval APIs fail and how real-time webhook synchronization and PostgreSQL exclusion constraints eliminate double-bookings at the database.",
    ogType: "article",
  },
  "/resources/articles/clinic-receptionist": {
    title: "AI Receptionists for Dental & Wellness Clinics",
    description:
      "How dental and wellness clinics deploy AI receptionists with administrative guardrails, escalation protocols, and privacy-first patient intake workflows.",
    ogType: "article",
  },
  "/resources/articles/google-reviews-seo": {
    title: "Local SEO Review Engine via WhatsApp",
    description:
      "How local service businesses grow Google Map Pack visibility using automated post-appointment review requests sent during the golden two-hour window.",
    ogType: "article",
  },
  "/resources/articles/gym-onboarding": {
    title: "Gym Member Onboarding & Retention Automation",
    description:
      "How gyms and fitness studios automate trial class bookings, pre-visit onboarding checklists, and trainer calendar follow-ups inside one AI workspace.",
    ogType: "article",
  },
  "/resources/articles/spa-no-shows": {
    title: "Reduce Spa & Salon No-Shows Automatically",
    description:
      "Cut spa and salon no-shows with timely appointment confirmations, smart calendar buffer rules, and automated rescheduling flows across WhatsApp & email.",
    ogType: "article",
  },
  "/resources/articles/scaling-failures": {
    title: "Why Local Service Businesses Fail to Scale",
    description:
      "Service businesses hit ceilings when owners manually answer repetitive inquiries. Learn how AI front-desk triage unblocks scalable multi-location growth.",
    ogType: "article",
  },
  "/demo": {
    title: "Book a Live AI Receptionist Demo",
    description:
      "See StarX Flow automate customer inquiries, WhatsApp & web chat bookings, and real-time calendar sync 24/7. Request a tailored walkthrough for your team.",
    ogType: "website",
  },
  "/pricing": {
    title: "Pricing — Flat-Rate From $19/mo, 0% Commission",
    description:
      "Flat-rate USD plans with zero booking commissions and a 7-day free trial. Start at $19/mo Single Platform, $29 Starter, $59 Growth, or $99/mo Pro.",
    ogType: "product",
  },
  "/resources": {
    title: "Guides & Playbooks for AI Receptionist Setup",
    description:
      "Practical guides, templates, and architecture articles for setting up an AI receptionist, WhatsApp booking, calendar sync, CRM, and local SEO reviews.",
  },
  "/about": {
    title: "About — AI Business OS Founded by Tara Singh",
    description:
      "StarX Flow is an AI-powered Business Operating System founded by Tara Singh to help service businesses worldwide unify chat, bookings, CRM, and AI.",
  },
  "/company": {
    title: "Company, Mission & Security Commitments",
    description:
      "Explore StarX Flow's mission, tenant security architecture, implementation resources, product demonstrations, and transparent legal commitments.",
  },
  "/contact": {
    title: "Contact Support & Workspace Onboarding",
    description:
      "Reach the StarX Flow team at business.starxflow@gmail.com for workspace onboarding, product walkthroughs, MCP integrations, and technical support.",
  },
  "/industries": {
    title: "AI Receptionist Playbooks by Industry",
    description:
      "Explore 13 public AI receptionist playbooks and 153 built-in business types across salons, dental clinics, gyms, med spas, hotels, real estate, and more.",
  },
  "/privacy": {
    title: "Privacy Policy & Google Data Limited Use",
    description:
      "Read StarX Flow's privacy policy, GDPR data rights, Meta deletion callback, and Google Calendar API Limited Use compliance commitments.",
  },
  "/terms": {
    title: "Terms of Service & AI Acceptable Use",
    description:
      "Read the legal terms governing StarX Flow subscriptions, 7-day free trial allowances, Creem billing, and responsible AI automation use policies.",
  },
  "/docs/connect": {
    title: "StarX Connect — MCP Server, OAuth 2.1 & API",
    description:
      "Connect ChatGPT, Claude, Codex, Antigravity, VS Code, and Cursor to StarX Flow via remote Streamable HTTP MCP, OAuth 2.1 PKCE, REST API v1, and SDK.",
  },
  "/support": {
    title: "Support & Integration Troubleshooting",
    description:
      "Get technical support, StarX Connect OAuth/MCP help, security reporting, and workspace troubleshooting from the StarX Flow team.",
  },
  "/ai-automation": {
    title: "AI Automation for Service Businesses",
    description:
      "Run grounded AI workflows across 19 categories and 153 business types, uniting Web Chat, Email, Meta-approved messaging, Google/Outlook sync, and CRM.",
  },
  "/whatsapp-ai-chatbot": {
    title: "WhatsApp AI Chatbot & Booking Assistant",
    description:
      "Official Meta WhatsApp Business Cloud API AI chatbot with voice-note transcription, approved templates, real-time calendar booking, and human takeover.",
  },
  "/instagram-ai-automation": {
    title: "Instagram DM AI Automation & Booking Bot",
    description:
      "Official Instagram Messaging AI automation to qualify leads, answer FAQs from your knowledge base, check calendar slots, and hand off to staff.",
  },
  "/ai-customer-support": {
    title: "AI Customer Support & Unified Inbox",
    description:
      "Unify Website Chat, Email, WhatsApp, Instagram, and Messenger with RAG knowledge retrieval, conversation summaries, smart replies, and human takeover.",
  },
  "/ai-agents": {
    title: "AI Agents & Autonomous Business Workforce",
    description:
      "Deploy autonomous AI agents that qualify leads, schedule appointments, update CRM records, and run supervised workflows across your service business.",
  },
  "/business-workflow-automation": {
    title: "Business Workflow Automation Platform",
    description:
      "Automate service operations with event-driven workflows linking customer messages, calendar availability, CRM pipelines, tasks, and order tracking.",
  },
  "/scenarios/ai-agents": {
    title: "Walkthrough: AI Receptionist Enquiry Scenario",
    description:
      "Step-by-step walkthrough of how an AI worker handles a service enquiry, checks calendar slots, runs in the Playground, and hands off to staff.",
  },
  "/use-cases/whatsapp-automation": {
    title: "Walkthrough: WhatsApp Booking Request Flow",
    description:
      "Step-by-step example of an inbound WhatsApp booking request moving through StarX Flow's Unified Inbox, CRM, calendar lock, and follow-up flow.",
  },
};

/**
 * Remove redundant trailing "| StarX Flow..." brand suffixes so the root
 * layout title template ("%s | StarX Flow") never renders duplicates.
 */
export function stripBrandSuffix(rawTitle: string): string {
  return rawTitle
    .replace(/\s*\|\s*StarX[- ]?Flow(?:\s+QA)?\s*$/i, "")
    .replace(/\s*\|\s*/g, " — ")
    .trim();
}

/**
 * Generate a canonical URL from a pathname.
 * - Strips query parameters
 * - Removes trailing slashes (except root)
 * - Prepends site URL
 */
export function getCanonicalUrl(pathname: string): string {
  // Remove query string and hash
  let clean = pathname.split("?")[0].split("#")[0];
  // Remove trailing slash (except for root "/")
  if (clean.length > 1 && clean.endsWith("/")) {
    clean = clean.slice(0, -1);
  }
  return `${SEO_CONFIG.siteUrl}${clean}`;
}

/**
 * Get metadata for a given pathname.
 * Falls back to default metadata for unknown routes.
 */
export function getPageMeta(pathname: string): PageMeta {
  // Exact match first
  if (PAGE_META[pathname]) {
    return PAGE_META[pathname];
  }

  // Dynamic route matching
  if (pathname.startsWith("/resources/articles/")) {
    return {
      title: "Article",
      description: "Read this guide on StarX Flow — the AI automation platform for local service businesses.",
      ogType: "article",
    };
  }

  if (pathname.startsWith("/resources/")) {
    return {
      title: "Presentation",
      description: "View this StarX Flow resource presentation on AI-powered business automation.",
    };
  }

  if (pathname.startsWith("/compare/")) {
    const slug = pathname.replace("/compare/", "").replace(/^starx-flow-vs-/i, "");
    const formatted = slug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    return {
      title: `StarX Flow vs ${formatted}`,
      description: `Compare StarX Flow with ${formatted}. See how StarX Flow stacks up in features, pricing, and automation capabilities.`,
    };
  }

  if (pathname.startsWith("/industries/")) {
    const slug = pathname.replace("/industries/", "");
    const formatted = slug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    return {
      title: `AI Receptionist for ${formatted}`,
      description: `Coordinate ${formatted} inquiries, calendar availability checks, and CRM follow-ups across Web Chat, verified Email, and Meta-approved messaging channels with StarX Flow.`,
    };
  }

  // Noindex for private routes
  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/setup") ||
    pathname.startsWith("/admin")
  ) {
    return {
      title: "Dashboard",
      description: "StarX Flow dashboard",
      noindex: true,
    };
  }

  // Fallback
  return {
    title: SEO_CONFIG.defaultTitle,
    description: SEO_CONFIG.defaultDescription,
  };
}

/**
 * Generate breadcrumb items from a pathname.
 */
export function getBreadcrumbs(pathname: string): Array<{ name: string; url: string }> {
  const crumbs: Array<{ name: string; url: string }> = [
    { name: "Home", url: SEO_CONFIG.siteUrl },
  ];

  if (pathname === "/") return crumbs;

  const segments = pathname.split("/").filter(Boolean);
  let currentPath = "";

  const labelMap: Record<string, string> = {
    product: "Product",
    features: "Features",
    pricing: "Pricing",
    resources: "Resources",
    about: "About",
    company: "Company",
    contact: "Contact",
    support: "Support",
    demo: "Demo",
    app: "Mobile App",
    download: "Download",
    security: "Security",
    integrations: "Integrations",
    "how-it-works": "How It Works",
    industries: "Industries",
    docs: "Docs",
    connect: "StarX Connect",
    privacy: "Privacy Policy",
    terms: "Terms of Service",
    compare: "Comparisons",
    articles: "Articles",
    scenarios: "Scenarios",
    "use-cases": "Use Cases",
    "ai-automation": "AI Automation",
    "whatsapp-ai-chatbot": "WhatsApp AI Chatbot",
    "instagram-ai-automation": "Instagram AI Automation",
    "ai-customer-support": "AI Customer Support",
    "ai-agents": "AI Agents",
    "business-workflow-automation": "Workflow Automation",
    "whatsapp-automation": "WhatsApp Automation",
  };

  for (const segment of segments) {
    currentPath += `/${segment}`;
    crumbs.push({
      name: labelMap[segment] || segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, " "),
      url: `${SEO_CONFIG.siteUrl}${currentPath}`,
    });
  }

  return crumbs;
}

