import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero } from "@/components/PublicStory";
import { ProductWalkthrough } from "@/components/ProductWalkthrough";
import { JsonLd, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";

export const metadata: Metadata = {
  title: "WhatsApp Automation Use Cases & Lead Workflows | StarX Flow",
  description:
    "Automate WhatsApp conversations, lead generation, and appointment booking with AI agents using StarX Flow.",
  alternates: {
    canonical: getCanonicalUrl("/use-cases/whatsapp-automation"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `WhatsApp Automation | ${SEO_CONFIG.siteName}`,
    description: "Automate WhatsApp conversations with AI agents using StarX Flow.",
    url: getCanonicalUrl("/use-cases/whatsapp-automation"),
    images: [
      {
        url: SEO_CONFIG.defaultOgImage,
        width: 1200,
        height: 630,
        alt: `WhatsApp Automation | ${SEO_CONFIG.siteName}`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `WhatsApp Automation | ${SEO_CONFIG.siteName}`,
    description: "Automate WhatsApp conversations with AI agents using StarX Flow.",
    images: [SEO_CONFIG.defaultOgImage],
  },
};

export default function WhatsAppAutomation() {
  return (
    <div className="sx-surface-obsidian">
      <JsonLd
        data={webPageSchema(
          getCanonicalUrl("/use-cases/whatsapp-automation"),
          "WhatsApp Automation Use Cases",
          "Automate WhatsApp customer conversations and bookings with AI agents."
        )}
      />

      <PublicHero
        section="Use Case"
        title={
          <>
            A booking request in{" "}
            <span className="text-[#34D399]">WhatsApp.</span>
          </>
        }
        lead="See how an authorized business coordinates an incoming messaging request across its Unified Inbox, CRM, and calendar (official Meta Cloud API access remains subject to Meta App Review; Web Chat and verified Email are available today)."
        aside={<ProductWalkthrough initial={4} />}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-10">
          <h2 className="sx-display-md" data-optical-capture="text">
            From incoming thread to confirmed booking
          </h2>
          <Directory
            rows={[
              [
                "Incoming request",
                "A customer asks about availability inside an authorized conversation.",
              ],
              [
                "Review availability",
                "Check connected Google or Microsoft calendar slots, service duration, and customer details.",
              ],
              [
                "Follow up",
                "Confirm within the permitted messaging window or using an approved template.",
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
