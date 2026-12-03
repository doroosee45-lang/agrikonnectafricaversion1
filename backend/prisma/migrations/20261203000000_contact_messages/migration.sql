-- Contact direct AgriKonnect Africa : messages envoyés sans compte depuis la
-- page publique /contact (Web /public/contact, Mobile /contact).
-- Migration ADDITIVE et IDEMPOTENTE : deux types et une table, rejouables sans
-- erreur. Aucune table existante n'est modifiée.
--
-- Pourquoi une table dédiée : aucune table existante ne convient.
--   - `audit_logs` est un journal immuable, pas une boîte de réception à traiter ;
--   - `notifications` exige un destinataire utilisateur ;
--   - `project_contact_requests` est propre aux projets (hors V1).

-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'contact_subject') THEN
    CREATE TYPE "contact_subject" AS ENUM ('PARTNERSHIP', 'SUPPORT', 'COOPERATIVE_PRODUCER', 'GENERAL_INFORMATION', 'OTHER');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'contact_message_status') THEN
    CREATE TYPE "contact_message_status" AS ENUM ('NEW', 'READ', 'ARCHIVED');
  END IF;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "contact_messages" (
    "id" UUID NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(30),
    "subject" "contact_subject" NOT NULL,
    "message" TEXT NOT NULL,
    "locale" VARCHAR(5),
    "status" "contact_message_status" NOT NULL DEFAULT 'NEW',
    "handled_by_id" UUID,
    "handled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "contact_messages_status_created_at_idx" ON "contact_messages"("status", "created_at");

-- Défense en profondeur (convention du projet, contrôlée en CI) : RLS activée
-- sans politique ; aucun privilège pour anon/authenticated (données personnelles
-- de visiteurs). Seule l'API, avec le rôle de service, lit et écrit cette table.
ALTER TABLE "contact_messages" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE "contact_messages" FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE "contact_messages" FROM authenticated';
  END IF;
END $$;
