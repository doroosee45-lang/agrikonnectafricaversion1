# Audit backend V1 — Rapport complémentaire : base de données

- **Date :** 2026-12-02
- **Complète :** `AUDIT_BACKEND_V1_2026-12-02.md`, réserves P0 (§4.1, §5.1)
- **Autorisation :** vérifications en lecture seule de la base de production V1, accordée le 2026-12-02. Elle n'autorise ni correction ni déploiement.

---

## 0. Garanties de lecture seule

**Connexion**
- Connexion unique via `DIRECT_URL` de `backend/.env`, avec le rôle `postgres` (le même que l'API, voir §3).

**Protections actives**
- Option de session `default_transaction_read_only=on`.
- Transaction explicite `BEGIN TRANSACTION READ ONLY`, vérifiée côté serveur : `transaction_read_only = on`.
- Chaque requête isolée dans un `SAVEPOINT`, et `ROLLBACK` final systématique.
- `statement_timeout = 20 s`.

**Ce qui n'a pas été fait**
- Aucune commande `prisma migrate`, aucune commande Render ou Supabase CLI, aucune modification de variable, de code, de configuration ou de données.
- Côté production, uniquement des `GET` anonymes sur des routes publiques.

**Informations affichées**
- Comptages, noms de tables et colonnes, noms de migrations.
- Aucune URL, aucun secret, aucune donnée personnelle. La référence du projet Supabase est masquée : `uatx***`.

**Incident sans effet**
- Une première exécution s'est arrêtée sur une requête mal écrite (colonne `crops.is_active` inexistante).
- La transaction en lecture seule a été annulée : aucune donnée n'a été lue en dehors de ce qui est rapporté ici, et rien n'a été écrit.

**Scripts utilisés** (dossier temporaire de la session, hors dépôt) : `verif-prod-lecture.mjs`, `verif-fonctions.mjs`.

---

## 1. Résultat principal : la base de `backend/.env` n'est pas celle de la production

### 1.1 Base accessible depuis le dépôt

- Projet Supabase `uatx***`.
- `DATABASE_URL` : pooler en mode transaction (port 6543) avec `pgbouncer` et `connection_limit`.
- `DIRECT_URL` : port 5432, schéma `public`.
- PostgreSQL 17.12.
- C'est **le seul** projet Supabase référencé dans le dépôt (3 occurrences, toutes `uatx***`).

### 1.2 Comparaison des empreintes

| Indicateur | API de production (GET anonyme) | Base `uatx***` (lecture SQL) | Filtre appliqué par le code |
|---|---|---|---|
| Articles de blog publiés | **1** (`/public/blog-posts`, `total: 1`) | **0** (0 article au total) | `status = 'PUBLISHED'` |
| Cultures du référentiel | **0** (`/crops`, `total: 0`) | **10** (toutes `VALIDATED`, non supprimées) | `deleted_at IS NULL` |
| Fermes publiques | 0 | 2 fermes actives (visibilité non comparée) | — |
| Pays exposés | 0 | 2 (`PLANNED`, `PILOT`) | Non discriminant |

### 1.3 Conclusion

- La production affiche un article publié alors que la base `uatx***` ne contient **aucun** article.
- La production n'expose aucune culture alors que la base en contient 10 publiables.
- Ces écarts sont inconciliables avec une base commune. **Confiance élevée : l'API Render de production utilise une autre base que `uatx***`.**
- Cela recoupe le constat C1 du rapport principal : la production exécute un code antérieur au 2026-11-24.

### 1.4 Ce qui n'a pas pu être fait

- La base réelle de production **n'a pas pu être identifiée**.
- Sa `DATABASE_URL` n'est saisie que dans le tableau de bord Render (`sync: false` dans `render.yaml`).
- Ce poste n'a aucun accès Render (ni CLI, ni clé d'API), et le dépôt ne référence aucun autre projet Supabase.
- **Les vérifications §2 et §3 portent donc sur la base `uatx***`, désignée le 2026-12-01 comme base V1 cible, et non sur la base de production actuelle.**

---

## 2. Base V1 cible (`uatx***`) : migrations et socle

### 2.1 Migrations Prisma (`_prisma_migrations`)

| Mesure | Valeur |
|---|---|
| Migrations dans le dépôt | 27 |
| Lignes dans `_prisma_migrations` | 26, toutes terminées |
| Migrations échouées ou annulées | 0 |
| Migrations en base inconnues du dépôt | 0 |
| Dernière migration appliquée | `20261201000000_socle_v1_consolidation` |
| **Migration manquante** | **`20260919000000_v1_form_parity`** |

**Écart E-DB1 — migration antidatée non appliquée**

