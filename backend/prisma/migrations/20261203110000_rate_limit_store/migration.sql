-- Audit M-11 — compteurs de limitation de débit partagés entre instances.
-- Table technique : écrite uniquement par l'API (rôle propriétaire), RLS
-- activée SANS politique, aucun privilège pour anon/authenticated.
CREATE TABLE IF NOT EXISTS "rate_limit_hits" (
    "key" TEXT NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "reset_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rate_limit_hits_pkey" PRIMARY KEY ("key")
);

CREATE INDEX IF NOT EXISTS "rate_limit_hits_reset_at_idx" ON "rate_limit_hits"("reset_at");

ALTER TABLE "rate_limit_hits" ENABLE ROW LEVEL SECURITY;

DO $m11$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE "rate_limit_hits" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE "rate_limit_hits" FROM authenticated';
  END IF;
END
$m11$;
