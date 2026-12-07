-- Forward-only additive update: remove obsolete pre-v1.0 plan quotas,
-- POS sync claims, dedicated WhatsApp number claims, and free-forever trial phrasing
-- from workspace 215ae89e-80bc-40f8-89e4-5dfd1254ddbe's receptionist profile.

update public.business_receptionist_profiles
set
  services = '[
    {
      "id": "srv-onboarding",
      "name": "Live Onboarding & Setup Call",
      "priceEur": 0,
      "currency": "USD",
      "durationMinutes": 30,
      "description": "Free 30-minute guided onboarding session for Website Chat, Business Email, AI Receptionist, CRM, Conflict-Locked Bookings, and Digital Intake."
    },
    {
      "id": "plan-trial",
      "name": "7-Day Free Trial",
      "priceEur": 0,
      "currency": "USD",
      "durationMinutes": 30,
      "description": "7-day free trial with 100 AI credits, 100 CRM contacts, 100 automation runs, and 100 MB storage with no credit card required."
    },
    {
      "id": "plan-single-platform",
      "name": "Single Platform Plan",
      "priceEur": 19,
      "currency": "USD",
      "durationMinutes": 30,
      "description": "$19/month ($190/year) — 1 communication channel (Web Chat or Email available now; WhatsApp, Instagram, and Messenger awaiting Meta approval) and 2,000 monthly AI credits."
    },
    {
      "id": "plan-starter",
      "name": "Starter Plan",
      "priceEur": 29,
      "currency": "USD",
      "durationMinutes": 45,
      "description": "$29/month ($290/year) — All 5 platforms, unified inbox, 4,000 monthly AI credits, 5,000 CRM contacts, and digital waivers & health intake forms."
    },
    {
      "id": "plan-growth",
      "name": "Growth Plan",
      "priceEur": 59,
      "currency": "USD",
      "durationMinutes": 45,
      "description": "$59/month ($590/year) — 3 workspaces, 15 team members, 10,000 monthly AI credits, 25,000 CRM contacts, advanced analytics, and priority support."
    },
    {
      "id": "plan-pro",
      "name": "Pro Plan",
      "priceEur": 99,
      "currency": "USD",
      "durationMinutes": 45,
      "description": "$99/month ($990/year) — 10 workspaces, 30 team members, 20,000 monthly AI credits, 100,000 CRM contacts, custom reporting, and highest priority support."
    }
  ]'::jsonb,
  faqs = '[
    {
      "q": "What are your pricing plans and is there a free trial?",
      "a": "StarX Flow offers a 7-day free trial and four flat USD plans with zero booking commissions: Single Platform ($19/mo), Starter ($29/mo), Growth ($59/mo), and Pro ($99/mo), plus 2 months free on annual billing."
    },
    {
      "q": "How do I schedule an onboarding call?",
      "a": "You can schedule a 30-minute Live Onboarding & Setup Call via https://starx-flow.runs-on.dev/demo."
    },
    {
      "q": "Which platforms and calendars are available today?",
      "a": "Website Chat, Business Email (via verified Resend domain), CRM, Bookings, Orders, Tasks, Digital Waivers, AI Receptionist, and AI Playground are available today. WhatsApp, Instagram, Messenger, and unverified public Google Calendar OAuth remain pending external provider approvals."
    },
    {
      "q": "How does double-booking prevention work?",
      "a": "Booking slots are enforced with PostgreSQL exclusion constraints so overlapping double-bookings are rejected atomically, and customers receive private links to reschedule or cancel."
    }
  ]'::jsonb,
  updated_at = clock_timestamp()
where organization_id = '215ae89e-80bc-40f8-89e4-5dfd1254ddbe';
