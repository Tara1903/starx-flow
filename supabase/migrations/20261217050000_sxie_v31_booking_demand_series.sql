CREATE FUNCTION public.sxie_booking_demand_series(p_org uuid, p_actor uuid)
RETURNS TABLE(day_utc date, bookings integer)
LANGUAGE sql STABLE
SET search_path = ''
AS $$
  WITH bounds AS (
    SELECT (statement_timestamp() AT TIME ZONE 'UTC')::date AS today
  ), counts AS (
    SELECT (a.start_time AT TIME ZONE 'UTC')::date AS day, count(*)::integer AS total
    FROM public.appointments a CROSS JOIN bounds b
    WHERE a.organization_id = p_org
      AND a.start_time >= ((b.today - 14)::timestamp AT TIME ZONE 'UTC')
      AND a.start_time < (b.today::timestamp AT TIME ZONE 'UTC')
      AND a.status <> 'cancelled'
      AND EXISTS (
        SELECT 1 FROM public.organization_members m
        WHERE m.organization_id = p_org AND m.user_id = p_actor
      )
    GROUP BY 1
  )
  SELECT (b.today + d.offset_days), coalesce(c.total, 0)
  FROM bounds b CROSS JOIN generate_series(-14, -1) d(offset_days)
  LEFT JOIN counts c ON c.day = b.today + d.offset_days
  WHERE b.today + d.offset_days >= (SELECT min(day) FROM counts)
  ORDER BY 1
$$;

REVOKE ALL ON FUNCTION public.sxie_booking_demand_series(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_booking_demand_series(uuid, uuid) TO service_role;
NOTIFY pgrst, 'reload schema';
