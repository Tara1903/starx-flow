/**
 * StarX Flow — Industry-Specific Automation Template Registry
 * Extends the existing workflow execution schema (`trigger`, `action`, `channel`,
 * `aiTone`, `customPrompt`, `config.steps`) with curated, previewable, dry-runnable
 * templates aligned across all 19 StarX Flow industry categories.
 *
 * SAFETY INVARIANTS:
 * - Installed templates ALWAYS start inactive (`is_active: false`) until explicitly activated.
 * - Promotional/outreach templates are consent-flagged (`requiresConsent: true`).
 * - Meta channels (WhatsApp, Instagram, Messenger) are approved via Meta App Review and require workspace account connection.
 */

import type { WorkflowStepNode } from './workflowExecutionEngine';

export interface TemplateVariableField {
  key: string;
  label: string;
  placeholder: string;
  defaultValue: string;
}

export interface AutomationTemplateDefinition {
  id: string;
  name: string;
  description: string;
  triggerLabel: string;
  actionLabel: string;
  channel: 'Web' | 'Email' | 'All' | 'WhatsApp' | 'Instagram' | 'Messenger';
  defaultTone: 'Friendly' | 'Professional' | 'Casual' | 'Urgent';
  defaultPrompt: string;
  industryCategoryIds: string[];
  industryIds?: string[];
  requiresConsent: boolean;
  availabilityNote: string;
  variables: TemplateVariableField[];
  steps: WorkflowStepNode[];
}

