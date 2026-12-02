# AGRIKONNECT AFRICA V1 — Dossier des décisions en attente (D1 à D14)

- **Date :** 2026-12-02
- **État :** **arbitré le 2026-12-02** — décisions appliquées, voir [RAPPORT_EXECUTION_ARBITRAGES_V1_2026-12-02.md](RAPPORT_EXECUTION_ARBITRAGES_V1_2026-12-02.md).
- **Accompagne :** [RAPPORT_CONSOLIDE_V1_2026-12-02.md](RAPPORT_CONSOLIDE_V1_2026-12-02.md)
- **Preuves :** [preuves-v1-2026-12-02/](preuves-v1-2026-12-02/)

**Ordre de traitement demandé :** D10 (contradictions documentaires, à résoudre à partir des documents officiels V1), puis les arbitrages techniques. Plusieurs décisions techniques dépendent de D10 : D8 dépend de D10-b, et D11 dépend de D10-h.

**Documents de référence** (chemins relatifs à `Document/`, hors dépôt) :

| Abréviation | Document |
|---|---|
| **V1** | `version/Version Md/V1.md` |
| **STRAT** | `version/Version Md/CAHIER DES CHARGES STRATÉGIQUE ET FONCTIONNEL.md` |
| **CDC-02** | `Global/Globamd/AGRIKONNECT AFRICA CAHIER DES CHARGES DES SPÉCIFICATIONS FONCTIONNELLES DÉTAILLÉES.md` |
| **GLOBAL** | `Global/Globamd/AGRIKONNECT AFRICA cahier de charg Globale.md` |
| **ORGA** | `version/Version Md/Organisation officielle des documents AGRICONNECT AFRICA — V1 à V5.md` |
| **REFS** | `version/Version Md/Documents de references.md` |
| **DEV-V2** | `version/Version Md/DÉVELOPPEMENT — V2.md` (lecture de périmètre seulement) |
| **CHARTE** | `AGRIKONNECT_ARCHITECTURE_CHARTER.md` (racine du dépôt, non commitée) |
| **CATALOGUE** | catalogues d'exigences du dépôt : `backend/scripts/check-traceability.mjs`, `backend/scripts/check-requirements.mjs` |

**Statuts :** ✔ terminé et vérifié · ◐ terminé, non vérifié · ◑ partiel · ✘ à faire · ⛔ bloqué (décision requise)

---

## D10 — Contradictions documentaires (prioritaire) ⛔

### D10-a — Academia : fondations en V1 ou entièrement en V2 ?

- **Constat technique :**
  - 4 tables `academic_*` existent dans le schéma et dans la base `uatx***` (migration `20261125000000_academia_foundations`).
  - Aucune route Academia n'est montée dans `main`.
  - 7 permissions `academia.*`, `affiliations.*` et `institutions.*` sont définies mais non utilisées.
- **Documents :**
  - **V1** §3 (V1-F12) et §3.11 : « fondations techniques et organisationnelles uniquement ».
  - **STRAT** §4.3 F et §4.4 : « Fondation technique d'Academia » en V1.
  - **ORGA** §2 V1, point 12 : « socle technique d'Academia ».
  - **CHARTE** §1 : Academia, portail et espace, en **V2** (`feat/v2-marketplace-academia`).
- **Options et conséquences :**
  - *(A) Fondations en V1 (V1, STRAT, ORGA)* : tables et permissions conservées dans `main`, sans route, ni écran, ni activation. Il faudra amender la CHARTE et documenter le mécanisme d'activation contrôlée (STRAT §4.3 F).
  - *(B) Tout en V2 (CHARTE)* : retrait de la migration et des modèles de `main`. C'est une migration destructive sur une base où les tables existent déjà, et une rupture avec `V1.md`.
- **Fichiers concernés :**
  - `backend/prisma/schema.prisma` (modèles `Academic*`) ;
  - `backend/prisma/migrations/20261125000000_academia_foundations/` ;
  - `backend/src/shared/permissions.js` ;
  - `AGRIKONNECT_ARCHITECTURE_CHARTER.md`.
- **Risques de régression :** (B) fait diverger le schéma de `main` et la base `uatx***` (dérive), et casse `check:migrations`.
- **Tests après arbitrage :** `check:migrations` ; contrôle de dérive client Prisma ↔ base cible ; `check:perms` ; `test:v1`.

