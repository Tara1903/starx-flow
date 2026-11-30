-- Only trusted server code may create or update booking payment records.
DROP POLICY IF EXISTS booking_payment_links_org_policy ON public.booking_payment_links;

CREATE POLICY booking_payment_links_read ON public.booking_payment_links
FOR SELECT TO authenticated
USING (organization_id IN (SELECT public.auth_user_org_ids()));

CREATE POLICY booking_payment_links_service ON public.booking_payment_links
FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.booking_payment_links FROM PUBLIC, anon, authenticated;
