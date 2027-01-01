import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { EditorialReveal, MagneticAction } from "./PublicMotion";

export function PublicHero({
  section,
  title,
  lead,
  aside,
  align = "left",
  primaryCta = { label: "Start 7-day free trial", href: "/signup" },
  secondaryCta = { label: "Book a demo", href: "/demo" },
  showActions = true,
}: {
  section: string;
  title: ReactNode;
  lead: string;
  aside?: ReactNode;
  align?: "left" | "center";
  primaryCta?: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  showActions?: boolean;
}) {
  const isCentered = !aside && align === "center";
  return (
    <header
      className="commercial-editorial relative overflow-hidden border-b border-[rgba(165,232,207,0.14)] bg-[#050908] pt-28 md:pt-32 lg:pt-36 pb-14 sm:pb-22"
      data-optical-capture="box"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 68% 55% at 82% 15%, rgba(25, 181, 131, 0.16), transparent 72%), radial-gradient(ellipse 46% 40% at 10% 90%, rgba(20, 35, 30, 0.65), transparent 76%)",
      }}
    >
      <div className="sx-wrap">
        <div
          className={
            aside
              ? "grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
              : isCentered
                ? "max-w-4xl mx-auto text-center"
                : "max-w-4xl"
          }
        >
          <div className={aside ? "lg:col-span-6 space-y-6" : isCentered ? "space-y-6 flex flex-col items-center" : "space-y-6"}>
            <div className={`sx-eyebrow ${isCentered ? "justify-center" : ""}`} data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>{section}</span>
            </div>
            <h1 className="sx-display-xl" data-optical-capture="text">
              {title}
            </h1>
            <p className={`sx-lead ${isCentered ? "mx-auto" : ""}`} data-optical-capture="text">
              {lead}
            </p>
            {showActions && (
              <div className={`flex flex-wrap items-center gap-4 pt-1 ${isCentered ? "justify-center" : ""}`}>
                <MagneticAction href={primaryCta.href} className="sx-cta-primary">
                  <span>{primaryCta.label}</span>
                  <ArrowUpRight size={16} />
                </MagneticAction>
                <MagneticAction href={secondaryCta.href} strength="low" className="sx-cta-secondary">
                  <span>{secondaryCta.label}</span>
                  <ArrowRight size={15} />
                </MagneticAction>
              </div>
            )}
          </div>
          {aside && <div className="lg:col-span-6">{aside}</div>}
        </div>
      </div>
    </header>
  );
}

export function Directory({
  rows,
}: {
  rows: readonly (readonly [string, string, string?])[];
}) {
  return (
    <div className="divide-y divide-[rgba(165,232,207,0.12)] border-t border-b border-[rgba(165,232,207,0.12)]">
      {rows.map(([name, detail, href], idx) => (
        <div
          key={name}
          className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-baseline"
          data-optical-capture="box"
        >
          <div className="md:col-span-5 flex items-baseline gap-3">
            <span className="sx-mono text-xs text-[#34D399]" data-optical-capture="text">
              0{idx + 1}
            </span>
            <h3 className="text-lg font-medium text-[#EFF8F3] tracking-tight" data-optical-capture="text">
              {href ? (
                <Link
                  href={href}
                  className="inline-flex items-center gap-1.5 hover:text-[#34D399] transition-colors"
                >
                  <span>{name}</span>
                  <ArrowUpRight size={15} />
                </Link>
              ) : (
                name
              )}
            </h3>
          </div>
          <p
            className="md:col-span-7 text-sm leading-relaxed text-[#A4C7B5]"
            data-optical-capture="text"
          >
            {detail}
          </p>
        </div>
      ))}
    </div>
  );
}

export function Questions({
  faqs,
  heading = "Frequently asked questions",
}: {
  faqs: readonly { question: string; answer: string }[];
  heading?: string;
}) {
  if (!faqs.length) return null;
  return (
    <section className="py-16 sm:py-20 border-t border-[rgba(165,232,207,0.12)]" data-optical-capture="box">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-4 space-y-3">
          <div className="sx-eyebrow" data-optical-capture="text">
            <span className="sx-eyebrow-rule" />
            <span>Answers</span>
          </div>
          <h2 className="sx-display-md" data-optical-capture="text">
            {heading}
          </h2>
        </div>
        <div className="lg:col-span-8">
          {faqs.map((faq) => (
            <details key={faq.question} className="sx-faq-item group">
              <summary data-optical-capture="text">
                <span>{faq.question}</span>
                <ChevronDown
                  size={17}
                  className="text-[#A4C7B5] shrink-0 transition-transform duration-200 group-open:rotate-180"
                />
              </summary>
              <p data-optical-capture="text">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function PublicClosingBand({
  eyebrow = "Next Step",
  title = (
    <>
      Ready to unify your{" "}
      <span className="sx-serif-italic">service operations?</span>
    </>
  ),
  description = "Create a workspace in minutes or schedule a guided walkthrough with our product team.",
}: {
  eyebrow?: string;
  title?: ReactNode;
  description?: string;
}) {
  return (
    <section
      className="py-20 sm:py-24 border-t border-[rgba(165,232,207,0.12)] bg-[#0B1511]"
      data-optical-capture="box"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 65% 75% at 50% 100%, rgba(25, 181, 131, 0.14), transparent 72%)",
      }}
    >
      <div className="sx-wrap flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <EditorialReveal className="space-y-3 max-w-2xl">
          <div className="sx-eyebrow" data-optical-capture="text">
            <span className="sx-eyebrow-rule" />
            <span>{eyebrow}</span>
          </div>
          <h2 className="sx-display-lg" data-optical-capture="text">
            {title}
          </h2>
          <p className="sx-body" data-optical-capture="text">
            {description}
          </p>
        </EditorialReveal>
        <div className="flex flex-wrap items-center gap-4">
          <MagneticAction href="/signup" className="sx-cta-primary">
            <span>Start 7-day free trial</span>
            <ArrowUpRight size={16} />
          </MagneticAction>
          <MagneticAction href="/demo" strength="low" className="sx-cta-secondary">
            <span>Book a demonstration</span>
            <ArrowRight size={15} />
          </MagneticAction>
        </div>
      </div>
    </section>
  );
}