### D10-b — Messagerie, appels et notifications push : périmètre V1 ?

- **Constat technique :**
  - Fonctionnalités complètes dans `main` : `/messaging` (13 opérations), `/calls` (12), `/notifications` (7), push FCM.
  - Écrans web et mobile présents ; tests dans `test:v1`.
  - Intégrées aux 8 rôles V1 par le commit `1d310f1`.
- **Documents :**
  - **V1** §3 : aucun domaine « messagerie » ni « appels ». §6.1 cite Socket.IO « pour les fonctionnalités temps réel existantes ».
  - **STRAT** §4.3 A : « notifications de base » ; §4.3 E : « notifications » mobiles ; §9 : « Communication : Base » en V1 ; §11.4 : messagerie comme fonction transversale.
  - **CHARTE** §1 : « Messagerie interne, Appels, Notifications Push » en V1.
  - **CATALOGUE** : `MSG` et `NOTIF` classés V2.
- **Options et conséquences :**
  - *(A) En V1 (CHARTE et STRAT)* : reclasser `MSG` et `NOTIF` en V1 dans le CATALOGUE, et documenter l'écart avec `V1.md` §3.
  - *(B) Hors V1 (V1 §3 et CATALOGUE)* : retirer menus, routes et écrans de la V1. C'est une rupture avec la décision du 01/12 et avec l'APK compilé.
- **Fichiers concernés :**
  - `backend/scripts/check-traceability.mjs`, `backend/scripts/check-requirements.mjs` (catalogue) ;
  - `apps/web/src/lib/space-nav.ts`, `apps/Mobile/src/lib/space-nav.ts` ;
  - `backend/src/routes/index.js`.
- **Risques de régression :** (B) touche 3 modules, 2 clients et des tests de parité.
- **Tests après arbitrage :** `check:trace:v1`, `check:req:v1`, tests de navigation web et mobile, `test:v1`.

### D10-c — MFA : V1 ou V4 ?

- **Constat technique :** MFA TOTP complète dans `main` (`auth/mfa.service.js`, `mfaProof.js`, `requireSuperAdmin`), testée.
- **Documents :**
  - **V1** §3.2 : « mécanismes MFA/OTP lorsqu'ils sont requis ».
  - **STRAT** §4.3 A : « MFA et sécurisation des comptes » en V1.
  - **CATALOGUE** : famille `MFA` classée V4 (« NFR-01 »).
- **Options :**
  - *(A) Reclasser `MFA` en V1 dans le CATALOGUE* : cohérent avec V1 et STRAT.
  - *(B) Conserver V4* : la V1 garde une fonction classée hors périmètre.
- **Fichiers concernés :** `backend/scripts/check-traceability.mjs`, `backend/scripts/check-requirements.mjs`.
- **Risques de régression :** nuls sur le code (catalogue seulement).
- **Tests après arbitrage :** `check:trace:v1`, `check:req:v1`.

### D10-d — NFR-04 « pas de survente sous concurrence » classée V1

- **Constat technique :** l'exigence est rattachée au module `market` (marketplace), absent de `main`. C'est l'un des 2 écarts de `check:req:v1`.
- **Documents :** **V1** §15 (marketplace et commandes en V2) ; **CATALOGUE** (NFR-04, v1).
- **Options :**
  - *(A) Reclasser en V2* : `check:req:v1` passe à 72/73.
  - *(B) Conserver en V1* : écart permanent, à justifier.
- **Fichiers concernés :** `backend/scripts/check-requirements.mjs`.
- **Risques de régression :** nuls.
- **Tests après arbitrage :** `check:req:v1`.

### D10-e — NFR-07 « temps réel en lecture seule » contre `send_message` par socket

- **Constat technique :**
  - Le temps réel de `main` accepte des écritures : l'événement socket `send_message` crée des messages (`backend/src/realtime/`, `sendGuard.js`).
  - Côté production, `REALTIME_ENABLED` vaut `false` dans `render.yaml`.
  - C'est le second écart de `check:req:v1`.
