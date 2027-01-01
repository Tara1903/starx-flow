import { notFound } from "next/navigation";
import { Metadata } from 'next';
import { SEO_CONFIG, getCanonicalUrl, stripBrandSuffix } from '@/lib/seoConfig';
import { IndustryPageClient } from './IndustryPageClient';
import { industryData } from './industryData';
import { JsonLd, faqPageSchema, organizationEntity, webPageSchema } from '@/components/seo/SchemaMarkup';

type Props = {
  params: Promise<{ industryId: string }>;
};

export async function generateStaticParams() {
  return Object.keys(industryData).map((industryId) => ({
    industryId,
  }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { industryId } = await params;
  const data = industryData[industryId];

  if (!data) {
    const formatted = industryId
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    return {
      title: `AI Receptionist for ${formatted}`,
      description: `Automate your ${formatted} bookings and client intake 24/7 on WhatsApp and Instagram with StarX Flow.`,
      alternates: {
        canonical: getCanonicalUrl(`/industries/${industryId}`),
      },
      openGraph: {
        siteName: SEO_CONFIG.siteName,
        title: `AI Receptionist for ${formatted} | ${SEO_CONFIG.siteName}`,
        description: `Automate your ${formatted} bookings and client intake 24/7 on WhatsApp and Instagram with StarX Flow.`,
        url: getCanonicalUrl(`/industries/${industryId}`),
        images: [
          {
            url: SEO_CONFIG.defaultOgImage,
            width: 1200,
            height: 630,
            alt: `StarX Flow for ${formatted}`,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title: `AI Receptionist for ${formatted} | ${SEO_CONFIG.siteName}`,
        description: `Automate your ${formatted} bookings and client intake 24/7 on WhatsApp and Instagram with StarX Flow.`,
        images: [SEO_CONFIG.defaultOgImage],
      },
    };
  }

  // Keep rendered <title> concise and keyword-first while preserving full heroTitle as H1
  const cleanTitle = stripBrandSuffix(`AI Receptionist for ${data.name}`);

  return {
    title: cleanTitle,
    description: data.heroSubtitle,
    alternates: {
      canonical: getCanonicalUrl(`/industries/${industryId}`),
    },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: `${cleanTitle} | ${SEO_CONFIG.siteName}`,
      description: data.heroSubtitle,
      url: getCanonicalUrl(`/industries/${industryId}`),
      images: [
        {
          url: SEO_CONFIG.defaultOgImage,
          width: 1200,
          height: 630,
          alt: cleanTitle,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${cleanTitle} | ${SEO_CONFIG.siteName}`,
      description: data.heroSubtitle,
      images: [SEO_CONFIG.defaultOgImage],
    },
  };
}

export default async function IndustryPage({ params }: Props) {
  const { industryId } = await params;
  const data = industryData[industryId];

  if (!data) notFound();
  const schemas: Record<string, unknown>[] = [];

  if (data) {
    const url = getCanonicalUrl(`/industries/${industryId}`);
    schemas.push({ ...webPageSchema(url, data.heroTitle, data.heroSubtitle) });

    // 2. Service Schema
    schemas.push({
      "@context": "https://schema.org",
      "@type": "Service",
      name: data.heroTitle,
      serviceType: `${data.name} AI Automation & Receptionist`,
      description: data.keyTakeaway || data.heroSubtitle,
      provider: organizationEntity,
      url,
    });

    // 3. BreadcrumbList Schema
    schemas.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: SEO_CONFIG.siteUrl,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Industries",
          item: `${SEO_CONFIG.siteUrl}/industries`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: data.name,
          item: url,
        },
      ],
    });

    // 4. FAQPage Schema (if FAQs exist)
    if (data.faqs && data.faqs.length > 0) {
      schemas.push(faqPageSchema(data.faqs));
    }
  }

  return (
    <>
      {schemas.map((schema, index) => (
        <JsonLd key={index} data={schema} />
      ))}
      <IndustryPageClient data={data!} />
    </>
  );
}
