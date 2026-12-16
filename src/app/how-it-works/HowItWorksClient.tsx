import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicClosingBand, PublicHero } from "@/components/PublicStory";
import { ProductEvidence } from "@/components/public/ProductEvidence";
import { EditorialReveal } from "@/components/PublicMotion";

const stages = [
  {
    number: "01",
    phase: "Ingestion",
    title: "Verify and route every inbound message.",
    description:
      "Customer enquiries arrive through the embeddable website widget, verified business email, or authorized Meta messaging channels—automatically matched to the right workspace.",
  },
  {
    number: "02",
    phase: "Business Context",
    title: "Ground the AI worker in your business records.",
    description:
      "Before generating a draft or response, StarX Flow retrieves relevant details from your uploaded services, opening hours, and cancellation policies alongside customer history.",
  },
  {
    number: "03",
    phase: "Live Scheduling",
    title: "Check real calendar slots before confirming.",
    description:
      "Scheduling checks workspace opening hours, service durations, and live Google or Outlook calendar busy times before proposing or booking an appointment.",
  },
  {
    number: "04",
    phase: "Human Oversight",
    title: "Step in instantly or review queued follow-ups.",
    description:
      "Staff can take over any thread in the Unified Inbox, pause AI replies automatically, review CRM stage updates, and inspect workflow activity history.",
  },
] as const;

export function HowItWorksClient() {
  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="Workflow Guide"
        title={
          <>
            Follow a customer request{" "}
            <span className="text-[#A4C7B5] font-normal">end to end.</span>
          </>
        }
        lead="See how StarX Flow receives inbound messages, grounds AI workers in your business knowledge, checks live calendars, and hands control to your team."
        aside={<ProductEvidence capability="appointments" />}
      />

      <section className="py-20 sm:py-28 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-12">
          <EditorialReveal className="max-w-2xl space-y-3">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Operational Flow</span>
            </div>
            <h2 className="sx-display-lg" data-optical-capture="text">
              Four clear steps from enquiry to{" "}
              <span className="text-[#A4C7B5] font-normal">confirmed booking.</span>
            </h2>
          </EditorialReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {stages.map((stage, idx) => (
              <EditorialReveal key={stage.number} delay={idx * 0.05}>
                <article
                  className="h-full rounded-2xl border border-[#0D4729] bg-[#010B06] p-7 space-y-3 transition-transform duration-200 hover:-translate-y-0.5"
                  data-optical-capture="box"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-[#34D399]" data-optical-capture="text">
                      {stage.number} · {stage.phase}
                    </span>
                  </div>
                  <h3 className="text-xl font-medium text-[#FAFAFA] tracking-tight" data-optical-capture="text">
                    {stage.title}
                  </h3>
                  <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                    {stage.description}
                  </p>
                </article>
              </EditorialReveal>
            ))}
          </div>

          <div className="pt-4 flex flex-wrap gap-6">
            <Link href="/integrations" className="sx-text-action">
              <span>Inspect channel &amp; calendar integrations</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/security" className="sx-text-action">
              <span>Review security &amp; workspace isolation</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}
