import { Metadata } from "next";
import { SEO_CONFIG, getBreadcrumbs, getCanonicalUrl, getPageMeta } from "@/lib/seoConfig";
import { ContactClient } from "./ContactClient";
import { JsonLd, breadcrumbSchema, webPageSchema } from "@/components/seo/SchemaMarkup";

const pageMeta = getPageMeta("/contact");
const canonicalUrl = getCanonicalUrl("/contact");

export const metadata: Metadata = {
  title: pageMeta.title,
  description: pageMeta.description,
  alternates: {
    canonical: canonicalUrl,
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    url: canonicalUrl,
    images: [
      {
        url: SEO_CONFIG.defaultOgImage,
        width: 1200,
        height: 630,
        alt: pageMeta.title,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    images: [SEO_CONFIG.defaultOgImage],
  },
};

export default function ContactPage() {
  return (
    <>
      <JsonLd data={webPageSchema(canonicalUrl, pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs("/contact"))} />
      <ContactClient />
    </>
  );
}
