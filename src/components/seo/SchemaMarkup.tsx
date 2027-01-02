import { getCanonicalUrl, SEO_CONFIG } from "../../lib/seoConfig";
import { CANONICAL_PLANS } from "../../lib/plans";
import { SUPPORT_EMAIL } from "../../lib/support";

export const organizationEntity = { "@id": `${SEO_CONFIG.siteUrl}/#organization` };
export const websiteEntity = { "@id": `${SEO_CONFIG.siteUrl}/#website` };
export const softwareEntity = { "@id": `${SEO_CONFIG.siteUrl}/#software` };
export const productEntity = { "@id": `${SEO_CONFIG.siteUrl}/#product` };

// Inline reference objects prevent dangling @id stubs on standalone Rich Results / Schema.org checks
const organizationRef = {
  "@type": "Organization",
  ...organizationEntity,
  name: SEO_CONFIG.siteName,
  url: SEO_CONFIG.siteUrl,
  logo: {
    "@type": "ImageObject",
    url: `${SEO_CONFIG.siteUrl}/logo.svg`,
    caption: `${SEO_CONFIG.siteName} Logo`,
  },
};

const websiteRef = {
  "@type": "WebSite",
  ...websiteEntity,
  name: SEO_CONFIG.siteName,
  url: SEO_CONFIG.siteUrl,
};

export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}

export function organizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    ...organizationEntity,
    name: SEO_CONFIG.siteName,
    url: SEO_CONFIG.siteUrl,
    logo: {
      "@type": "ImageObject",
      url: `${SEO_CONFIG.siteUrl}/logo.svg`,
      caption: `${SEO_CONFIG.siteName} Logo`,
    },
    description: SEO_CONFIG.defaultDescription,
    disambiguatingDescription:
      "Independent AI-powered Business Operating System and AI receptionist for appointment-based service businesses, offering Meta-approved messaging (WhatsApp, Instagram, Messenger), two-way calendar sync, 0% booking commission, Web/Windows/Android/TV/Wear OS apps, and a remote MCP server.",
    founder: {
      "@type": "Person",
      name: "Tara Singh",
    },
    areaServed: "Global",
    email: SUPPORT_EMAIL,
    sameAs: ["https://github.com/Tara1903/starx-flow-releases"],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: SUPPORT_EMAIL,
      url: `${SEO_CONFIG.siteUrl}/contact`,
      availableLanguage: ["English"],
    },
    knowsAbout: [
      "AI-powered Business Operating System",
      "AI Receptionist for Service Businesses",
      "Unified Inbox (Web Chat, Email, WhatsApp, Instagram & Messenger)",
      "Industry-Specific AI Workforce (19 Categories, 153 Business Types)",
      "Conversational AI Booking & PostgreSQL Conflict Protection",
      "Two-Way Google Calendar & Outlook Sync",
      "CRM Lead Management & Deduplication",
      "Official Meta Cloud API Workflows (WhatsApp, Instagram & Messenger Approved)",
      "Remote MCP Server (OAuth 2.1 + PKCE S256)",
    ],
  };
}

export function websiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    ...websiteEntity,
    name: SEO_CONFIG.siteName,
    url: SEO_CONFIG.siteUrl,
    description: SEO_CONFIG.defaultDescription,
    publisher: organizationRef,
    inLanguage: "en",
  };
}

export function webPageSchema(url: string, name: string, description: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name,
    description,
    isPartOf: websiteRef,
    publisher: organizationRef,
    inLanguage: "en",
  };
}

