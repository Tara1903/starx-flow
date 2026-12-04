import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero } from "@/components/PublicStory";
import { ProductWalkthrough } from "@/components/ProductWalkthrough";
import { JsonLd, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";

export const metadata: Metadata = {
  title: "AI Agents Scenarios & Use Cases | StarX Flow",
  description:
    "Explore how AI Agents automate workflows, customer support, and appointment scheduling with StarX Flow.",
  alternates: {
    canonical: getCanonicalUrl("/scenarios/ai-agents"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `AI Agents Scenarios | ${SEO_CONFIG.siteName}`,
    description:
      "Explore how AI Agents automate workflows, customer support, and appointment scheduling with StarX Flow.",
    url: getCanonicalUrl("/scenarios/ai-agents"),
    images: [
      {
        url: SEO_CONFIG.defaultOgImage,
        width: 1200,
        height: 630,
        alt: `AI Agents Scenarios | ${SEO_CONFIG.siteName}`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `AI Agents Scenarios | ${SEO_CONFIG.siteName}`,
    description:
      "Explore how AI Agents automate workflows, customer support, and appointment scheduling with StarX Flow.",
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
            <span className="sx-serif-italic">service enquiries.</span>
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
          <div>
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
