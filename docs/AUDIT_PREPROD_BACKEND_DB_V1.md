# Audit pré-production V1 — Backend et base de données

Date : 2026-12-03 · Commit audité : `508333b` (branche `main`) · Phase 1 : backend et base de données.

Cet audit vérifie le code réel (`backend/src`, `backend/prisma`, `backend/scripts`) et la base Supabase configurée. Les anciens rapports de `docs/` n'ont pas servi de source.

Aucun fichier applicatif n'a été modifié. Ce rapport est le seul fichier ajouté au dépôt.

---

## 0. Méthode et limites

| Volet | Méthode | Preuve |
|---|---|---|
| Architecture | Lecture de `app.js`, `server.js`, `routes/index.js`, `jobs/index.js` et des 26 fichiers `*.routes.js` | Références `fichier:ligne` ci-dessous |
| Injections | Recherche exhaustive de `$queryRawUnsafe`, `$executeRawUnsafe`, `Prisma.raw`, `$queryRaw`, `child_process`, `eval`, `new Function` et des analyseurs XML | 17 occurrences de SQL brut, toutes lues |
| Atomicité | Script d'analyse : appels `audit()` / `auditAs()` sans client transactionnel (`db: tx`) | 54 emplacements (annexe A) ; échantillon de 15 vérifié à la main |
| Sécurité dynamique | Instance réelle de l'API sur PostgreSQL embarqué (chaîne complète des 28 migrations), via le harnais e2e du dépôt | Résultats en §4.3 |
| Base réelle | Requêtes sur Supabase dans une transaction `BEGIN READ ONLY`, puis `prisma migrate status` et `prisma migrate diff --from-url … --to-schema-datamodel` | Résultats en §3 |
| Performance | 100 à 200 requêtes séquentielles par endpoint sur l'instance locale, comptage des requêtes SQL par appel (`$use` Prisma), mesure de l'aller-retour réel vers Supabase Auth et le pooler | Résultats en §4 |
| Dépendances | `npm audit --omit=dev` (backend) | §2, H-03 |

**Limites, à connaître avant de lire les chiffres :**
- **Volumes mesurés en local.** Les mesures de latence portent sur PostgreSQL embarqué et un faux Supabase Auth, en local. Elles ne contiennent donc **ni** la latence réseau vers Supabase **ni** celle de Render.
  - Les coûts réseau ont été mesurés à part (§4.2), depuis le poste d'audit.
  - La latence de production en est **déduite**, pas mesurée.
- **Aucun test de charge concurrente.** Aucun test de charge multi-clients n'a été lancé : il faut un environnement de préproduction dédié.
- **Base presque vide.** La base réelle contient 9 comptes et quelques dizaines de lignes, donc l'effet des index manquants ne s'y mesure pas encore.
- **Hors code.** La politique de mot de passe de Supabase Auth (réglage du projet, hors code) n'a pas été vérifiée.

---

## 1. Synthèse

| Gravité | Nombre | Constats |
|---|---|---|
| **CRITIQUE** | 0 | Aucune fuite entre tenants, aucune injection exploitable, aucune exécution de code à distance |
| **HAUTE** | 3 | H-01 énumération de comptes · H-02 écriture Marketplace (V2) depuis la V1, non atomique · H-03 `zod` vulnérable |
| **MOYENNE** | 13 | M-01 à M-13 |
| **FAIBLE** | 10 | F-01 à F-10 |
| **CONFORME** | 30 contrôles | §5 |