export function softwareApplicationSchema(
  includeOffers = false,
  extra?: {
    operatingSystem?: string;
    softwareVersion?: string;
    downloadUrl?: string;
  }
) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    ...softwareEntity,
    name: SEO_CONFIG.siteName,
    applicationCategory: "BusinessApplication",
    operatingSystem: extra?.operatingSystem ?? "Web, Windows, Android, Android TV, Wear OS",
    ...(extra?.softwareVersion ? { softwareVersion: extra.softwareVersion } : {}),
    ...(extra?.downloadUrl ? { downloadUrl: extra.downloadUrl } : {}),
    url: SEO_CONFIG.siteUrl,
    description: SEO_CONFIG.defaultDescription,
    disambiguatingDescription:
      "Independent AI-powered Business Operating System and AI receptionist for appointment-based service businesses, offering Meta-approved messaging (WhatsApp, Instagram, Messenger), two-way calendar sync, 0% booking commission, Web/Windows/Android/TV/Wear OS apps, and a remote MCP server.",
    author: organizationRef,
    creator: organizationRef,
    publisher: organizationRef,
    provider: organizationRef,
    ...(includeOffers && {
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: CANONICAL_PLANS.single_platform.currency,
        lowPrice: CANONICAL_PLANS.single_platform.price,
        highPrice: CANONICAL_PLANS.pro.annualPrice,
        offerCount: 8,
        url: getCanonicalUrl("/pricing"),
        offers: [
          CANONICAL_PLANS.single_platform,
          CANONICAL_PLANS.starter,
          CANONICAL_PLANS.growth,
          CANONICAL_PLANS.pro,
        ].flatMap((plan) => [
          {
            "@type": "Offer",
            name: `${plan.name} (Monthly)`,
            price: plan.price,
            priceCurrency: plan.currency,
            url: getCanonicalUrl("/pricing"),
            seller: organizationRef,
          },
          {
            "@type": "Offer",
            name: `${plan.name} (Annual)`,
            price: plan.annualPrice,
            priceCurrency: plan.currency,
            url: getCanonicalUrl("/pricing"),
            seller: organizationRef,
          },
        ]),
      },
    }),
    featureList: [
      "Grounded AI Receptionist & Workforce (19 Industry Categories / 153 Business Types)",
      "Two-Way Google Calendar & Configurable Microsoft Outlook Sync",
      "Website Chat Widget, Verified Business Email & Meta-Approved Messaging (WhatsApp, Instagram, Messenger)",
      "Customer Relationship Management (CRM) with Duplicate Merge & Stale Lead Detection",
      "Business Workflow Automation Templates & AI Playground Sandbox",
      "Remote Streamable HTTP MCP Server (OAuth 2.1 + PKCE S256) & Developer REST API v1",
      "Row Level Security (RLS) Tenant Data Isolation & Instant Human Takeover",
    ],
  };
}

export function breadcrumbSchema(items: Array<{ name: string; url: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function faqPageSchema(faqs: Array<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function productSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    ...productEntity,
    name: SEO_CONFIG.siteName,
    description: SEO_CONFIG.defaultDescription,
    brand: {
      "@type": "Brand",
      name: SEO_CONFIG.siteName,
    },
    offers: {
      "@type": "Offer",
      price: CANONICAL_PLANS.single_platform.price,
      priceCurrency: CANONICAL_PLANS.single_platform.currency,
      url: getCanonicalUrl("/pricing"),
      seller: organizationRef,
    },
  };
}

export function articleSchema(article: {
  title: string;
  description: string;
  url: string;
  authorName: string;
  datePublished: string;
  dateModified: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    url: article.url,
    datePublished: article.datePublished,
    dateModified: article.dateModified,
    author: { "@type": "Organization", name: article.authorName },
    publisher: organizationRef,
    image: SEO_CONFIG.defaultOgImage,
    mainEntityOfPage: { "@id": `${article.url}#webpage` },
  };
}

export function techArticleSchema(doc: {
  title: string;
  description: string;
  url: string;
  datePublished: string;
  dateModified: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: doc.title,
    description: doc.description,
    url: doc.url,
    datePublished: doc.datePublished,
    dateModified: doc.dateModified,
    author: organizationRef,
    publisher: organizationRef,
    image: SEO_CONFIG.defaultOgImage,
    mainEntityOfPage: { "@id": `${doc.url}#webpage` },
    inLanguage: "en",
  };
}

export function howToSchema(steps: Array<{ name: string; text: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: `How to Automate Your Business with ${SEO_CONFIG.siteName}`,
    description: "Configure your grounded AI receptionist, industry presets, calendar sync, and booking workflows.",
    step: steps.map((step, idx) => ({
      "@type": "HowToStep",
      position: idx + 1,
      name: step.name,
      text: step.text,
    })),
  };
}
