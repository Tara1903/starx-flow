import { notFound } from "next/navigation";
import { Metadata } from 'next';
import { SEO_CONFIG, getCanonicalUrl, stripBrandSuffix } from '@/lib/seoConfig';
import { ComparisonPageClient } from './ComparisonPageClient';
import { comparisonData } from './comparisonData';
import { JsonLd, faqPageSchema, productSchema, softwareEntity, webPageSchema } from '@/components/seo/SchemaMarkup';

type Props = {
  params: Promise<{ competitorId: string }>;
};

export async function generateStaticParams() {
  return Object.keys(comparisonData).map((competitorId) => ({
    competitorId,
  }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { competitorId } = await params;
  const data = comparisonData[competitorId];
  
  if (!data) {
    const formatted = competitorId
      .replace(/^starx-flow-vs-/i, '')
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    return {
      title: `StarX Flow vs ${formatted}`,
      description: `Compare StarX Flow with ${formatted}. Discover the AI receptionist and automated WhatsApp front desk for local businesses.`,
      alternates: {
        canonical: getCanonicalUrl(`/compare/${competitorId}`),
      },
      openGraph: {
        siteName: SEO_CONFIG.siteName,
        title: `StarX Flow vs ${formatted} | ${SEO_CONFIG.siteName}`,
        description: `Compare StarX Flow with ${formatted}. Discover the AI receptionist and automated WhatsApp front desk for local businesses.`,
        url: getCanonicalUrl(`/compare/${competitorId}`),
        images: [
          {
            url: SEO_CONFIG.defaultOgImage,
            width: 1200,
            height: 630,
            alt: `StarX Flow vs ${formatted}`,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title: `StarX Flow vs ${formatted} | ${SEO_CONFIG.siteName}`,
        description: `Compare StarX Flow with ${formatted}. Discover the AI receptionist and automated WhatsApp front desk for local businesses.`,
        images: [SEO_CONFIG.defaultOgImage],
      },
    };
  }

  // Keep rendered <title> concise (~50–61 chars incl. " | StarX Flow") while preserving full visible H1
  const pairLabel = stripBrandSuffix(data.title.split('|')[0] || data.title);
  const cleanTitle = pairLabel.length <= 36 ? `${pairLabel} — AI Alternative` : pairLabel;

  return {
    title: cleanTitle,
    description: data.description,
    alternates: {
      canonical: getCanonicalUrl(`/compare/${competitorId}`),
    },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: `${cleanTitle} | ${SEO_CONFIG.siteName}`,
      description: data.description,
      url: getCanonicalUrl(`/compare/${competitorId}`),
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
      description: data.description,
      images: [SEO_CONFIG.defaultOgImage],
    },
  };
}

export default async function ComparisonPage({ params }: Props) {
  const { competitorId } = await params;
  const data = comparisonData[competitorId];

  if (!data) notFound();
  const schemas: Record<string, unknown>[] = [];

  if (data) {
    const url = getCanonicalUrl(`/compare/${competitorId}`);
    schemas.push({ ...webPageSchema(url, data.title, data.description), mainEntity: softwareEntity });

    // 2. BreadcrumbList Schema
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
          name: `StarX Flow vs ${data.competitor}`,
          item: url,
        },
      ],
    });

    schemas.push(productSchema());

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
      <ComparisonPageClient data={data!} />
    </>
  );
}
