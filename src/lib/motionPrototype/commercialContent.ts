export const capabilities = [
  { id: 'inbox', title: 'Unified inbox', detail: 'Find active Web Chat and email conversations in one queue. Keep the thread and customer context together.', href: '/ai-customer-support', image: '/motion-v3/inbox.webp', alt: 'Unified inbox showing four synthetic customer conversations' },
  { id: 'workforce', title: 'AI workforce', detail: 'Configure specialized agents for support or scheduling. Set their tools and inspect their activity.', href: '/ai-agents', image: '/motion-v3/workforce.webp', alt: 'AI workforce with synthetic support and scheduling agents' },
  { id: 'receptionist', title: 'AI receptionist', detail: 'Answer routine questions using workspace knowledge, then use permitted booking actions or escalate to staff.', href: '/ai-automation', image: '/motion-v3/receptionist.webp', alt: 'Synthetic receptionist conversation offering consultation times' },
  { id: 'takeover', title: 'Human takeover', detail: 'Pause automated replies and let a teammate respond with the conversation history still in view.', href: '/ai-customer-support', image: '/prototype-v2/inbox-desktop.png', alt: 'Conversation with a visible manual operator and paused AI replies' },
  { id: 'crm', title: 'CRM', detail: 'Follow new inquiries through the pipeline and give staff a shared record of open opportunities.', href: '/features#customers', image: '/motion-v3/crm.webp', alt: 'CRM stage board populated with synthetic consultation leads' },
  { id: 'appointments', title: 'Appointments', detail: 'Schedule and manage customer visits in the workspace calendar, with confirmation status visible to staff.', href: '/how-it-works', image: '/motion-v3/appointments.webp', alt: 'Workspace calendar with synthetic consultation appointments' },
  { id: 'calendar', title: 'Calendar integrations', detail: 'Connect Google Calendar or Outlook to check availability and sync eligible bookings.', href: '/integrations', image: '/motion-v3/calendar.webp', alt: 'Calendar integrations with a synthetic connected Google calendar and a synced busy event' },
  { id: 'automation', title: 'Automation', detail: 'Configure triggers and actions for follow-ups, bookings and other recurring work.', href: '/business-workflow-automation', image: '/motion-v3/automation.webp', alt: 'StarX Flow workflow cards with example booking and follow-up rules' },
  { id: 'orders', title: 'Orders and tasks', detail: 'Track a service order and coordinate staff follow-up in the workspace. Tasks can be linked to customer leads.', href: '/features', image: '/motion-v3/orders.webp', alt: 'Orders section with synthetic service orders' },
  { id: 'analytics', title: 'Analytics', detail: 'See pipeline progress, stage activity and conversion using the records in your workspace.', href: '/features#customers', image: '/motion-v3/analytics.webp', alt: 'CRM analytics with synthetic pipeline and conversion figures' },
  { id: 'android', title: 'Android companion', detail: 'Check the day ahead, review leads and stay connected to your workspace from Android.', href: '/app', image: '/android-dashboard.webp', alt: 'StarX Flow Android companion workspace overview', note: 'Existing Android application preview.' },
] as const;

export const INTELLIGENCE_PILLARS = [
  {
    id: 'presets',
    label: 'Industry Presets',
    metric: '19 categories · 153 business types',
    headline: 'Seeded automatically by what you do.',
    detail:
      'Pick your industry or save a workspace custom business type. StarX Flow configures AI tone, safety guardrails, starter workflows, and recommended knowledge categories right away.',
  },
  {
    id: 'website',
    label: 'Website Extraction',
    metric: 'Up to 8 authorized pages per crawl',
    headline: 'Turn your existing site into grounded answers.',
    detail:
      'Preview and import services, FAQs, opening hours, and contact policies directly from your public URLs into your isolated workspace knowledge base.',
  },
  {
    id: 'gaps',
    label: 'Gap Detection',
    metric: 'No guesswork on unanswered questions',
    headline: 'Surface missing answers instead of guessing.',
    detail:
      'When customer queries hit documentation blind spots, StarX Flow logs open knowledge gaps so staff can publish verified FAQ responses in one step.',
  },
  {
    id: 'multilingual',
    label: 'Multilingual & Controls',
    metric: 'Powered by Gemini & NVIDIA runtimes',
    headline: 'Speak your customer’s language under policy.',
    detail:
      'Matches inbound customer language automatically while enforcing industry safety boundaries, concise personality controls, and audit transparency.',
  },
] as const;

export const ACT5_WORKSPACE_MODULES = [
  {
    id: 'inbox',
    label: 'Unified Inbox',
    badge: 'Live Web Chat + Email',
    desktopImage: '/prototype-v2/inbox-desktop.png',
    mobileImage: '/android-dashboard.webp',
    caption: 'Thread history, AI summaries, suggested replies, and instant Take Over in one queue.',
  },
  {
    id: 'knowledge',
    label: 'AI Receptionist & Gaps',
    badge: 'Website Grounding',
    desktopImage: '/motion-v3/receptionist.webp',
    mobileImage: '/android-dashboard.webp',
    caption: 'Grounded responses from indexed business policies with live gap tracking when docs miss details.',
  },
  {
    id: 'calendar',
    label: 'Calendar & Bookings',
    badge: 'Google + Outlook Sync',
    desktopImage: '/motion-v3/calendar.webp',
    mobileImage: '/android-calendar.webp',
    caption: 'Real-time busy-slot checks across Google Calendar and Outlook with overlap prevention.',
  },
  {
    id: 'crm',
    label: 'CRM & Pipeline',
    badge: 'Filters + Duplicate Check',
    desktopImage: '/motion-v3/crm.webp',
    mobileImage: '/android-leads.webp',
    caption: 'Saved filter views, stale-lead inactivity indicators, and duplicate phone/email detection.',
  },
] as const;

