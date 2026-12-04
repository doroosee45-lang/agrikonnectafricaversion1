-- P02-MIG-01 (R-6, D-3) — statut ESCALATED : transmission d'un signalement à
-- un administrateur. Migration isolée : la nouvelle valeur d'énumération doit
-- être validée avant toute utilisation (index partiel P02-MIG-03).
ALTER TYPE "ReportStatus" ADD VALUE IF NOT EXISTS 'ESCALATED';
