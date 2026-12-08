import { Metadata } from "next";
import { Check, Clock, ShieldCheck } from "lucide-react";
import { getPageMeta, SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";
import { DemoPageClient } from "./DemoPageClient";
import { JsonLd, webPageSchema } from "@/components/seo/SchemaMarkup";

export async function generateMetadata(): Promise<Metadata> {
  const pageMeta = getPageMeta("/demo");
  const canonicalUrl = getCanonicalUrl("/demo");

  return {
    title: {
      absolute: pageMeta.title,
    },
    description: pageMeta.description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: pageMeta.title,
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
    <div className="sx-surface-obsidian">
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={webPageSchema(getCanonicalUrl("/demo"), title, description)} />

      <section
        className="pt-8 md:pt-28 lg:pt-32 pb-16 sm:pb-24 bg-[#010B06]"
        data-optical-capture="box"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 65% 50% at 80% 15%, rgba(12, 58, 34, 0.45), transparent 72%)",
        }}
      >
        <div className="sx-wrap grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-28">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Product Walkthrough</span>
            </div>
            <h1 className="sx-display-xl" data-optical-capture="text">
              See your operations{" "}
              <span className="text-[#A4C7B5] font-normal">in live flow.</span>
            </h1>
            <p className="sx-lead" data-optical-capture="text">
              Share your business profile and primary workflow goal. Our team will contact you via your preferred channel to walk through StarX Flow live.
            </p>

            <ul className="space-y-3 pt-4 border-t border-[#0D4729]">
              {[
                "Live tour of Unified Inbox, AI Workforce, and Playground simulation",
                "Calendar conflict-locking review with Google Calendar and Outlook",
                "Plan capacity and onboarding walkthrough for your staff roster",
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm text-[#E3F3E8]"
                  data-optical-capture="text"
                >
                  <Check size={16} className="text-[#10B981] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-5 pt-2 text-xs font-mono text-[#A4C7B5]">
              <span className="inline-flex items-center gap-1.5">
                <Clock size={14} className="text-[#34D399]" />
                15-minute walkthrough
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[#34D399]" />
                No credit card required
              </span>
              <a href="/book/demo" className="text-[#34D399] underline underline-offset-4 hover:text-[#FAFAFA]">
                Try interactive booking sandbox →
              </a>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div
              className="rounded-2xl border border-[#1E623D]/70 bg-[#02110A] p-6 sm:p-8 shadow-[0_28px_72px_rgba(1,11,6,0.85)]"
              data-optical-capture="box"
            >
              <DemoPageClient />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