export const workflow = [
  { title: 'Customer inquiry', line: '“Could I book a consultation for Friday?”', capability: 0 },
  { title: 'AI assistance', line: 'Receptionist answers from verified studio policies and asks visit type.', capability: 2 },
  { title: 'CRM & context', line: 'Lead is matched or checked for duplicates in the workspace pipeline.', capability: 4 },
  { title: 'Live calendar check', line: 'An open slot is verified against connected Google or Outlook availability.', capability: 5 },
  { title: 'Staff takeover', line: 'Team clicks Take Over to mute AI replies and respond personally.', capability: 3 },
] as const;

export const INDUSTRIES_VERIFIED_NOTE =
  'Every category ships with industry-specific starter knowledge topics, workflow templates, and explicit domain boundaries—plus custom business-type profiles saved per workspace.';

export const industries = [
  { category: 'Beauty & Personal Care', title: 'Fill the next open chair without back-and-forth.', detail: 'Salons, barbershops, spas and aesthetic studios handle reschedules cleanly while checking real provider availability.', href: '/industries/beauty-salons', label: 'Explore salon workflows', steps: ['Reschedule request', 'Provider slot check', 'Booking confirmation'] },
  { category: 'Healthcare & Medical', title: 'Administrative scheduling with clinical boundaries.', detail: 'Medical, dental, eye and physiotherapy clinics use strict pre-configured safety guardrails—handling intake and scheduling while escalating clinical questions immediately.', href: '/industries', label: 'Browse all 19 industries', steps: ['Administrative intake', 'No medical diagnosis guardrail', 'Urgent staff escalation'] },
  { category: 'Fitness & Wellness', title: 'Guide prospective members smoothly from inquiry to intro session.', detail: 'Gyms, yoga studios and coaches answer class and policy questions from verified workspace knowledge with follow-up reminders.', href: '/industries/gyms-fitness', label: 'Explore wellness workflows', steps: ['Class & pricing FAQ', 'Intro visit reservation', 'Stale-lead follow-up'] },
  { category: 'Automotive & Field Services', title: 'Tie every conversation to the service order.', detail: 'Repair shops, detailing teams, HVAC and home-service operators turn incoming messages into tracked jobs and scheduled visits.', href: '/features', label: 'Explore service operations', steps: ['Service request capture', 'Technician slot reservation', 'Order & task tracking'] },
  { category: 'Professional Consultancies', title: 'Carry full context into every discovery call.', detail: 'Legal, accounting, real estate and agency teams preserve intake briefs, prevent duplicate client records and book qualified consultations.', href: '/product', label: 'Explore the workspace', steps: ['Intake brief & summary', 'Duplicate contact check', 'Discovery call sync'] },
] as const;

export const INTEGRATION_READINESS = [
  { name: 'Website Chat Widget', status: 'Available now', state: 'live', detail: 'Embeddable guest chat widget routed straight into Unified Inbox.' },
  { name: 'Verified Business Email (Resend)', status: 'Available now', state: 'live', detail: 'Inbound email triage and workspace-scoped staff replies.' },
  { name: 'Google Calendar (calendar.events)', status: 'Available now', state: 'live', detail: 'Approved two-way busy checks and appointment sync.' },
  { name: 'Microsoft Outlook Calendar', status: 'Available now', state: 'live', detail: 'Microsoft 365 availability checks and booking sync.' },
  { name: 'Gemini & NVIDIA AI Runtimes', status: 'Available now', state: 'live', detail: 'Knowledge-grounded chat, summaries, and smart replies.' },
  { name: 'Creem Billing', status: 'Merchant of Record', state: 'live', detail: 'Monthly & annual subscriptions plus customer billing portal.' },
  { name: 'WhatsApp Business Cloud API', status: 'Available (Meta approved)', state: 'live', detail: 'Meta App Review approved. Connect your business account and phone number in Settings.' },
  { name: 'Instagram Direct & Messenger', status: 'Available (Meta approved)', state: 'live', detail: 'Meta App Review approved. Connect your Instagram professional account or Facebook Page in Settings.' },
] as const;

export const CRM_SAFEGUARDS = [
  { title: 'Duplicate Contact Detection', detail: 'Automatic phone and email normalization flags potential duplicate records directly inside the lead drawer before fragments multiply.' },
  { title: 'Saved Filters & Views', detail: 'Pin recurring stage, source, and status filters per workspace so staff jump straight into high-priority follow-ups.' },
  { title: 'Stale Lead Monitoring', detail: 'Highlight open inquiries with overdue outbound follow-up so warm conversations never vanish quietly.' },
] as const;
