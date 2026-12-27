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
  "/app": {
    title: "Mobile App",
    description: "Explore StarX Flow on Android, including your inbox, customer records, appointments, notifications and offline outbox.",
  },
  "/": {
    title: SEO_CONFIG.defaultTitle,
    description: `${positioning} Unify Web Chat, verified Email, industry-grounded AI workers (19 categories / 153 business types), two-way calendar sync, CRM, and human control.`,
  },
  "/product": {
    title: "Product",
    description:
      "See how the StarX Flow Business Operating System connects the AI receptionist, appointment booking, calendar sync, CRM, and workflows for service teams worldwide.",
  },
  "/features": {
    title: "Features",
    description:
      "Explore the StarX Flow AI receptionist, shared inbox, appointment booking, Google and Outlook calendar sync, CRM, and workflow automation.",
  },
  "/security": {
    title: "Security & Privacy Architecture",
    description:
      "Learn how StarX Flow secures merchant and customer data with Supabase Row Level Security, TLS 1.3 encryption, database concurrency locks, and GDPR controls.",
  },
  "/integrations": {
    title: "Verified Integrations Directory",
    description:
      "Explore StarX Flow integrations with Google Calendar, Microsoft Outlook, Meta WhatsApp Cloud API, Instagram Graph API, and Creem (Merchant of Record).",
  },
  "/how-it-works": {
    title: "How It Works | Technical Architecture & Workflow",
    description:
      "Understand StarX Flow's end-to-end booking architecture: multi-channel webhook ingestion, RAG knowledge retrieval, and real-time calendar locking.",
  },
  "/resources/articles/calendar-integration": {
    title: "Why Polling APIs Cause Double-Bookings | Calendar Architecture",
    description:
      "Technical deep dive on why polling interval APIs fail and how real-time webhook synchronization and database exclusion constraints prevent scheduling conflicts.",
    ogType: "article",
  },
  "/resources/articles/clinic-receptionist": {
    title: "Deploying AI Receptionists in Medical Practices | Clinical Guide",
    description:
      "How dental and wellness clinics safely deploy AI receptionists with administrative guardrails, symptom escalation protocols, and patient privacy boundaries.",
    ogType: "article",
  },
  "/resources/articles/google-reviews-seo": {
    title: "The Local SEO Review Engine | Automated WhatsApp Follow-Ups",
    description:
      "How local service businesses scale Google Map Pack prominence using automated post-appointment review requests during the golden two-hour window.",
    ogType: "article",
  },
  "/resources/articles/gym-onboarding": {
    title: "How Gyms Can Automate Member Onboarding & Retention",
    description:
      "How boutique gyms and wellness studios coordinate trial class bookings, pre-visit onboarding checklists, and trainer calendar follow-ups inside one workspace.",
    ogType: "article",
  },
  "/resources/articles/spa-no-shows": {
    title: "Reducing Spa & Salon No-Shows with Timely Confirmations",
    description:
      "Explore appointment confirmation workflows, calendar buffer rules, and automated rescheduling prompts for spas and salons.",
    ogType: "article",
  },
  "/resources/articles/scaling-failures": {
    title: "Why Local Service Businesses Fail to Scale (And How to Fix It)",
    description:
      "Boutique service businesses hit operational ceilings when founders spend hours manually answering repetitive inquiries. Learn how AI front-desk triage unblocks scalable multi-location growth.",
    ogType: "article",
  },
  "/demo": {
    title: "Book an Interactive Product Demonstration | StarX Flow",
    description:
      "See how StarX Flow automates customer inquiries, appointment bookings, and calendar synchronization 24/7. Request a live tailored walkthrough for your salon or clinic.",
    ogType: "website",
  },
  "/pricing": {
    title: "Pricing",
    description:
      "Simple flat-rate plans with zero booking commissions. Start with a 7-day free trial. Plans from $19/mo for Single Platform or $29/mo Starter to $99/mo Pro for multi-location businesses.",
    ogType: "product",
  },
  "/resources": {
    title: "Resources",
    description:
      "Guides, playbooks, templates, and architecture articles for unifying customer inquiries, grounded AI workers, calendar scheduling, and CRM.",
  },
  "/about": {
    title: "About",
    description:
      "Learn how StarX Flow helps service businesses worldwide bring customer communication, appointment scheduling, CRM, and everyday workflows into one workspace.",
  },
  "/company": {
    title: "Company",
    description:
      "Explore StarX Flow's mission, tenant security architecture, implementation resources, product demonstrations, and legal commitments.",
  },
  "/privacy": {
    title: "Privacy Policy",
    description:
      "StarX Flow privacy policy. Learn how we collect, use, protect, and handle your personal data and business information.",
  },
  "/terms": {
    title: "Terms of Service",
    description:
      "StarX Flow terms of service. Read the legal agreement governing your use of the StarX Flow platform and services.",
  },
  "/ai-automation": {
    title: "AI Automation for Business | Business Operating System",
    description:
      "Configure grounded AI workflows across 19 categories and 153 business types, uniting Web Chat, verified Email, Google & Outlook Calendar sync, and CRM.",
  },
  "/whatsapp-ai-chatbot": {
    title: "WhatsApp AI Chatbot & Booking Architecture",
    description:
      "Official Meta WhatsApp Business Cloud API integration synced with Google Calendar availability, approved templates, and human takeover (Meta App Review approved).",
  },
  "/instagram-ai-automation": {
    title: "Instagram DM AI Automation & Chatbot Architecture",
    description:
      "Official Instagram Messaging workflow integrated with workspace knowledge, calendar availability, and human takeover (Meta App Review approved).",
  },
  "/ai-customer-support": {
    title: "AI Customer Support Software & Unified Inbox",
    description:
      "Unify Website Chat, verified Email, WhatsApp, Instagram, and Messenger (Meta App Review approved) with RAG knowledge retrieval, conversation summaries, smart replies, and human takeover.",
  },
  "/ai-agents": {
    title: "AI Agents for Business Automation | Autonomous Workforce",
    description:
      "Deploy autonomous AI agents that perform real business actions: scheduling appointments, updating CRM records, and orchestrating operational workflows.",
  },
  "/business-workflow-automation": {
    title: "Business Workflow Automation Platform",
    description:
      "Streamline operations with event-driven business workflow automation. Connect customer communications, calendar schedules, CRM records, and tasks in one dashboard.",
  },
};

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
    privacy: "Privacy Policy",
    terms: "Terms of Service",
    compare: "Comparisons",
    articles: "Articles",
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

