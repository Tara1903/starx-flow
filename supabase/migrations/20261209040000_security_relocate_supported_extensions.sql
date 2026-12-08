-- StarX Flow Extension Relocation & Provider-Managed Extension Controls (Phase 3 §7)
-- Resolves relocatable extension warnings (`vector`, `btree_gist`) without data/constraint loss.
-- Retains provider-managed non-relocatable `pg_net` safely and applies compensating access restrictions.

CREATE SCHEMA IF NOT EXISTS extensions;
GRANT USAGE ON SCHEMA extensions TO postgres, anon, authenticated, service_role;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_extension e
    JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'vector'
      AND n.nspname = 'public'
      AND e.extrelocatable = true
  ) THEN
    ALTER EXTENSION vector SET SCHEMA extensions;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_extension e
    JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'btree_gist'
      AND n.nspname = 'public'
      AND e.extrelocatable = true
  ) THEN
    ALTER EXTENSION btree_gist SET SCHEMA extensions;
  END IF;
END $$;

-- Compensating restrictions on provider-managed non-relocatable pg_net (v0.20.0, extrelocatable = false).
-- Note: pg_net objects live in `net` schema while catalog extnamespace = public.
-- Never drop/recreate with CASCADE; guard privilege revocations safely for Supabase-managed ownership.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'net') THEN
    BEGIN
      REVOKE ALL ON TABLE net.http_request_queue FROM PUBLIC, anon, authenticated;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
    BEGIN
      REVOKE ALL ON TABLE net._http_response FROM PUBLIC, anon, authenticated;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
    BEGIN
      REVOKE USAGE ON SCHEMA net FROM PUBLIC, anon, authenticated;
      GRANT USAGE ON SCHEMA net TO postgres, service_role;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;
END $$;
