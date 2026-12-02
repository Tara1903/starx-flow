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
    email: SUPPORT_EMAIL,
    knowsAbout: [
      "WhatsApp AI Automation",
      "Instagram Lead Automation",
      "Conversational AI Booking",
      "Calendar Synchronization",
      "CRM Lead Management",
      "Local Service Business Automation",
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
    operatingSystem: "Web",
    url: SEO_CONFIG.siteUrl,
    description: SEO_CONFIG.defaultDescription,
    publisher: organizationEntity,
    provider: organizationEntity,
    ...(includeOffers && {
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: CANONICAL_PLANS.starter.currency,
        lowPrice: CANONICAL_PLANS.starter.price,
        highPrice: CANONICAL_PLANS.pro.price,
        offerCount: 3,
        url: getCanonicalUrl("/pricing"),
      },
    }),
    featureList: [
      "24/7 WhatsApp AI Receptionist",
      "Two-Way Google Calendar & Microsoft Outlook Sync",
      "Multi-Channel Ingestion (WhatsApp, Instagram, Web)",
      "Customer Relationship Management (CRM)",
      "Business Workflow Automation",
      "Row Level Security (RLS) Tenant Data Isolation",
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
      price: CANONICAL_PLANS.starter.price,
      priceCurrency: CANONICAL_PLANS.starter.currency,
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
    description: "Set up your AI-powered WhatsApp receptionist and booking automation.",
    step: steps.map((step, idx) => ({
      "@type": "HowToStep",
      position: idx + 1,
      name: step.name,
      text: step.text,
    })),
  };
}