- **Documents :** **CATALOGUE** (NFR-07, v1) ; **V1** §6.1 (Socket.IO existant) ; **CHARTE** §1 (Socket.IO `/realtime` en V2).
- **Options et conséquences :**
  - *(A) L'exigence prime* : retirer l'écriture par socket, au profit de la seule API REST. Impact sur la messagerie mobile hors ligne (OFF-4a).
  - *(B) Le code prime* : amender NFR-07 (écriture gardée par `sendGuard`).
  - *(C) Temps réel classé V2 (CHARTE)* : NFR-07 hors V1.
- **Fichiers concernés :** `backend/src/realtime/*.js`, `apps/*/src/services/realtime.ts`, `backend/scripts/check-requirements.mjs`.
- **Risques de régression :** (A) touche l'envoi de messages hors ligne sur mobile.
- **Tests après arbitrage :** tests de messagerie (`messaging.integration`), tests mobiles hors ligne, `check:req:v1`.

### D10-f — Identifiants ID-10 et PROD-05 absents du catalogue

- **Constat technique :**
  - `ID-10` est cité dans `backend/tests/e2e/idempotenceV1.e2e.test.mjs`.
  - `PROD-05` est cité dans `backend/tests/families-v1.integration.test.mjs`.
  - Ni l'un ni l'autre n'est catalogué : `check:req:v1` sort en échec.
- **Documents :** **CDC-02** §13 (récoltes) ; **V1** §16 étape 2 (toute exigence doit avoir une source).
- **Options :**
  - *(A) Ajouter au catalogue avec leur source* : à confirmer, car leur document d'origine n'est pas identifié.
  - *(B) Renommer dans les tests* vers un identifiant existant.
- **Fichiers concernés :** `backend/scripts/check-requirements.mjs`, les deux tests.
- **Risques de régression :** nuls.
- **Tests après arbitrage :** `check:req:v1`.

### D10-g — Campagnes agricoles, activités agricoles, inventaire initial

- **Constat technique :**
  - **Absents de `main`** : pas de module, pas de route, pas d'écran.
  - Seuls existent l'historique cultural (`plot_crop_history`) et le modèle `InventoryItem` (commerce, V2).
- **Documents :**
  - **STRAT** §4.3 D : « campagnes agricoles, enregistrement des activités agricoles, inventaire agricole initial » en V1.
  - **CDC-02** §11 (CAMP-001 à CAMP-003) et §12 (ACT-001 à ACT-004), sans version.
  - **V1** §3 : ne les cite pas ; §1.1 : « ne pas inventer » ; §15 : « gestion agricole : base ».
- **Options et conséquences :**
  - *(A) Hors V1 (V1 fait foi)* : documenter l'écart avec STRAT.
  - *(B) En V1 (STRAT fait foi)* : développement de 2 ou 3 nouveaux modules (schéma, migration, API, écrans web et mobile, tests), soit un chantier important.
- **Fichiers concernés :** (B) nouveaux modules `backend/src/modules/*`, `schema.prisma`, nouvelle migration, pages web et écrans mobiles.
- **Risques de régression :** (B) nouvelle migration (base cible et production non vérifiées), nouvelles permissions.
- **Tests après arbitrage :** (B) suite complète : unitaires, bout en bout, `check:migrations`, contrôle de dérive, parité web et mobile.

### D10-h — Invitations et import de membres de coopérative

- **Constat technique :** fonctionnalités présentes dans `main` : `POST /cooperatives/:id/members`, `POST /cooperatives/:id/members/import`, écrans `/organization/invitations` et `member-import`.
- **Documents :**
  - **V1** §3.10 et §4.3 F : « Les processus avancés d'invitation, d'import […] doivent être confirmés avant intégration ».
  - **STRAT** §4.3 C : « Invitations », « Import des membres » en V1.
  - **CDC-02** §7.3 (ORG-003).
- **Options :**
  - *(A) Confirmer en V1 (STRAT, CDC-02)* : conserver.
  - *(B) Non confirmé* : désactiver et masquer.
- **Fichiers concernés :** `backend/src/modules/cooperatives/*`, écrans d'organisation web et mobile.
- **Risques de régression :** (B) retrait de fonctions déjà utilisées en recette.
- **Tests après arbitrage :** tests COOP, `test:v1`, navigation.

---

## D1 — Emplacement documentaire officiel ⛔

