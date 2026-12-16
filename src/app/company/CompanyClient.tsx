"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen, CalendarDays, FileText, Mail, Scale, ShieldCheck, Users } from "lucide-react";

const COMPANY_DESTINATIONS = [
  {
    title: "About StarX Flow",
    href: "/about",
    badge: "MISSION",
    description:
      "How StarX Flow unites customer communication, industry-grounded AI workers, calendar availability, and CRM operations inside one global operating system.",
    icon: Users,
  },
  {
    title: "Security & Trust",
    href: "/security",
    badge: "ARCHITECTURE",
    description:
      "Multi-tenant workspace isolation, Row-Level Security, hybrid post-quantum service authentication, Creem billing safeguards, and GDPR export/deletion controls.",
    icon: ShieldCheck,
  },
  {
    title: "Resources & Guides",
    href: "/resources",
    badge: "PLAYBOOKS",
    description:
      "Implementation playbooks, industry workflows, and architectural articles for modern service teams.",
    icon: BookOpen,
  },
  {
    title: "Interactive Product Demo",
    href: "/demo",
    badge: "WALKTHROUGH",
    description:
      "Schedule a guided workspace demonstration tailored to your business category, inquiry channels, and operational team.",
    icon: CalendarDays,
  },
  {
    title: "Contact Team",
    href: "/contact",
    badge: "SUPPORT",
    description:
      "Direct product questions, onboarding inquiries, partnership conversations, and compliance correspondence.",
    icon: Mail,
  },
  {
    title: "Privacy & Legal",
    href: "/privacy",
    badge: "POLICY",
    description:
      "Google API Services User Data Policy commitments, data processing transparency, and opt-in messaging safeguards.",
    icon: FileText,
  },
  {
    title: "Terms & Asset Credits",
    href: "/terms",
    badge: "TERMS",
    description:
      "Platform terms of service, acceptable AI boundaries, Merchant of Record terms via Creem, and open 3D asset licensing citations.",
    icon: Scale,
  },
] as const;

export function CompanyClient() {
  return (
    <div data-surface="light" className="bp-page min-h-screen">
      <section className="pt-28 sm:pt-36 pb-16 sm:pb-20 px-5 sm:px-8 border-b border-[var(--sf-border-subtle)] bg-[var(--sf-bg-primary)] text-[var(--sf-text-primary)]">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-[var(--sf-accent)]">
            <span>StarX Flow · Company</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-medium tracking-[-0.03em] leading-[1.03] max-w-4xl">
            Built for reliable, accountable customer operations.
          </h1>
          <p className="text-base sm:text-lg text-[var(--sf-text-secondary)] max-w-2xl leading-relaxed">
            Explore our product philosophy, tenant isolation architecture, public playbooks, live walkthroughs, and legal commitments from one structured hub.
          </p>
        </div>
      </section>

      <section className="py-16 sm:py-24 px-5 sm:px-8 bg-[var(--sf-bg-secondary)] text-[var(--sf-text-primary)]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {COMPANY_DESTINATIONS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-2xl bg-[var(--sf-surface)] border border-[var(--sf-border-subtle)] hover:border-[var(--sf-accent)] p-6 flex flex-col justify-between gap-6 transition-colors shadow-[0_2px_12px_rgba(15,23,42,0.04)]"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[var(--sf-selected-surface,#DDF4EA)] text-[var(--sf-accent)]">
                      <Icon size={18} />
                    </span>
                    <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--sf-text-muted)]">
                      {item.badge}
                    </span>
                  </div>
                  <h2 className="text-xl font-medium tracking-[-0.02em] text-[var(--sf-text-primary)]">
                    {item.title}
                  </h2>
                  <p className="text-sm text-[var(--sf-text-secondary)] leading-relaxed">
                    {item.description}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--sf-accent)] group-hover:translate-x-0.5 transition-transform">
                  <span>Open page</span>
                  <ArrowUpRight size={15} />
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
