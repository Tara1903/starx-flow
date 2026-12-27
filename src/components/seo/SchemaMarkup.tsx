import { getCanonicalUrl, SEO_CONFIG } from "../../lib/seoConfig";
import { CANONICAL_PLANS } from "../../lib/plans";
import { SUPPORT_EMAIL } from "../../lib/support";

export const organizationEntity = { "@id": `${SEO_CONFIG.siteUrl}/#organization` };
export const websiteEntity = { "@id": `${SEO_CONFIG.siteUrl}/#website` };
export const softwareEntity = { "@id": `${SEO_CONFIG.siteUrl}/#software` };

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\u003c") }}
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
    founder: {
      "@type": "Person",
      name: "Tara Singh",
    },
    areaServed: "Global",
    email: SUPPORT_EMAIL,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: SUPPORT_EMAIL,
      url: `${SEO_CONFIG.siteUrl}/about`,
      availableLanguage: ["English"],
    },
    knowsAbout: [
      "AI-powered Business Operating System",
      "Unified Inbox (Web Chat & Business Email)",
      "Industry-Specific AI Receptionist (19 Categories, 153 Business Types)",
      "Conversational AI Booking & Conflict Protection",
      "Two-Way Google Calendar & Outlook Sync",
      "CRM Lead Management & Deduplication",
      "Official Meta Cloud API Workflows (WhatsApp, Instagram & Messenger Approved)",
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
    publisher: organizationEntity,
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
    isPartOf: websiteEntity,
    publisher: organizationEntity,
    inLanguage: "en",
  };
}

export function softwareApplicationSchema(includeOffers = false) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    ...softwareEntity,
    name: SEO_CONFIG.siteName,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android",
    url: SEO_CONFIG.siteUrl,
    description: SEO_CONFIG.defaultDescription,
    author: organizationEntity,
    creator: organizationEntity,
    publisher: organizationEntity,
    provider: organizationEntity,
    ...(includeOffers && {
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: CANONICAL_PLANS.single_platform.currency,
        lowPrice: CANONICAL_PLANS.single_platform.price,
        highPrice: CANONICAL_PLANS.pro.price,
        offerCount: 4,
        url: getCanonicalUrl("/pricing"),
        offers: [
          CANONICAL_PLANS.single_platform,
          CANONICAL_PLANS.starter,
          CANONICAL_PLANS.growth,
          CANONICAL_PLANS.pro,
        ].map((plan) => ({
          "@type": "Offer",
          name: `${plan.name} (Monthly)`,
          price: plan.price,
          priceCurrency: plan.currency,
          url: getCanonicalUrl("/pricing"),
          seller: organizationEntity,
        })),
      },
    }),
    featureList: [
      "Grounded AI Receptionist & Workforce (19 Industry Categories / 153 Business Types)",
      "Two-Way Google Calendar & Configurable Microsoft Outlook Sync",
      "Website Chat Widget, Verified Business Email & Meta-Approved Messaging (WhatsApp, Instagram, Messenger)",
      "Customer Relationship Management (CRM) with Duplicate Merge & Stale Lead Detection",
      "Business Workflow Automation Templates & AI Playground Sandbox",
      "Row Level Security (RLS) Tenant Data Isolation & Instant Human Takeover",
    ],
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
    ...softwareEntity,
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
      seller: organizationEntity,
    },
  };
}

export function articleSchema(article: {
  title: string;
  description: string;
  url: string;
  authorName: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    url: article.url,
    author: { "@type": "Organization", name: article.authorName },
    publisher: organizationEntity,
    image: SEO_CONFIG.defaultOgImage,
    mainEntityOfPage: { "@id": `${article.url}#webpage` },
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