- `20260919000000_v1_form_parity` a été **ajoutée le 2026-12-01 à 21:26** (commit `2c0fa38`, « feat: finish V1 web and mobile parity »), avec un horodatage antidaté au 19/09/2026. Elle s'insère donc au milieu d'une chaîne déjà appliquée.
- Son SQL est idempotent : `ADD COLUMN IF NOT EXISTS`, `ADD VALUE IF NOT EXISTS`.
- Elle ajoute :
  - 3 valeurs à l'énumération `PlotStatus` (`ACTIVE`, `PREPARATION`, `ARCHIVED`) ;
  - `farms.farm_type`, `farms.manager_name`, `farms.photos` ;
  - `plots.soil_type`, `plots.description` ;
  - `productions.losses_quantity`, `productions.observations`.

### 2.2 Dérive entre le client Prisma de `main` et la base

- Comparaison entre les modèles du client Prisma (111 modèles) et `information_schema.columns`.
- Aucune table manquante, aucune table hors schéma.
- **7 colonnes attendues par le client Prisma sont absentes de la base** : exactement celles de `v1_form_parity`.
  - `farms.farm_type`, `farms.manager_name`, `farms.photos`
  - `plots.soil_type`, `plots.description`
  - `productions.losses_quantity`, `productions.observations`

**Conséquence (déduite, non exécutée).**
- Prisma sélectionne toutes les colonnes scalaires par défaut.
- Le code actuel de `main`, branché sur cette base en l'état, échouerait donc sur **toutes** les lectures et écritures de fermes, parcelles et récoltes : erreur Prisma P2022 « colonne inexistante », classée en 500 par le gestionnaire d'erreurs.
- `test:v1` ne le détecte pas : son PostgreSQL embarqué applique toujours la chaîne complète.

### 2.3 Socle V1 (`socle_v1_consolidation`) : présent et conforme

| Élément | État |
|---|---|
| `domain_events` (id, sequence `BIGSERIAL`, type, aggregate_type, aggregate_id, organization_id, payload `jsonb`, occurred_at) | Présent, types et contraintes conformes |
| `plots.code` | `text NOT NULL`, défaut `agk_trace_code(…)` |
| `plots.country_code`, `plots.province` | Présents |
| `productions.lot_code` | `text NOT NULL`, défaut `agk_trace_code(…)` |
| `productions.country_code` | Présent |
| `organizations.currency`, `organizations.province` | Présents |
| Index `plots_code_key`, `productions_lot_code_key`, `domain_events_sequence_key` + 3 index d'outbox | 6/6 présents |
| Fonction `agk_trace_code` | Présente |
| Qualité des données | 0 parcelle sans code ou hors format `PLT-` · 0 récolte sans lot ou hors format `LOT-` |
| Outbox | 7 événements |

### 2.4 Hors périmètre V1 présent en base

- Tables Academia : `academic_affiliations`, `academic_institutions`, `academic_profiles`, `academic_units`. La migration `academia_foundations`, qui relève de la V2, est **appliquée**.
- Les 111 modèles du schéma, V2 à V5 compris, existent en base. Les tables existent, elles n'ont pas été inspectées.

---

## 3. RLS et droits (base `uatx***`)

| Contrôle | Résultat |
|---|---|
| Tables `public` | 112 (111 modèles + `_prisma_migrations`) |
| RLS activée | **112 / 112**, aucune table sans RLS |
| 30 tables V1 vérifiées une à une (identité, organisations, fermes, parcelles, récoltes, coopératives, médias, KYC, audit, outbox, messagerie, appels, push, MFA, OTP, idempotence, sols, paramètres) | Toutes présentes, toutes avec RLS |
| Politiques RLS (`pg_policies`) | **0** : aucun accès par les rôles d'API Supabase (refus par défaut) |
| Droits de table pour `anon` / `authenticated` | **0** |
| Droits de séquence pour `anon` / `authenticated` | **0** |
| Privilèges par défaut de `postgres` sur `public` (tables, séquences) | Sans `anon` ni `authenticated` |
| Publication Realtime sur `public` | 0 table |
| Propriétaire des tables | `postgres` |
| Rôle utilisé par la connexion | `postgres`, avec **`rolbypassrls = true`** |

**Écarts et observations**

- **O-DB1 — Rôle de l'API.**
  - L'API se connecte avec `postgres`, qui contourne la RLS.
  - L'isolation entre organisations repose donc **entièrement** sur le code (§1 du rapport principal : vérifiée). La RLS ne protège que l'accès direct par l'API REST de Supabase, et cet accès est verrouillé.
  - C'est conforme à la conception actuelle, mais ce n'est pas une défense en profondeur côté base.
