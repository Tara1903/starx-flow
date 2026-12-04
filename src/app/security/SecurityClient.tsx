import Link from "next/link";
import { ArrowRight, KeyRound, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { PublicClosingBand, PublicHero } from "@/components/PublicStory";

const safeguards = [
  {
    icon: Lock,
    title: "Tenant Isolation & Row Level Security",
    detail:
      "Every workspace is isolated by PostgreSQL Row Level Security (RLS). Conversations, CRM leads, knowledge vectors, appointments, and orders are scoped strictly to the verified workspace.",
  },
  {
    icon: KeyRound,
    title: "AES-256-GCM Encrypted Credentials & Intake",
    detail:
      "Connected OAuth tokens and signed digital intake responses are encrypted with AES-256-GCM. Transport uses TLS 1.3 with HSTS enforced across endpoints.",
  },
  {
    icon: ShieldCheck,
    title: "HMAC-Verified Webhooks & Fail-Closed Guards",
    detail:
      "Inbound webhooks from Meta and Resend validate cryptographic signatures before processing. Administrative and billing mutations enforce server-side role checks.",
  },
  {
    icon: UserCheck,
    title: "Human Oversight & GDPR Controls",
    detail:
      "Staff can pause AI automation on any thread with one click. Workspace owners can execute GDPR Art. 15 exports and Art. 17 erasure workflows directly in Settings.",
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
            Tenant isolation and{" "}
            <span className="text-[#A4C7B5] font-normal">workspace control.</span>
          </>
        }
        lead="How StarX Flow enforces data boundaries, encrypts credentials and intake submissions, and keeps human operators in command."
        showActions={false}
      />

      <section className="py-20 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {safeguards.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="rounded-2xl border border-[#0D4729] bg-[#010B06] p-7 space-y-3"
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
              );
            })}
          </div>

          <div className="rounded-2xl border border-[#0D4729] bg-[#010B06] p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6" data-optical-capture="box">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                Google Calendar &amp; Meta Platform Disclosures
              </h2>
              <p className="text-sm text-[#A4C7B5]" data-optical-capture="text">
                StarX Flow never sells Google user data or trains third-party AI models on merchant customer conversations.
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
