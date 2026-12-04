-- P02-MIG-02 (DC-B3, R-7, QC-18) — instantané du message signalé.
-- Colonne facultative : les signalements existants et ceux d'autres sujets
-- n'ont pas de preuve. Aucune donnée n'est réécrite.
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "evidence" JSONB;
