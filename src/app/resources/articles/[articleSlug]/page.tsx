import { notFound } from "next/navigation";
import { Metadata } from 'next';
import { getBreadcrumbs, getPageMeta, SEO_CONFIG, getCanonicalUrl } from '@/lib/seoConfig';
import { ArticleViewerClient } from './ArticleViewerClient';
import { articleSchema, breadcrumbSchema, JsonLd, webPageSchema } from '@/components/seo/SchemaMarkup';
import { ARTICLES_DATABASE } from './articleData';

type Props = {
  params: Promise<{ articleSlug: string }>;
};

export async function generateStaticParams() {
  return Object.keys(ARTICLES_DATABASE).map((articleSlug) => ({ articleSlug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { articleSlug } = await params;
  const pageMeta = getPageMeta(`/resources/articles/${articleSlug}`);
  const canonicalUrl = getCanonicalUrl(`/resources/articles/${articleSlug}`);

  return {
    title: pageMeta.title,
    description: pageMeta.description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      siteName: SEO_CONFIG.siteName,
      title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
      description: pageMeta.description,
      url: canonicalUrl,
      type: 'article',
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

export default async function ArticleViewerPage({ params }: Props) {
  const { articleSlug } = await params;
  const article = ARTICLES_DATABASE[articleSlug];
  if (!article) notFound();

  const url = getCanonicalUrl(`/resources/articles/${articleSlug}`);
  const { description } = getPageMeta(`/resources/articles/${articleSlug}`);
  return (
    <>
      <JsonLd data={webPageSchema(url, article.title, description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs(`/resources/articles/${articleSlug}`))} />
      <JsonLd
        data={articleSchema({
          title: article.title,
          description,
          url,
          authorName: article.author,
          datePublished: article.datePublished,
          dateModified: article.dateModified,
        })}
      />
      <ArticleViewerClient article={article} />
    </>
  );
}
