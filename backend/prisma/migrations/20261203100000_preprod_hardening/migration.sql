-- =============================================================
-- Remédiation pré-production V1 (audit docs/AUDIT_PREPROD_BACKEND_DB_V1.md)
--   M-10 : index sur les colonnes filtrées des tables V1
--   F-06 : privilèges par défaut de supabase_admin ; agk_trace_code non exécutable par anon
--   F-07 : idle_in_transaction_session_timeout = 30 s pour le rôle de l'API
--
-- Migration ADDITIVE et IDEMPOTENTE : aucune donnée modifiée, aucune
-- suppression. Index créés sans CONCURRENTLY (Prisma exécute le fichier dans
-- une transaction) : tables V1 de faible volumétrie au moment du déploiement.
-- =============================================================

-- ── M-10 — index ────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS "productions_farm_id_idx"
  ON "productions" ("farm_id");
CREATE INDEX IF NOT EXISTS "productions_organization_id_deleted_at_created_at_idx"
  ON "productions" ("organization_id", "deleted_at", "created_at");
CREATE INDEX IF NOT EXISTS "farms_organization_id_deleted_at_created_at_idx"
  ON "farms" ("organization_id", "deleted_at", "created_at");
CREATE INDEX IF NOT EXISTS "plots_organization_id_deleted_at_created_at_idx"
  ON "plots" ("organization_id", "deleted_at", "created_at");
CREATE INDEX IF NOT EXISTS "media_organization_id_deleted_at_idx"
  ON "media" ("organization_id", "deleted_at");
CREATE INDEX IF NOT EXISTS "soil_assessments_organization_id_deleted_at_idx"
  ON "soil_assessments" ("organization_id", "deleted_at");
CREATE INDEX IF NOT EXISTS "otp_codes_user_id_idx"
  ON "otp_codes" ("user_id");
CREATE INDEX IF NOT EXISTS "tokens_user_id_idx"
  ON "tokens" ("user_id");

-- ── F-06 — privilèges ───────────────────────────────────────
DO $f06$
BEGIN
  -- Privilèges par défaut de supabase_admin sur public : seul un membre de ce
  -- rôle peut les modifier. Sinon, la migration ne bloque pas le déploiement :
  -- l'action est signalée (NOTICE) et reste à faire depuis la console Supabase.
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'supabase_admin') THEN
    IF pg_catalog.pg_has_role(current_user, 'supabase_admin', 'MEMBER') THEN
      IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON TABLES FROM anon';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon';
      END IF;
      IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated';
        EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM authenticated';
      END IF;
    ELSE
      RAISE NOTICE 'F-06 : % n''est pas membre de supabase_admin ; privilèges par défaut à révoquer depuis la console Supabase.', current_user;
    END IF;
  END IF;

  -- agk_trace_code : fonction interne (valeurs par défaut des codes de
  -- parcelle et de lot), jamais appelée par un client.
  IF to_regprocedure('public.agk_trace_code(text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.agk_trace_code(text) FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'REVOKE EXECUTE ON FUNCTION public.agk_trace_code(text) FROM anon';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE 'REVOKE EXECUTE ON FUNCTION public.agk_trace_code(text) FROM authenticated';
    END IF;
  END IF;
END
$f06$;

-- ── F-07 — transaction oubliée : verrous libérés après 30 s ─
-- Réglage du rôle qui applique la migration (celui de l'API). Un rôle peut
-- toujours modifier ses propres réglages ; tout refus est signalé sans bloquer.
DO $f07$
BEGIN
  EXECUTE format('ALTER ROLE %I SET idle_in_transaction_session_timeout = %L', current_user, '30s');
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'F-07 : réglage idle_in_transaction_session_timeout refusé pour % ; à appliquer depuis la console Supabase.', current_user;
END
$f07$;
