import { Metadata } from 'next';
import { SEO_CONFIG, getCanonicalUrl, getPageMeta } from '@/lib/seoConfig';
import { TermsClient } from './TermsClient';

const pageMeta = getPageMeta('/terms');

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: pageMeta.description,
  alternates: {
    canonical: getCanonicalUrl('/terms'),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `Terms of Service | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    url: getCanonicalUrl('/terms'),
    images: [
      {
        url: SEO_CONFIG.defaultOgImage,
        width: 1200,
        height: 630,
        alt: 'StarX Flow Terms of Service',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Terms of Service | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    images: [SEO_CONFIG.defaultOgImage],
  },
};

export default function TermsPage() {
  return <TermsClient />;
}
