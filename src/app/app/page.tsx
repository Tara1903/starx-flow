import type { Metadata } from "next";
import { getBreadcrumbs, getCanonicalUrl, getPageMeta, SEO_CONFIG } from "@/lib/seoConfig";
import { JsonLd, breadcrumbSchema, webPageSchema } from "@/components/seo/SchemaMarkup";
import { MobileAppPage } from "./MobileAppPage";
import { ANDROID_RELEASE } from "@/lib/androidRelease";
import { getActiveAndroidRelease, resolveActiveAndroidDownload } from "@/lib/androidReleaseStore";

export const dynamic = "force-dynamic";

const pageMeta = getPageMeta("/app");
const canonicalUrl = getCanonicalUrl("/app");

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
    card: "summary_large_image",
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    images: [SEO_CONFIG.defaultOgImage],
  },
};
export default async function AppPage() {
  const [activeRelease, downloadArtifact] = await Promise.all([
    getActiveAndroidRelease(),
    resolveActiveAndroidDownload(process.env),
  ]);
  const release = activeRelease ?? { ...ANDROID_RELEASE, approvalStatus: "withdrawn" as const, isActive: false };
  return (
    <>
      <JsonLd data={webPageSchema(canonicalUrl, pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs("/app"))} />
      <MobileAppPage
        release={release}
        downloadEnabled={Boolean(downloadArtifact) && release.approvalStatus === "approved"}
      />
    </>
  );
}
