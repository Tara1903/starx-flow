import type { Metadata } from 'next';
import { getBreadcrumbs, getCanonicalUrl, getPageMeta, SEO_CONFIG } from '@/lib/seoConfig';
import { findReleaseEntry } from '@/lib/releases/platformCatalog';
import {
  JsonLd,
  breadcrumbSchema,
  softwareApplicationSchema,
  webPageSchema,
} from '@/components/seo/SchemaMarkup';
import { DownloadCentreClient } from '@/components/download/DownloadCentreClient';

const pageMeta = getPageMeta('/download');
const canonicalUrl = getCanonicalUrl('/download');

export const metadata: Metadata = {
  title: pageMeta.title,
  description: pageMeta.description,
  alternates: { canonical: canonicalUrl },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    url: canonicalUrl,
    images: [{ url: SEO_CONFIG.defaultOgImage, width: 1200, height: 630, alt: pageMeta.title }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    images: [SEO_CONFIG.defaultOgImage],
  },
};

export default function DownloadPage() {
  const androidVersion = findReleaseEntry('android')?.version ?? '1.1.1';
  return (
    <>
      <JsonLd data={webPageSchema(canonicalUrl, pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs('/download'))} />
      <JsonLd
        data={softwareApplicationSchema(true, {
          operatingSystem: 'Web, Windows, Android, Android TV, Wear OS',
          softwareVersion: androidVersion,
          downloadUrl: canonicalUrl,
        })}
      />
      <DownloadCentreClient />
    </>
  );
}
