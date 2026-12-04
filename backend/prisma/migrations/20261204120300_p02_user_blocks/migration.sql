-- P02-MIG-04 (DN-4.3, X-7, DC-A9) — blocage individuel entre deux utilisateurs.
-- Ligne supprimée au déblocage ; l'historique reste dans audit_logs (DC-A10).
-- Table technique : écrite uniquement par l'API (rôle propriétaire), RLS
-- activée SANS politique, aucun privilège pour anon/authenticated (T-13).
CREATE TABLE IF NOT EXISTS "user_blocks" (
    "id" UUID NOT NULL,
    "blocker_id" UUID NOT NULL,
    "blocked_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_blocks_not_self_check" CHECK ("blocker_id" <> "blocked_id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_blocks_blocker_id_blocked_id_key"
  ON "user_blocks"("blocker_id", "blocked_id");

CREATE INDEX IF NOT EXISTS "user_blocks_blocked_id_idx" ON "user_blocks"("blocked_id");

ALTER TABLE "user_blocks"
  ADD CONSTRAINT "user_blocks_blocker_id_fkey" FOREIGN KEY ("blocker_id")
  REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_blocks"
  ADD CONSTRAINT "user_blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id")
  REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_blocks" ENABLE ROW LEVEL SECURITY;

DO $p02mig04$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE "user_blocks" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE "user_blocks" FROM authenticated';
  END IF;
END
$p02mig04$;
