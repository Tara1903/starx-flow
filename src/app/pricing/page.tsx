import { Metadata } from 'next';
import { getBreadcrumbs, getCanonicalUrl, getPageMeta, SEO_CONFIG } from '@/lib/seoConfig';
import {
  JsonLd,
  breadcrumbSchema,
  faqPageSchema,
  softwareApplicationSchema,
  webPageSchema,
} from '@/components/seo/SchemaMarkup';
import { PRICING_FAQS } from './pricingFaqs';
import { PricingClient } from './PricingClient';

export async function generateMetadata(): Promise<Metadata> {
  const pageMeta = getPageMeta('/pricing');
  return {
    title: pageMeta.title,
    description: pageMeta.description,
    alternates: {
      canonical: `${SEO_CONFIG.siteUrl}/pricing`,
    },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
      description: pageMeta.description,
      url: `${SEO_CONFIG.siteUrl}/pricing`,
      images: [
        {
          url: SEO_CONFIG.defaultOgImage,
          width: 1200,
          height: 630,
          alt: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
      description: pageMeta.description,
      images: [SEO_CONFIG.defaultOgImage],
    },
  };
}

export default function PricingPage() {
  const pageMeta = getPageMeta('/pricing');
  const url = getCanonicalUrl('/pricing');
  return (
    <>
      <JsonLd data={webPageSchema(url, pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs('/pricing'))} />
      <JsonLd data={softwareApplicationSchema(true)} />
      <JsonLd data={faqPageSchema(PRICING_FAQS)} />
      <PricingClient />
    </>
  );
}
