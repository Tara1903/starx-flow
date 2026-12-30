import type { Metadata } from 'next';
import { SEO_CONFIG } from '@/lib/seoConfig';
import { JsonLd, webPageSchema } from '@/components/seo/SchemaMarkup';
import { DownloadCentreClient } from '@/components/download/DownloadCentreClient';

const title = 'Download StarX Flow';
const description =
  'Download verified StarX Flow builds for Windows and Android, launch the live Web App with FCM notifications, and check release status for TV, Wear OS, Linux, and Apple.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SEO_CONFIG.siteUrl}/download` },
  openGraph: {
    title,
    description,
    url: `${SEO_CONFIG.siteUrl}/download`,
    images: [SEO_CONFIG.defaultOgImage],
  },
};

export default function DownloadPage() {
  return (
    <>
      <JsonLd data={webPageSchema(`${SEO_CONFIG.siteUrl}/download`, title, description)} />
      <DownloadCentreClient />
    </>
  );
}
