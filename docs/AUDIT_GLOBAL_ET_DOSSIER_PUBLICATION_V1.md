# Audit global V1 et dossier de préparation à la publication — AgriKonnect Africa

**Date :** 2026-12-04 · **Branche :** `main` · **HEAD initial :** `4506de0b22ec571090b1fad21b67ec11234fe75f`

> **Verdict.** AgriKonnect Africa V1 **n'est pas prête à être publiée**. Le code est stable : tous les contrôles automatisés sont verts, la chaîne de migrations est sans écart, et les routes sont toutes gardées. Mais **six bloqueurs** restent ouverts (§11.1) :
>
> - deux concernent des fonctions absentes de l'interface : N4 (dépôt de vérification) et le signalement et le blocage en messagerie ;
> - un concerne la configuration Android (permissions d'appel déclarées alors que les appels sont désactivés) ;
> - trois relèvent de l'environnement réel : base de production non identifiée, aucun build Android produit, recette A12/A13 jamais exécutée.
>
> La Phase 2 V1 reste **ouverte et non validée**. CA7 reste **interdite**.

**Légende des sources** (utilisée dans tout le document) :

| Marque | Sens |
|---|---|
| **[V]** | Vérifié pendant cette mission (commande exécutée ou code lu) |
| **[R]** | Repris d'un rapport antérieur, non ré-exécuté |
| **[NV]** | Non vérifiable sans environnement réel ou accès distant (interdit) |
| **[P]** | Proposition, soumise à autorisation |

---

## Sommaire

1. État initial du dépôt
2. Audit Backend
3. Audit Web
4. Audit Mobile
5. Cohérence entre les trois couches
6. Inventaire des anomalies
7. Corrections réalisées et commits
8. Tests exécutés
9. Tests non exécutés
10. Réserves métier et techniques
11. Préparation à la publication
12. Autorisations nécessaires
13. État Git final

---

## 1. État initial du dépôt [V]

| Élément | Valeur |
|---|---|
| Branche | `main` |
| HEAD | `4506de0` (C-7 / F-04) |
| Chaîne locale | 10 commits linéaires au-dessus de `origin/main` (`5dcd636`) : R1, N1, N2, puis C-1 à C-7 |
| Index | vide |
| Modifications suivies | aucune, hors les 279 suppressions du backup Mobile (AUT-R6/R7, non traitées) |
| Fichiers non suivis | 17 (rapports de `docs/` et `gerenere.md`) |
| `.metro-cache` | 9 916 fichiers suivis, non touchés (R13 non autorisé) |

**Secrets.**

- Aucun secret n'est suivi par Git. La recherche a porté sur les fichiers `.env*` (hors `.example`), les clés privées, les clés de compte de service, `google-services.json`, et sur les motifs de clés API dans tout le dépôt (hors `.metro-cache`). Seul résultat : un identifiant Twilio **fictif** dans un test.
- Le fichier local `backend/agrikonnect-604ec-firebase-adminsdk-*.json` (clé de compte de service Firebase) est **ignoré** (`backend/.gitignore:19`) et absent de l'historique. Il reste présent sur le disque de développement : à conserver hors de tout partage du dossier.

**Référence fonctionnelle.** `V1.md` n'est pas dans le dépôt. La référence utilisée est `docs/AUDIT_CONSOLIDE_REPRISE_V1.md` (matrice V1-F01..F13, réserves, décisions DM-1 à DM-11), complétée par `docs/CADRAGE_LOT_C_PHASE2_V1.md` et `docs/AUDIT_POST_LOT_C_ET_CADRAGE_N4_RK1.md`.

---

## 2. Audit Backend

### 2.1 Contrôles statiques [V]

| Contrôle | Résultat | Commentaire |
|---|---|---|
| `npm run check` | OK | l'application se charge |
| `check:fields` | 113 modèles, 0 problème | accès Prisma cohérents avec le schéma |
| `check:perms` | 47 permissions utilisées, **0 manquante** ; 106 définies et non utilisées | les non-utilisées relèvent des modules hors V1 (sol, saisons, règles, alertes…) |
| `check:mounts` | 0 écart contrat / implémentation | |
| `check:env` | 0 écart | toute variable utilisée est documentée, et inversement |
| `check:trace:v1` | 59/59 exigences couvertes (14 familles) | |
| `check:req:v1` | 82/82 exigences couvertes | |
| `check:cdc` | conforme | |
| `check:migrations` (PostgreSQL embarqué) | **30 migrations appliquées sans erreur ; aucun drift** ; RLS sur **113 tables** ; aucun privilège `anon`, `authenticated` ou `PUBLIC` | contrôle local : n'atteste pas l'état de la base distante [NV] |
| `check:models` | **échec : 7 écarts** | les 7 modèles cités (`CropRecommendation`, `ThresholdAlert`, `SoilPrediction`, `InterpolatedMap`, `SensorAnomaly`, `SeasonFeedback`, `AiModelVersion`) relèvent du **Bloc 2** (hors V1). L'outil n'a pas été adapté au périmètre V1 (AG-17) |

### 2.2 Surface de l'API [V]

- **181 routes** montées (relecture de la pile Express par `scripts/check-frontend-contract.mjs`).
- **Garde des routes.** Toute route sans `authorize` a été relue à la main. Les routes publiques (`/public/*`, `/blog`, `/contact`, `/auth/register`) sont volontairement ouvertes. `/integration/*` passe par `serviceAuth` (jetons de service). Les routes admin sensibles (suppression ou export d'utilisateur, récupérations, pause des tâches, remise à zéro de paramètres) passent par `requireSuperAdmin`, qui **exige aussi le MFA** (`middleware/authorize.js:98-104`).
- **Surface anonyme** couverte par `surfacePublique.e2e` (vert) : aucune route ne répond 2xx sans jeton hors de la liste publique explicite.
- **Isolation.**
  - L'isolation multi-organisation est appliquée par `resolveTenant` et `assertOwnership` (404 pour une ressource d'une autre organisation). Elle est couverte par les e2e `test:v1`.
  - **Exception :** la file admin des vérifications est volontairement transverse à toutes les organisations (permission `verifications.review`, DM-3).

### 2.3 Sécurité applicative [V]

| Point | Constat |
|---|---|
| Configuration de production | Démarrage refusé (`process.exit(1)`) si les clés MFA ou de paramètres, la liste CORS, `PUBLIC_WEB_URL` ou la configuration de messagerie sont invalides (`config/env.js`) |
| Corps de requête | Limite de **1 Mo** (JSON et formulaires) ; 64 Ko pour le webhook LiveKit |
| Proxy | `app.set('trust proxy', 1)` présent (D14) ; comportement réel derrière Render [NV] |
| Limiteur de débit | Stockage PostgreSQL partagé en production (`RATE_LIMIT_STORE`) ; repli mémoire en cas de panne (M-11) |
| Téléversement de fichiers | `POST /media/:id/confirm` **ne vérifie ni l'existence de l'objet, ni sa taille réelle, ni sa signature binaire** ; l'URL signée ne borne pas la taille (AG-13) |
| Médiathèque | Un fichier `DOCUMENT` est stocké avec `kind = PHOTO` et apparaît dans `GET /media` (AG-14) |
| Vérifications | `POST /verifications` sans idempotence serveur ; doublon `PENDING` contrôlé hors transaction (AG-12) ; `storageKey` exposé dans la file admin (RK1) |
| Jetons push (F-10) | Contrôle correct, mais lecture puis `upsert` sans verrou : deux enregistrements **simultanés** du même jeton par deux comptes ne sont pas sérialisés (AG-18). Sans effet tant que le push est désactivé (DM-6) |

### 2.4 Dépendances (`npm audit --omit=dev`) [V]

| Couche | Avis élevés | Analyse |
|---|---|---|
| Backend | `zod` 3.23 (épuisement mémoire sur des collections volumineuses) | Exposition **atténuée** par la limite de 1 Mo. Le correctif impose zod 4 (changement majeur, migration de tous les schémas). À planifier, sans urgence bloquante (AG-09) |
| Web | `ws` 8.21.3 via `socket.io-client` | `ws` n'est pas embarqué dans le bundle navigateur (le navigateur utilise son WebSocket natif) ; temps réel désactivé en production. Correctif : `overrides` `ws >= 8.23` (le correctif proposé par `npm audit`, une rétrogradation vers `socket.io-client@4.2.0`, n'est pas pertinent) |
| Mobile | `ws`, et `firebase`, `@grpc/grpc-js` en transitif via `@react-native-firebase` | Avis portant sur des modules Node.js (gRPC, Firestore) non utilisés par l'application React Native. Correctifs proposés par `npm audit` non pertinents (rétrogradation majeure). À traiter par `overrides` après vérification |