- **Constat :**
  - 70 documents suivis ont été déplacés de `docs/` et `backend/docs/` vers `medoc/` (le 02/12 à 09:08, pas de mon fait).
  - Les rapports du 02/12 sont dans `docs/`, à ta demande.
  - 6 scripts dépendent des anciens chemins, dont 3 sont cassés (`check-cdc`, `check-hardware-doc`, `recalibrate-hardware-doc`).
- **Documents :** **V1** §1.2 (cite `docs/SPEC-SUPER-ADMIN.md`, `docs/PAGES-PROJET.md`, `backend/docs/PERIMETRE-BACKEND.md`) ; **ORGA** §5.
- **Options et conséquences :**
  - *(A) Valider `medoc/`* : corriger les 6 scripts et les références documentaires. Les chemins cités par V1 §1.2 deviennent caducs.
  - *(B) Restaurer `docs/` et `backend/docs/`* : depuis `medoc/` (69 identiques) ou depuis `HEAD`.
  - *(C) Mixte* : rapports dans `docs/`, référentiel dans `medoc/`.
- **Fichiers concernés :**
  - `backend/package.json` (`docs:requirements`) ;
  - `backend/scripts/check-cdc.mjs`, `check-hardware-doc.mjs`, `recalibrate-hardware-doc.mjs`, `check-requirements.mjs`, `check-traceability.mjs` ;
  - table de correspondance : `preuves-v1-2026-12-02/etat-initial/correspondance.tsv`.
- **Risques de régression :** scripts de contrôle hors `test:v1`. Une erreur de chemin passe donc inaperçue tant que ces scripts ne sont pas lancés.
- **Tests après arbitrage :** `npm run check:cdc`, `check:hardware-doc`, `docs:requirements`, `docs:traceability`, `test:v1`.

## D2 — `backend/docs/DOC-TECH-1.md` écrasé par collision ⛔

- **Constat :** deux versions existaient (`docs/` : 228 lignes ; `backend/docs/` : 182 lignes, blob `ff5fd0b`). Seule la première est dans `medoc/`. La seconde reste intacte dans `HEAD`.
- **Documents :** **V1** §1.2 (« Documentation technique officielle »).
- **Options :**
  - *(A) Restaurer depuis `HEAD` sous un nom distinct* (ex. `medoc/DOC-TECH-1-backend.md`).
  - *(B) Abandonner* : la version est perdue dès le prochain commit des suppressions.
- **Fichiers concernés :** `medoc/` ou `backend/docs/`.
- **Risques de régression :** aucun sur le code.
- **Tests après arbitrage :** comparaison d'empreinte avec `git rev-parse HEAD:backend/docs/DOC-TECH-1.md`.

## D3 — Limiteur global de l'API (300 / 15 min / IP) ⛔

- **Constat :** la correction E1 couvre l'authentification. Le limiteur **global** (`globalLimiter`, `backend/src/middleware/rateLimit.js`) reste par IP pour toute l'API. Une coopérative ou un réseau mobile partagé peut l'atteindre en usage normal.
- **Documents :** **V1** §10.1 (« limitation de débit ») ; **CHARTE** §2.4 (Redis pour la limitation de débit).
- **Options et conséquences :**
  - *(A) Compter par utilisateur authentifié*, sinon par IP : plus juste, mais exige de connaître l'utilisateur avant le limiteur (ordre des middlewares).
  - *(B) Relever le seuil* : simple, mais protège moins.
  - *(C) Conserver* : risque de 429 collectifs.
  - *(D) Redis partagé* : exige une infrastructure (CHARTE).
