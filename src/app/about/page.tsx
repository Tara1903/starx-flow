import { Metadata } from 'next';
import { getCanonicalUrl, getPageMeta, SEO_CONFIG } from '@/lib/seoConfig';
import { JsonLd, organizationEntity, organizationSchema, webPageSchema } from '@/components/seo/SchemaMarkup';
import { AboutClient } from './AboutClient';

export async function generateMetadata(): Promise<Metadata> {
  const pageMeta = getPageMeta('/about');
  return {
    title: pageMeta.title,
    description: pageMeta.description,
    alternates: {
      canonical: `${SEO_CONFIG.siteUrl}/about`,
    },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
      description: pageMeta.description,
      url: `${SEO_CONFIG.siteUrl}/about`,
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

export default function AboutPage() {
  const { title, description } = getPageMeta('/about');
  return (
    <>
      <JsonLd data={{ ...webPageSchema(getCanonicalUrl('/about'), title, description), '@type': 'AboutPage', mainEntity: organizationEntity }} />
      <JsonLd data={organizationSchema()} />
      <AboutClient />
    </>
  );
}
