import type { Metadata } from 'next';
import Link from 'next/link';
import { SEO_CONFIG, getBreadcrumbs, getCanonicalUrl, getPageMeta } from '@/lib/seoConfig';
import { JsonLd, breadcrumbSchema, webPageSchema } from '@/components/seo/SchemaMarkup';

const pageMeta = getPageMeta('/support');
const canonicalUrl = getCanonicalUrl('/support');

export const metadata: Metadata = {
  title: pageMeta.title,
  description: pageMeta.description,
  alternates: { canonical: canonicalUrl },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    url: canonicalUrl,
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
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    images: [SEO_CONFIG.defaultOgImage],
  },
};

export default function SupportPage() {
  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-16 text-zinc-900 sm:px-6 dark:bg-zinc-950 dark:text-zinc-100">
      <JsonLd data={webPageSchema(canonicalUrl, pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs('/support'))} />
      <div className="mx-auto max-w-2xl space-y-6 rounded-2xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
          StarX Flow Support
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">How can we help?</h1>
        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          For account, workspace, StarX Connect OAuth/MCP integration, or security inquiries, reach the StarX Flow team directly.
        </p>
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-950">
          <p>
            <strong>Email:</strong>{' '}
            <a className="text-emerald-600 underline dark:text-emerald-400" href="mailto:business.starxflow@gmail.com">
              business.starxflow@gmail.com
            </a>
          </p>
          <p>
            <strong>Developer Docs:</strong>{' '}
            <Link className="text-emerald-600 underline dark:text-emerald-400" href="/docs/connect">
              /docs/connect
            </Link>
          </p>
          <p>
            <strong>Revoke Connected AI Apps:</strong>{' '}
            <Link className="text-emerald-600 underline dark:text-emerald-400" href="/dashboard/connect">
              Dashboard → Connect
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <Link href="/privacy" className="underline text-zinc-600 dark:text-zinc-400">Privacy Policy</Link>
          <Link href="/terms" className="underline text-zinc-600 dark:text-zinc-400">Terms of Service</Link>
          <Link href="/contact" className="underline text-zinc-600 dark:text-zinc-400">Contact</Link>
        </div>
      </div>
    </main>
  );
}