### 2.5 Résultats des suites [V]

Voir §8.

---

## 3. Audit Web

| Domaine | Constat [V] |
|---|---|
| Typage | `tsc --noEmit` : 0 erreur |
| Tests | vitest : **109/109** (15 fichiers) |
| Build de production | `vite build` : OK. Plus gros fichiers : `vendor-livekit` 524 Ko (appels seulement), `vendor-react` 198 Ko ; `dist` 8,1 Mo au total ; sourcemaps désactivées (`vite.config.ts:46`) |
| Écrans | 93 fichiers sous `src/pages` |
| Données simulées | Aucune trouvée dans le code client (recherche : mock, faker, simul, lorem, données fictives) |
| Rechargement forcé | Un seul `window.location.reload()`, dans `AppErrorBoundary` (reprise après plantage) : légitime, ne masque pas une erreur d'API |
| Temps réel | Les deux clients Socket.IO sont gardés par `REALTIME_ENABLED` (R9) |
| Exposition V2 | Academia et Marketplace n'apparaissent que dans le contenu public de feuille de route (`lib/contenu-public.ts`) : aucune route, aucun appel |
| Statut de vérification (N3) | 5 comparaisons `=== 'VERIFIED'` toujours fausses (`pages/admin/Dashboard.tsx:144`, `pages/farmer/index.tsx:152,160`…) ; libellés de niveau bruts (`pages/admin/Farms.tsx:26`, `pages/app/FarmDetail.tsx:53`, `pages/farmer/Farms/Detail.tsx:55`) |
| Signalement et blocage en messagerie | **Absents** : `messagingApi.reportMessage`, `block` et `archive` existent mais ne sont appelés par aucun écran (AG-02) |
| Publication d'une exploitation | **Absente** : aucun écran n'appelle `PATCH /farms/:id/publish` (AG-04) |
| Suppression d'exploitation, de parcelle ou de récolte | Aucune interface (`farmApi.remove`, `plotApi.remove`, `productionApi.remove` non utilisés) (AG-16) |
| Pause et reprise des tâches (R6) | Aucune interface (`adminApi.pauseJob` et `resumeJob` non utilisés) ; sans effet tant que `JOBS_ENABLED=false` |
| i18n | Carte « Confidentialité et données » en français en dur (`components/settings/AccountSettingsPanel.tsx:168-178`) (AG-23) |
| Client mort | `mediaApi.uploadUrl` envoie `size` alors que le serveur attend `sizeBytes` ; aucun appelant (AG-15) |
| Suppression de compte | Présente (`DELETE /me`) |

