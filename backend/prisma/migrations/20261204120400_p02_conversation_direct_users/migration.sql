-- P02-MIG-05 (DN-4.4, Q-2, QC-3) — identification individuelle d'une
-- conversation directe. Colonnes facultatives : les conversations existantes
-- restent sans cible, sans attribution artificielle (QC-3).
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "initiator_user_id" UUID;
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "target_user_id" UUID;
