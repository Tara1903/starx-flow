import type { Metadata } from "next";
import { SEO_CONFIG } from "@/lib/seoConfig";
import { JsonLd, webPageSchema } from "@/components/seo/SchemaMarkup";
import { MobileAppPage } from "./MobileAppPage";
import { getAndroidDownloadObject } from "@/lib/androidRelease";
import { isSupabaseAdminConfigured } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

const title = "StarX Flow Mobile App";
const description = "Explore your StarX Flow workspace on Android, with conversations, customer records, appointments, alerts and an offline outbox.";
export const metadata: Metadata = {
  title, description,
  alternates: { canonical: `${SEO_CONFIG.siteUrl}/app` },
  openGraph: { title, description, url: `${SEO_CONFIG.siteUrl}/app`, images: [SEO_CONFIG.defaultOgImage] },
};
export default function AppPage() {
  return <><JsonLd data={webPageSchema(`${SEO_CONFIG.siteUrl}/app`, title, description)} /><MobileAppPage downloadEnabled={Boolean(getAndroidDownloadObject()) && isSupabaseAdminConfigured} /></>;
}
