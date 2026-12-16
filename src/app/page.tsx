import { Metadata } from 'next';
import { getPageMeta, SEO_CONFIG } from '@/lib/seoConfig';
import { JsonLd, organizationSchema, websiteSchema, softwareApplicationSchema } from '@/components/seo/SchemaMarkup';
import { HomeBlueprint } from '@/components/blueprint/HomeBlueprint';

export async function generateMetadata(): Promise<Metadata> {
  const pageMeta = getPageMeta('/');

  return {
    title: {
      absolute: pageMeta.title,
    },
    description: pageMeta.description,
    alternates: {
      canonical: SEO_CONFIG.siteUrl,
    },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: pageMeta.title,
      description: pageMeta.description,
      url: SEO_CONFIG.siteUrl,
      images: [
        {
          url: SEO_CONFIG.defaultOgImage,
          width: 1200,
          height: 630,
          alt: pageMeta.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: pageMeta.title,
      description: pageMeta.description,
      images: [SEO_CONFIG.defaultOgImage],
    },
  };
}

export default function Home() {
  return <>
    <JsonLd data={organizationSchema()} />
    <JsonLd data={websiteSchema()} />
    <JsonLd data={softwareApplicationSchema(true)} />
    <HomeBlueprint />
  </>;
}
