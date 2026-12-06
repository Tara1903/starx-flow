import type { Metadata } from "next";
import { SEO_CONFIG } from "@/lib/seoConfig";
import { JsonLd, webPageSchema } from "@/components/seo/SchemaMarkup";
import { MobileAppPage } from "./MobileAppPage";
import { ANDROID_RELEASE } from "@/lib/androidRelease";
import { getActiveAndroidRelease, resolveActiveAndroidDownload } from "@/lib/androidReleaseStore";

export const dynamic = "force-dynamic";

const title = "StarX Flow Mobile App";
const description = "Explore your StarX Flow workspace on Android, with conversations, customer records, appointments, alerts and an offline outbox.";
export const metadata: Metadata = {
  title, description,
  alternates: { canonical: `${SEO_CONFIG.siteUrl}/app` },
  openGraph: { title, description, url: `${SEO_CONFIG.siteUrl}/app`, images: [SEO_CONFIG.defaultOgImage] },
};
export default async function AppPage() {
  const [activeRelease, downloadArtifact] = await Promise.all([
    getActiveAndroidRelease(),
    resolveActiveAndroidDownload(process.env),
  ]);
  const release = activeRelease ?? { ...ANDROID_RELEASE, approvalStatus: "withdrawn" as const, isActive: false };
  return (
    <>
      <JsonLd data={webPageSchema(`${SEO_CONFIG.siteUrl}/app`, title, description)} />
      <MobileAppPage
        release={release}
        downloadEnabled={Boolean(downloadArtifact) && release.approvalStatus === "approved"}
      />
    </>
  );
}
