import { Metadata } from 'next';
import { getBreadcrumbs, getCanonicalUrl, getPageMeta, SEO_CONFIG } from '@/lib/seoConfig';
import { JsonLd, breadcrumbSchema, webPageSchema } from '@/components/seo/SchemaMarkup';
import { FeaturesClient } from './FeaturesClient';

export async function generateMetadata(): Promise<Metadata> {
  const pageMeta = getPageMeta('/features');
  return {
    title: pageMeta.title,
    description: pageMeta.description,
    alternates: {
      canonical: `${SEO_CONFIG.siteUrl}/features`,
    },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
      description: pageMeta.description,
      url: `${SEO_CONFIG.siteUrl}/features`,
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

export default function FeaturesPage() {
  const pageMeta = getPageMeta('/features');
  return (
    <>
      <JsonLd data={webPageSchema(getCanonicalUrl('/features'), pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs('/features'))} />
      <FeaturesClient />
    </>
  );
}
