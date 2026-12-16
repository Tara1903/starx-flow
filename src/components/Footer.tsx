import Link from "next/link";
import { MobileAppDiscoveryButton } from "./MobileAppDiscovery";
import { ArrowUpRight } from "lucide-react";
import { SUPPORT_EMAIL, getSupportMailto } from "@/lib/support";

const footerDirectories = {
  Platform: [
    ["Mobile app", "/app"],
    ["Platform overview", "/product"],
    ["Capabilities", "/features"],
    ["AI workforce", "/ai-agents"],
    ["Unified inbox", "/ai-customer-support"],
    ["Workflow automation", "/business-workflow-automation"],
    ["How it works", "/how-it-works"],
  ],
  Ecosystem: [
    ["Integrations", "/integrations"],
    ["WhatsApp automation", "/whatsapp-ai-chatbot"],
    ["Instagram automation", "/instagram-ai-automation"],
    ["AI business automation", "/ai-automation"],
    ["Pricing", "/pricing"],
  ],
  Solutions: [
    ["Beauty & salons", "/industries/beauty-salons"],
    ["Dental clinics", "/industries/dental-clinics"],
    ["Gyms & fitness", "/industries/gyms-fitness"],
    ["Real estate", "/industries/real-estate"],
    ["Compare platforms", "/compare/starx-flow-vs-manychat"],
  ],
  Company: [
    ["About StarX Flow", "/about"],
    ["Resources", "/resources"],
    ["Security & privacy", "/security"],
    ["Book a demo", "/demo"],
    ["Privacy policy", "/privacy"],
    ["Terms of service", "/terms"],
  ],
} as const;

export function Footer() {
  return (
    <footer className="sx-footer">
      <div className="sx-wrap">
        <div className="pb-8 text-sm"><MobileAppDiscoveryButton /></div>
        <div className="sx-footer-grid">
          <div className="space-y-4 pr-4">
            <Link prefetch={false} href="/" className="sx-nav-brand">
              <img src="/logo.svg" width="28" height="28" alt="" />
              <span>StarX Flow</span>
            </Link>
            <p className="text-sm leading-relaxed text-[#9CB3A8] max-w-xs">
              AI-powered Business Operating System designed for service businesses
              worldwide. Unifying conversations, AI workers, scheduling, and CRM.
            </p>
            <div>
              <a
                href={getSupportMailto()}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#D6F7E8] hover:text-[#34D399] transition-colors"
              >
                <span>{SUPPORT_EMAIL}</span>
                <ArrowUpRight size={14} />
              </a>
            </div>
          </div>

          {Object.entries(footerDirectories).map(([heading, links]) => (
            <section key={heading} className="sx-footer-col">
              <h2>{heading}</h2>
              {links.map(([label, href]) => (
                <Link prefetch={false} key={href} href={href}>
                  {label}
                </Link>
              ))}
            </section>
          ))}
        </div>

        <div className="sx-footer-bottom">
          <span>© {new Date().getFullYear()} StarX Flow. All rights reserved.</span>
          <div className="flex flex-wrap items-center gap-5">
            <Link prefetch={false} href="/privacy" className="hover:text-[#34D399] transition-colors">
              Privacy
            </Link>
            <Link prefetch={false} href="/terms" className="hover:text-[#34D399] transition-colors">
              Terms
            </Link>
            <Link prefetch={false} href="/security" className="hover:text-[#34D399] transition-colors">
              Security
            </Link>
            <Link prefetch={false} href="/admin/login" className="hover:text-[#34D399] transition-colors">
              Admin sign in
            </Link>
          </div>
        </div>

        <div className="sx-footer-signature" aria-hidden="true">
          <div className="sx-footer-signature-text">StarX Flow</div>
        </div>
      </div>
    </footer>
  );
}
