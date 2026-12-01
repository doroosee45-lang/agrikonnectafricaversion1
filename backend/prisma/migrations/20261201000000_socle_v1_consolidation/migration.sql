-- =============================================================
-- Consolidation du socle V1 (architecture 3 blocs, V1 → V10)
--  * organisations : province + devise par défaut (V5/V7/V10)
--  * parcelles     : code traçable unique + copie territoriale (V2/V9/V10)
--  * récoltes      : code de lot unique + pays d'origine (V2/V5/V9)
--  * domain_events : outbox des événements métier lue par les Blocs 2 et 3
-- Les DEFAULT volatils sont évalués ligne par ligne : chaque ligne existante
-- reçoit son propre code à l'ajout de la colonne.
-- =============================================================

-- Code traçable de repli (voie d'insertion hors API) ; l'API attribue
-- normalement un code au format PLT-<pays>-<8 car.> / LOT-<pays>-<année>-<8 car.>.
CREATE OR REPLACE FUNCTION agk_trace_code(prefix text) RETURNS text
LANGUAGE sql VOLATILE AS $$
  SELECT prefix || '-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 12))
$$;

-- DropIndex
DROP INDEX "organizations_country_code_idx";

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "currency" CHAR(3),
ADD COLUMN     "province" TEXT;

-- AlterTable
ALTER TABLE "plots" ADD COLUMN     "code" TEXT NOT NULL DEFAULT agk_trace_code('PLT'::text),
ADD COLUMN     "country_code" CHAR(2),
ADD COLUMN     "province" TEXT;

-- AlterTable
ALTER TABLE "productions" ADD COLUMN     "country_code" CHAR(2),
ADD COLUMN     "lot_code" TEXT NOT NULL DEFAULT agk_trace_code('LOT'::text);

-- CreateTable
CREATE TABLE "domain_events" (
    "id" TEXT NOT NULL,
    "sequence" BIGSERIAL NOT NULL,
    "type" TEXT NOT NULL,
    "aggregate_type" TEXT NOT NULL,
    "aggregate_id" TEXT NOT NULL,
    "organization_id" TEXT,
    "country_code" CHAR(2),
    "actor_id" UUID,
    "schema_version" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "domain_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "domain_events_sequence_key" ON "domain_events"("sequence");

-- CreateIndex
CREATE INDEX "domain_events_type_sequence_idx" ON "domain_events"("type", "sequence");

-- CreateIndex
CREATE INDEX "domain_events_aggregate_type_aggregate_id_sequence_idx" ON "domain_events"("aggregate_type", "aggregate_id", "sequence");

-- CreateIndex
CREATE INDEX "domain_events_organization_id_sequence_idx" ON "domain_events"("organization_id", "sequence");

-- CreateIndex
CREATE INDEX "organizations_country_code_province_idx" ON "organizations"("country_code", "province");

-- CreateIndex
CREATE UNIQUE INDEX "plots_code_key" ON "plots"("code");

-- CreateIndex
CREATE INDEX "plots_country_code_province_idx" ON "plots"("country_code", "province");

-- CreateIndex
CREATE UNIQUE INDEX "productions_lot_code_key" ON "productions"("lot_code");

-- CreateIndex
CREATE INDEX "productions_country_code_harvested_at_idx" ON "productions"("country_code", "harvested_at");


-- Rétro-remplissage territorial depuis l'exploitation parente
UPDATE "plots" p
SET "country_code" = f."country_code", "province" = f."province"
FROM "farms" f
WHERE p."farm_id" = f."id" AND p."country_code" IS NULL;

UPDATE "productions" pr
SET "country_code" = f."country_code"
FROM "farms" f
WHERE pr."farm_id" = f."id" AND pr."country_code" IS NULL;

-- Défense en profondeur (convention du projet, contrôlée en CI) : RLS activée
-- sans politique ; l'outbox n'est lue que par l'API (rôle de service).
ALTER TABLE "domain_events" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE "domain_events" FROM anon';
    EXECUTE 'REVOKE ALL ON SEQUENCE "domain_events_sequence_seq" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE "domain_events" FROM authenticated';
    EXECUTE 'REVOKE ALL ON SEQUENCE "domain_events_sequence_seq" FROM authenticated';
  END IF;
END $$;