---

## 4. Audit Mobile

| Domaine | Constat [V] |
|---|---|
| Typage | `tsc --noEmit` (compilateur du projet) : 0 erreur |
| Tests | `node --test` : **415/415** (64 suites) |
| Expo Doctor | **20/20** contrôles OK |
| Écrans | 124 fichiers sous `src/app` (Expo Router) ; Expo SDK 58.1, React Native 0.88.1 |
| Identité | `com.agrikonnect.africa`, version 1.0.0, propriétaire EAS `omedevs-team`, `appVersionSource: remote` (numéro de build géré par EAS) |
| Stockage sécurisé | Jetons de session dans SecureStore (`lib/secure-storage.ts`, `store/auth.ts`) ; cache hors ligne SQLite **non chiffré** (WM-F2) |
| Statut de vérification (N3) | 3 comparaisons `=== 'VERIFIED'` (`app/farmer/(tabs)/index.tsx:73,92`, `app/farmer/farms/[id].tsx:71`) ; libellés bruts dans l'annuaire public (`app/public-site/farmers.tsx:38`, `app/public-site/producteurs/index.tsx:38`) |
| Signalement et blocage | **Absents** (AG-02) |
| Publication d'une exploitation | **Absente** (AG-04) |
| Profils EAS | `preview` et `production` : `EXPO_PUBLIC_PUSH=true`, `EXPO_PUBLIC_NATIVE_CALLS=true`, `EXPO_PUBLIC_REALTIME_ENABLED=false`, `SENTRY_DISABLE_AUTO_UPLOAD=true`. **`EXPO_PUBLIC_API_BASE_URL` n'est pas dans la version commitée de `eas.json`** : elle vient des environnements EAS distants [NV] (R3). Une modification non commitée, apparue pendant la mission, l'ajoute avec une valeur erronée (AG-28) |
| Permissions Android effectives (profils `preview` et `production`) | `CAMERA`, `ACCESS_FINE/COARSE_LOCATION`, plus, du fait du push et des appels natifs (`app.config.ts:100-115`) : `POST_NOTIFICATIONS`, `WAKE_LOCK`, `VIBRATE`, **`USE_FULL_SCREEN_INTENT`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `BLUETOOTH_CONNECT`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE`, `FOREGROUND_SERVICE_PHONE_CALL`, `MANAGE_OWN_CALLS`, `READ_PHONE_STATE`, `CALL_PHONE`** — alors que le push est reporté (DM-6) et que les appels sont désactivés côté API (`CALLS_ENABLED=false`) (AG-03) |
| Dossier `android/` local | Présent, ignoré par Git, obsolète [R] (R2) ; `google-services.json` local, ignoré |
| Hors ligne | Écritures via `OfflineSyncEngine` et `ecrituresHorsLigne` ; non exercé sur appareil [NV] |

---

## 5. Cohérence entre les trois couches [V]

### 5.1 Contrat Backend ↔ clients

`scripts/check-frontend-contract.mjs` : 181 routes, 135 appels clients distincts. Un seul « appel sans route » est signalé, **faux positif** : `DELETE /messaging/conversations` est en réalité `…/conversations/:id/members/:orgId`, un chemin construit par concaténation que le script ne lit pas. Les 47 « routes jamais appelées » ont été relues :

| Catégorie | Routes | Lecture |
|---|---|---|
| Normales (hors clients) | `/docs`, `/health`, `GET /`, `/integration/*`, `/webhooks/livekit` | attendu |
| Appelées autrement | `/calls/*`, `/me/push-devices`, `/notifications/register-token`, `/auth/mfa/verify`, `crop-history` | faux positifs (autre client HTTP ou chemin construit) |
| **Fonctions sans interface** | `POST /messages/:id/report`, blocage, archivage (AG-02) ; `PATCH /farms/:id/publish` (AG-04) ; `DELETE` d'exploitation, de parcelle, de récolte (AG-16) ; pause et reprise des tâches (R6) ; `admin/flags`, `settings/history`, `recoveries` (super-admin, sans écran) | à arbitrer |

### 5.2 Parité Web ↔ Mobile

Comparaison des appels `api.*` des deux clients (145 sur le Web, 147 sur le Mobile) :

- **Web seulement :** gestion des articles de blog (admin).
- **Mobile seulement :** appareils push, historique d'appels, pairs d'une conversation, jeton FCM (fonctions natives).
- Les modules partagés `decision-verification.ts` et `corps-erreur.ts` sont **identiques octet pour octet** entre les deux clients.

### 5.3 Capacités réelles ↔ interfaces

| Fonction affichée | Capacité réelle |
|---|---|
| Badge « exploitation vérifiée » | Jamais vert (N3) |
| Annuaire public des exploitations | Vide en production : aucune exploitation ne peut être publiée par l'interface (AG-04) |
| Écran « Ma vérification » | Lecture seule : aucun dépôt possible (N4) |
| Appels audio et push | Écrans et permissions présents sur Mobile ; services désactivés côté API en production |

---

## 6. Inventaire des anomalies

Gravité : **B** = bloquant (publication ou recette) · **Maj** = majeure · **Moy** = moyenne · **Min** = mineure. Source : **[V]** ou **[R]**.

| Id | Couche | Fichier / emplacement | Problème | Grav. | Conséquence utilisateur | Cause technique | Correction proposée | Tests | Décision requise |
|---|---|---|---|---|---|---|---|---|---|
| **AG-01** (N4) [V] | Web + Mobile + Backend | écrans « Ma vérification » ; `verification.service.js:42-103` | Pas de dépôt de demande de vérification | **B** (recette VER-01) | Un producteur ne peut pas demander sa vérification | Écrans de lecture seulement ; aucune création de `Document` | Cadrage `AUDIT_POST_LOT_C_ET_CADRAGE_N4_RK1.md` | §5.9 du cadrage | **AUT-N4**, D-N4-1 à D-N4-7 |
| **AG-02** [V] | Web + Mobile | conversation ; `endpoints.ts` (`reportMessage`, `block`, `archive`) | Ni signalement, ni blocage en messagerie | **B** (publication Android : règles Google Play sur les contenus entre utilisateurs) ; Maj (Web) | Impossible de signaler un abus ou de bloquer un interlocuteur | Routes backend présentes (`messaging.routes.js:126`, `block`, `archive`), aucune interface | Menu « Signaler ce message » et « Bloquer la conversation » (Web et Mobile), avec motif ; traitement existant côté admin (`/admin/reports`) | vitest et `node --test` (appel, erreurs, i18n) ; e2e backend existant (M3) | Autorisation ; confirmation que le blocage est dans le périmètre V1 |
| **AG-03** [V] | Mobile (config) | `apps/Mobile/eas.json` (profils `preview`, `production`) ; `app.config.ts:91-115` | Push et appels natifs activés dans les builds alors que push (DM-6) et appels (`CALLS_ENABLED=false`) sont désactivés | **B** (publication Play) | Demandes de permissions (notifications, micro, téléphone) sans fonction réelle ; risque de refus par Google Play (`USE_FULL_SCREEN_INTENT`, `FOREGROUND_SERVICE_PHONE_CALL`, `CALL_PHONE`, `READ_PHONE_STATE` exigent une justification) | Drapeaux `EXPO_PUBLIC_PUSH` et `EXPO_PUBLIC_NATIVE_CALLS` à `true` dans les profils | Passer les deux drapeaux à `false` dans `preview` et `production` tant que push et appels ne sont pas activés ; les rétablir ensemble avec `PUSH_ENABLED` et `CALLS_ENABLED` | `expo config --type public` : permissions attendues ; `node --test` | **Décision : appels audio dans la V1 Mobile publiée ?** (non tranché par DM-1 à DM-10) |
| **AG-04** [V] | Web + Mobile | `farms.routes.js:31-37` (`PATCH /farms/:id/publish`) ; `schema.prisma:436` (`isPublic` défaut `false`) | Aucune interface de publication d'une exploitation | **Maj** | L'annuaire public reste vide en production ; un producteur ne peut pas rendre sa fiche visible | Route et schéma prêts ; aucun appel client | Interrupteur « Publier ma fiche » sur le détail d'exploitation (Web et Mobile), avec texte de consentement | vitest, `node --test` ; e2e `publish` existant à confirmer | **Décision : publication à l'initiative du producteur (consentement) en V1 ?** |
| **AG-05** [R]/[NV] | Backend / exploitation | `render.yaml` (pas de `preDeployCommand`) | Base de production non identifiée ; migrations non appliquées automatiquement au déploiement | **B** | Risque de démarrer sur un schéma incomplet | Aucune étape `prisma migrate deploy` au déploiement | Procédure §11.5 : `migrate status`, puis `migrate deploy` sur `DIRECT_URL`, avant le déploiement | `migrate status` (lecture) | Autorisation d'accès en lecture, puis d'écriture |
| **AG-06** [R] (R2) | Mobile | — | Aucun build Android produit pour la version actuelle | **B** | Aucune installation possible | Jamais exécuté | Build EAS `preview` (APK interne), sous autorisation | Expo Doctor (OK), A13 | Autorisation EAS |
| **AG-07** [R]/[NV] (A12/A13) | Toutes | — | Recette navigateur et appareil jamais exécutée | **B** | — | — | Après CA7 | Scénarios §9 | Autorisation CA7 |
| **AG-08** [V] | Backend (config) | `render.yaml` | Variables des fournisseurs absentes : `EMAIL_API_KEY`, `EMAIL_FROM`, `TWILIO_*`, `SMS_*`, `CONTACT_NOTIFY_EMAIL`, `SUPABASE_BUCKET_*`, `RATE_LIMIT_STORE`… | Moy | Déploiement non reproductible depuis le fichier ; risque d'oubli | Ajout manuel dans le tableau de bord | Déclarer les clés secrètes en `sync: false` dans `render.yaml` | relecture ; démarrage en production refusé si incomplet (garde existante) | Non |
| **AG-09** [V] | 3 couches | `package.json` | Avis `npm audit` élevés (§2.4) | Moy | Faible exposition réelle | Versions de `zod`, `ws`, transitifs Firebase | `overrides` `ws >= 8.23` (Web, Mobile) ; migration zod 4 planifiée ; examen Firebase | Suites complètes après mise à jour | Non |
| **AG-10** (N3) [V] | Web + Mobile | 11 occurrences (§3, §4) | Comparaisons à `'VERIFIED'` toujours fausses | Maj | Exploitation approuvée affichée en orange ; compteur de vérifiées à 0 | La valeur `VERIFIED` n'existe pas dans `VerificationLevel` | Module partagé `statut-verification-exploitation.ts` (DM-1) | parité Web/Mobile, libellés i18n | Autorisation N3 |
| **AG-11** (RK1) [V] | Backend + admin | `verification.service.js:166-168` | Pièces jointes non consultables ; `storageKey` exposé | Maj | L'admin décide sans voir les justificatifs | — | Cadrage N4/RK1 | idem | AUT-N4 |
| **AG-12** [V] | Backend | `verification.routes.js:15-20` ; `verification.service.js:69-73` | Dépôt sans idempotence serveur ; contrôle `PENDING` hors transaction | Moy | Doublons possibles (double clic, réseau instable) | Middleware non monté ; pas de verrou | `idempotenceTransactionnelle` + `pg_advisory_xact_lock` (étape N4-1) | e2e concurrence | AUT-N4 |
| **AG-13** [V] | Backend | `media.service.js:111-147` | Confirmation d'un fichier sans contrôle réel | Moy (sécurité) | Fichier hors limite ou de mauvais type accepté (photos, pièces de messagerie) | L'URL signée ne borne pas la taille ; aucun contrôle a posteriori | Relecture de l'objet à la confirmation : taille, signature binaire ; suppression si refus | unitaires et e2e (stockage simulé) | Autorisation |
| **AG-14** [V] | Backend | `media.service.js:26,40-56` | `DOCUMENT` stocké comme `PHOTO`, listé dans `GET /media` | Moy | Un document peut apparaître dans la médiathèque | `kindEnBase` | Exclure les clés `…/documents/…` de `GET /media` | unitaire | Autorisation |
| **AG-15** [V] | Web | `services/endpoints.ts:674-677` | Client mort au contrat faux | Min | Aucune (non appelé) | `size` au lieu de `sizeBytes` | Corriger ou supprimer | tsc | Non |
| **AG-16** [V] | Web + Mobile | `endpoints.ts` (`remove`) | Pas de suppression d'exploitation, de parcelle ou de récolte | Moy | Impossible de corriger une saisie erronée | Routes présentes, aucune interface | Selon décision | — | **Décision : suppression autorisée malgré la traçabilité `PLT` / `LOT` ?** |
| **AG-17** [V] | Backend (outillage) | `scripts/check-model-writes.mjs` ; script `verify` | `check:models` échoue sur 7 modèles hors V1 ; `verify` agrège des suites V2 à V5 | Min | Aucune (outillage) | Outils non adaptés au périmètre V1 | Exceptions justifiées « Bloc 2, hors V1 » ; script `verify:v1` | exécution | Non |
| **AG-18** [V] | Backend | `push.service.js` (`enregistrer`) | Course entre deux enregistrements simultanés du même jeton | Min (push désactivé) | Aucune en V1 | Lecture puis `upsert` sans verrou | `pg_advisory_xact_lock(hash(provider, token))` en tête de transaction | e2e concurrent | Non (avant l'activation du push) |
| **AG-19** [V] | Backend | `shared/i18n/index.js` | Borne F-09 de 1 000 caractères au lieu de 500 | Info | Aucune | Plus long gabarit : 142 caractères ; pire cas mesuré : 3,5 ms | **Conserver 1 000** (marge pour les paramètres) et documenter | — | Non |
| **AG-20** (R6) [R]/[V] | Web | — | Pas d'interface de pause et de reprise des tâches | Min | Aucune tant que `JOBS_ENABLED=false` | — | Écran admin, si les tâches sont activées | — | Non |
| **AG-21** (WM-F2) [R] | Mobile | `db/database.ts` | Cache hors ligne non chiffré | Moy | Données lisibles sur un appareil compromis | SQLite en clair | SQLCipher, ou limiter les données mises en cache | — | Arbitrage sécurité / coût |
| **AG-22** (WM-F8) [V] | Web + Mobile | `vite.config.ts:46` ; `eas.json` (`SENTRY_DISABLE_AUTO_UPLOAD`) | Sourcemaps Sentry jamais envoyées | Moy | Erreurs de production illisibles | Désactivé | Envoi des sourcemaps au build (jeton Sentry en secret de build) | — | Autorisation (secret de build) |
| **AG-23** [V] | Web | `AccountSettingsPanel.tsx:168-178` | Libellés en dur, non traduits | Min | Interface anglaise partiellement en français | i18n non appliquée | Clés i18n FR/EN | vitest | Non |
| **AG-24** [V]/[NV] | Exploitation | `render.yaml` (`plan: free`) | Plan gratuit : mise en veille, démarrage à froid | Maj (production) | Premier accès lent après inactivité | Plan | Plan payant pour l'API | — | **Décision de coût** |
| **AG-25** [V] | Exploitation | `render.yaml` | Domaines `*.onrender.com`, pas de domaine personnalisé | Moy | Image de marque ; URL changeante en cas de migration | — | Domaine personnalisé, puis CORS, `PUBLIC_WEB_URL`, CSP | — | Décision |
| **AG-26** [R]/[NV] (R3) | Mobile | environnements EAS | Variables EAS (dont l'URL de l'API) non vérifiées | Maj | Application pointant vers la mauvaise API | Hors dépôt | Lecture des environnements EAS | — | Autorisation de lecture EAS |
| **AG-27** [R] (DM-10) | Auth | Supabase | E-mails Supabase Auth hors `EMAIL_PROVIDER` | **B** (production) | E-mails d'authentification non maîtrisés | SMTP Supabase par défaut | SMTP personnalisé | — | Autorisation distante |
| **AG-28** [V] | Mobile (config) | `apps/Mobile/eas.json`, profil `preview` | **Modification non commitée apparue pendant la mission** (fichier modifié le 2026-12-04 à 12:14:44, hors des interventions de l'agent) : ajout de `"EXPO_PUBLIC_API_BASE_URL": "https://onrender.com"`, et mise en forme altérée (`},    "preview"`) | **Maj** | Un build `preview` produit avec cette valeur appellerait `https://onrender.com` au lieu de l'API : **toutes les requêtes échoueraient** | Valeur incomplète : l'API publiée est `https://agrikonnect-api.onrender.com/api/v1` (`render.yaml`, `VITE_API_BASE_URL`) | Faire confirmer l'auteur de la modification ; corriger la valeur (ou la laisser aux environnements EAS) avant tout build. **Non touchée et non commitée par l'agent** | `expo config` du profil `preview` | Confirmation par le propriétaire de la modification |
| **C1** [V] | Backend (tests) | `tests/e2e/push.e2e.test.mjs` | Test obsolète (0/8) hors `test:v1` | Moy | — | Inscription périmée ; assertion de TTL périmée | **Corrigé** (§7) | 8/8 | — |

---

## 7. Corrections réalisées et commits

Seule la correction **explicitement demandée** a été réalisée : « F-10 : examiner et corriger le test historique `push.e2e.test.mjs` ». Les autres anomalies sont **proposées** (§6), sans implémentation, conformément à la règle « commits lorsque les corrections sont autorisées ».

### C1 — Test e2e push obsolète

| Rubrique | Contenu |
|---|---|
| **RCA** | (1) L'inscription du test date d'avant le durcissement du schéma d'inscription (`2c0fa38`, 2026-12-01) : `phone`, `confirmPassword`, `acceptedTerms`, `province` et `city` manquaient, donc 422 dans la préparation et 8 tests sur 8 en échec. Le test utilisait aussi le type de compte `BUYER`, qui n'est plus en libre-service en V1. (2) Une assertion attendait un TTL d'appel entrant de 45 s, alors que `508333b` (2026-12-03) le plafonne volontairement à `TTL_APPEL_MAX_SECONDES = 30`. (3) Le fichier n'était pas inscrit dans `test:v1`, d'où une dérive passée inaperçue. |
| **Impact** | Tests uniquement : `backend/tests/e2e/push.e2e.test.mjs` et `backend/scripts/test-v1.mjs`. Aucun code applicatif, aucune règle métier. |
| **Implémentation** | Inscription alignée sur le contrat V1 (téléphones distincts, e-mail marqué vérifié avant la connexion, comme dans `pushTokenF10.e2e`) ; `BUYER` remplacé par `AGRICULTURAL_COMPANY` ; assertion de TTL ramenée à `30s` avec renvoi vers la règle ; fichier inscrit dans `TESTS_E2E_V1`. |
| **Tests** | `push.e2e` : **8/8**, dont l'assertion F-10 (409 depuis une autre installation, puis 201 depuis la même installation), **exécutée pour la première fois**. |
| **Preuves** | §8 ; commit au §13. |

---

## 8. Tests exécutés pendant cette mission [V]

Tout est local. Les e2e tournent sur un PostgreSQL embarqué (127.0.0.1) avec Supabase Auth simulé et des transports FCM/APNs, SMS et e-mail simulés.

| Couche | Commande | Résultat |
|---|---|---|
| Backend | `npm run check` | OK |
| Backend | `check:fields`, `check:perms`, `check:mounts`, `check:env`, `check:trace:v1`, `check:req:v1`, `check:cdc` | tous OK |
| Backend | `check:migrations` | 30 migrations, aucun drift, RLS sur 113 tables |
| Backend | `check:models` | échec (7 modèles hors V1, AG-17) |
| Backend | `npm run test:v1` (avant C1) | unitaires **588/589** (1 ignoré, V3) ; e2e **49/49** ; code 0 |
| Backend | `node --test tests/e2e/push.e2e.test.mjs` (après C1) | **8/8** |
| Backend | `npm run test:v1` (après C1, avec `push.e2e`) | unitaires **588/589** (1 ignoré, V3) ; e2e **57/57** (49 + 8) ; code 0 |
| Backend | `scripts/check-frontend-contract.mjs` | 181 routes ; 1 faux positif (§5.1) |
| Web | `tsc --noEmit` / `vitest run` / `vite build` | 0 / **109/109** / OK |
| Mobile | `tsc --noEmit` / `node --test tests/` | 0 / **415/415** |
| Mobile | `npx expo-doctor` | **20/20** |
| 3 couches | `npm audit --omit=dev` | §2.4 |

---

## 9. Tests non exécutés, et raisons

| Test | Raison |
|---|---|
| A12 : parcours complets dans un navigateur | Exige la préproduction (CA7, interdite) |
| A13 : appareil Android réel | Exige un build EAS (non autorisé) et un appareil |
| CA7 | Interdite |
| Build EAS (`preview` ou `production`) | Build distant non autorisé |
| `prisma migrate status` sur la base distante | Accès distant non autorisé |
| Vérification des variables Render et EAS | Accès distant non autorisé |
| `npm test` (suite historique) et `npm run verify` | Agrègent des suites V2 à V5 hors périmètre V1 ; la référence V1 est `test:v1` |
| `npm run smoke` | Exige une API démarrée et joignable |
| Bucket Supabase (privé, limites, politiques) | Accès distant non autorisé |

**Scénarios de recette à préparer** (navigateur et appareil réels) :

- R8, R9 et R10 : `AUDIT_POST_LOT_C_ET_CADRAGE_N4_RK1.md` §4.
- R1, N1 et N2 : décision de vérification à l'écran.
- Parcours V1 complets : inscription, MFA, exploitation, parcelle, récolte, coopérative et import de membres, messagerie, export CSV, suppression de compte.
- Après correction : publication d'une exploitation (AG-04) et signalement (AG-02).

---

## 10. Réserves métier et techniques

**Décisions métier nécessaires (nouvelles) :**

| # | Objet |
|---|---|
| DEC-1 | Appels audio et push dans la V1 Mobile publiée (AG-03) ; à défaut, retrait des permissions correspondantes des builds |
| DEC-2 | Publication d'une exploitation par le producteur, avec consentement (AG-04) |
| DEC-3 | Signalement **et** blocage en messagerie dans la V1 (AG-02) |
| DEC-4 | Suppression d'exploitation, de parcelle et de récolte, au regard de la traçabilité `PLT` / `LOT` (AG-16) |
| DEC-5 | Plan Render et domaine personnalisé (AG-24, AG-25) |

**Décisions déjà ouvertes :**

- D-N4-1 à D-N4-7, dont **D-N4-3** (catégories de justificatifs) et **D-N4-4** (conservation et purge).
- DM-1 appliqué par N3 (implémentation à autoriser).

**Réserves techniques :** WM-F2 (cache non chiffré), WM-F8 (sourcemaps), AG-09 (dépendances), AG-13 et AG-14 (fichiers), AG-18 (course sur les jetons push), la latence F-04 sur Supabase [NV], et D14 (`trust proxy`) sur Render [NV].

---

## 11. Préparation à la publication

### 11.1 Bloqueurs de publication

| # | Bloqueur | Levée |
|---|---|---|
| 1 | AG-01 N4 (dépôt de vérification) | AUT-N4 + décisions D-N4 |
| 2 | AG-02 Signalement et blocage en messagerie | DEC-3 + autorisation |
| 3 | AG-03 Permissions Android non justifiées | DEC-1 + modification de `eas.json` |
| 4 | AG-05 Base de production identifiée et migrée | autorisations de lecture puis d'écriture |
| 5 | AG-06 Build Android | autorisation EAS |
| 6 | AG-07 Recette A12/A13 (et CA7) | autorisation CA7 |
| — | AG-27 SMTP Supabase (DM-10) | prérequis de mise en production |

Également fortement recommandés avant ouverture au public : AG-04 (annuaire), AG-10 (N3, badges), AG-11 (RK1).

### 11.2 Environnements

Constat : **rien dans le dépôt ne prouve l'existence d'une préproduction distincte de la production.**

| Environnement | Backend | Web | Mobile | Base |
|---|---|---|---|---|
| Développement | local (`backend/.env`) | `vite` local | Expo local | **inconnue** : `backend/.env` non lu (secrets) ; tests sur PostgreSQL embarqué |
| Préproduction | **non identifiée** (cadrage CA7, non exécuté) | non identifiée | profil EAS `preview` (environnement EAS `preview`) [NV] | **non identifiée** |
| Production | `agrikonnect-api` (Render, Francfort, `autoDeploy: false`) | `agrikonnectweb` (Render statique) | profil EAS `production` [NV] | Supabase, projet **non identifié** [NV] |

**Hypothèse interdite :** ne jamais supposer que `preview` utilise une base distincte de la production tant qu'elle n'est pas prouvée (lecture de `SUPABASE_URL` côté Render et côté EAS, sans afficher les secrets).

### 11.3 Variables d'environnement (noms seulement, aucune valeur)

**API (Render, service `agrikonnect-api`)**

| Statut | Variables |
|---|---|
| Obligatoires (démarrage refusé sinon) | `DATABASE_URL` (pooler, port 6543), `DIRECT_URL` (port 5432, migrations), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MFA_ENCRYPTION_KEY`, `SETTINGS_SECRET_KEY`, `CORS_ORIGIN`, `PUBLIC_WEB_URL`, `NODE_ENV=production` |
| Déclarées dans `render.yaml` | `NODE_VERSION=22`, `HARDWARE_MODE=NONE`, `SIMULATION_ENABLED=false`, `JOBS_ENABLED=false`, `REALTIME_ENABLED=false`, `CALLS_ENABLED=false`, `PUSH_ENABLED=false`, `LOG_LEVEL`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SMS_PROVIDER`, `EMAIL_PROVIDER`, clés LiveKit, FCM et APNs (inutilisées tant que les drapeaux sont faux) |
| **À ajouter selon les fournisseurs (absentes de `render.yaml`, AG-08)** | e-mail : `EMAIL_API_KEY`, `EMAIL_FROM`, `EMAIL_VERIFIED_DOMAINS`, `CONTACT_NOTIFY_EMAIL` ; SMS : `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SENDER_ID`, `TWILIO_WEBHOOK_BASE_URL` (ou `SMS_WEBHOOK_URL`, `SMS_API_KEY`) ; stockage : `SUPABASE_BUCKET_MEDIA`, `SUPABASE_BUCKET_PRIVATE` (défauts présents) |

**Web (Render statique, lues au build)** : `VITE_API_BASE_URL`, `VITE_REALTIME_URL`, `VITE_REALTIME_ENABLED=false`, `VITE_SENTRY_DSN`.

**Mobile (environnements EAS)** : `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_REALTIME_URL`, `EXPO_PUBLIC_REALTIME_ENABLED=false`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_PUSH`, `EXPO_PUBLIC_NATIVE_CALLS` (AG-03), `EXPO_PUBLIC_IOS_VOIP_READY` ; fichier `GOOGLE_SERVICES_JSON` (secret de fichier EAS) si le push est activé.

### 11.4 Contrôles de sécurité avant publication

1. `prisma migrate status` sur la base cible : 30 migrations appliquées, aucune en attente. Puis contrôle RLS : 113 tables, aucun privilège `anon` ou `authenticated` (même requête que `check:migrations`, en lecture seule).
2. Bucket `private-documents` privé ; aucune politique `storage.objects` ouverte à `anon` ou `authenticated`.
3. Render : présence (sans lecture des valeurs) de `SETTINGS_SECRET_KEY`, `MFA_ENCRYPTION_KEY` et `SUPABASE_SERVICE_ROLE_KEY` ; `CORS_ORIGIN` sans `*`.
4. Comptes SUPER_ADMIN avec MFA actif (`backend/check-super-admin.mjs`, en lecture).
5. En-têtes Web : CSP, `X-Frame-Options`, `nosniff` (`render.yaml`) mesurés en conditions réelles (R12).
6. Permissions Android du build final conformes à DEC-1 (`expo config --type public`).
7. SMTP Supabase personnalisé (DM-10).

### 11.5 Procédure de déploiement reproductible [P] (à n'exécuter que sous autorisation)

**0. Prérequis Git.** Autorisation de push de `main` (10 commits locaux, plus ceux de cette mission). Étiquette proposée : `v1.0.0-rc1`.

**1. Base de données** (fenêtre de maintenance) :

```bash
cd backend
# lecture seule
DATABASE_URL="$DIRECT_URL" npx prisma@5.22.0 migrate status
# écriture : seulement après autorisation et sauvegarde (étape 2 du retour arrière)
DATABASE_URL="$DIRECT_URL" npx prisma@5.22.0 migrate deploy
```

Attention : `prisma` lit `backend/.env` en priorité (voir `scripts/check-migrations.mjs`). Lancer ces commandes depuis un environnement **sans** `backend/.env`, ou dans le shell Render.

**2. API.** Render → `agrikonnect-api` → *Manual Deploy* du commit étiqueté (`autoDeploy: false`). Contrôle : `GET https://agrikonnect-api.onrender.com/api/v1/health` renvoie 200 ; journaux sans `❌ Configuration`.

**3. Web.** Render → `agrikonnectweb` → *Manual Deploy* du même commit (build `npm ci && npm run build`). Contrôle : page d'accueil, connexion, en-têtes de sécurité.

**4. Android** (après DEC-1) :

```bash
cd apps/Mobile
npx expo-doctor
eas build --platform android --profile preview      # APK interne de recette (A13)
eas build --platform android --profile production   # AAB Play Store, après recette
eas submit --platform android --profile production  # piste interne Play, après validation
```

### 11.6 Procédure de retour arrière [P]

| Couche | Retour arrière |
|---|---|
| API | Render → *Deploys* → *Rollback* vers le déploiement précédent (instantané) |
| Web | Render → *Rollback* du site statique |
| Base | **Sauvegarde Supabase (PITR ou dump) obligatoire avant `migrate deploy`.** Les migrations Prisma n'ont pas de « down » : le retour passe par la restauration de la sauvegarde, ou par une migration corrective. Les migrations de cette version ne sont qu'additives depuis le socle ; à confirmer migration par migration avant l'exécution |
| Android | Retrait de la version dans la console Play (piste interne) ; publication de la version précédente |
| Git | Aucune réécriture ; correction par un nouveau commit et une nouvelle étiquette |

### 11.7 État de préparation par couche

| Couche | Code | Tests automatisés | Configuration | Environnement réel | Prête ? |
|---|---|---|---|---|---|
| Backend | ✔ stable | ✔ | AG-08 à compléter | AG-05, AG-24, AG-27 | **Non** |
| Web | ✔, mais AG-02, AG-04, AG-10, N4 manquants | ✔ | ✔ (`render.yaml`) | A12 | **Non** |
| Android | ✔, mais AG-02, AG-04, AG-10, N4 manquants | ✔ + Expo Doctor | **AG-03 bloquant**, AG-26, **AG-28** | AG-06, A13 | **Non** |

---

## 12. Autorisations encore nécessaires

| # | Autorisation | Pour |
|---|---|---|
| 1 | **AUT-N4** + décisions D-N4-1 à D-N4-7 | N4 / RK1 |
| 2 | Autorisation **N3** | AG-10 |
| 3 | DEC-1 à DEC-5, puis autorisation d'implémentation | AG-02, AG-03, AG-04, AG-16, AG-24/25 |
| 4 | Corrections techniques sans décision métier : AG-08, AG-09, AG-13, AG-14, AG-15, AG-17, AG-18, AG-23 | lot « durcissement » |
| 5 | Lecture distante (Render, EAS, Supabase), sans écriture | AG-05, AG-26, §11.4 |
| 6 | Push de `main` | déploiement |
| 7 | CA7 (préproduction isolée) puis A12/A13 | recette |
| 8 | Build EAS | AG-06 |
| 9 | Écritures distantes : migrations, SMTP Supabase (DM-10), variables Render et EAS | mise en production |
| 10 | AUT-R6 / AUT-R7 (backup Mobile), R13 (`.metro-cache`) | hygiène du dépôt |

---

## 13. État Git final

| Élément | Valeur |
|---|---|
| Branche | `main` |
| HEAD | `00f462741f97238c31a6115f055a3c863a967d40` — C1 (`push.e2e`), parent `4506de0` (C-7) |
| Avance sur `origin/main` | **11 commits** linéaires : R1, N1, N2, C-1 à C-7, C1 |
| Commits historiques | `a057385`, `3b82324`, `1dbbb3e`, puis C-1 à C-7 : intacts, non réécrits |
| Index | vide |
| Modifications suivies non commitées | 279 suppressions du backup Mobile (inchangées, AUT-R6) ; **`apps/Mobile/eas.json` (AG-28, modification extérieure à l'agent, laissée en l'état)** |
| Non suivis | 18 : les 16 antérieurs, `docs/AUDIT_POST_LOT_C_ET_CADRAGE_N4_RK1.md` et le présent rapport |

- Aucun push, merge, déploiement, build EAS, accès en écriture distant, migration distante ni création de compte.
- R13, AUT-R6 et AUT-R7 non traités ; ACADEMIA et Marketplace non touchés ; CA7, A12 et A13 non exécutées.
- **La Phase 2 V1 reste ouverte et non validée.**
