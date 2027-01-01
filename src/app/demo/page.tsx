import { Metadata } from "next";
import { Check, Clock, ShieldCheck } from "lucide-react";
import { getPageMeta, SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";
import { DemoPageClient } from "./DemoPageClient";
import { DemoProductPreview } from "@/components/public/DemoProductPreview";
import { JsonLd, webPageSchema } from "@/components/seo/SchemaMarkup";

export async function generateMetadata(): Promise<Metadata> {
  const pageMeta = getPageMeta("/demo");
  const canonicalUrl = getCanonicalUrl("/demo");

  return {
    title: pageMeta.title,
    description: pageMeta.description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
      description: pageMeta.description,
      url: canonicalUrl,
      siteName: SEO_CONFIG.siteName,
      type: "website",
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
      title: pageMeta.title,
      description: pageMeta.description,
      images: [SEO_CONFIG.defaultOgImage],
    },
  };
}

export default function DemoPage() {
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: SEO_CONFIG.siteUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Book a Demonstration",
        item: `${SEO_CONFIG.siteUrl}/demo`,
      },
    ],
  };

  const { title, description } = getPageMeta("/demo");

  return (
    <div data-surface="dark" className="bp-page bp-demo-ramp">
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={webPageSchema(getCanonicalUrl("/demo"), title, description)} />

      {/* 12 — Emerald Forest Obsidian Left Split + Linear Form Right */}
      <section className="pt-24 sm:pt-32 lg:pt-36 pb-32 sm:pb-28 px-5 sm:px-8">
        <div className="max-w-[1220px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-28">
            <p
              style={{
                margin: 0,
                fontFamily: "var(--font-sx-mono), monospace",
                fontSize: "11px",
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: "#A5E8CF",
              }}
            >
              Product Walkthrough
            </p>
            <h1
              style={{
                margin: 0,
                fontSize: "clamp(38px, 4.8vw, 60px)",
                fontWeight: 500,
                lineHeight: 1.04,
                letterSpacing: "-0.03em",
                color: "#FFFFFF",
              }}
            >
              See your operations{" "}
              <span style={{ color: "rgba(255,255,255,0.68)", fontWeight: 400 }}>
                in live flow.
              </span>
            </h1>
            <p style={{ margin: 0, fontSize: "16px", lineHeight: 1.6, color: "#E4D8DB" }}>
              Share your business profile and primary workflow goal. Our team will contact you via your preferred channel to walk through StarX Flow live.
            </p>

            <ul className="space-y-3 pt-5 border-t border-white/15">
              {[
                "Live tour of Unified Inbox, AI Workforce, and Playground simulation",
                "Calendar conflict-locking review with Google Calendar and Outlook",
                "Plan capacity and onboarding walkthrough for your staff roster",
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm"
                  style={{ color: "#F8FAFC" }}
                >
                  <Check size={16} color="#34D399" className="shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div
              className="flex flex-wrap gap-5 pt-2 text-xs"
              style={{ fontFamily: "var(--font-sx-mono), monospace", color: "#D4C6CB" }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Clock size={14} color="#F2D6A0" aria-hidden="true" />
                15-minute walkthrough
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} color="#67E8F9" aria-hidden="true" />
                No credit card required
              </span>
              <a
                href="/book/demo"
                className="text-[#A5E8CF] underline underline-offset-4 hover:text-[#34D399]"
              >
                Try interactive booking sandbox →
              </a>
            </div>

            <DemoProductPreview />
          </div>

          <div className="lg:col-span-7">
            <div className="bp-demo-linear-form rounded-2xl p-6 sm:p-8 shadow-2xl">
              <DemoPageClient />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