- **Fichiers concernés :** `backend/src/middleware/rateLimit.js`, `backend/src/app.js`.
- **Risques de régression :** contournement si la clé est mal choisie ; ordre des middlewares (ce limiteur précède l'authentification).
- **Tests après arbitrage :** test HTTP de deux utilisateurs derrière la même IP (même méthode qu'`authRateLimitV1`), `test:v1`.

## D4 — `zod` 3 → 4 (dernière vulnérabilité backend) ⛔

- **Constat :** GHSA-mrhx-c7xc-m3w5 (épuisement mémoire). Correction disponible uniquement en version majeure 4.6.7. Toutes les validations du backend utilisent `zod` 3.
- **Documents :** **V1** §12.1 (« ne pas mettre à niveau arbitrairement les packages ») ; **CHARTE** §3 (Zod).
- **Options :**
  - *(A) Migrer vers zod 4* : revue de tous les schémas (API modifiée : `.strict()`, messages d'erreur, `z.record`).
  - *(B) Accepter le risque* : atténué par la limite de corps de 1 Mo.
- **Fichiers concernés :** `backend/package.json`, `package-lock.json`, tous les `*.schema.js` et `*.routes.js`, `backend/src/config/env.js`, `backend/src/shared/i18n/` (traduction des erreurs Zod).
- **Risques de régression :** élevés. Formats d'erreur `VALIDATION_ERROR` (contrat d'API web et mobile), messages traduits.
- **Tests après arbitrage :** `test:v1`, `errorCodeContract`, `i18n`, contrat OpenAPI, tests web et mobile.

## D5 — Dépendances mobiles (18 vulnérabilités, dont 1 critique) ⛔

- **Constat :** `cross-spawn` (critique, outillage de build), `follow-redirects`, `websocket-driver`, `terser` corrigeables sans rupture. `@grpc/grpc-js`, `minimatch` et `ws` exigeraient des changements majeurs (`@react-native-firebase`, `expo@52`, `socket.io-client`). Toute correction réécrit `apps/Mobile/package-lock.json` (montée SDK 58.1 non commitée, hors de mon fait).
- **Documents :** **V1** §12.1 ; **V1** §11.4 (tests mobiles).
- **Options et conséquences :**
  - *(A) Valider d'abord la montée SDK 58.1, puis `npm audit fix` sans rupture* : 4 corrections attendues.
  - *(B) Reporter.*
- **Fichiers concernés :** `apps/Mobile/package-lock.json` (empreinte de référence dans `preuves-v1-2026-12-02/etat-initial/package-lock.mobile.sha256.txt`).
- **Risques de régression :** alignement des versions Expo (`expo-doctor`), build EAS.
- **Tests après arbitrage :** `expo-doctor`, `tsc --noEmit`, `node --test tests/*.mts`, `expo export`, build EAS de prévisualisation, essai sur appareil.

## D6 — Web : `ws` via `socket.io-client` ⛔

- **Constat :** 3 vulnérabilités « high » restantes côté web, via `socket.io-client`. Le « correctif » npm serait une rétrogradation majeure (4.2.0). Le temps réel est désactivé en production (`VITE_REALTIME_ENABLED=false`).
- **Documents :** **V1** §12.1.
- **Options :**
  - *(A) Mettre `socket.io-client` à jour vers une version corrigée* : à vérifier.
  - *(B) Accepter le risque* tant que le temps réel est désactivé.
- **Fichiers concernés :** `apps/web/package.json`, `package-lock.json`, `apps/web/src/services/realtime*`.
- **Risques de régression :** connexion temps réel (messagerie, appels).
- **Tests après arbitrage :** `tsc`, `vite build`, `vitest`, essai de messagerie en navigateur.

## D7 — `apps/Mobile/app.json` : `usesCleartextTraffic: true` ⛔

- **Constat :**
  - Propriété ajoutée à 08:43 le 02/12 (pas de mon fait), à la place de `edgeToEdgeEnabled`.
  - Elle est hors schéma Expo : `expo-doctor` donne 19/20.
  - Elle est incluse dans l'APK `b35d80dd` du matin.
  - Le mécanisme correct existe déjà : `app.config.ts:91`, via `expo-build-properties`, n'autorise le trafic en clair que si l'URL de l'API commence par `http://`.
- **Documents :** **V1** §9.4 (sécurité mobile) ; **CHARTE** §5.1.
- **Options :**
  - *(A) Retirer la ligne* : le contrôle repasse à 20/20, et `app.config.ts` reste la seule source.
  - *(B) Conserver* : sans effet garanti (propriété non reconnue par le schéma), mais signal d'alerte permanent.
- **Fichiers concernés :** `apps/Mobile/app.json`.
- **Risques de régression :** en développement local en HTTP (`192.168.x`), le cas est déjà couvert par `app.config.ts`.
- **Tests après arbitrage :** `expo-doctor`, build EAS de prévisualisation, connexion à l'API de production sur appareil.

## D8 — Espace « membre » des rôles non V1 : Messages et Appels ⛔ (dépend de D10-b)

- **Constat :**
  - Le commit `1d310f1` a ajouté `/calls` à l'espace `app`, qui n'est utilisé par **aucun** des 8 rôles V1.
  - INVESTOR, API_CLIENT et PUBLIC_USER voient Messages et Appels sans détenir `messages.read` ni `calls.join` : le serveur répond **403**.
  - BUYER, SUPPLIER, TRANSPORTER et LAB_PARTNER détiennent ces permissions.
  - 7 tests mobiles sont en échec (`apps/Mobile/tests/roles-espaces.test.mts`, « espace membre »).
- **Documents :** **V1** §3.4 points 3 et 7 (« ne pas attribuer des droits par simple masquage », pas de privilège ajouté) ; **V1** §8.3 (« présenter uniquement les actions autorisées »).
- **Options et conséquences :**
  - *(A) Filtrer les entrées par permission* : seuls les rôles autorisés les voient. Le test doit alors calculer le menu attendu par rôle.
  - *(B) Retirer `/calls` de l'espace `app`* : retour à l'état testé.
  - *(C) Accorder les permissions* : extension de droits, contraire à V1 §3.4.
- **Fichiers concernés :** `apps/Mobile/src/lib/space-nav.ts`, `apps/web/src/lib/space-nav.ts`, `apps/Mobile/tests/roles-espaces.test.mts`, `apps/web/tests/roles-navigation.test.ts`.
- **Risques de régression :** parité de navigation web et mobile.
- **Tests après arbitrage :** suite mobile complète (348), vitest web, parité de navigation.

## D9 — Tableau de bord admin mobile réduit par rapport au web ⛔

- **Constat :**
  - Le commit `2c0fa38` du 01/12 a réécrit `apps/Mobile/src/app/admin/dashboard.tsx` en version « exécutive » compacte.
  - Il manque 6 cartes du web (vue d'ensemble des opérations, inscriptions sur 12 mois, couverture géographique, file de vérification, indicateurs métier et sécurité, structure des organisations).
  - Il manque aussi 3 sources de données (`referenceApi.countries`, `farmApi.list`, `adminApi.dashboardExport`).
  - 2 tests de parité sont en échec (`apps/Mobile/tests/dashboard-parity.test.mts`).
- **Documents :** **V1** §9.3 (cohérence web et mobile) ; **V1** §10.3 (jalon Super Admin I2/M1 Dashboard) ; **CDC-02** §5.2.
- **Options :**
  - *(A) Rétablir la parité* : porter les 6 cartes sur mobile.
  - *(B) Accepter un tableau de bord mobile compact* : adapter le test et documenter l'écart.
- **Fichiers concernés :** `apps/Mobile/src/app/admin/dashboard.tsx`, `apps/Mobile/tests/dashboard-parity.test.mts`.
- **Risques de régression :** (A) charge réseau mobile (3 appels de plus) et affichage sur petit écran.
- **Tests après arbitrage :** `dashboard-parity`, `tsc`, essai sur appareil.

## D11 — Audit des changements de consentement d'un membre de coopérative ⛔ (lié à D10-h)

- **Constat :** `updateMember` (`backend/src/modules/cooperatives/cooperatives.service.js`) n'audite que le retrait (`REMOVED`). Les changements de statut et de `consentScopes`, qui ouvrent l'accès aux données du membre, ne sont pas tracés. L'atomicité de l'existant a été corrigée (M3).
- **Documents :** **V1** §5.1 règle 6 (« opérations sensibles → trace d'audit ») ; **V1** §10.2 ; COOP-05 (consentement).
- **Options :**
  - *(A) Ajouter une action d'audit* (ex. `cooperative.member.update`, avec ancien et nouveau consentement).
  - *(B) Conserver.*
- **Fichiers concernés :** `cooperatives.service.js`, et `admin.security` si les actions d'audit sont listées.
- **Risques de régression :** volume du journal d'audit, filtres d'audit de l'administration.
- **Tests après arbitrage :** tests COOP, contrôle de bout en bout de la ligne d'audit, `test:v1`.

## D12 — Garde « dernier SUPER_ADMIN » hors transaction (suspension, suppression) ⛔

- **Constat :** E2 a corrigé la révocation de rôle. `assertNotLastSuperAdmin(id)` reste appelé hors transaction dans `updateUserStatus` (suspension, ligne 323) et lors de la suppression de compte (ligne 888) de `backend/src/modules/admin/admin.service.js`. Deux opérations simultanées peuvent encore retirer le dernier titulaire actif.
- **Documents :** RG-G2 (`SPEC-SUPER-ADMIN`, désormais dans `medoc/`) ; **CHARTE** §5.2.
- **Options :**
  - *(A) Étendre la correction E2* : transaction, même verrou, garde dans la transaction.
  - *(B) Conserver.*
- **Fichiers concernés :** `admin.service.js`.
- **Risques de régression :** faibles (même mécanisme qu'E2).
- **Tests après arbitrage :** extension de `tests/e2eCorrectionsAuditV1.test.mjs` (suspensions simultanées), `adminUsers`.

## D13 — Constats faibles de l'audit ⛔

| Sous-point | Constat | Documents | Options et conséquences | Fichiers | Risques | Tests |
|---|---|---|---|---|---|---|
| F1 | `SUPPORT_AGENT` fait partie de `PRODUCER` et détient `farms.write`, `plots.write`, `productions.write` | V1 §3.4 point 7 ; CDC-02 §4 | (A) retirer du groupe : moindre privilège ; (B) conserver | `backend/src/shared/permissions.js` | écrans de l'espace « support » | `check:perms`, `auditLot2`, navigation |
| F2 | `SETTINGS_SECRET_KEY` se rabat sur `SUPABASE_SERVICE_ROLE_KEY` | V1 §10.1 (chiffrement des secrets) | (A) l'exiger en production : arrêt au démarrage si la variable est absente de Render ; (B) conserver | `admin.settings.service.js`, `env.js` | **démarrage de production impossible si la variable manque** | `startupReport`, `adminSettings` |
| F3 | 13 scripts ponctuels versionnés dans `backend/` ; une adresse e-mail personnelle dans `bootstrap-super-admin.sql` | V1 §12.3 | (A) retirer du suivi Git ; (B) conserver | racine de `backend/` | aucun sur l'exécution | — |
| M6 | `GET /` et `/docs` annoncent la version 5.0.0 et le périmètre V1 à V5 ; parseurs pour `/geospatial/imports`, non monté | V1 §6.4 (contrat) | (A) aligner sur `1.0.0-V1` ; (B) conserver | `backend/src/app.js` | réponses de `/` et `/docs` (consommateurs externes éventuels) | `openapiNotes`, `startupReport` |

## D14 — Hypothèse `trust proxy 1` sur Render ⛔

- **Constat :** `app.set('trust proxy', 1)` suppose un seul proxy. Avec plusieurs proxys (CDN et répartiteur), `req.ip` serait celui du proxy. Les limiteurs (E1) et l'IP d'audit (M4) en dépendent.
- **Documents :** **V1** §10.1 ; **CHARTE** §5.1.
- **Options :**
  - *(A) Vérifier sur Render* (en-têtes reçus) et ajuster le nombre de proxys ;
  - *(B) Conserver.*
- **Fichiers concernés :** `backend/src/app.js`.
- **Risques de régression :** un mauvais réglage rend `req.ip` falsifiable (valeur trop haute) ou partagé par tous les clients (valeur trop basse).
- **Tests après arbitrage :** requête de diagnostic en production, **avec autorisation distincte**.

---

## Rappel des statuts du travail V1 (inchangés)

| Statut | Contenu |
|---|---|
| ✔ Terminé et vérifié | E1, E2, M1, M2, M3, M4, M5 ; contrat OpenAPI ; correctifs de dépendances sans rupture ; tests de navigation FARMER et SUPER_ADMIN · `test:v1` 526/530 + 12/12 · web 64/64 |
| ◐ Terminé, non vérifié | Fonctionnement en navigateur (V1-A12) et sur appareil (V1-A13) |
| ◑ Partiel | Matrice de traçabilité (par domaine, pas par champ) ; documentation V1 (dépend de D1) |
| ⛔ Bloqué | D1 à D14 ; 9 tests mobiles (D8, D9) ; réserves de production (base Render non identifiée, `v1_form_parity` absente de `uatx***`) |

**Aucune option n'a été appliquée.** Aucun commit, push, merge, changement de branche ni opération distante.