**Avis global :**
- **Les fondations sont solides.**
  - Isolation des tenants vérifiée dynamiquement (404 sur toutes les tentatives d'IDOR).
  - SQL entièrement paramétré.
  - RLS active sur 113 tables sur 113, et aucun privilège pour `anon` et `authenticated`.
  - Migrations alignées sur la base, sans aucune dérive.
  - Ni N+1 ni absence de pagination sur les listes critiques.
- **Les 3 constats HAUTE et M-01 doivent être corrigés avant la mise en production :**
  - H-01 : le seul vecteur trouvé de fuite de données personnelles à grande échelle ;
  - H-02 : une écriture V2 dans le périmètre V1 ;
  - H-03 : une vulnérabilité connue ;
  - M-01 : la garantie d'audit atomique n'est pas tenue partout.

---

## 2. Constats HAUTE

### H-01 — Énumération de comptes (e-mail / téléphone) par l'import CSV des coopératives — HAUTE
- **Preuves (code) :**
  - [organizations.routes.js:16-22](../backend/src/modules/organizations/organizations.routes.js#L16-L22) : un producteur vérifié peut créer une organisation `COOPERATIVE`.
  - [organizations.service.js:86](../backend/src/modules/organizations/organizations.service.js#L86) : il en devient immédiatement `COOPERATIVE_ADMIN`, sans vérification de la coopérative.
  - [cooperatives.service.js:316-332](../backend/src/modules/cooperatives/cooperatives.service.js#L316-L332) : l'import renvoie, ligne par ligne, `ok` si le compte existe et « Aucun compte AGRIKONNECT pour cet identifiant » sinon, **y compris en essai à blanc** (`dryRun: true`, aucune écriture).
  - Même fuite pour un seul identifiant dans `addMember` ([cooperatives.service.js:178](../backend/src/modules/cooperatives/cooperatives.service.js#L178)).
- **Preuve dynamique :**
  - La création de la coopérative répond 201.
  - L'import en essai à blanc renvoie `ben-audit@agrikonnect.test:ok`, `inconnu-1@exemple.cd:error`, `inconnu-2@exemple.cd:error`.
- **Ampleur :**
  - Un corps de 1 Mo contient environ 40 000 adresses par requête.
  - Seule la limite globale s'applique : 1 000 requêtes / 15 min / IP.
- **Impact :** n'importe quel compte vérifié peut savoir quelles adresses e-mail et quels numéros sont inscrits sur la plateforme (RGPD : divulgation de l'appartenance à un service).
- **Correctif :**
  1. Réponse uniforme : « invitation envoyée si un compte correspond », sans statut par ligne pour les comptes inexistants.
  2. Aucun résultat par identifiant en essai à blanc.
  3. Plafond de lignes par import (par exemple 500) et limiteur dédié par utilisateur.
  4. Import réservé aux coopératives vérifiées (`verificationStatus`).

### H-02 — Écriture dans la Marketplace (V2) depuis une route V1, non atomique et sujette à une course — HAUTE
- **Exposition de la route :**
  - [cooperatives.routes.js:77-82](../backend/src/modules/cooperatives/cooperatives.routes.js#L77-L82) monte `POST /cooperatives/:id/group-offers/:offerId/confirm`.
  - La route est documentée dans `src/docs/openapi.json` (9 occurrences de `group-offers`).
- **Écritures en cause :** [groupoffers.service.js:212-257](../backend/src/modules/cooperatives/groupoffers.service.js#L212-L257) crée une ligne `listing` (table Marketplace, V2) avec `prisma.listing.create`. Ensuite, **en dehors de toute transaction** :
  - mise à jour de `groupOffer` ;
  - écriture de l'audit.
- **Défauts :**
  - **Partition** : une écriture V2 est accessible dans la V1.
  - **Atomicité** : si l'étape 2 échoue, l'annonce reste orpheline et sans audit.
  - **Course** : le statut `PROPOSED` est contrôlé avant l'écriture, sans verrou ni `updateMany where status='PROPOSED'`. Deux confirmations simultanées créent deux annonces.
  - `cancelGroupOffer` présente la même absence de transaction (audit hors transaction, ligne 275).
- **Correctif :**
  - Retirer les 5 routes `group-offers` du montage V1 et de l'OpenAPI.
  - Sinon : `prisma.$transaction` englobant l'annonce, l'offre (`updateMany where { id, status: 'PROPOSED' }`, puis refus si `count === 0`) et l'audit avec `db: tx`.

### H-03 — Dépendance vulnérable : `zod@3.25.76` (GHSA-mrhx-c7xc-m3w5, gravité HIGH) — HAUTE
- **Preuve :** `npm audit --omit=dev` signale 1 vulnérabilité HIGH : « Zod can exhaust memory while validating oversized constrained collections ». Elle est corrigée **uniquement** en `zod >= 4.6.6`, ce qui est un changement majeur.
- **Exposition :** Zod valide toutes les entrées de l'API.
  - **Atténuation réelle :** le corps JSON est plafonné à 1 Mo (`app.js:78`, 413 vérifié).
  - **Pas de borne :** plusieurs tableaux n'ont pas de `.max()`, dont les anneaux et sommets des polygones ([plots.schema.js:4-18](../backend/src/modules/plots/plots.schema.js#L4-L18)).
- **Correctif :**
  - Planifier la migration vers `zod@4.6.7` ou plus.
  - Entre-temps, ajouter un `.max()` à **tous** les tableaux des schémas (voir M-05).

---

## 3. Base de données réelle (Supabase, PostgreSQL 17.12, lecture seule)

### 3.1 RLS et privilèges

| Contrôle | Requête (résumé) | Résultat | Verdict |
|---|---|---|---|
| RLS activée | `pg_class.relrowsecurity` sur `public` | **113 tables / 113**, 0 sans RLS | CONFORME |
| Privilèges `anon` / `authenticated` | `information_schema.role_table_grants` | **0 ligne** | CONFORME |
| Séquences `anon` / `authenticated` | `role_usage_grants` | 0 | CONFORME |
| Politiques RLS | `pg_policies` (public) | 0, donc tout est refusé à `anon` et `authenticated` ; seul le backend (`postgres`, `rolbypassrls = true`) accède aux données | CONFORME (modèle « backend seul ») |
| Vues dans `public` | `pg_class relkind v/m` | 0 | CONFORME |
| Schéma `public` | `has_schema_privilege` | `anon` USAGE = oui, CREATE = non ; `PUBLIC` CREATE = non | CONFORME |
| pg_graphql | `pg_extension` | absent | CONFORME |
| Stockage | `storage.buckets` | 0 bucket, 0 politique | CONFORME (stockage S3 hors Supabase) |
| Publication temps réel | `pg_publication` | `supabase_realtime`, 0 table | CONFORME |
| Fonctions exécutables par `anon` | `has_function_privilege` | `rls_auto_enable` (`SECURITY DEFINER`, **event trigger** : impossible à appeler en RPC) ; `agk_trace_code(text)` | voir F-06 |
| Privilèges par défaut | `pg_default_acl` | `postgres` sur `public` : **sans** `anon` (correct). `supabase_admin` sur `public` : `anon=arwdDxtm` | voir F-06 |

### 3.2 Migrations et dérive

| Contrôle | Résultat | Verdict |
|---|---|---|
| `prisma migrate status` | « 28 migrations found… Database schema is up to date! » | CONFORME |
| `_prisma_migrations` | 28 au total, 0 inachevée, 0 annulée ; dernière le 2026-12-03 10:43:47 UTC | CONFORME |
| `prisma migrate diff` (base vers `schema.prisma`) | `-- This is an empty migration.` | CONFORME : aucune dérive |
| Actions `ON DELETE` des clés étrangères | 68 CASCADE, 15 SET NULL, 4 RESTRICT | CONFORME (choix explicites) |

### 3.3 Indexation — voir M-10

- **Clés étrangères sans index :** 21. Parmi les tables V1 : `productions.farm_id`, `productions.crop_id`, `media.organization_id`, `soil_assessments.organization_id`, `farm_crops.crop_id`, `plots.current_crop_id`, `plot_crop_history.crop_id`, `verification_documents.document_id`, `call_participants.organization_id`.
- **Colonnes filtrées fréquemment sans aucun index :** 102, dont 33 en V1 (liste en M-10).

### 3.4 Volumétrie et réglages
- **Volume actuel :** les tables les plus volumineuses sont `audit_logs` (62 lignes) et `domain_events` (20).
- **Connexions :** 17 ouvertes, `max_connections` = 60.
- **Délais :** `statement_timeout` = 2 min et `idle_in_transaction_session_timeout` = 0 (voir F-07).

---

## 4. Performance

### 4.1 Latence applicative (instance locale, PostgreSQL embarqué)

**Jeu de données :** 20 exploitations publiques, 100 parcelles polygonales et 300 récoltes, toutes créées par l'API. Requêtes séquentielles, après 5 appels d'échauffement.

| Endpoint | n | p50 (ms) | p95 (ms) | max (ms) | Statuts | Requêtes Prisma / appel |
|---|---|---|---|---|---|---|
| `GET /health` | 200 | 0,4 | 1,0 | 5,9 | 200 ×200 | 0 |
| `POST /auth/login` | 50 | 8,3 | 10,4 | 13,6 | 200 ×50 | 6 (+1 appel Supabase Auth) |
| `GET /farms?limit=20` | 200 | 6,2 | 7,9 | 16,6 | 200 ×200 | 3 |
| `GET /plots?limit=20` | 200 | 6,5 | 8,4 | 11,0 | 200 ×200 | 3 |
| `GET /productions?limit=20` | 200 | 5,9 | 7,8 | 15,5 | 200 ×200 | 3 |
| `GET /productions/stats?groupBy=crop` | 100 | 9,6 | 12,8 | 15,2 | 200 ×100 | — (voir M-12) |
| `GET /dashboard` | 100 | 5,5 | 7,0 | 19,6 | 200 ×100 | 6 |
| `GET /public/farms` | 200 | 4,0 | 6,3 | 47,9 | 200 ×200 | 2 |
| `GET /public/map` | 100 | 2,3 | 3,6 | 4,3 | 200 ×100 | — |
| `GET /public/blog-posts` | 200 | 1,6 | 2,6 | 5,5 | 200 ×200 | 2 |
| `POST /public/contact` | 100 | 3,9 | 5,6 | 8,3 | 201 ×100 | 3 (+ notification des administrateurs) |

« Requêtes Prisma » compte les opérations Prisma (`$use`). Sans `relationJoins`, chaque `include` ajoute une requête SQL : le nombre réel d'allers-retours est donc plus élevé (voir 4.2).

### 4.2 Coût réseau réel mesuré (poste d'audit vers Supabase eu-central-1)

| Aller-retour | p50 | p95 |
|---|---|---|
| `GET {SUPABASE_URL}/auth/v1/user` (jeton invalide, réponse 403) | **48,7 ms** | 59,9 ms |
| `SELECT 1` via le pooler `:6543` | **37,8 ms** | 39,1 ms |

**Estimation de production (déduite, non mesurée)** pour une lecture authentifiée telle que `GET /farms` :
- 1 appel Supabase Auth ([auth.js:53](../backend/src/middleware/auth.js#L53)) ;
- environ 3 requêtes SQL séquentielles pour le profil, les adhésions et l'organisation ;
- environ 3 requêtes pour la liste et son `include` (en parallèle du comptage).

Avec les allers-retours mesurés depuis ce poste, cela donne environ 49 + 6 × 38 ≈ **275 ms** par requête. Si l'API Render est dans la **même région** que Supabase (aller-retour de l'ordre de 1 à 3 ms), on descend à environ **30 à 60 ms**. **La région de déploiement Render est le premier levier de performance** (voir M-09).

### 4.3 Essais offensifs dynamiques

| Essai | Résultat | Verdict |
|---|---|---|
| `GET /farms/:id` d'un autre tenant | 404 `NOT_FOUND` | CONFORME |
| `PATCH /plots/:id` d'un autre tenant | 404 | CONFORME |
| `DELETE /farms/:id` d'un autre tenant | 404 | CONFORME |
| `X-Organization-Id` d'une organisation tierce | 404 | CONFORME |
| `?search[contains]=a` (opérateur Prisma) | 422 | CONFORME |
| Clé `$ne` dans le corps | 422 | CONFORME |
| `search=' OR 1=1 --` | 200, filtre littéral (requête paramétrée) | CONFORME |
| `GET /media?farmId[]=x&farmId[]=y` | 422 | CONFORME (rejet par Prisma, pas par Zod, voir F-05) |
| Corps JSON de 1,2 Mo | 413 `PAYLOAD_TOO_LARGE` | CONFORME |
| JSON imbriqué sur 400 000 niveaux (~800 Ko) | **500 `INTERNAL_ERROR`** ; le serveur reste vivant | **M-04** |
| Point GeoJSON (999, 999) | 422 | CONFORME |
| Polygone de 25 000 sommets (544 Ko) | **201 en 545 ms** ; `GET /plots?limit=100` pèse ensuite **629 Ko** | **M-05** |
| `PATCH /cooperatives/current` avec `foundedYear: "abc"` | 422, mais c'est **Prisma** qui rejette (une erreur `prisma:error` est journalisée) | **M-03** |
| `PATCH /cooperatives/current` avec une description de 900 Ko | **200, accepté et recopié dans `audit_logs`** | **M-03** |
| Import CSV en essai à blanc | statut par identifiant révélé | **H-01** |
| `profileDetails.website` = `javascript:alert(1)` (schéma Zod) | **accepté** | **M-06** |

---

## 5. Contrôles CONFORMES (code)

**Architecture et partition :**
1. **Modules montés.** 22 modules sous `src/modules`, tous V1 ([routes/index.js](../backend/src/routes/index.js)). Aucun module V2 (Marketplace, Academia), V3 (GeoAI, satellites), V4 (IoT) ou V5 (Finance) n'est importé.
2. **Tâches planifiées.** 3 tâches, toutes V1 : `calls.expireRinging`, `idempotency.purge`, `notifications.purge` ([jobs/index.js:47-104](../backend/src/jobs/index.js#L47-L104)). Exécution en file unique ([jobs/index.js:124-129](../backend/src/jobs/index.js#L124-L129)), désactivable avec `JOBS_ENABLED=false`.
3. **Parseurs géospatiaux.** Retirés : un seul parseur JSON de 1 Mo, plus un parseur brut de 64 Ko pour le webhook LiveKit ([app.js:77-109](../backend/src/app.js#L77-L109)).
4. **Outbox.** `farms`, `plots` et `productions` écrivent `AuditLog` et `DomainEvent` dans la même transaction (vérifié : `POST /farms` produit `Farm.create`, `AuditLog.create` et `DomainEvent.create`).
5. **Gestion d'erreurs.** Codes Prisma normalisés (P2002, P2003, P2025, P2024…), 503 avec `Retry-After` quand le pool est saturé, pile d'appels exposée seulement en `development` ([errorHandler.js](../backend/src/shared/http/errorHandler.js)).

**Injections :**

6. **SQL brut.** Les 17 usages sont des templates balisés `$queryRaw` / `$executeRaw` paramétrés. Aucun `Unsafe`, aucun `Prisma.raw`.
7. **Exécution de commandes.** Aucun `child_process`, `eval` ou `new Function` dans `src/`. Il n'y en a que dans `scripts/`, qui sont des outils de test et ne sont pas déployés dans l'API.
8. **XML.** Aucun analyseur XML parmi les dépendances : pas de surface XXE.
9. **Opérateurs NoSQL.** Rejet global des clés `$` et `\u0000` ([validate.js:33-46](../backend/src/middleware/validate.js#L33-L46)) ; Zod retire les champs inconnus.
10. **XSS stockée côté serveur.** Aucun e-mail HTML, aucun `dangerouslySetInnerHTML` sur le Web ; les textes libres sont échappés à l'affichage par React. Les images du blog sont limitées à `https` ([blog.routes.js:17](../backend/src/modules/blog/blog.routes.js#L17)).

**Authentification, RBAC, multi-tenant :**

11. **Ordre des contrôles.** `authenticate`, puis `resolveTenant`, puis `authorize` sur toutes les routes privées des modules métier (farms, plots, soil, productions, media, calls, messaging, cooperatives, verification, admin).
12. **Choix du tenant.** `resolveTenant` ([tenant.js:27-64](../backend/src/middleware/tenant.js#L27-L64)) : le tenant est choisi parmi les adhésions **actives** ; un `X-Organization-Id` étranger renvoie 404. Les rôles métier d'un autre tenant ne s'appliquent jamais (H-03 du code).
13. **Propriété des ressources.** `assertOwnership` ([tenant.js:71-75](../backend/src/middleware/tenant.js#L71-L75)) renvoie 404 (pas 403). Il est utilisé par farms, plots, productions, soil et media ; les sous-ressources (historique cultural, analyses de sol) vérifient en plus `plotId`.
14. **Notifications et appareils push.** Filtrés par `userId` (notifications.service.js:41, push.service.js:91).
15. **Messagerie.** Chaque accès vérifie `participantOrgIds.includes(tenant)` (messaging.service.js:599, 678, 761, 784, 927). Le blocage d'une conversation est réservé à `messages.moderate` (modération de plateforme, choix assumé).
16. **Session.** La session est vérifiée auprès de Supabase à **chaque** requête (révocation immédiate) ; profil suspendu, supprimé ou en récupération : 403 ([auth.js](../backend/src/middleware/auth.js)).
17. **Clés en production.** `SETTINGS_SECRET_KEY` et `MFA_ENCRYPTION_KEY` sont obligatoires en production, sans repli sur la clé de service ([settingsKey.js:15-21](../backend/src/config/settingsKey.js#L15-L21), [mfa.service.js:89-107](../backend/src/modules/auth/mfa.service.js#L89-L107)). Chiffrement AES-256-GCM.
18. **Jetons inter-blocs.** Longueur d'au moins 32 caractères, comparaison des empreintes SHA-256 en temps constant ([serviceAuth.js](../backend/src/middleware/serviceAuth.js)).
19. **Temps réel.** Socket.IO exige un jeton Supabase valide et applique la même règle CORS que l'API ([realtime/index.js:157-175](../backend/src/realtime/index.js#L157-L175)).
20. **En-têtes HTTP.** `helmet()` (HSTS, noSniff, frameguard, CSP par défaut), `x-powered-by` désactivé, `trust proxy` à 1, adapté à un seul proxy Render ([app.js:42-46](../backend/src/app.js#L42-L46)).
21. **Limiteurs de débit.** Limiteurs dédiés pour `auth` (10 / 15 min par utilisateur ou par identifiant, 100 par IP), `refresh`, les écritures (30 / min), le contact public (5 / h par IP, 3 / h par e-mail haché) et le contact d'un producteur.
22. **CORS.** Liste blanche ; les origines locales ne sont acceptées qu'en `development`.
23. **Carte publique.** Elle n'expose que des coordonnées floutées (`publicLatitude` / `publicLongitude`) et aucune géométrie de parcelle ([public.service.js:289-311](../backend/src/modules/public/public.service.js#L289-L311)).

**Performance :**

24. **Pagination.** `paginationArgs` sur les listes de farms, plots, productions, membres de coopérative, utilisateurs admin, audit et signalements.
25. **N+1.** Pas de N+1 sur les endpoints critiques (2 à 3 opérations par lecture, mesurées). Les boucles détectées par l'analyse (push.js:351, admin.service.js:857, admin.settings.service.js:327, notifications.service.js:74) portent sur des collections bornées.
26. **Synchronisation hors ligne.** `deltaSync` est paginé à 500 messages ([messaging.service.js:818](../backend/src/modules/messaging/messaging.service.js#L818)).
27. **Tâches planifiées.** En file unique : au plus 2 connexions du pool sont occupées.

**Base :**

28. RLS sur 113 tables sur 113 ; aucun privilège pour `anon` ni `authenticated`.
29. 28 migrations appliquées, `migrate diff` vide.
30. Clés étrangères avec actions `ON DELETE` explicites.

---

## 6. Constats MOYENNE

### M-01 — Audit non atomique : 54 appels `audit()` / `auditAs()` hors transaction
- **Mécanisme :** [audit.js:35-62](../backend/src/shared/audit.js#L35-L62). Sans `db: tx`, un échec d'écriture du journal est **seulement consigné dans les logs** : l'opération métier est conservée **sans trace**. La règle « écriture et AuditLog dans la même transaction » n'est donc pas tenue.
- **Échantillon vérifié (15 sur 54) :** 13 audits suivent une écriture métier hors transaction :
  - `organization.create` et `organization.update` (organizations.service.js:110, 179) ;
  - `crop.create` et `crop.update` (crops.service.js:105, 153) ;
  - `admin.blog_post.create` et `admin.blog_post.update` (blog.service.js:110, 141) ;
  - `conversation.create` et `message.report` (messaging.service.js:279, 765) ;
  - `profile.update` (users.service.js:117) ;
  - `coop.groupoffer.create` (groupoffers.service.js:187) ;
  - `admin.setting.update` (admin.service.js:436, admin.settings.service.js:239) ;
  - `call.create` (calls.service.js:447).
- **Cas légitimes :** 2 audits tracent une lecture ou un événement de sécurité : `profile.export` (users.service.js:216) et la compensation d'inscription (auth.service.js:232).
- La liste complète est en annexe A.
- **Correctif :** passer chaque écriture et son audit dans `prisma.$transaction` avec `db: tx`. Ajouter un test d'architecture qui échoue si un `audit(` sans `db:` suit une écriture.

### M-02 — Analyses de sol : modification et archivage non atomiques, sans événement de domaine
- [soil.service.js:177-222](../backend/src/modules/soil/soil.service.js#L177-L222) : l'audit est écrit **après** la transaction.
- [soil.service.js:226-248](../backend/src/modules/soil/soil.service.js#L226-L248) : l'archivage n'a **aucune** transaction (update, puis audit séparé).
- Aucun `DomainEvent` sur les analyses de sol, alors que farms, plots et productions en émettent.
- **Correctif :** même transaction pour l'écriture, l'audit et l'événement de domaine. Ajouter les événements `soil.assessment.*` si le Bloc 2 doit les consommer.

### M-03 — `PATCH /cooperatives/current` sans schéma Zod
- [cooperatives.routes.js:16](../backend/src/modules/cooperatives/cooperatives.routes.js#L16) : aucun `validate()`.
- [cooperatives.service.js:94-110](../backend/src/modules/cooperatives/cooperatives.service.js#L94-L110) : les champs sont filtrés, mais ni typés ni bornés, et **tout le corps brut** est écrit dans `audit_logs.newValue` (ligne 110).
- **Preuve :** une description de 900 Ko est acceptée (200) et recopiée dans l'audit ; un `foundedYear` en texte n'est rejeté que par Prisma, qui journalise une erreur.
- **Correctif :** `updateCooperativeSchema` strict (`description` ≤ 3000, `foundedYear` entier entre 1800 et l'année courante…) ; n'auditer que les champs modifiés.

### M-04 — JSON profondément imbriqué : erreur 500 déclenchable sans authentification
- [validate.js:34-38](../backend/src/middleware/validate.js#L34-L38) : `inspect` est récursif. Sur 400 000 niveaux, il lève `RangeError: Maximum call stack size exceeded`, ce qui produit une 500 (reproduit).
- **Impact :**
  - n'importe qui peut provoquer des 5xx (bruit dans la supervision, quota Sentry) ;
  - environ 800 Ko à analyser par requête ;
  - le processus survit.
- **Correctif :** parcours itératif avec une profondeur maximale (par exemple 32), qui renvoie 400 au-delà.

### M-05 — Polygones sans plafond de sommets ni d'anneaux
- [plots.schema.js:4-18](../backend/src/modules/plots/plots.schema.js#L4-L18) : `.min(4)` sans `.max()`, et `z.array(ring).min(1)` sans `.max()`. Pas de contrôle d'auto-intersection.
- **Preuve :** 25 000 sommets acceptés (201, 545 ms) ; `GET /plots?limit=100` passe à 629 Ko.
- **Correctif :** au plus 2 000 sommets par anneau et 10 anneaux, plus un contrôle de validité (anneau non dégénéré).

### M-06 — URL acceptées sans contrôle de schéma (`javascript:`, `data:`)
- **Cause :** `z.string().url()` (Zod 3) accepte `javascript:alert(1)` et `data:text/html,…` (vérifié).
- **Champs concernés :**
  - [organizations.schema.js:9, 10, 21, 52](../backend/src/modules/organizations/organizations.schema.js#L9) : `logoUrl`, `coverUrl`, `website`, ainsi que `socialLinks` (ligne 3) et `documents` (ligne 53) ;
  - [users.schema.js:20, 47](../backend/src/modules/users/users.schema.js#L20) : `portfolioUrl`, `avatarUrl` ;
  - [farms.schema.js:34](../backend/src/modules/farms/farms.schema.js#L34) : `photos`.
- **Exposition :** aucun rendu `href` de ces champs n'a été trouvé sur le Web ni le Mobile. C'est une **XSS stockée latente** pour tout client présent ou futur, y compris les Blocs 2 et 3.
- **Correctif :** un `httpsUrl` partagé (protocole `https:` exigé), comme `httpsImageUrl` du blog.

### M-07 — API d'intégration : position GPS précise et géométrie de toutes les exploitations, y compris privées
- [integration.service.js:50-73](../backend/src/modules/integration/integration.service.js#L50-L73) renvoie la latitude et la longitude **exactes** de toute exploitation par son identifiant, sans tenir compte de `isPublic` ni de la visibilité.
- `getPlot` renvoie la géométrie complète (lignes 91-92).
- Les jetons de service ne sont pas cloisonnés : tout jeton lit tout.
- Les lectures sont auditées (`integration.read`) : c'est un point positif.
- **Correctif :**
  - cloisonner les jetons par périmètre (pays, organisations ayant consenti) ;
  - documenter la base légale ;
  - renvoyer la position floutée hors consentement explicite.

### M-08 — Annuaire de la messagerie : noms des membres exposés à tout compte du même pays
- [messaging.service.js:59-100](../backend/src/modules/messaging/messaging.service.js#L59-L100) : `GET /messaging/contacts` renvoie à tout compte ayant `messages.read` jusqu'à 100 organisations de son pays, avec le **prénom et le nom** d'un membre actif, le type et les rôles.
- Il n'y a ni consentement ni réglage de visibilité.
- Ce constat repose sur la lecture du code : le test dynamique n'a pas extrait la liste (format `{ items }`).
- **Correctif :** ne lister que les organisations ayant activé leur visibilité dans l'annuaire ; afficher le nom de l'organisation plutôt que celui d'une personne.

### M-09 — Coût fixe de l'authentification à chaque requête
- [auth.js:53](../backend/src/middleware/auth.js#L53) : un appel HTTP à Supabase Auth (48,7 ms mesurés) suivi du chargement du profil, des adhésions et de l'organisation (environ 3 requêtes SQL séquentielles, sans `relationJoins`).
- Aucun cache.
- **Correctif :**
  - Déployer Render dans la même région que Supabase (eu-central-1).
  - Vérifier le JWT localement (JWKS ou secret, avec contrôle de l'expiration), plus un cache court (30 à 60 s) du profil, invalidé lors d'une suspension ou d'un changement de rôle.
  - Activer `previewFeatures = ["relationJoins"]`.

### M-10 — Index manquants sur des colonnes filtrées (tables V1)
- **Clés étrangères sans index :** `productions.farm_id` (filtre de `GET /productions?farmId` et des statistiques), `productions.crop_id`, `media.organization_id` (filtre de `GET /media`), `soil_assessments.organization_id`, `farm_crops.crop_id` (filtre `cropId` des exploitations), `plots.current_crop_id`, `plot_crop_history.crop_id`, `call_participants.organization_id`.
- **Autres colonnes :** `plot_crop_history.organization_id`, `verifications.organization_id`, `otp_codes.user_id`, `tokens.user_id`, `idempotency_keys.userId`, `plots.status`, `cooperative_members.status`, `profiles.status` ; `created_at` sur `farms`, `plots`, `productions`, `organizations` et `profiles` (tris par défaut).
- Sans effet aujourd'hui (quelques dizaines de lignes), mais ces requêtes deviendront des parcours séquentiels dès quelques milliers de lignes par tenant.
- **Correctif :** une migration d'index composites, par exemple `(organization_id, deleted_at, created_at DESC)` sur farms, plots et productions, `(farm_id)` sur productions, `(organization_id, deleted_at)` sur media et soil_assessments, `(user_id)` sur otp_codes et tokens. Créer les index avec `CONCURRENTLY` sur la base de production.

### M-11 — Limiteurs de débit en mémoire
- [rateLimit.js:70](../backend/src/middleware/rateLimit.js#L70) et suivants : tous les limiteurs utilisent le magasin mémoire par défaut d'`express-rate-limit`. Ils sont remis à zéro à chaque redémarrage ou déploiement, et multipliés par le nombre d'instances Render.
- Cela touche `authLimiter` (10 / 15 min), le contact public et l'anti-énumération.
- **Correctif :** un magasin partagé (Redis ou table PostgreSQL) avant tout passage à plusieurs instances.

### M-12 — Statistiques de production et tableau de bord non bornés
- [productions.service.js:339-351](../backend/src/modules/productions/productions.service.js#L339-L351) charge **toutes** les récoltes du tenant et agrège en JavaScript.
- [dashboard.service.js:14-30](../backend/src/modules/dashboard/dashboard.service.js#L14-L30) charge toutes les exploitations et parcelles sans `take`.
- Mesuré : 9,6 ms pour 300 lignes. Le coût est linéaire : une coopérative de 50 000 récoltes chargerait 50 000 objets par appel.
- **Correctif :** `groupBy` / `aggregate` Prisma ou SQL `GROUP BY` ; limiter les listes du tableau de bord.

### M-13 — Import CSV : une transaction de 60 s monopolise une connexion
- [cooperatives.service.js:289-291](../backend/src/modules/cooperatives/cooperatives.service.js#L289-L291) et 298-364 : deux requêtes séquentielles par ligne, dans une seule transaction (`timeout: 60 000`, `maxWait: 10 000`). Un CSV de 1 Mo (environ 40 000 lignes) garde une connexion du pool jusqu'à 60 s.
- **Correctif :**
  - plafond de lignes ;
  - lectures groupées (`findMany where email in […]`, puis `createMany`) ;
  - limiteur dédié.

---

## 7. Constats FAIBLE

| ID | Constat | Preuve | Correctif |
|---|---|---|---|
| F-01 | `CORS_ORIGIN='*'` accepté même en production, avec `credentials: true` (origine reflétée) | [cors.js:28](../backend/src/config/cors.js#L28), [app.js:58](../backend/src/app.js#L58) | Refuser `*` au démarrage quand `NODE_ENV=production` |
| F-02 | Mot de passe : longueur minimale de 8 seulement, sans contrôle de mots de passe compromis | [auth.schema.js:7-10](../backend/src/modules/auth/auth.schema.js#L7-L10) | 12 caractères minimum ou politique Supabase « leaked password protection » (à vérifier côté projet) |
| F-03 | Les clés `SETTINGS_SECRET_KEY` et `MFA_ENCRYPTION_KEY` sont seulement contrôlées « non vides » : aucune longueur ni entropie minimale ; dérivation par SHA-256 sans KDF | [settingsKey.js:15-21](../backend/src/config/settingsKey.js#L15-L21), [admin.settings.service.js:58-65](../backend/src/modules/admin/admin.settings.service.js#L58-L65) | Exiger au moins 32 octets aléatoires (base64) au démarrage |
| F-04 | `notifyMany` traite les destinataires un par un, avec environ 3 à 5 requêtes par destinataire et par canal (langue, préférence, création, appareils) | [events.js:116-122](../backend/src/shared/events.js#L116-L122) | Charger préférences et langues en lot, puis `createMany` ; acceptable aux volumes V1 |
| F-05 | `GET /media` : pas de pagination, et la requête n'est pas validée par Zod (c'est Prisma qui rejette les types invalides) | [media.routes.js:34](../backend/src/modules/media/media.routes.js#L34), [media.service.js:153-165](../backend/src/modules/media/media.service.js#L153-L165) | `validate(listMediaSchema, 'query')` et `take` |
| F-06 | Privilèges par défaut de `supabase_admin` sur `public` : `anon=arwdDxtm` (une table créée par ce rôle serait exposée à `anon`). `agk_trace_code` est exécutable par `anon` et génère des codes avec `md5(random())`, qui n'est pas cryptographique | `pg_default_acl` ; `pg_proc` (§3.1) | `ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated` ; `REVOKE EXECUTE` sur les fonctions de `public` ; `gen_random_bytes` |
| F-07 | `idle_in_transaction_session_timeout = 0` (une transaction oubliée garde ses verrous) ; `statement_timeout = 2 min` | `SHOW` (§3.4) | Pour le rôle de l'API : `ALTER ROLE … SET idle_in_transaction_session_timeout = '30s'` et `statement_timeout = '15s'` |
| F-08 | La partition V1 n'est que logique : la base contient les 113 tables V1 à V5 ; le code V1 lit encore des tables V2 : tableau de bord admin (`listing`, `order`, `dispute`), `media.listingId`, routage de modération `listing`, et `contactAboutListing`, qui n'est monté nulle part (code mort) | [admin.service.js:135-137](../backend/src/modules/admin/admin.service.js#L135-L137), [media.schema.js:39](../backend/src/modules/media/media.schema.js#L39), [media.service.js:52-55](../backend/src/modules/media/media.service.js#L52-L55), [admin.operations.service.js:25-33](../backend/src/modules/admin/admin.operations.service.js#L25-L33), [messaging.service.js:304](../backend/src/modules/messaging/messaging.service.js#L304) | Retirer ces lectures du périmètre V1, ou les isoler derrière un drapeau V2 |
| F-09 | Traductions : gabarits regex à plusieurs groupes `([\s\S]*?)` ancrés, appliqués aux textes de notification (corps de message ≤ 120 caractères). Coût théorique polynomial | [i18n/index.js:92-100, 117-127](../backend/src/shared/i18n/index.js#L92-L100) | Tronquer l'entrée avant la recherche, ou indexer les gabarits par préfixe littéral |
| F-10 | Appareils push : `upsert` sur `(provider, token)` réattribue un jeton à l'utilisateur qui le présente (il faut connaître le jeton FCM d'un tiers) | [push.service.js:50-58](../backend/src/modules/push/push.service.js#L50-L58) | Refuser la réattribution d'un jeton actif d'un autre utilisateur sans preuve (installation) |

---

## 8. Plan de remédiation recommandé (ordre de priorité)

1. **Avant la production :**
   - H-01 : réponse uniforme, plafonds et limiteur sur l'import et l'ajout de membres.
   - H-02 : démonter les routes `group-offers`, ou les rendre transactionnelles avec garde de statut.
   - H-03 : ajouter `.max()` à tous les tableaux, puis planifier la migration vers Zod 4.
   - M-01, M-02 : audit atomique.
   - M-03, M-04, M-05 : validations.
   - M-09 : région Render alignée sur Supabase.
2. **Premier sprint après la mise en production :**
   - M-06 : URL limitées à `https`.
   - M-07 : périmètre des jetons d'intégration.
   - M-08 : visibilité dans l'annuaire.
   - M-10 : migration d'index.
   - M-11 : magasin de limitation partagé.
   - M-12, M-13 : agrégations SQL et import groupé.
3. **Hygiène :** F-01 à F-10.

---

## Annexe A — Appels d'audit sans client transactionnel (détection automatique)

`admin.monitoring.service.js:225, 237` · `admin.notifications.service.js:50` · `admin.security.service.js:44` · `admin.service.js:168, 436, 479, 588, 642, 679, 985` · `admin.settings.service.js:239, 285, 346` · `auth.service.js:232, 379, 434, 506, 557, 759, 793, 838` · `mfa.service.js:236, 345, 370` · `blog.service.js:110, 141, 157` · `calls.service.js:447` · `groupoffers.service.js:187, 247, 275` · `fx.service.js:169` · `crops.service.js:105, 153` · `messaging.service.js:279, 432, 489, 522, 765, 789, 803` · `organizations.service.js:110, 179` · `push.service.js:78, 95, 144` · `soil.service.js:165, 214, 239` · `users.service.js:117, 216, 257, 278, 305`.

Une partie de ces appels trace des lectures ou des événements de sécurité, pour lesquels l'absence de transaction est légitime. Chaque emplacement doit être qualifié lors de la correction de M-01.

## Annexe B — Requêtes SQL exécutées sur la base réelle (dans `BEGIN TRANSACTION READ ONLY`, puis `ROLLBACK`)

- **RLS :** `pg_class.relrowsecurity` pour `relkind in ('r','p')` du schéma `public`.
- **Privilèges :** `information_schema.role_table_grants` et `role_usage_grants` pour `anon` / `authenticated` ; `has_schema_privilege` ; `has_function_privilege` ; `pg_default_acl`.
- **Politiques, vues, fonctions :** `pg_policies` ; `pg_class relkind in ('v','m')` ; `pg_proc` ; `pg_get_functiondef` ; `pg_event_trigger`.
- **Migrations :** `_prisma_migrations` (total, `finished_at is null`, `rolled_back_at`).
- **Clés étrangères :** `pg_constraint` (`confdeltype`) ; clés étrangères sans index dont la première colonne n'ouvre aucun index (`pg_index.indkey[0]`).
- **Colonnes filtrées sans index :** `pg_attribute` absent de tout `pg_index.indkey`.
- **Volumétrie et activité :** `pg_stat_user_tables`, `pg_stat_user_indexes`, `pg_stat_activity`.
- **Supabase :** `storage.buckets`, `pg_publication`, `pg_extension`, `auth.users` (comptage seulement).
- **Réglages :** `SHOW statement_timeout`, `SHOW idle_in_transaction_session_timeout`.
