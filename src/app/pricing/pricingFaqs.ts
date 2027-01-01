export interface PricingFaqItem {
  question: string;
  answer: string;
}

/**
 * Single source of truth for both the visible /pricing FAQ accordion
 * and the /pricing FAQPage JSON-LD schema.
 */
export const PRICING_FAQS: PricingFaqItem[] = [
  {
    question: "What is StarX Flow?",
    answer:
      "StarX Flow is an AI-powered Business Operating System and AI receptionist for service businesses starting at $19/month with a 7-day free trial and 0% booking commission. It unifies Web Chat, verified Email, and Meta-approved WhatsApp, Instagram, and Messenger with two-way Google/Outlook Calendar sync, CRM, and a remote MCP server.",
  },
  {
    question: "Do you charge a fee or commission per booking?",
    answer:
      "No. StarX Flow operates on flat monthly or annual workspace subscriptions in USD with zero booking commissions and no automatic overage billing.",
  },
  {
    question: "How does the 7-day free trial work?",
    answer:
      "New workspaces receive a 7-day free trial with fixed, non-renewable allowances (100 AI credits, 100 CRM contacts, 100 automation runs, 100 MB storage) across all 5 platforms. No credit card is required, and workspaces become read-only with 30-day export access after expiry.",
  },
  {
    question: "How does Single Platform work?",
    answer:
      "Single Platform ($19/mo or $190/yr) includes one communication channel and 2,000 monthly AI credits. Choose Web Chat, Email, WhatsApp, Instagram, or Messenger (Meta App Review approved; connect your authorized account in Settings). Upgrade to Starter or higher anytime for all 5 platforms.",
  },
  {
    question: "How are subscriptions and add-ons billed?",
    answer:
      "Paid plans and eligible add-ons are processed through Creem as Merchant of Record. Consumption packs are valid for 12 months, and included monthly allowances are always consumed first.",
  },
  {
    question: "Does StarX Flow include phone calling or direct SMS?",
    answer:
      "No. Current plans focus on Web Chat, verified Business Email, and official Meta-approved WhatsApp, Instagram, and Messenger messaging. Live PSTN voice calling, direct Twilio SMS, physical POS hardware, and customer booking deposits are not included in active plans.",
  },
];
