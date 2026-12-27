import Link from "next/link";
import { ArrowUpRight, BookOpen, Presentation } from "lucide-react";
import { PublicClosingBand, PublicHero } from "@/components/PublicStory";
import { ARTICLES_DATABASE } from "./articles/[articleSlug]/articleData";

const playbooks = [
  {
    title: "AI Receptionist Setup Masterclass",
    href: "/resources/ai-receptionist",
    cover: "/motion-v3/receptionist.webp",
    description:
      "Interactive 4-chapter setup guide covering calendar connection, knowledge mapping across 153 business types, staff escalation rules, and Playground testing.",
    meta: "Interactive deck · 4 chapters",
  },
  {
    title: "WhatsApp Booking Templates & Playbook",
    href: "/resources/whatsapp-playbook",
    cover: "/motion-v3/calendar.webp",
    description:
      "Copy-ready conversation flows, booking confirmation previews, and post-visit follow-up message templates aligned with official Meta Cloud API rules (Meta App Review approved; template approval applies per WABA).",
    meta: "Interactive playbook · 4 templates",
  },
] as const;

export function ResourcesClient() {
  const articles = Object.entries(ARTICLES_DATABASE);

  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="Resource Library"
        title={
          <>
            Playbooks and architecture{" "}
            <span className="sx-serif-italic">guides.</span>
          </>
        }
        lead="Practical operational playbooks, interactive setup decks, and technical deep dives for modern service teams."
        showActions={false}
      />

      <section id="playbooks" className="py-16 sm:py-24 bg-[#02110A] border-b border-[#0D4729]/70" data-optical-capture="box">
        <div className="sx-wrap space-y-10">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="sx-eyebrow" data-optical-capture="text">
                <span className="sx-eyebrow-rule" />
                <span>Interactive Playbooks</span>
              </div>
              <h2 className="sx-display-md" data-optical-capture="text">
                Setup decks &amp; templates
              </h2>
            </div>
            <Presentation size={20} className="text-[#34D399]" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {playbooks.map((deck) => (
              <Link
                key={deck.href}
                href={deck.href}
                className="group rounded-2xl border border-[#0D4729] bg-[#010B06] overflow-hidden flex flex-col justify-between hover:border-[#34D399]/50 transition-colors"
                data-optical-capture="box"
              >
                <div className="aspect-[16/9] overflow-hidden border-b border-[#0D4729] bg-[#071D13]">
                  <img
                    src={deck.cover}
                    alt={deck.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    data-optical-capture="image"
                  />
                </div>
                <div className="p-6 space-y-3">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#34D399]" data-optical-capture="text">
                    {deck.meta}
                  </p>
                  <h3 className="text-xl font-medium text-[#FAFAFA] tracking-tight" data-optical-capture="text">
                    {deck.title}
                  </h3>
                  <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                    {deck.description}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6F7E8] pt-2">
                    <span>Open interactive presentation</span>
                    <ArrowUpRight size={14} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="articles" className="py-16 sm:py-24 bg-[#010B06]" data-optical-capture="box">
        <div className="sx-wrap space-y-10">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="sx-eyebrow" data-optical-capture="text">
                <span className="sx-eyebrow-rule" />
                <span>Technical &amp; Operational Articles</span>
              </div>
              <h2 className="sx-display-md" data-optical-capture="text">
                Field research &amp; architecture
              </h2>
            </div>
            <BookOpen size={20} className="text-[#34D399]" />
          </div>

          <div className="divide-y divide-[#0D4729] border-t border-b border-[#0D4729]">
            {articles.map(([slug, article]) => (
              <Link
                key={slug}
                href={`/resources/articles/${slug}`}
                className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-center group"
                data-optical-capture="box"
              >
                <div className="md:col-span-3">
                  <span className="text-xs font-mono text-[#34D399]" data-optical-capture="text">
                    {article.category} · {article.readTime}
                  </span>
                </div>
                <div className="md:col-span-8 space-y-1">
                  <h3 className="text-lg font-medium text-[#FAFAFA] group-hover:text-[#34D399] transition-colors" data-optical-capture="text">
                    {article.title}
                  </h3>
                  <p className="text-sm text-[#A4C7B5] line-clamp-2" data-optical-capture="text">
                    {article.intro}
                  </p>
                </div>
                <div className="md:col-span-1 flex md:justify-end text-[#A4C7B5] group-hover:text-[#34D399]">
                  <ArrowUpRight size={18} />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}
