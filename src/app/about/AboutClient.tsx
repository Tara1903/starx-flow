import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { PublicClosingBand, PublicHero } from "@/components/PublicStory";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

const principles = [
  {
    number: "01",
    title: "Built for service businesses worldwide",
    body: "Clinics, salons, fitness studios, educational teams, and local operators all share the same operational bottleneck: customer requests live in one place while calendars, records, and follow-ups live in five others.",
  },
  {
    number: "02",
    title: "AI with clear boundaries and human takeover",
    body: "Automation only earns trust when teams can inspect what an AI worker knows, test changes safely in a Playground, and step into any conversation immediately.",
  },
  {
    number: "03",
    title: "Honest engineering over inflated promises",
    body: "We separate generally available capabilities from integrations awaiting external platform review, enforce tenant isolation at the database layer, and price transparently without booking commissions.",
  },
] as const;

export function AboutClient() {
  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="About StarX Flow"
        title={
          <>
            Software built around the{" "}
            <span className="sx-serif-italic">work between teams.</span>
          </>
        }
        lead="A customer sees one business. StarX Flow gives the people behind it a unified operating environment for conversations, AI workers, scheduling, and follow-through."
      />

      <section className="py-20 sm:py-28 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Product Philosophy</span>
            </div>
            <h2 className="sx-display-lg" data-optical-capture="text">
              One coherent workspace,{" "}
              <span className="sx-serif-italic">not stitched widgets.</span>
            </h2>
          </div>

          <div className="lg:col-span-7 divide-y divide-[#0D4729] border-t border-b border-[#0D4729]">
            {principles.map((p) => (
              <article key={p.number} className="py-7 space-y-2.5" data-optical-capture="box">
                <span className="font-mono text-xs text-[#34D399]" data-optical-capture="text">
                  {p.number}
                </span>
                <h3 className="text-xl font-medium text-[#FAFAFA]" data-optical-capture="text">
                  {p.title}
                </h3>
                <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                  {p.body}
                </p>
              </article>
            ))}
          </div>
        </div>

        <div className="sx-wrap mt-16 rounded-2xl border border-[#0D4729] bg-[#010B06] p-7 sm:p-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" data-optical-capture="box">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#34D399]">Brand &amp; Product</p>
            <p className="text-base font-medium text-[#FAFAFA] mt-1">StarX Flow</p>
            <p className="text-sm text-[#A4C7B5] mt-1">AI-powered Business Operating System for service businesses worldwide.</p>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#34D399]">Founder &amp; Market</p>
            <p className="text-base font-medium text-[#FAFAFA] mt-1">Tara Singh</p>
            <p className="text-sm text-[#A4C7B5] mt-1">Global market focus across WhatsApp, Instagram, Messenger, Email, and Web Chat.</p>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#34D399]">Plans &amp; Contact</p>
            <p className="text-sm text-[#FAFAFA] mt-1">$19, $29, $59, and $99/mo · 7-day free trial</p>
            <a href={getSupportMailto()} className="inline-block text-sm text-[#34D399] hover:underline mt-1">
              {SUPPORT_EMAIL}
            </a>
          </div>
        </div>

        <div className="sx-wrap mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6">
          {[
            ["Platform overview", "Explore the Business Operating System", "/product"],
            ["Security & privacy", "Review workspace isolation and GDPR controls", "/security"],
            ["Book a demo", "Arrange a walkthrough with our team", "/demo"],
          ].map(([title, desc, href]) => (
            <Link
              key={href}
              href={href}
              className="rounded-2xl border border-[#0D4729] bg-[#010B06] p-6 flex flex-col justify-between gap-4 hover:border-[#34D399]/50 transition-colors"
              data-optical-capture="box"
            >
              <div>
                <h3 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                  {title}
                </h3>
                <p className="text-sm text-[#A4C7B5] mt-1" data-optical-capture="text">
                  {desc}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6F7E8]">
                <span>Open</span>
                <ArrowUpRight size={14} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}
