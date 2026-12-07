import Link from "next/link";
import { ArrowRight, KeyRound, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { PublicClosingBand, PublicHero } from "@/components/PublicStory";
import { EditorialReveal } from "@/components/PublicMotion";

const safeguards = [
  {
    icon: Lock,
    title: "Strict Workspace Isolation",
    detail:
      "Every business workspace is strictly isolated. Conversations, CRM leads, uploaded knowledge documents, appointments, and orders remain accessible only to authorized team members in your workspace.",
  },
  {
    icon: KeyRound,
    title: "Encrypted Credentials & Client Intake",
    detail:
      "Connected channel tokens and signed digital intake responses are encrypted at rest and protected in transit with modern TLS encryption.",
  },
  {
    icon: ShieldCheck,
    title: "Verified Connections & Role Permissions",
    detail:
      "Inbound channel messages verify authenticity before processing, and administrative or billing actions enforce server-side team role checks.",
  },
  {
    icon: UserCheck,
    title: "Human Oversight & GDPR Controls",
    detail:
      "Staff can pause AI automation on any thread with one click. Workspace owners can run built-in GDPR data export and deletion workflows directly in Settings.",
  },
] as const;

export function SecurityClient() {
  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="Security & Privacy"
        align="center"
        title={
          <>
            Private isolation and{" "}
            <span className="text-[#A4C7B5] font-normal">workspace control.</span>
          </>
        }
        lead="How StarX Flow enforces data boundaries, encrypts credentials and intake submissions, and keeps human operators in command."
        showActions={false}
      />

      <section className="py-20 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {safeguards.map((item, idx) => {
              const Icon = item.icon;
              return (
                <EditorialReveal key={item.title} delay={idx * 0.04} y={10}>
                  <article
                    className="h-full rounded-2xl border border-[#0D4729] bg-[#010B06] p-7 space-y-3"
                    data-optical-capture="box"
                  >
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#071D13] border border-[#1E623D] text-[#34D399]">
                      <Icon size={18} />
                    </span>
                    <h2 className="text-lg font-medium text-[#FAFAFA]" data-optical-capture="text">
                      {item.title}
                    </h2>
                    <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                      {item.detail}
                    </p>
                  </article>
                </EditorialReveal>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[#0D4729] bg-[#010B06] p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6" data-optical-capture="box">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                Google Calendar &amp; Meta Platform Disclosures
              </h2>
              <p className="text-sm text-[#A4C7B5]" data-optical-capture="text">
                StarX Flow never sells Google user data or trains any generalized or third-party AI models on Google user data or merchant customer conversations.
              </p>
            </div>
            <div className="flex flex-wrap gap-4 shrink-0">
              <Link href="/privacy" className="sx-text-action text-xs">
                <span>Privacy Policy</span>
                <ArrowRight size={14} />
              </Link>
              <Link href="/terms" className="sx-text-action text-xs">
                <span>Terms of Service</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}
