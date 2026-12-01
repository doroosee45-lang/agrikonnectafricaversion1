# Rapport de consolidation du socle V1 — architecture 3 blocs (V1 → V10)

Date : 01/12/2026 · Branche : `feature/push-fcm` · Périmètre : **V1 uniquement** (aucun module V2 monté ni restauré).

**Statut final : V1 saine, prête et isolée.** Base Supabase migrée (26/26, aucun écart) ; `npm run test:v1` à 517/517 après purge ; tous les contrôles à 0 erreur ; aucun dossier ni route `geoai` ou hors V1 n'est présent ni monté. Le détail figure aux §6 et §7.

## Synthèse

Le socle V1 était déjà solide sur l'identité multi-tenant et sur l'audit. Cette consolidation corrige une faille d'isolation et comble trois manques qui auraient imposé une refonte plus tard :

1. une récolte pouvait être rattachée à l'exploitation ou à la parcelle d'une autre organisation (corrigé) ;
2. il n'existait aucun identifiant traçable lisible pour les parcelles et les récoltes (ajouté) ;
3. il n'existait aucun contrat d'événements ni d'API pour les Blocs 2 et 3 (ajouté).

| Pilier | État avant | État après |
|---|---|---|
| 1. Identité, multi-rôles, multi-tenancy | Conforme | Conforme ; `province` et `currency` ajoutés au tenant |
| 2. Exploitation, parcelle, récolte | Partiel | Conforme : code traçable, lot, copie territoriale |
| 3. Contrats d'interface entre blocs | Absent | Outbox `domain_events` et API `/integration` |
| 4. Journal d'audit | Conforme | Conforme ; bornage audité avec l'ancienne géométrie |
| 5. Parité Web ↔ Mobile | Conforme | Conforme ; codes affichés des deux côtés, 0 erreur TS |

## 1. Identité, multi-rôles et multi-tenancy

**Constat (déjà en place) :**
- L'authentification passe par Supabase Auth : jeton JWT d'accès et refresh rotatif (`POST /auth/refresh`). Un profil suspendu est refusé au rafraîchissement, et ce refus est audité.
- Les rôles sont portés par `Membership.roles[]`, un tableau par couple utilisateur × organisation. Une même personne peut être `FARMER` dans son organisation individuelle, `COOPERATIVE_MEMBER` dans une coopérative et `RESEARCHER` dans une université, sans conflit.
- `resolveTenant` choisit l'organisation active via `X-Organization-Id`, après avoir vérifié l'appartenance (404 sinon). `effectiveRoles` = rôles de l'organisation active + rôles de plateforme uniquement. Les rôles métier d'une autre organisation ne s'appliquent jamais.
- Les services filtrent sur `req.tenant.organizationId`, et `assertOwnership` renvoie 404 pour une ressource d'un autre tenant.

**Ajouts :**
- `Organization.province` et `Organization.currency` (ISO 4217, validée par `^[A-Z]{3}$`). Si la devise est absente, on se rabat sur `Country.defaultCurrency`.
- Index `organizations(country_code, province)`.

## 2. Exploitation, parcelle et récolte

**Constat :** `Plot` stockait déjà une géométrie GeoJSON (Point ou Polygon, `[lng, lat]`), un centroïde `latitude`/`longitude` et une surface `areaHa` (calculée depuis le polygone si elle n'est pas déclarée). Le point était contrôlé dans les bornes du pays. `Production` est reliée à `farmId` et à `plotId` (facultatif).

**Ajouts :**
- `Plot.code` est unique et attribué par l'API au format `PLT-CD-7K3M9Q2X` (alphabet Crockford, sans I/L/O/U). Une valeur SQL de repli (`agk_trace_code()`) couvre les autres voies d'insertion.
- `Production.lotCode` est unique, au format `LOT-CD-2026-7K3M9Q2X`. C'est la clé de référence de la récolte pour une offre (V2), un contrat à terme (V5) ou un lot certifié (V9).
- `Plot.countryCode` / `Plot.province` et `Production.countryCode` sont recopiés depuis l'exploitation, ce qui permet de partitionner et filtrer par pays (V10) sans jointure. La copie est rétro-remplie par la migration et mise à jour quand une parcelle change d'exploitation.
- La culture courante d'une parcelle est validée contre le référentiel : on renvoie un 400 explicite au lieu d'une erreur 500 de clé étrangère.

**Faille corrigée :** `PATCH /productions/:id` acceptait un `farmId` ou un `plotId` sans vérifier qu'ils appartenaient au tenant. Le rattachement est désormais revalidé comme à la création (même tenant, et parcelle appartenant à l'exploitation). Cette correction est verrouillée par un test.

