import { Metadata } from 'next';
import { getCanonicalUrl, getPageMeta, SEO_CONFIG } from '@/lib/seoConfig';
import { JsonLd, softwareApplicationSchema, softwareEntity, webPageSchema } from '@/components/seo/SchemaMarkup';
import { ProductClient } from './ProductClient';

export async function generateMetadata(): Promise<Metadata> {
  const pageMeta = getPageMeta('/product');
  return {
    title: pageMeta.title,
    description: pageMeta.description,
    alternates: {
      canonical: `${SEO_CONFIG.siteUrl}/product`,
    },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
      description: pageMeta.description,
      url: `${SEO_CONFIG.siteUrl}/product`,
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

export default function ProductPage() {
  const { title, description } = getPageMeta('/product');
  return (
    <>
      <JsonLd data={{ ...webPageSchema(getCanonicalUrl('/product'), title, description), mainEntity: softwareEntity }} />
      <JsonLd data={softwareApplicationSchema()} />
      <ProductClient />
    </>
  );
}