export const AUTOMATION_TEMPLATE_REGISTRY: AutomationTemplateDefinition[] = [
  {
    id: 'tpl-web-booking-concierge',
    name: '24/7 Web Booking & Qualification',
    description:
      'Welcomes website visitors asking to book, qualifies preferred service and date, and logs a follow-up task if clarification is needed.',
    triggerLabel: 'Website chat booking intent',
    actionLabel: 'Qualify & guide booking',
    channel: 'Web',
    defaultTone: 'Friendly',
    defaultPrompt:
      'When a customer asks about booking or availability for {{service_focus}}, check opening hours and guide them to {{booking_link}} or book directly once name, service, time, and contact details are confirmed.',
    industryCategoryIds: [
      'beauty-personal-care',
      'healthcare-medical',
      'fitness-wellness',
      'automotive',
      'home-maintenance-services',
      'pet-services',
    ],
    requiresConsent: false,
    availabilityNote: 'Ready immediately on Web Chat',
    variables: [
      { key: 'service_focus', label: 'Primary service focus', placeholder: 'appointments or consultations', defaultValue: 'appointments' },
      { key: 'booking_link', label: 'Booking instructions / URL', placeholder: 'our live booking calendar', defaultValue: 'our live booking calendar' },
    ],
    steps: [
      {
        id: 'tpl-step-trigger',
        type: 'trigger',
        nodeType: 'web_chat',
        properties: { label: 'Website chat received' },
      },
      {
        id: 'tpl-step-cond',
        type: 'condition',
        nodeType: 'keyword_match',
        properties: { keywords: 'book,appointment,slot,schedule,available,termin,cita,rdv' },
      },
      {
        id: 'tpl-step-act',
        type: 'action',
        nodeType: 'send_message',
        properties: {
          message: 'Guide customer smoothly through selecting {{service_focus}}, confirm date/time in workspace timezone, and check availability cleanly.',
        },
      },
    ],
  },
  {
    id: 'tpl-after-hours-capture',
    name: 'After-Hours Inquiry Capture & Callback Task',
    description:
      'Detects customer messages arriving outside verified opening hours, sends an informative reply with next open time, and creates an internal morning callback task.',
    triggerLabel: 'Inbound message outside hours',
    actionLabel: 'Reply & create morning task',
    channel: 'All',
    defaultTone: 'Professional',
    defaultPrompt:
      'Inform the customer warmly that the team is currently closed, mention {{next_open_note}}, and reassure them that our staff will follow up promptly.',
    industryCategoryIds: [
      'beauty-personal-care',
      'healthcare-medical',
      'fitness-wellness',
      'automotive',
      'education-training',
      'food-beverage',
      'hospitality-travel',
      'real-estate-property',
      'legal-accounting-professional',
      'home-maintenance-services',
      'events-entertainment',
      'logistics-transport',
      'b2b-saas-agencies',
    ],
    requiresConsent: false,
    availabilityNote: 'Ready immediately across Web Chat & Email',
    variables: [
      { key: 'next_open_note', label: 'Callback timeframe', placeholder: 'first thing next business day', defaultValue: 'first thing next business day' },
    ],
    steps: [
      { id: 'tpl-oh-trig', type: 'trigger', nodeType: 'web_chat', properties: { label: 'Any inbound inquiry' } },
      { id: 'tpl-oh-cond', type: 'condition', nodeType: 'outside_hours', properties: { label: 'Outside verified business hours' } },
      {
        id: 'tpl-oh-act-1',
        type: 'action',
        nodeType: 'send_message',
        properties: {
          message: 'Thank you for reaching out! Our team is currently offline, and we will follow up {{next_open_note}}.',
        },
      },
      {
        id: 'tpl-oh-act-2',
        type: 'action',
        nodeType: 'create_task',
        properties: {
          title: 'Follow up with after-hours inquiry',
          description: 'Customer messaged outside business hours — review thread and respond.',
        },
      },
    ],
  },
  {
    id: 'tpl-urgent-escalation-guard',
    name: 'Urgent Issue & Complaint Escalation',
    description:
      'Detects urgent keywords or frustrated sentiment, flags the team immediately with a high-priority task, and sets customer context for human review.',
    triggerLabel: 'Negative sentiment or urgent issue',
    actionLabel: 'Alert staff & notify team',
    channel: 'All',
    defaultTone: 'Urgent',
    defaultPrompt:
      'Acknowledge the customer concern calmly with empathy, avoid arguing or making unverified promises, and confirm {{escalation_sla}}.',
    industryCategoryIds: [
      'healthcare-medical',
      'legal-accounting-professional',
      'financial-insurance-services',
      'real-estate-property',
      'hospitality-travel',
      'logistics-transport',
      'retail-ecommerce',
      'automotive',
    ],
    requiresConsent: false,
    availabilityNote: 'Ready immediately across all enabled channels',
    variables: [
      { key: 'escalation_sla', label: 'Escalation expectation', placeholder: 'a senior team member is reviewing now', defaultValue: 'a senior team member is reviewing your request right away' },
    ],
    steps: [
      { id: 'tpl-urg-trig', type: 'trigger', nodeType: 'web_chat', properties: { label: 'Inbound customer message' } },
      { id: 'tpl-urg-cond', type: 'condition', nodeType: 'sentiment_check', properties: { sentiment: 'Negative' } },
      {
        id: 'tpl-urg-act-1',
        type: 'action',
        nodeType: 'notify_team',
        properties: { priority: 'High', channel: 'Operations' },
      },
      {
        id: 'tpl-urg-act-2',
        type: 'action',
        nodeType: 'send_message',
        properties: { message: 'Acknowledge empathetically and note: {{escalation_sla}}.' },
      },
    ],
  },
  {
    id: 'tpl-email-lead-triage',
    name: 'Email Consultation & Quote Triage',
    description:
      'Qualifies inbound email inquiries for project scope, timeline, and contact details, updates CRM status to qualified, and creates a team proposal task.',
    triggerLabel: 'Inbound customer email received',
    actionLabel: 'Qualify lead & create follow-up task',
    channel: 'Email',
    defaultTone: 'Professional',
    defaultPrompt:
      'Answer verified service scope questions clearly and ask briefly for their target timeline, preferred scope, and {{qualification_detail}} so our team can prepare an accurate response.',
    industryCategoryIds: [
      'b2b-saas-agencies',
      'legal-accounting-professional',
      'financial-insurance-services',
      'manufacturing-wholesale',
      'events-entertainment',
      'real-estate-property',
      'education-training',
    ],
    requiresConsent: false,
    availabilityNote: 'Ready immediately via Resend Email',
    variables: [
      { key: 'qualification_detail', label: 'Key qualification question', placeholder: 'estimated budget or team size', defaultValue: 'target timeline or group size' },
    ],
    steps: [
      { id: 'tpl-em-trig', type: 'trigger', nodeType: 'email_inbound', properties: { label: 'Inbound Email' } },
      {
        id: 'tpl-em-cond',
        type: 'condition',
        nodeType: 'keyword_match',
        properties: { keywords: 'quote,proposal,pricing,consultation,demo,estimate,package,invoice' },
      },
      {
        id: 'tpl-em-act-1',
        type: 'action',
        nodeType: 'update_lead',
        properties: { status: 'qualified' },
      },
      {
        id: 'tpl-em-act-2',
        type: 'action',
        nodeType: 'create_task',
        properties: { title: 'Prepare tailored proposal follow-up' },
      },
    ],
  },
  {
    id: 'tpl-education-enrollment-guide',
    name: 'Admissions & Course Enrollment Assistant',
    description:
      'Answers prospective student or parent questions about batches, prerequisites, and schedules, capturing contact details for counselor follow-up.',
    triggerLabel: 'Program or batch inquiry',
    actionLabel: 'Share verified course info & log follow-up',
    channel: 'Web',
    defaultTone: 'Friendly',
    defaultPrompt:
      'Help the prospective learner understand verified program details and invite them to schedule {{counselor_step}} for batch placement.',
    industryCategoryIds: ['education-training'],
    requiresConsent: false,
    availabilityNote: 'Ready immediately on Web Chat & Email',
    variables: [
      { key: 'counselor_step', label: 'Next enrollment step', placeholder: 'a free counseling session', defaultValue: 'a short counseling call' },
    ],
    steps: [
      { id: 'tpl-edu-trig', type: 'trigger', nodeType: 'web_chat', properties: { label: 'Website chat' } },
      {
        id: 'tpl-edu-cond',
        type: 'condition',
        nodeType: 'keyword_match',
        properties: { keywords: 'course,class,batch,admission,tuition,fee,enroll,scholarship,trial' },
      },
      {
        id: 'tpl-edu-act-1',
        type: 'action',
        nodeType: 'create_task',
        properties: { title: 'Follow up with prospective student inquiry' },
      },
    ],
  },
  {
    id: 'tpl-ecommerce-order-support',
    name: 'Order Status & Return Policy Concierge',
    description:
      'Helps retail & food customers check order progress using verified order IDs and explains return/exchange rules clearly without guessing.',
    triggerLabel: 'Order lookup or return inquiry',
    actionLabel: 'Check order & cite verified policy',
    channel: 'Web',
    defaultTone: 'Friendly',
    defaultPrompt:
      'Ask for the order number (e.g. ORD-...) if not provided, use getOrderStatus to retrieve live fulfillment facts, and follow our verified {{return_window}} return policy.',
    industryCategoryIds: ['retail-ecommerce', 'food-beverage', 'creative-media-studio'],
    requiresConsent: false,
    availabilityNote: 'Ready immediately on Web Chat & Email',
    variables: [
      { key: 'return_window', label: 'Return/exchange summary', placeholder: '14-day', defaultValue: 'verified' },
    ],
    steps: [
      { id: 'tpl-ord-trig', type: 'trigger', nodeType: 'web_chat', properties: { label: 'Customer message' } },
      {
        id: 'tpl-ord-cond',
        type: 'condition',
        nodeType: 'keyword_match',
        properties: { keywords: 'order,tracking,delivery,shipping,return,refund,exchange,ord-' },
      },
      {
        id: 'tpl-ord-act',
        type: 'action',
        nodeType: 'send_message',
        properties: { message: 'Use getOrderStatus when an order code is provided and answer cleanly using our {{return_window}} return terms.' },
      },
    ],
  },
  {
    id: 'tpl-consent-review-followup',
    name: 'Opt-In Post-Visit Review Request',
    description:
      'Sends a polite review request after positive customer interactions or completed visits. Requires customer opt-in consent before outreach.',
    triggerLabel: 'Positive feedback / completed visit',
    actionLabel: 'Send consent-gated review invite',
    channel: 'Email',
    defaultTone: 'Friendly',
    defaultPrompt:
      'Thank the customer warmly for choosing us and invite them to leave a review at {{review_link}} only if they have active outreach consent.',
    industryCategoryIds: [
      'beauty-personal-care',
      'healthcare-medical',
      'fitness-wellness',
      'automotive',
      'food-beverage',
      'hospitality-travel',
      'home-maintenance-services',
      'pet-services',
      'community-nonprofit-services',
      'other',
    ],
    requiresConsent: true,
    availabilityNote: 'Requires outreach opt-in consent and connected Email or WhatsApp account (approved templates outside 24h window)',
    variables: [
      { key: 'review_link', label: 'Review link URL', placeholder: 'https://g.page/r/your-link', defaultValue: 'our feedback page' },
    ],
    steps: [
      { id: 'tpl-rev-trig', type: 'trigger', nodeType: 'web_chat', properties: { label: 'Positive feedback' } },
      { id: 'tpl-rev-cond', type: 'condition', nodeType: 'sentiment_check', properties: { sentiment: 'Positive' } },
      {
        id: 'tpl-rev-act',
        type: 'action',
        nodeType: 'send_message',
        properties: { message: 'Share appreciation and invite a review at {{review_link}}.' },
      },
    ],
  },
];

