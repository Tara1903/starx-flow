import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero } from "@/components/PublicStory";
import { ProductWalkthrough } from "@/components/ProductWalkthrough";
import { JsonLd, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl, getPageMeta } from "@/lib/seoConfig";

const pageMeta = getPageMeta("/scenarios/ai-agents");

export const metadata: Metadata = {
  title: pageMeta.title,
  description: pageMeta.description,
  alternates: {
    canonical: getCanonicalUrl("/scenarios/ai-agents"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    url: getCanonicalUrl("/scenarios/ai-agents"),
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

export default function AIAgentsScenario() {
  return (
    <div className="sx-surface-obsidian">
      <JsonLd
        data={webPageSchema(
          getCanonicalUrl("/scenarios/ai-agents"),
          "AI Agents Scenarios",
          "Explore how AI Agents automate workflows, customer support, and sales with StarX Flow."
        )}
      />

      <PublicHero
        section="Workflow Scenario"
        title={
          <>
            An AI assistant for{" "}
            <span className="text-[#34D399]">service enquiries.</span>
          </>
        }
        lead="See how a configured AI worker handles an incoming enquiry, checks calendar availability, and hands off edge cases to a teammate."
        aside={<ProductWalkthrough initial={1} />}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-10">
          <h2 className="sx-display-md" data-optical-capture="text">
            From customer request to staff review
          </h2>
          <Directory
            rows={[
              [
                "Prepare",
                "Give the worker your service handbook, cancellation terms, and booking boundaries.",
              ],
              [
                "Test",
                "Try a request in the AI Playground and inspect the suggested action without mutating live records.",
              ],
              [
                "Handoff",
                "Escalate ambiguous or sensitive requests directly to a teammate inside the Unified Inbox.",
              ],
            ]}
          />
          <div className="flex flex-wrap gap-6">
            <Link href="/ai-agents" className="sx-text-action">
              <span>Explore AI Agents &amp; Workforce overview</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/integrations" className="sx-text-action">
              <span>Check channel requirements</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}
