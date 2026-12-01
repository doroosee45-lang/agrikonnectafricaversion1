# Lectures Supabase à autoriser : stabilisation V1

**Statut au 27/11/2026 :**

| Lecture | Statut |
|---|---|
| L1, et L2 sans `count(*)` | **Exécutées sur Supabase**, sur votre autorisation explicite. Résultats au §R. |
| `count(*)` exact (L2-bis) | **Non exécuté** : autorisation distincte requise |
| L3 et L4 | **Non exécutées** |

**Garanties de forme :**
- chaque bloc s'ouvre par `BEGIN TRANSACTION READ ONLY` et se ferme par `ROLLBACK` : PostgreSQL refuse alors toute écriture, même par erreur ;
- `SET LOCAL statement_timeout` borne la durée de chaque instruction ;
- aucune requête ne prend de verrou au-delà de `ACCESS SHARE` ;
- aucune requête ne renvoie de mot de passe, de jeton ni de secret. Les adresses e-mail des comptes orphelins sont renvoyées, parce que le support en a besoin : **le résultat est confidentiel** et ne doit pas être versé au dépôt.

**Exécution proposée :** console SQL Supabase, ou `psql` avec la `DIRECT_URL` (pas le pooler). Le résultat est conservé **hors du dépôt**.

---

## L1. Version PostgreSQL (prérequis S2 : ≥ 13)

```sql
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '5s';
SHOW server_version;
SELECT current_setting('server_version_num')::int AS version_num;
ROLLBACK;
```

## L2. Taille et nombre de lignes de `public.messages` (étude S2)

```sql
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '60s';
-- Estimations instantanées (statistiques) : aucun parcours de la table.
SELECT reltuples::bigint AS lignes_estimees FROM pg_class WHERE oid = 'public.messages'::regclass;
SELECT n_live_tup, last_analyze, last_autoanalyze FROM pg_stat_user_tables WHERE relid = 'public.messages'::regclass;
SELECT pg_size_pretty(pg_relation_size('public.messages'))        AS table_seule,
       pg_size_pretty(pg_indexes_size('public.messages'))         AS index,
       pg_size_pretty(pg_total_relation_size('public.messages'))  AS total;
ROLLBACK;
```

**L2-bis, autorisation distincte requise et non exécuté :** `SELECT count(*) FROM public.messages;`. Cette requête parcourt la table.

## L3. Inventaire des comptes orphelins (TX-1)

**Option recommandée : script en lecture seule déjà livré.** Il utilise `admin.listUsers` et `findMany`, et n'écrit rien :

```bash
cd backend && node scripts/reconcilier-comptes.mjs > <hors-du-dépôt>/rapport-comptes.json
```

Il produit les listes `orphelinsAuth` (avec `typeOrigine`), `orphelinsApplicatifs`, `compensationsEchouees` et `recuperationsEnAttente`.

**Option SQL équivalente**, si la connexion directe a accès au schéma `auth` :

```sql
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '30s';
-- Utilisateurs Supabase sans profil applicatif, avec le type de compte écrit par le serveur (null = récupération contrôlée)
SELECT u.id, u.email, u.created_at,
       u.raw_app_meta_data -> 'agrikonnect_registration' ->> 'accountType' AS type_origine
FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL ORDER BY u.created_at;
-- Profils sans utilisateur Supabase (hors comptes supprimés)
SELECT p.id, p.email, p.status, p.created_at
FROM public.profiles p LEFT JOIN auth.users u ON u.id = p.id
WHERE u.id IS NULL AND p.status <> 'DELETED' ORDER BY p.created_at;
-- Échecs de compensation journalisés
SELECT resource_id, created_at, new_value ->> 'accountType' AS type_demande
FROM public.audit_logs WHERE action = 'auth.register.compensation_failed' ORDER BY created_at DESC;
-- Comptes déjà en récupération contrôlée
SELECT id, email, created_at FROM public.profiles WHERE status = 'RECOVERY_PENDING';
ROLLBACK;
```

**Aucune réparation** n'est tirée de ce rapport sans une autorisation distincte.

## L4. Comparaison exhaustive des objets M1 (`20261125000000_academia_foundations`)

But : savoir, objet par objet, si M1 est absente, partiellement présente (par exemple après un `prisma db push`) ou complète. Selon le résultat, elle sera **appliquée** ou **déclarée appliquée** (`migrate resolve --applied`), **sur décision**.

```sql
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '30s';

-- 4.1 Historique Prisma
SELECT migration_name, finished_at, rolled_back_at, applied_steps_count
FROM _prisma_migrations ORDER BY started_at;

-- 4.2 Types énumérés et valeurs (attendu ci-dessous)
SELECT t.typname, e.enumlabel, e.enumsortorder
FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
JOIN pg_namespace n ON n.oid = t.typnamespace AND n.nspname = 'public'
WHERE t.typname IN ('AcademicInstitutionKind','AcademicUnitKind','AcademicAffiliationStatus',
                    'AcademicProfileVisibility','AcademicContactPolicy','OrgType','Role')
ORDER BY t.typname, e.enumsortorder;

-- 4.3 Tables, colonnes, types, nullité, valeurs par défaut
SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name LIKE 'academic\_%' ESCAPE '\'
ORDER BY table_name, ordinal_position;

-- 4.4 Index (nom et définition complète)
SELECT tablename, indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' AND tablename LIKE 'academic\_%' ESCAPE '\' ORDER BY tablename, indexname;

-- 4.5 Contraintes et leur définition. contype : p = primaire, f = étrangère, u = unique ;
--     n = NOT NULL (listées à partir de PostgreSQL 18 seulement : à ignorer pour la comparaison)
SELECT conrelid::regclass::text AS table_name, conname, contype::text, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
  AND conrelid <> 0
  AND conrelid::regclass::text LIKE 'academic\_%' ESCAPE '\'
ORDER BY 1, 2;

-- 4.6 RLS activée et politiques
SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND relname LIKE 'academic\_%' ESCAPE '\' ORDER BY relname;
-- Définitions complètes des politiques (attendu : aucune ligne, M1 n'en crée pas)
SELECT tablename, policyname, permissive, cmd, roles::text[] AS roles,
       qual AS condition_using, with_check AS condition_with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename LIKE 'academic\_%' ESCAPE '\'
ORDER BY tablename, policyname;

-- 4.7 Privilèges restants de anon / authenticated (attendu : aucun)
SELECT table_name, grantee, privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name LIKE 'academic\_%' ESCAPE '\'
  AND grantee IN ('anon', 'authenticated');

ROLLBACK;
```

