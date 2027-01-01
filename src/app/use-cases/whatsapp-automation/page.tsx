import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero } from "@/components/PublicStory";
import { ProductWalkthrough } from "@/components/ProductWalkthrough";
import { JsonLd, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl, getPageMeta } from "@/lib/seoConfig";

const pageMeta = getPageMeta("/use-cases/whatsapp-automation");

export const metadata: Metadata = {
  title: pageMeta.title,
  description: pageMeta.description,
  alternates: {
    canonical: getCanonicalUrl("/use-cases/whatsapp-automation"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `${pageMeta.title} | ${SEO_CONFIG.siteName}`,
    description: pageMeta.description,
    url: getCanonicalUrl("/use-cases/whatsapp-automation"),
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
        lead="See how an authorized business coordinates an incoming WhatsApp messaging request across its Unified Inbox, CRM, and calendar (Meta App Review approved; connect your WABA and follow 24-hour window / template rules)."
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
          <div className="flex flex-wrap gap-6">
            <Link href="/whatsapp-ai-chatbot" className="sx-text-action">
              <span>Explore WhatsApp AI Chatbot capabilities</span>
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
