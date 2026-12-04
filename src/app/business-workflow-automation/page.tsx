import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero, Questions } from "@/components/PublicStory";
import { JsonLd, faqPageSchema, softwareApplicationSchema, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";

export const metadata: Metadata = {
  title: "Business Workflow Automation Platform | StarX Flow",
  description:
    "Streamline your operations with event-driven business workflow automation. Connect customer communications, calendar schedules, CRM records, and automated tasks in one dashboard.",
  alternates: {
    canonical: getCanonicalUrl("/business-workflow-automation"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `Business Workflow Automation Platform | ${SEO_CONFIG.siteName}`,
    description:
      "Streamline operations with event-driven business workflow automation. Connect communications, calendars, and CRM records in one platform.",
    url: getCanonicalUrl("/business-workflow-automation"),
    images: [{ url: SEO_CONFIG.defaultOgImage, width: 1200, height: 630, alt: "Business Workflow Automation Platform" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `Business Workflow Automation Platform | ${SEO_CONFIG.siteName}`,
    description: "Event-driven business workflow automation connecting messaging, calendars, and CRMs.",
    images: [SEO_CONFIG.defaultOgImage],
  },
};

const faqs = [
  {
    question: "What is a business workflow automation platform?",
    answer:
      "A business workflow automation platform connects disparate business software, communications, and databases to automatically execute repetitive operational tasks based on pre-set triggers and conditions — eliminating manual busywork.",
  },
  {
    question: "How does StarX Flow's workflow builder work?",
    answer:
      "StarX Flow features a visual trigger-condition-action workflow engine. You can define triggers (such as 'Website Chat Initiated' or 'Appointment Completed'), set logic conditions, and execute actions such as sending follow-ups, creating CRM tasks, or updating lead stages.",
  },
  {
    question: "Can StarX Flow automate appointment reminders and review collection?",
    answer:
      "Yes. Our background job scheduler coordinates appointment reminders and post-visit follow-up outreach while checking customer channel consent.",
  },
  {
    question: "How is StarX Flow different from Zapier or Make?",
    answer:
      "Zapier and Make are generic API connectors that require separate subscriptions for your chatbot, calendar, storage, and CRM. StarX Flow is an integrated Business OS with native conversational front ends, RAG document search, two-way calendar sync, and CRM built right in.",
  },
  {
    question: "Can I customize workflows without coding?",
    answer:
      "Yes. StarX Flow's workflow builder is visual and no-code, letting operators configure triggers, conditions, and actions from the dashboard.",
  },
];

export default function BusinessWorkflowAutomationPage() {
  const jsonLd = [
    {
      ...webPageSchema(
        getCanonicalUrl("/business-workflow-automation"),
        "Business Workflow Automation Platform",
        "Visual, event-driven business workflow automation platform connecting messaging, calendars, and customer data."
      ),
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SEO_CONFIG.siteUrl },
          {
            "@type": "ListItem",
            position: 2,
            name: "Business Workflow Automation",
            item: getCanonicalUrl("/business-workflow-automation"),
          },
        ],
      },
    },
    softwareApplicationSchema(),
    faqPageSchema(faqs),
  ];

  return (
    <div className="sx-surface-obsidian">
      {jsonLd.map((schema, i) => (
        <JsonLd key={i} data={schema} />
      ))}

      <PublicHero
        section="Workflow Automation"
        title={
          <>
            Design every operational{" "}
            <span className="text-[#A4C7B5] font-normal">handoff.</span>
          </>
        }
        lead="Configure trigger, condition, and action workflows across customer messages, bookings, CRM stages, and team tasks—with inspectable execution traces."
        aside={
          <div
            className="rounded-2xl border border-[#1E623D]/70 bg-[#02110A] p-6 space-y-3"
            data-optical-capture="box"
          >
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#34D399]" data-optical-capture="text">
              Execution Sequence
            </p>
            {[
              ["01 · Trigger", "Website chat initiated or appointment completed"],
              ["02 · Condition", "Check customer segment & latest channel consent"],
              ["03 · Action", "Send follow-up, update CRM stage, assign team task"],
            ].map(([step, desc]) => (
              <div
                key={step}
                className="rounded-xl border border-[#0D4729] bg-[#010B06] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                data-optical-capture="box"
              >
                <span className="font-mono text-xs text-[#D6F7E8]" data-optical-capture="text">
                  {step}
                </span>
                <span className="text-xs text-[#A4C7B5]" data-optical-capture="text">
                  {desc}
                </span>
              </div>
            ))}
          </div>
        }
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-12">
          <h2 className="sx-display-md" data-optical-capture="text">
            Reliable trigger-to-action execution
          </h2>
          <Directory
            rows={[
              [
                "Event triggers",
                "Start workflows from incoming channel conversations, confirmed bookings, or completed visits.",
              ],
              [
                "Consent & logic conditions",
                "Verify latest marketing opt-in status and customer profile attributes before dispatching outreach.",
              ],
              [
                "Durable queue recovery",
                "Lease-based background recovery ensures stalled provider calls never silently drop scheduled work.",
              ],
            ]}
          />

          <Questions faqs={faqs} />

          <div>
            <Link href="/integrations" className="sx-text-action">
              <span>Explore supported integrations</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}
