import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicClosingBand, PublicHero, Questions } from "@/components/PublicStory";
import type { ComparisonData } from "./comparisonData";

export function ComparisonPageClient({ data }: { data: ComparisonData }) {
  const formatCell = (v: string | boolean) =>
    typeof v === "boolean" ? (v ? "Included" : "Unavailable") : v;

  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="Platform Comparison"
        title={
          <>
            StarX Flow compared to{" "}
            <span className="text-[#A4C7B5] font-normal">{data.competitor}.</span>
          </>
        }
        lead={`Compare the architectural scope, scheduling model, AI capabilities, and pricing structure of StarX Flow and ${data.competitor}.`}
        showActions={false}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-14">
          <div className="space-y-6">
            <h2 className="sx-display-md" data-optical-capture="text">
              Capability comparison
            </h2>

            <div className="overflow-x-auto rounded-2xl border border-[#0D4729] bg-[#010B06]" data-optical-capture="box">
              <table className="w-full text-left border-collapse min-w-[560px]">
                <thead>
                  <tr className="border-b border-[#0D4729]">
                    <th scope="col" className="py-4 px-5 text-xs font-mono uppercase tracking-wider text-[#A4C7B5]">
                      Capability
                    </th>
                    <th scope="col" className="py-4 px-5 text-sm font-medium text-[#34D399]">
                      StarX Flow
                    </th>
                    <th scope="col" className="py-4 px-5 text-sm font-medium text-[#FAFAFA]">
                      {data.competitor}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0D4729]">
                  {data.featureTable.map((row) => (
                    <tr key={row.feature}>
                      <th scope="row" className="py-4 px-5 text-sm font-normal text-[#E3F3E8]">
                        {row.feature}
                      </th>
                      <td className="py-4 px-5 text-sm text-[#D6F7E8]">
                        {formatCell(row.starx)}
                      </td>
                      <td className="py-4 px-5 text-sm text-[#A4C7B5]">
                        {formatCell(row.competitor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data.verifiedSource && (
              <p className="text-xs text-[#A4C7B5]" data-optical-capture="text">
                Source reviewed {data.verifiedSource.lastVerified}.{" "}
                <a
                  href={data.verifiedSource.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#34D399] underline hover:text-[#D6F7E8]"
                >
                  {data.verifiedSource.label}
                </a>
              </p>
            )}

            <p className="text-xs leading-relaxed text-[#A4C7B5] rounded-xl border border-[#0D4729] bg-[#010B06] p-4" data-optical-capture="text">
              Channel &amp; billing notice: Website Chat Widget, verified Business Email (Resend DNS), approved Google Calendar sync, and Meta-approved WhatsApp Cloud API, Instagram Direct, and Facebook Messenger are available (starting with a 7-day free trial and $19/mo Single Platform or $29–$99/mo multi-platform plans). Workspaces connect their own authorized Meta accounts, and standard 24-hour messaging window / template rules apply. Direct Twilio SMS, live PSTN voice calling, physical POS hardware, and customer booking deposits are not offered on active plans.
            </p>
          </div>

          <Questions faqs={data.faqs || []} />

          <div>
            <Link href="/pricing" className="sx-text-action">
              <span>Compare current StarX Flow plans</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}