- **O-DB2 — Fonctions exécutables par `anon` / `authenticated`** (le schéma `public` est accessible à ces rôles en `USAGE`) :
  - `agk_trace_code(text)` : sans `SECURITY DEFINER`, aucun accès aux données, génère un code aléatoire. Elle est appelable par l'API REST Supabase. **Impact négligeable.**
  - `rls_auto_enable()` : `SECURITY DEFINER`, mais de type `event_trigger`, rattachée au déclencheur `ensure_rls` (`ddl_command_end`, actif). PostgreSQL interdit l'appel direct d'une fonction de déclencheur. C'est d'ailleurs ce mécanisme qui **active automatiquement la RLS** sur toute nouvelle table. **Pas de risque**, mais le droit `EXECUTE` est superflu.
  - Cause : les privilèges par défaut de `postgres` sur les **fonctions** de `public` accordent encore `EXECUTE` à `anon` et `authenticated`. La migration `revoke_anon_authenticated_grants` ne traite que les tables et les séquences.
- **O-DB3 — Données présentes.**
  - La base contient 9 profils et 2 fermes actives.
  - La note du 2026-12-01 indiquait « aucun utilisateur ». Ce sont probablement des comptes de recette (`backend/scripts/seed-v1-pilote-rdc.mjs`, non versionné), **non vérifié** : aucune donnée personnelle n'a été lue.

---

## 4. Réserves restantes

1. **Identité de la base de production (bloquant).**
   - Seule la `DATABASE_URL` du service Render `agrikonnect-api` permet de conclure.
   - Il suffit de relever, sans le secret, l'**hôte et les 4 premiers caractères de la référence du projet**, puis de les comparer à `uatx***`.
2. **État de la base de production.**
   - Migrations, socle, RLS et droits restent **non vérifiés**.
   - L'API de production exécute un code antérieur au 24/11 : sa base ne contient vraisemblablement ni `domain_events` ni `plots.code`. C'est une hypothèse.
3. **Variables Render** non vérifiées : `MFA_ENCRYPTION_KEY`, `SETTINGS_SECRET_KEY`, `INTEGRATION_SERVICE_TOKENS`, `CALLS_ENABLED`, `REALTIME_ENABLED`.
4. **Projet Supabase Auth de la production.**
   - Si la production utilise un autre projet, les comptes de production ne sont pas ceux de `uatx***`.
   - Toute bascule de base impliquerait une migration des **utilisateurs** (Auth), pas seulement des tables.

---

## 5. Recommandation de suite

Ordre proposé. Chaque étape demande ton accord explicite.

1. **Identifier la base de production.**
   - Relever l'hôte et la référence masquée de `DATABASE_URL` dans Render (§4.1).
   - Si c'est un autre projet, m'autoriser la **même vérification en lecture seule** sur cette base, avec une `DATABASE_URL` fournie hors dépôt.
2. **Décider de la cible du déploiement V1.**
   - Mettre à niveau la base de production existante (données réelles conservées), **ou** basculer sur `uatx***`, ce qui suppose de reprendre les utilisateurs et les données.
   - Cette décision métier conditionne tout le reste.
3. **Avant tout déploiement de `main`, sur la base cible retenue :**
   - appliquer `20260919000000_v1_form_parity` (idempotente) et toute migration manquante ;
   - statuer sur `academia_foundations` (V2) ;
   - contrôler l'absence de dérive (même méthode qu'au §2.2) ;
   - vérifier les variables Render.
4. **Corrections P0/P1 du rapport principal** (limiteur d'authentification, dépendances vulnérables, transactions sur les rôles et le KYC) : à autoriser séparément.
5. **Hygiène base, après autorisation.**
   - Révoquer `EXECUTE` par défaut sur les fonctions de `public` pour `anon`/`authenticated` (O-DB2).
   - Ajouter un contrôle automatique « dérive entre client Prisma et base cible » avant chaque déploiement, pour que E-DB1 ne puisse pas se reproduire.

---

## Annexe — Preuves

| Vérification | Source | Résultat |
|---|---|---|
| Session en lecture seule | `current_setting('transaction_read_only')` | `on` |
| Rôle | `current_user`, `pg_roles.rolbypassrls` | `postgres`, `true` |
| Migrations | `_prisma_migrations` comparée à `prisma/migrations/` | 26/27, manquante : `v1_form_parity` |
| Historique de la migration manquante | `git log --diff-filter=A` | Ajoutée par `2c0fa38`, le 2026-12-01 21:26 |
| Dérive | Modèles du client Prisma comparés à `information_schema.columns` | 7 colonnes absentes |
| Socle | `information_schema.columns`, `pg_indexes`, `pg_proc` | Conforme |
| RLS | `pg_class.relrowsecurity` | 112/112 |
| Droits | `role_table_grants`, `usage_privileges`, `pg_default_acl` | 0 droit `anon`/`authenticated` sur tables et séquences |
| Fonctions | `has_function_privilege`, `pg_event_trigger` | 2 exécutables, sans risque |
| Empreinte production | `GET /public/blog-posts`, `/crops`, `/public/farms`, `/countries` | 1 / 0 / 0 / 0 |
| Empreinte `uatx***` | Comptages SQL | 0 article, 10 cultures, 2 fermes, 2 pays |