export function resolveTemplatesForIndustry(params: {
  industryId?: string | null;
  categoryId?: string | null;
}): Array<AutomationTemplateDefinition & { isIndustryMatch: boolean }> {
  const cat = (params.categoryId || '').trim().toLowerCase();
  const ind = (params.industryId || '').trim().toLowerCase();

  return AUTOMATION_TEMPLATE_REGISTRY.map((tpl) => {
    const matchesInd = Boolean(ind && tpl.industryIds?.some((i) => i.toLowerCase() === ind));
    const matchesCat = Boolean(cat && tpl.industryCategoryIds.some((c) => c.toLowerCase() === cat));
    return {
      ...tpl,
      isIndustryMatch: matchesInd || matchesCat,
    };
  }).sort((a, b) => Number(b.isIndustryMatch) - Number(a.isIndustryMatch));
}

export function interpolateTemplateValues(
  tpl: AutomationTemplateDefinition,
  customValues: Record<string, string> = {}
): {
  prompt: string;
  steps: WorkflowStepNode[];
} {
  const lookup: Record<string, string> = {};
  for (const v of tpl.variables) {
    const chosen = (customValues[v.key] || v.defaultValue || '').trim();
    lookup[v.key] = chosen.slice(0, 240);
  }
  const replaceTokens = (str: string) =>
    str.replace(/\{\{([a-z0-9_]+)\}\}/gi, (_, k) => lookup[k] ?? '');

  return {
    prompt: replaceTokens(tpl.defaultPrompt),
    steps: tpl.steps.map((s) => ({
      ...s,
      properties: s.properties
        ? Object.fromEntries(
            Object.entries(s.properties).map(([pk, pv]) => [
              pk,
              typeof pv === 'string' ? replaceTokens(pv) : pv,
            ])
          )
        : undefined,
    })),
  };
}
