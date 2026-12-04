import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { PublicClosingBand, PublicHero, Questions } from "@/components/PublicStory";
import type { IndustryData } from "./industryData";

export function IndustryPageClient({ data }: { data: IndustryData }) {
  const workflow = data.workflowSteps?.length
    ? data.workflowSteps.map((step) => ({
        title: step.title,
        detail: `${step.trigger} — ${step.outcome}`,
      }))
    : data.painPoints.map((item) => ({
        title: item.title,
        detail: item.description,
      }));

  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="Industry Workflows"
        title={
          <>
            StarX Flow for{" "}
            <span className="sx-serif-italic">{data.name}.</span>
          </>
        }
        lead={data.aiSolutions[0]?.description || data.heroSubtitle}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <nav
            aria-label="Industry guide"
            className="lg:col-span-3 lg:sticky lg:top-28 rounded-2xl border border-[#0D4729] bg-[#010B06] p-5 space-y-2"
            data-optical-capture="box"
          >
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#4E9D77] mb-3">
              On this page
            </p>
            <a href="#workflow" className="block py-1.5 text-sm text-[#E3F3E8] hover:text-[#34D399]">
              Sample workflow
            </a>
            <a href="#operations" className="block py-1.5 text-sm text-[#E3F3E8] hover:text-[#34D399]">
              Daily operations
            </a>
            <Link href="/integrations" className="block py-1.5 text-sm text-[#A4C7B5] hover:text-[#34D399]">
              Channel availability
            </Link>
          </nav>

          <div className="lg:col-span-9 space-y-16">
            <section id="workflow" className="space-y-6 scroll-mt-28">
              <h2 className="sx-display-md" data-optical-capture="text">
                From first enquiry to follow-up
              </h2>
              <div className="divide-y divide-[#0D4729] border-t border-b border-[#0D4729]">
                {workflow.map((step, i) => (
                  <div
                    key={step.title}
                    className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-baseline"
                    data-optical-capture="box"
                  >
                    <div className="sm:col-span-4 flex items-baseline gap-3">
                      <span className="font-mono text-xs text-[#34D399]">0{i + 1}</span>
                      <h3 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                        {step.title}
                      </h3>
                    </div>
                    <p className="sm:col-span-8 text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                      {step.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section id="operations" className="space-y-6 scroll-mt-28">
              <h2 className="sx-display-md" data-optical-capture="text">
                Workspace capabilities for {data.name}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {data.aiSolutions.map((sol) => (
                  <article
                    key={sol.title}
                    className="rounded-2xl border border-[#0D4729] bg-[#010B06] p-6 space-y-2.5"
                    data-optical-capture="box"
                  >
                    <div className="flex items-center gap-2 text-[#34D399]">
                      <Check size={15} />
                      <h3 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                        {sol.title}
                      </h3>
                    </div>
                    <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                      {sol.description}
                    </p>
                  </article>
                ))}
              </div>
            </section>

            {data.limitations?.length ? (
              <section className="rounded-2xl border border-[#0D4729] bg-[#010B06] p-6 space-y-4" data-optical-capture="box">
                <h2 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                  Scope of service &amp; channel disclosures
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {data.limitations.map((lim) => (
                    <div key={lim.title} className="space-y-1">
                      <p className="text-xs font-mono text-[#D6F7E8]" data-optical-capture="text">
                        {lim.title}
                      </p>
                      <p className="text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                        {lim.description}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-[#A4C7B5] pt-2 border-t border-[#0D4729]">
                  Meta messaging availability depends on workspace authorization, permissions, and applicable app review approval.
                </p>
              </section>
            ) : null}

            <Questions faqs={data.faqs || []} />

            <div>
              <Link href="/integrations" className="sx-text-action">
                <span>Check integration availability</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}