**Attendu si M1 est complète** (source : `prisma/migrations/20261125000000_academia_foundations/migration.sql`) :

| Objet | Attendu |
|---|---|
| `AcademicInstitutionKind` | UNIVERSITY, INSTITUTE, SCHOOL, RESEARCH_CENTER |
| `AcademicUnitKind` | FACULTY, DEPARTMENT, LABORATORY, RESEARCH_CENTER |
| `AcademicAffiliationStatus` | PENDING, VERIFIED, REJECTED, SUSPENDED, ENDED |
| `AcademicProfileVisibility` | PUBLIC, MEMBERS, PRIVATE |
| `AcademicContactPolicy` | EVERYONE, VERIFIED_MEMBERS, NOBODY |
| `OrgType` (valeurs ajoutées) | UNIVERSITY, RESEARCH_CENTER |
| `Role` (valeurs ajoutées) | STUDENT, PROFESSOR, RESEARCHER, UNIVERSITY_ADMIN, LIBRARIAN, ACADEMIA_ADMIN |
| Tables | `academic_institutions`, `academic_units`, `academic_profiles`, `academic_affiliations` |
| Colonnes | 57 au total, à comparer une à une aux lignes 56 à 135 de la migration (type, nullité, défaut) |
| Index | 11 : `academic_institutions_organization_id_key` (unique), `academic_institutions_kind_idx`, `academic_institutions_city_idx`, `academic_institutions_latitude_longitude_idx`, `academic_units_institution_id_kind_idx`, `academic_units_parent_id_idx`, `academic_profiles_user_id_key` (unique), `academic_profiles_visibility_idx`, `academic_affiliations_organization_id_status_created_at_idx`, `academic_affiliations_user_id_status_idx`, `academic_affiliations_unit_id_idx`, plus les 4 clés primaires |
| Clés étrangères | 7 : `academic_institutions_organization_id_fkey`, `academic_units_institution_id_fkey`, `academic_units_parent_id_fkey`, `academic_profiles_user_id_fkey`, `academic_affiliations_user_id_fkey`, `academic_affiliations_organization_id_fkey`, `academic_affiliations_unit_id_fkey` |
| RLS | activée sur les 4 tables, sans politique (accès par le Backend uniquement) |
| Privilèges `anon` / `authenticated` | aucun |

**Contrôle de forme :** ces requêtes ont été exécutées sur le PostgreSQL 18.4 du **banc** (pas Supabase), dans une transaction en lecture seule. L4 y renvoie 57 colonnes, 15 index (11 + 4 clés primaires), RLS sur les 4 tables, aucune politique et aucun privilège `anon` / `authenticated`. Sur le banc, L3 échoue (pas de schéma `auth`), ce qui est attendu.

**Règle de décision proposée :**
- tout présent et identique → `migrate resolve --applied` ;
- rien de présent → application de M1 ;
- présence partielle → **ni l'un ni l'autre** : rapport d'écart et décision. `ALTER TYPE … ADD VALUE` n'est pas annulable.

---

## Interdits rappelés

Aucune écriture, aucune migration ni résolution de migration, aucun nettoyage, aucune réparation et aucune activation, quel que soit le résultat de ces lectures.

---

## R. Résultats de L1 et L2 (Supabase réel, 27/11/2026)

**Conditions d'exécution :**
- script `scratchpad/sondes/supabase-l1-l2.mjs`, client `pg`, connexion `DIRECT_URL` (pooler de session de Supabase, port 5432) ;
- `BEGIN TRANSACTION READ ONLY`, avec `transaction_read_only = on` vérifié, puis `ROLLBACK` ;
- aucune donnée applicative lue, aucun `count(*)`.

| Mesure | Valeur |
|---|---|
| Version PostgreSQL | **17.11** (`server_version_num` = 170011). Prérequis S2 (≥ 13) satisfait. |
| `messages`, table seule | 8192 bytes |
| `messages`, index | 32 kB |
| `messages`, total | 48 kB |
| `pg_class.reltuples` | -1 : table **jamais analysée**, aucune estimation disponible par ce biais |
| `pg_stat_user_tables.n_live_tup` | **16** (statistique du collecteur, approximative) |
| `last_analyze` / `last_autoanalyze` | `null` / `null` |

**Lecture complémentaire, signalée :** `n_live_tup` n'était pas cité mot pour mot dans L2. C'est une statistique, pas un comptage. Je l'ai lue parce que `reltuples` ne donnait aucune estimation.

**Conséquence pour S2 (ANALYSÉ) :** une table d'une page (8 Ko) ne rend aucun coût de migration mesurable aujourd'hui. Le risque principal reste le verrou (`lock_timeout`), pas la durée.
