-- P02-MIG-03 (DC-B5, DN-5) — un seul signalement ouvert par déclarant et par
-- message, garanti par la base même en cas de requêtes concurrentes.
-- Index partiel : les signalements clos n'empêchent pas un nouveau signalement,
-- et plusieurs déclarants peuvent signaler le même message (QC-12).
CREATE UNIQUE INDEX IF NOT EXISTS "reports_message_open_reporter_subject_key"
  ON "reports"("reporter_id", "subject_id")
  WHERE "subject_type" = 'MESSAGE'
    AND "status" IN ('OPEN', 'REVIEWING', 'ESCALATED');
