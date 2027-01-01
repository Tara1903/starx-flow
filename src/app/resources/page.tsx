import { Metadata } from 'next';
import { getBreadcrumbs, getCanonicalUrl, getPageMeta, SEO_CONFIG } from '@/lib/seoConfig';
import { JsonLd, breadcrumbSchema, webPageSchema } from '@/components/seo/SchemaMarkup';
import { ResourcesClient } from './ResourcesClient';

export async function generateMetadata(): Promise<Metadata> {
  const pageMeta = getPageMeta('/resources');
  return {
    title: pageMeta.title,
    description: pageMeta.description,
    alternates: {
      canonical: `${SEO_CONFIG.siteUrl}/resources`,
    },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
      description: pageMeta.description,
      url: `${SEO_CONFIG.siteUrl}/resources`,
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

export default function ResourcesPage() {
  const pageMeta = getPageMeta('/resources');
  return (
    <>
      <JsonLd data={webPageSchema(getCanonicalUrl('/resources'), pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs('/resources'))} />
      <ResourcesClient />
    </>
  );
}
