import type { Metadata } from 'next';
import { getPageMeta, SEO_CONFIG } from '@/lib/seoConfig';
import { CompanyClient } from './CompanyClient';

export async function generateMetadata(): Promise<Metadata> {
  const meta = getPageMeta('/company');
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: `${SEO_CONFIG.siteUrl}/company` },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: `${meta.title} | ${SEO_CONFIG.siteName}`,
      description: meta.description,
      url: `${SEO_CONFIG.siteUrl}/company`,
      images: [
        {
          url: SEO_CONFIG.defaultOgImage,
          width: 1200,
          height: 630,
          alt: `${meta.title} | ${SEO_CONFIG.siteName}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${meta.title} | ${SEO_CONFIG.siteName}`,
      description: meta.description,
      images: [SEO_CONFIG.defaultOgImage],
    },
  };
}

export default function CompanyPage() {
  return <CompanyClient />;
}
