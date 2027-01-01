import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { industryData } from "./[industryId]/industryData";
import { IndustryScenarioTheatre } from "@/components/flagship/IndustryScenarioTheatre";
import { IndustriesDirectory } from "@/components/public/IndustriesDirectory";
import { getBreadcrumbs, getPageMeta, SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";
import { JsonLd, breadcrumbSchema, webPageSchema } from "@/components/seo/SchemaMarkup";

const pageMeta = getPageMeta("/industries");

export const metadata: Metadata = {
  title: pageMeta.title,
  description: pageMeta.description,
  alternates: {
    canonical: getCanonicalUrl("/industries"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    url: getCanonicalUrl("/industries"),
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
    card: "summary_large_image",
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    images: [SEO_CONFIG.defaultOgImage],
  },
};

export default function IndustriesIndexPage() {
  const entries = Object.values(industryData).map((item) => ({
    id: item.id,
    name: item.name,
    heroSubtitle: item.heroSubtitle,
  }));

  return (
    <div data-surface="light" className="bp-page">
      <JsonLd data={webPageSchema(getCanonicalUrl("/industries"), pageMeta.title, pageMeta.description)} />
      <JsonLd data={breadcrumbSchema(getBreadcrumbs("/industries"))} />
      {/* 09A — Mint Editorial Interactive Scenario Hero (#F5F4ED / #14231E) */}
      <section className="bp-sol-intercom pt-28 pb-14 sm:pt-32 sm:pb-18 px-5 sm:px-8 border-b border-[#CDDAD1]">
        <div className="max-w-[1220px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-5">
            <p
              style={{
                margin: 0,
                fontFamily: "var(--font-sx-mono), monospace",
                fontSize: "11px",
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: "#176B50",
              }}
            >
              Industry Solutions
            </p>
            <h1
              style={{
                margin: 0,
                fontFamily: "var(--font-sx-serif), Georgia, serif",
                fontWeight: 400,
                fontSize: "clamp(38px, 4.6vw, 58px)",
                lineHeight: 1.04,
                letterSpacing: "-0.025em",
                color: "#14231E",
              }}
            >
              Pre-configured AI intelligence for{" "}
              <span style={{ fontStyle: "italic" }}>service teams.</span>
            </h1>
            <p style={{ margin: 0, fontSize: "16.5px", lineHeight: 1.6, color: "#3B4D45" }}>
              Workspaces include built-in industry intelligence across 19 categories and 153 business types. Explore these {entries.length} detailed vertical playbooks for Web Chat, Business Email, Meta-approved messaging channels, conflict-locked scheduling, and CRM workflows.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/demo"
                className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 min-h-[42px] text-xs font-medium text-[#EFF8F3] transition-opacity hover:opacity-95"
                style={{ background: "#176B50", textDecoration: "none" }}
              >
                <span>Request walkthrough</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link
                href="/integrations"
                className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 min-h-[42px] text-xs font-medium border border-[#CDDAD1] hover:bg-[#176B50]/[0.06] transition-colors"
                style={{ color: "#14231E", textDecoration: "none" }}
              >
                <span>Check channel availability</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <IndustryScenarioTheatre compact />
          </div>
        </div>
      </section>

      {/* 09B — Light Editorial Vertical Directory (#F3F6F1 / #52665C) */}
      <section className="bp-sol-eleven py-14 sm:py-20 pb-32 sm:pb-24 px-5 sm:px-8">
        <div className="max-w-[1220px] mx-auto">
          <IndustriesDirectory entries={entries} />
        </div>
      </section>
    </div>
  );
}
