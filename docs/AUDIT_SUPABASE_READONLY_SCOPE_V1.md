# Audit Supabase en lecture seule (D7) : périmètre, protections et blocage

**Décision D7 :** audit élargi autorisé, strictement en lecture seule.

**Statut au 27/11/2026 : BLOQUÉ, autorisation ou accès adapté manquant.** Aucune connexion au Supabase réel n'a été établie pendant ce mandat, et aucune requête n'a été exécutée. Le document `PREUVES_AUDIT_SUPABASE_READONLY_V1.md` **n'est pas créé** : aucun audit réel n'a eu lieu.

---

## 1. Motif du blocage (§4.2 du mandat)

Les seuls accès disponibles dans l'environnement local sont **fortement privilégiés** :

| Accès | Rôle constaté | Droits |
|---|---|---|
| `DATABASE_URL` | Rôle **`postgres`** (préfixe du nom d'utilisateur), pooler de transaction Supabase, port 6543 | Propriétaire des objets du schéma `public` : **écriture possible** |
| `DIRECT_URL` | Rôle **`postgres`**, pooler de session, port 5432 | Idem |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé de service | Contourne la RLS, administre Auth et Storage : **écriture possible** |

**Méthode de constat :** lecture locale du seul **nom d'utilisateur** des URL et de la **présence** des clés. Aucun mot de passe ni aucune clé n'a été lu, affiché ou transmis, et aucune connexion n'a été ouverte.

Le mandat interdit d'improviser un audit avec un secret qui permet d'écrire. Le seul garde-fou serait alors une transaction `READ ONLY` choisie par le client, et ce n'est pas une garantie : un rôle `postgres` peut l'annuler.

**Remarque de transparence :** lors d'un lot précédent, les lectures **L1 et L2** (version PostgreSQL, taille de `messages`) ont été exécutées avec la `DIRECT_URL`, en `BEGIN TRANSACTION READ ONLY`, sur autorisation explicite de ce lot. Ce mandat-ci pose une règle plus stricte, qui exclut cet accès.

**Environnement : non identifiable avec certitude.**
- Le `.env` local contient `NODE_ENV=development` et un unique projet Supabase (`*.supabase.co`, `*.pooler.supabase.com`).
- **Rien ne prouve** qu'il s'agit d'un environnement de développement plutôt que de la production : un nom de variable ne suffit pas (§4.1).
- Il n'existe aucun second fichier d'environnement (pas de staging identifiable).

## 2. Accès demandé pour lever le blocage

À créer par le responsable du projet, **pas par l'agent** :

1. **Rôle PostgreSQL d'audit dédié**, par exemple `audit_readonly` :
   - `LOGIN`, mot de passe fort, accès temporaire et révocable ;
   - **révision du 27/11 (mission finale, R-14) : PAS de `pg_read_all_data`.** Ce rôle prédéfini ouvre la lecture de **toutes** les tables, colonnes sensibles comprises (`auth.users.encrypted_password`, jetons, secrets MFA chiffrés, contenu des messages). Il est donc trop large pour cet audit. On accorde à la place **uniquement** :
     - `USAGE` sur un schéma dédié `audit`, et `SELECT` sur les **vues agrégées** listées au §3 bis, créées par le responsable du projet ;
     - `SELECT` sur les catalogues nécessaires (`pg_catalog.pg_class`, `pg_policies`, `information_schema.role_table_grants`, `role_routine_grants`). Ils sont lisibles par défaut ; à vérifier sur le projet ;
     - aucun droit sur `public.*`, `auth.*` ni `storage.objects` en direct ;
   - **aucun** droit d'écriture, ni `pg_write_all_data`, ni appartenance à `postgres`, `service_role` ou `authenticated` ;
   - `ALTER ROLE audit_readonly SET default_transaction_read_only = on` ;
   - `SET statement_timeout = '30s'` au niveau du rôle ;
   - droit de lecture des catalogues (`pg_policies`, `pg_class`, `information_schema`) : il est accordé par défaut ;
   - lecture du schéma `auth` limitée aux colonnes **non sensibles**, par une vue créée par le responsable (par exemple `audit.auth_users_meta` : `id`, `created_at`, `email_confirmed_at IS NOT NULL`, `phone_confirmed_at IS NOT NULL`, `jsonb_object_keys(raw_app_meta_data)`, `jsonb_object_keys(raw_user_meta_data)`), sans `encrypted_password`, jeton ni secret MFA.
2. **Confirmation écrite** de l'identité du projet : référence du projet Supabase, et nature de l'environnement (développement, préproduction ou production).
3. **Storage** : la liste des compartiments et de leurs politiques est lisible par des requêtes SQL sur `storage.buckets` et sur `pg_policies` (schéma `storage`), avec le même rôle. **Aucun accès par la clé de service.**
4. **GoTrue** (sessions, rafraîchissement, révocation) : l'**observation** du comportement réel demande des actions qui **écrivent**, comme ouvrir puis révoquer une session. Elles sont interdites par D7 et ne peuvent pas être faites en lecture seule. **À réaliser en préproduction, sur un projet de test**, avec une autorisation distincte.

## 3 bis. Vues agrégées à créer par le responsable (proposition, NON créées)

| Vue (schéma `audit`) | Contenu exposé | Exclu |
|---|---|---|
| `audit.comptes_resume` | Comptages par `profiles.status`, `deleted_at IS NOT NULL` ; nombre d'utilisateurs Auth sans profil et de profils sans utilisateur Auth | Identifiants, e-mails, noms |
| `audit.auth_metadonnees` | Comptages par **présence** de clés (`accountType` dans `app_metadata`, `firstName`, `lastName`, `countryCode` dans `user_metadata`), par confirmation d'adresse ou de téléphone | Valeurs des métadonnées, mot de passe, jetons |
| `audit.recuperations` | Comptages des actions `auth.profile.*` et `auth.recovery.*` dans `audit_logs` | `newValue`, acteurs |
| `audit.groupes` | Nombre de conversations `GROUP` dont `participantOrgIds` contient un doublon ; distribution du nombre de membres | Noms, membres |
| `audit.storage_buckets` | `id`, `public`, `file_size_limit`, `allowed_mime_types` de `storage.buckets` | Objets, chemins, contenus |

Ces vues sont définies avec `SECURITY INVOKER` désactivé, c'est-à-dire avec les droits du propriétaire. Leur texte SQL est relu avant création, et chaque vue ne renvoie **que des agrégats**.

## 3. Périmètre de l'audit, une fois l'accès obtenu

| Catégorie | Tables et vues | Données collectées | Données EXCLUES |
|---|---|---|---|
| Auth et profils | `audit.auth_users_meta` (vue), `public.profiles` (`id`, `status`, `deleted_at`, `created_at`) | **Comptages** : orphelins Auth, profils sans Auth, répartition des statuts, présence des clés de métadonnées (sans valeurs) | E-mail, téléphone, nom, mot de passe, jetons, codes MFA, sessions |
| Cohérence | `memberships`, `organizations`, `cooperatives`, `conversations` (type `GROUP`), `audit_logs` (actions `auth.*` uniquement) | Comptages : adhésions sans organisation, organisations sans créateur, groupes avec membres en double, comptes `RECOVERY_PENDING`, traces de récupération | Contenu des messages, noms d'organisations, valeurs d'audit |
| RLS | `pg_class.relrowsecurity` et `relforcerowsecurity`, `pg_policies` (`permissive`, `roles`, `cmd`, `qual`, `with_check`) | Définitions **complètes** des politiques des schémas `public` et `storage` | — |
| PostgREST | `information_schema.role_table_grants` et `role_routine_grants` pour `anon` et `authenticated` ; vues exposées | Droits effectifs, par table et par opération | — |
| Storage | `storage.buckets` (`id`, `public`, `file_size_limit`, `allowed_mime_types`), politiques `storage.objects` | Compartiments publics ou privés, politiques | Noms et contenus des fichiers |
| Version | `SHOW server_version` | Version | — |

**Requêtes prévues :**
- les blocs L1 à L4 de `backend/docs/LECTURES_SUPABASE_A_AUTORISER_V1.md`, syntaxe vérifiée sur le banc ;
- plus les comptages ci-dessus, chacun en `BEGIN TRANSACTION READ ONLY; SET LOCAL statement_timeout = '30s'; … ROLLBACK;`.

**Aucune requête ne renvoie de ligne nominative** : agrégats, comptages et définitions de schéma uniquement.

**Analyse prévue des politiques RLS :**
- conditions `USING` et `WITH CHECK` lues ligne à ligne ;
- recherche des politiques `permissive` sans condition (`qual` absent ou `true`) ;
- recherche des politiques visant `anon` ou `authenticated` sur des tables métier.

Une politique n'est jamais déclarée sûre du seul fait qu'elle existe.

## 4. Protections contre l'écriture accidentelle

1. Rôle `default_transaction_read_only = on`, vérifié par `SHOW transaction_read_only` en tête de session : **arrêt si `off`**.
2. Chaque bloc s'ouvre par `BEGIN TRANSACTION READ ONLY` et se ferme par `ROLLBACK`.
3. Avant exécution, une liste noire syntaxique est appliquée au texte des requêtes : `INSERT`, `UPDATE`, `DELETE`, `UPSERT`, `MERGE`, `TRUNCATE`, `ALTER`, `DROP`, `CREATE`, `GRANT`, `REVOKE`, `COPY … FROM`, `CALL`, `DO`, `SELECT … FOR UPDATE`, `pg_terminate_backend`, `set_config`. **Arrêt si une correspondance est trouvée.**
4. Délai maximal par instruction de 30 s ; aucune boucle ni pagination large.
5. Pas d'appel à l'API Auth ni à l'API Storage par la clé de service.

## 5. Restitution des preuves

Les preuves seront consignées dans `PREUVES_AUDIT_SUPABASE_READONLY_V1.md`, créé **seulement après** un audit réel :
- requêtes exactes ;
- horodatage ;
- version ;
- rôle et `transaction_read_only = on` constaté ;
- résultats **agrégés** ;
- divergences ;
- limites.

**Preuve de non-écriture :** le rôle ne permet pas d'écrire, et les requêtes et leur journal sont joints. Le journal Postgres côté Supabase n'est pas accessible à l'agent : l'absence d'écriture **ne peut pas être prouvée au-delà** de ces garanties.

## 6. Conditions d'arrêt

L'audit s'arrête immédiatement dans les cas suivants :
- rôle non en lecture seule ;
- projet non confirmé ;
- requête refusée par la liste noire ;
- erreur de droits suggérant un rôle mal configuré ;
- lecture d'une donnée nominative non prévue ;
- délai dépassé de façon répétée ;
- tout doute sur l'environnement.

## 7. Limites qui resteront, même avec l'accès

- Le comportement **réel** de GoTrue (révocation `global` ou `local`, `getUser` après révocation, rafraîchissement d'un compte bloqué) ne peut pas être vérifié en lecture seule.
- Les accès PostgREST et Storage **effectifs** d'un jeton `authenticated` ne se déduisent qu'en partie des droits et des politiques. Une vérification dynamique, c'est-à-dire des requêtes avec un vrai jeton, demande un projet de test.
- PgBouncer : la configuration du pooler Supabase n'est pas lisible en SQL.
