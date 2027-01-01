import { Metadata } from 'next';
import { getBreadcrumbs, SEO_CONFIG, getCanonicalUrl, getPageMeta } from '@/lib/seoConfig';
import { JsonLd, breadcrumbSchema, webPageSchema } from '@/components/seo/SchemaMarkup';
import { PrivacyClient } from './PrivacyClient';

const pageMeta = getPageMeta('/privacy');

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: pageMeta.description,
  alternates: {
    canonical: getCanonicalUrl('/privacy'),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `Privacy Policy | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    url: getCanonicalUrl('/privacy'),
    images: [
      {
        url: SEO_CONFIG.defaultOgImage,
        width: 1200,
        height: 630,
        alt: 'StarX Flow Privacy Policy',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Privacy Policy | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    images: [SEO_CONFIG.defaultOgImage],
  },
};

export default function PrivacyPage() {
  return (
    <>
      <JsonLd data={webPageSchema(getCanonicalUrl('/privacy'), pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs('/privacy'))} />
      <PrivacyClient />
    </>
  );
}