**Prêt pour PostGIS (V3) :** la géométrie est en GeoJSON RFC 7946, directement chargeable avec `ST_GeomFromGeoJSON`. Le Bloc 2 l'ajoutera dans sa propre base, ou sous forme de colonne `geography` générée, sans modifier le contrat.

## 3. Contrats d'interface et découplage entre blocs

**Identifiants stables :** chaque entité a un identifiant ULID/cuid (l'ULID peut être généré côté client pour le mode hors ligne), qui ne change jamais. Les codes traçables s'y ajoutent.

**Outbox `domain_events` :** journal en ajout seul, avec un curseur `sequence` monotone (BIGSERIAL), RLS activée, aucun privilège pour `anon`/`authenticated`. Quand l'opération est transactionnelle, l'événement est écrit dans la même transaction. Le `payload` ne contient aucune donnée personnelle.

| Événement | Émis par |
|---|---|
| `farm.created` · `farm.updated` · `farm.archived` · `farm.visibility_changed` | `farms.service.js` |
| `plot.created` · `plot.updated` · `plot.boundary_changed` · `plot.archived` | `plots.service.js` |
| `harvest.declared` · `harvest.updated` · `harvest.archived` | `productions.service.js` |
| `membership.roles_changed` | `admin.service.js` (attribution et révocation de rôle) |

**API d'intégration `/api/v1/integration` (lecture seule) :**
- `GET /events?after=&limit=&types=&countryCode=&organizationId=` : lecture par curseur exclusif, avec `nextAfter` et `hasMore`.
- `GET /farms/:id`, `GET /plots/:id`, `GET /harvests/:id` : représentations versionnées (`contractVersion: 1`), indépendantes des tables Prisma. `harvests/:id` inclut un bloc `publication` qui pré-remplit une offre V2 ou un contrat V5 sans ressaisie.
- Authentification : `Authorization: Bearer <jeton de service>`, à déclarer dans `INTEGRATION_SERVICE_TOKENS` au format `nom:jeton` (32 caractères minimum, un jeton par consommateur, rotation possible). La comparaison se fait en temps constant. **Fermée par défaut** : sans jeton configuré, l'API refuse tout. Ces jetons ne donnent accès à aucune route utilisateur.
- Chaque lecture de ressource est journalisée (`integration.read`, avec le nom du service).

## 4. Journal d'audit

**Constat (déjà en place) :** `shared/audit.js` enregistre l'auteur, l'action, la ressource, l'IP, l'appareil, l'ancienne et la nouvelle valeur, et l'horodatage. C'est le cas pour la création, la modification, l'archivage et la publication d'une exploitation ; pour la création, la modification et l'archivage d'une parcelle et de son historique cultural ; pour la déclaration, la modification et l'archivage d'une récolte ; et pour l'attribution et la révocation de rôle.

**Ajouts :**
- `plot.boundary.update` enregistre l'**ancienne et la nouvelle géométrie** à chaque bornage (exigence V9).
- `farm.update` enregistre l'ancien pays, l'ancienne province et les anciennes coordonnées ; `organization.update` enregistre ses anciennes valeurs territoriales.
- Les codes traçables figurent dans l'audit de création.
- Toutes les écritures V1 sont **atomiques** : donnée, audit et événement sont écrits dans la même transaction (voir §6.3).

## 5. Parité Web ↔ Mobile

Les écrans V1 existent des deux côtés, sur la persistance Prisma réelle : connexion, inscription, MFA, vérification, tableau de bord producteur, exploitations, parcelles et détail de parcelle, productions. La recherche de données fictives (`mock`, `fake`, `dummy`, `lorem`) ne renvoie aucun résultat dans `apps/web/src` ni dans `apps/Mobile/src`.

Ajouts : le code traçable est affiché sur la fiche parcelle et le code de lot dans la liste des récoltes, sur le Web et sur le Mobile. Les types `Plot`/`Production` sont étendus avec des champs facultatifs, pour rester compatibles avec les données mises en cache hors ligne. Les clés i18n sont ajoutées en FR et en EN.

## 6. Clôture de la stabilisation V1 (01/12/2026)

> **Verdict : la V1 est saine et déployée sur la nouvelle base Supabase.** Tous les contrôles demandés passent, sans aucun échec. Aucune route V2 n'est montée.

### 6.1 Base de données V1

- **Cible vérifiée.** `DATABASE_URL`, `DIRECT_URL` et `SUPABASE_URL` désignent tous le même projet Supabase (référence `uatxmb…`, pooler `aws-0-eu-central-1`). Avant le déploiement, la base était **vide** : 0 table, 0 enum, aucun historique de migration.
- **`npx prisma migrate deploy` : 26/26 migrations appliquées**, dont `20261201000000_socle_v1_consolidation`. `prisma migrate status` répond « Database schema is up to date », et `migrate diff` entre la base et `schema.prisma` ne trouve **aucun écart**.
- **`npx prisma generate`** : client v5.22.0 régénéré sur ce schéma.
- **Référentiels (`npm run seed`, idempotent)** : 2 pays, 10 cultures, 5 paramètres applicatifs. Aucun utilisateur ni donnée métier fictive. Le premier `SUPER_ADMIN` se crée selon la procédure du seed (Supabase Auth, puis `POST /auth/sync-profile`).

### 6.2 Tests V1 à 100 %

- **Nouveau script `npm run test:v1`** (`backend/scripts/test-v1.mjs`), en deux phases :
  1. 42 fichiers unitaires et d'intégration V1, lancés avec une `DATABASE_URL` **injoignable** (`127.0.0.1:1`). Un test qui contournerait le double Prisma échoue sur une connexion refusée : il ne peut jamais écrire dans Supabase.
  2. Le parcours de bout en bout `tests/e2eV1Flow.test.mjs`, sur un PostgreSQL embarqué.
- **Preuve d'isolation.** La base réelle est comptée avant et après `test:v1` et reste **identique** : 0 profil, 0 organisation, 0 exploitation, 0 parcelle, 0 récolte, 0 audit, 0 événement, 2 pays, 10 cultures.
- **Tests obsolètes traités.**
  - `policies.integration` ne testait que des modules V3 à V5 : il est supprimé de la suite.
  - `auditLot1` et `families-v1` : seuls les tests des modules retirés sont sortis (USSD, transport, IoT, investisseurs), tous les tests V1 sont conservés.
  - Le test F-01 comparait le *nom* de la fonction `authenticate`. Il compare désormais son *identité*, car le middleware est maintenant produit par une fabrique.
  - `webLinks` : le seuil arbitraire « plus de 100 routes » est remplacé par un contrôle de lecture. Le lien de lot public (V3) est exclu explicitement, et les liens V1 restent tous vérifiés.
- **Défaut de test corrigé.** Un test pouvait atteindre la vraie base parce que le double Prisma ne déclarait pas `domainEvent`. Le double déclare désormais toujours l'outbox ainsi que les tables exploitation, parcelle et récolte.
- **Tests ignorés, avec leur motif (5).** Modération Marketplace ×3 (V2), IoT-03 (V4), QR de lot public (V3). Le test du planificateur s'exécute : `test:v1` pose `JOBS_ENABLED=true`.
- **Hors `test:v1`.** 26 fichiers de `npm test` importent des modules gelés (market, alerts, anomalies, iot, projects, publicapi, recommendation, satellite, seasons…). Ils échouent au chargement, faute de module monté. Ils restent dans `npm test` jusqu'à la réintégration de leur version.

### 6.3 Atomicité des écritures V1

- Les opérations `update`, `archive` et `publish` des exploitations, `update`, `archive` et `updateHistory` des parcelles, ainsi que `update` et `archive` des récoltes, s'exécutent dans **`prisma.$transaction`**. La donnée, l'audit et l'événement sont écrits ensemble, ou pas du tout. Les créations l'étaient déjà, via l'idempotence transactionnelle.
- **Défaut TX1-RC4 corrigé à la source.** `audit()` et `publishDomainEvent()` avalaient leurs erreurs, y compris dans une transaction. PostgreSQL annulait alors la transaction en silence, et Prisma la « validait ». Désormais, dès que ces fonctions reçoivent un client transactionnel, l'erreur **remonte** et annule l'opération. Hors transaction, elles restent non bloquantes.
- **Preuve en base réelle** (E2E, étape 7) : l'outbox est rendue indisponible, puis une parcelle est modifiée. Résultat : réponse 500, parcelle et version inchangées, aucune trace d'audit orpheline. L'outbox rétablie, la même modification passe.
- **Classement des erreurs corrigé.** Une table ou une colonne absente (Prisma `P2021`/`P2022`, base non migrée) renvoyait **422 VALIDATION_ERROR**, ce qui faisait afficher « saisie invalide » pour une panne. Elle renvoie maintenant **500**.

### 6.4 Parcours de bout en bout (`tests/e2eV1Flow.test.mjs`, 7/7)

| Étape | Vérifié |
|---|---|
| 1. Inscription, connexion, organisation | Jetons d'accès et de rafraîchissement ; coopérative avec `province` et `currency` (normalisée en `CDF`) ; devise invalide refusée (422) |
| 2. Exploitation | Audit `farm.create` et événement `farm.created` (pays CD) |
| 3. Parcelle polygonale | Code `PLT-CD-XXXXXXXX` ; surface **dérivée** du polygone (≈ 1,23 ha) ; centroïde ; copie territoriale |
| 4. Bornage | Surface recalculée (≈ 4,9 ha) ; audit `plot.boundary.update` avec l'ancienne **et** la nouvelle géométrie ; événement `plot.boundary_changed` ; version périmée refusée (409) |
| 5. Récolte et API d'intégration | Code `LOT-CD-2026-XXXXXXXX` ; `GET /integration/events` refusé sans jeton ou avec une session utilisateur (401), lu par curseur avec le jeton de service ; `harvests/:id` et son bloc `publication` ; aucune donnée personnelle |
| 6. Isolation multi-tenant | Second producteur : 404 sur la lecture, la modification et l'archivage ; 404 sur un `X-Organization-Id` tiers ; rattachement d'une récolte à la parcelle d'autrui refusé ; aucune donnée d'Awa modifiée |
| 7. Atomicité | Voir 6.3 |

### 6.5 Configuration

- `check:env` : **0 écart**. `JOB_ALERT_FAILURES` et `SETTINGS_SECRET_KEY` sont documentées, avec un avertissement : définir `SETTINGS_SECRET_KEY` après coup rend illisibles les secrets déjà chiffrés. Les 8 variables jamais lues sont retirées de `.env.example` : `CLOUDINARY_*` (aucun code), `CONTACT_EMAIL`, `RESEND_API_KEY` et `MAIL_FROM` (doublons de `EMAIL_API_KEY` et `EMAIL_FROM`), `WHATSAPP_*` (module `channels` retiré).
- **Clé Resend alignée dans `.env`.** La clé était rangée sous `RESEND_API_KEY`, que le code ne lit pas, et `EMAIL_API_KEY` était vide. La valeur a été recopiée dans `EMAIL_API_KEY` sans être affichée. `RESEND_API_KEY` est conservée et `EMAIL_PROVIDER=console` reste inchangé : rien n'est cassé. Une sauvegarde du `.env` d'origine a été faite hors du dépôt.
- **Décision à prendre avant de passer `EMAIL_PROVIDER=resend`.** `EMAIL_FROM`, lue par le code, utilise le domaine `agrikonnect.africa` ; l'ancien `MAIL_FROM`, ignoré par le code, utilisait un autre domaine. Il faut garder dans `EMAIL_FROM` le domaine vérifié chez Resend. Ce choix n'a pas été fait à ta place.

## 7. Purge et isolation du périmètre V1 (01/12/2026)

> **Résultat.** Aucun dossier, aucune route, aucun écran ni aucune tâche planifiée `geoai` ou hors V1 ne reste présent ou monté. Restent en place uniquement les interfaces d'extension prévues pour les Blocs 2 et 3 : l'outbox `domain_events`, l'API `/api/v1/integration` (lecture seule, protégée par jeton de service), et les codes `Plot.code` / `Production.lotCode`.

### 7.1 Backend

| Élément retiré | Nature | Pourquoi |
|---|---|---|
| `backend/geoai/` (23 fichiers suivis et les caches Python) | Moteur Python, Bloc 2 / V3 | Aucun module V1 ne l'appelait |
| `integrations/geospatial.js`, `integrations/satellite.js`, `config/satellite.js` | Clients moteur et satellite | Importés par aucun code V1 |
| Routes Sol S2/S3 : `/plots/:id/suitability`, `rotation-plans`, `farming-plans`, `yield-estimates` (10 opérations) | Intelligence agronomique, V2 §6 / V3 §6 | Le module les classait lui-même hors V1 ; aucun écran ni test V1 ne s'en servait |
| `soil/intelligence.service.js`, `intelligence.schema.js`, `rulesets.routes.js` (ce dernier n'était pas monté) | Moteur S2/S3 | Seule `fuseProfile` (SOIL-02, V1) était utile : elle a été extraite dans `soil/profileFusion.js` |
| 10 tâches planifiées : `listings.expire`, `orders.expirePending`, `disputes.sla` (V2) ; `dataroom.expireAccess` (V4) ; `apikeys.expire` (V5) ; `iot.markSilent`, `recommendations.monitor`, `satellite.acquire`, `sensors.detectAnomalies`, `alerts.escalate` (V3/V4) | Planificateur | Cinq tâches étaient **actives** et écrivaient dans les tables V2 à V5, par exemple l'annulation automatique de commandes. Il reste 3 tâches V1 : `calls.expireRinging`, `idempotency.purge`, `notifications.purge` |
| Diagnostic de démarrage et supervision : services `satellite`, `capteurs`, `geospatial`, `geoai` | Services du Bloc 2 | Ils ne décrivaient aucun service V1. Restent `sms`, `email`, `auth` et `mfa` |
| Variables `GEOAI_*` (4), `SATELLITE_*` (6), `LISTING_EXPIRY_MINUTES` | Configuration | Plus aucune lecture : retirées de `env.js` et de `.env.example` |
| Scripts `npm run geoai` et `test:geoai` (également retiré de `verify`) | Outillage | Le moteur n'existe plus |
| 7 fichiers de tests V3 qui lançaient `geoai/server.py`, et 2 sauvegardes `*.stray.bak` | Tests hors V1 | Moteur supprimé ; l'historique git les conserve |

**Modules montés** (`routes/index.js`) : auth, users (`/me`), organizations, cooperatives, crops, farms, plots, soil (S1 uniquement), productions, media, dashboard, verification, reports, public, blog, countries, notifications, messaging, calls, push, admin, integration.

Écart avec la liste de la mission : il n'y a pas de module `campaigns` (les campagnes sont portées par `Production.season` et l'historique cultural), `audit` est servi par `/admin/audit`, et `health` par `/api/v1/health`. Les autres modules (coopératives, messagerie, appels, notifications, médias, vérification, signalements, public, blog, pays, tableau de bord) relèvent du CDC V1 et restent montés.

### 7.2 Web et Mobile

- **Web :**
  - les pages `/admin/compliance` (certifications, V3) et `/public/agriculture/:countryCode` (statistiques agrégées, V5) sont retirées, avec leurs entrées de menu ;
  - le catalogue de services passe de 6 entrées à 1 : traçabilité, marché, investissement, statistiques et assistant IA retirés ;
  - le diaporama d'accueil passe de 10 diapositives à 7 : appels d'offres, lot exemple et projets retirés ;
  - 3 boutons « Voir les projets » ou « Voir un exemple » pointaient vers des pages inexistantes : ils sont retirés.
- **Mobile :**
  - **24 écrans hors V1 retirés.** Ils étaient atteignables par lien profond, puisque toute route Expo est publique, sans être présents dans les menus : `admin/` marketplace, orders, investors, projects, devices, lots, prices, api-clients, data-products, ai-usage, agronomic-ranges, partners, rules, sync ; `farmer/alerts` ; `farmer/plots/[id]/` satellite, sensors, zones, recommendations, precision-report, plan, rotation ; `projets` ; `public-site/agriculture/[country]` ;
  - les liens `/projets` de l'accueil sont retirés : diapositive, carte « Investisseur », catalogue et 2 boutons.
- **Clients d'API :** 28 clients morts retirés de chaque `endpoints.ts`, plus les méthodes S2/S3 de `soilApi` et `dashboardApi.invest`. Une confrontation automatique avec le contrat OpenAPI monté montre que tous les clients restants visent des routes V1, à une exception près, détaillée en 7.3.
- **Composants orphelins retirés :** `RecommendationMethod.tsx`, côté Web et côté Mobile.
- **Liens internes :** un vérificateur confronte chaque chemin statique aux routes réelles, celles de `App.tsx` et de l'arborescence Expo. Il ne trouve **aucun lien mort hors V1**.

### 7.3 Arbitrages du responsable (01/12/2026), appliqués

1. **Carte publique.** La page carte est servie sous **`/public/map`**, cible de l'en-tête, du pied de page et de la diapositive d'accueil. L'ancienne URL de développement `/MapPage` redirige vers `/public/map`. Il n'y a plus aucun lien interne mort.
2. **Consentement SMS : retiré du périmètre V1.** Les alertes SMS sont reportées en V3. L'écran Web `SmsConsent.tsx` est supprimé ; l'écran Mobile est réduit à une simple redirection ; `smsConsentApi` est retiré des deux clients. Les anciennes URL (`/app/sms-consent` et `/notifications/sms-consent` sur le Web, `notifications/sms-consent` sur le Mobile) redirigent vers les notifications. **Aucune interface V1 n'appelle plus `/sms/consent`.**
3. **Restes inactifs conservés tels quels** (CDC V1 §15) : `config/hardware.js`, `integrations/storage.js` et `integrations/s3.js`, ainsi que les tables vides V2 à V10 du schéma Prisma. Ils n'ont ni route ni consommateur V1.

**Rappel d'architecture.** Le Bloc 1 (ce monolithe) se limite au socle V1 : authentification, organisations, exploitations, parcelles `PLT-CD-…`, cultures, récoltes `LOT-CD-…`, audit, outbox `domain_events` et `/api/v1/integration`. Le Bloc 2 (V3, V4 et V8, sans matériel physique) sera un microservice externe découplé : NASA POWER, ISRIC SoilGrids, Open-Meteo, SRTM, Sentinel-2, FAO HWSD sous PostGIS et synthèse vocale IA. Il ne communiquera avec le Bloc 1 qu'à travers l'API d'intégration et les événements `domain_events`. Le Bloc 3 (V9 et V10) couvrira la traçabilité certifiée, le carbone MRV et l'expansion multi-pays.

### 7.4 Validation après purge

| Contrôle | Résultat |
|---|---|
| `node --check` (backend `src/` et `scripts/`) | 198 fichiers, **0 échec** |
| `npm run check` | OK |
| `npm run check:mounts` | 182 routes, 0 collision, 0 écart avec le contrat (178 opérations) |
| `npm run check:env` | **0 écart** |
| `npm run test:v1` (relancé après les arbitrages) | **517/517 réussis** (510 unitaires et 7 E2E), 0 échec, 4 tests ignorés hors périmètre ; base Supabase **identique** avant et après |
| Recette V1 `e2e/adminMonitoring` (hors `test:v1`) | 5/5 |
| Web : `npx tsc --noEmit` et `npx vite build` | 0 erreur, build OK |
| Mobile : `npx tsc --noEmit` | 0 erreur |
| `backend/geoai/` | **Absent** |
| Routes `geoai`, `geospatial`, `satellite`, `iot`, `market`, `orders`, `academia`… | **Aucune** dans le contrat monté ; toutes les étiquettes sont « V1 — … » |

Une régression est apparue pendant la purge et a été corrigée. En retirant les tâches des litiges, j'avais supprimé `notifyModerators`, qui sert aussi à l'alerte V1 envoyée après 3 échecs consécutifs d'une tâche. Les tests de supervision l'ont détectée, et la fonction est rétablie.

## Vérifications finales (passe de clôture, avant la purge du §7)

| Contrôle | Résultat |
|---|---|
| `node --check` (backend `src/` et `scripts/`) | 203 fichiers, **0 échec** |
| `npm run check` | OK |
| `npm run check:migrations` (chaîne complète sur base vierge) | 26 migrations, RLS sur 111 tables, aucun privilège anon/authenticated, **aucun drift** |
| `prisma migrate deploy` + `migrate status` sur la base `.env` | 26/26 appliquées, schéma à jour, aucun écart |
| `npm run check:mounts` | 192 routes, 0 collision, 0 écart avec le contrat |
| `npm run check:env` | **0 écart** |
| `npm run test:v1` | **523/523 réussis** (516 unitaires et 7 E2E), 0 échec, 5 tests ignorés hors périmètre, base réelle intacte |
| Web : `npx tsc --noEmit` et `npx vite build` | 0 erreur, build OK |
| Mobile : `npx tsc --noEmit` | 0 erreur |
| Gel V2 | Contrat OpenAPI monté : uniquement des étiquettes « V1 — … » |

## Limites connues

- Le parcours n'a pas été rejoué dans un navigateur ni sur un appareil. Côté Web et Mobile, la preuve repose sur la compilation ; le parcours fonctionnel est prouvé côté API.
- `npm test` (suite historique) contient encore 26 fichiers V2 à V5 en échec au chargement. `npm run verify` l'appelle et reste donc rouge tant que ces fichiers n'en sont pas retirés ou que leurs modules ne sont pas réintégrés. **La référence V1 est `npm run test:v1`.**
- `check:models` signale toujours 7 modèles géospatiaux (V3) sans point d'écriture. Ces modèles sont hors périmètre.
- Les autres recettes E2E V1 de `test:e2e` n'ont pas été relancées dans cette passe (stabilisation, idempotence, sync mobile…), car chacune démarre son propre PostgreSQL.
- Les événements sont lus à la demande par les consommateurs. Un relais de webhooks signés pourra être ajouté au-dessus de l'outbox.
- V2, hors périmètre : `Listing.productionId` sera ajouté quand la Marketplace sera montée. Le contrat `publication` et le `lotCode` sont prêts.

## Fichiers modifiés

- **Schéma et migration :** `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261201000000_socle_v1_consolidation/migration.sql`
- **Nouveaux fichiers :** `backend/src/shared/domainEvents.js`, `backend/src/shared/traceCodes.js`, `backend/src/middleware/serviceAuth.js`, `backend/src/modules/integration/*`, `backend/scripts/test-v1.mjs`, `backend/tests/socleV1Consolidation.test.mjs`, `backend/tests/e2eV1Flow.test.mjs`
- **Services :** `farms`, `plots`, `productions`, `organizations` (service et schéma), `admin.service.js`, `shared/audit.js`, `shared/http/errorHandler.js` ; montage dans `routes/index.js`
- **Tests :** `auditLot1`, `families-v1.integration`, `webLinks`, `adminOperations`, `helpers/fakePrisma.mjs` ; `policies.integration` supprimé
- **Contrat et configuration :** `scripts/generate-openapi.mjs`, `src/docs/openapi.json` (régénéré), `.env.example`, `package.json` (`test:v1`, suites) ; `.env` local (ligne `EMAIL_API_KEY` uniquement)
- **Web :** `services/types.ts`, `pages/farmer/Plots/Detail.tsx`, `pages/farmer/Productions.tsx`, `i18n/ui.{fr,en}.ts`
- **Mobile :** `services/api/types.ts`, `app/farmer/plots/[id].tsx`, `app/farmer/(tabs)/productions.tsx`, `i18n/ui.{fr,en}.ts`
