CREATE TABLE IF NOT EXISTS public.onboarding_progress (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  completed_steps text[] NOT NULL DEFAULT '{}',
  skipped_steps text[] NOT NULL DEFAULT '{}',
  current_step text NOT NULL DEFAULT 'account',
  last_active_step text NOT NULL DEFAULT 'account',
  last_active_at timestamptz NOT NULL DEFAULT now(),
  is_complete boolean NOT NULL DEFAULT false,
  readiness_score integer NOT NULL DEFAULT 0,
  ai_business_name text,
  ai_tone text,
  ai_faqs jsonb,
  ai_response_style text,
  ai_business_hours jsonb,
  ai_handoff_rules text,
  test_whatsapp_sent boolean NOT NULL DEFAULT false,
  test_instagram_sent boolean NOT NULL DEFAULT false,
  test_sms_sent boolean NOT NULL DEFAULT false
);

ALTER TABLE public.onboarding_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.onboarding_progress FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.onboarding_progress TO authenticated;
GRANT ALL ON public.onboarding_progress TO service_role;

CREATE POLICY onboarding_progress_read_own ON public.onboarding_progress
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY onboarding_progress_create_own ON public.onboarding_progress
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY onboarding_progress_edit_own ON public.onboarding_progress
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
