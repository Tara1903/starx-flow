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
      title: `${meta.title} | ${SEO_CONFIG.siteName}`,
      description: meta.description,
      url: `${SEO_CONFIG.siteUrl}/company`,
    },
  };
}

export default function CompanyPage() {
  return <CompanyClient />;
}
