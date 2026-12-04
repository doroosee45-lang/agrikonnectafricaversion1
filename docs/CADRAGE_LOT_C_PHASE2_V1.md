# CADRAGE DU LOT C ET DES LOTS SUIVANTS — PHASE 2 V1

| Élément | Valeur |
|---|---|
| Date | 2026-12-03 |
| Nature | Cadrage **en lecture seule**. Aucune modification de code, de configuration, de base ni d'environnement distant. |
| Base | `HEAD` = `1dbbb3e8bbbeef164d7c9dca124554047f128e33`. Les commits `a057385` (R1/VER-03), `3b82324` (N1) et `1dbbb3e` (N2/A-B) restent gelés et locaux. |
| Rapport d'origine | `docs/AUDIT_CONSOLIDE_REPRISE_V1.md` |
| **Statut** | **Phase 2 OUVERTE, NON VALIDÉE. CA7 interdite.** Aucune implémentation tant que le Lot C n'est pas explicitement autorisé. |

Convention : « constaté » renvoie à une lecture du code de `HEAD` faite pendant ce cadrage. Les numéros de ligne sont ceux de `HEAD`.

---

## 0. Synthèse

| Point | Conclusion |
|---|---|
| Arbitrages DM-1 à DM-10 | Tous compatibles avec le code actuel. **DM-2 et DM-3 décrivent déjà le comportement réel** : il n'y a rien à changer, seulement des tests à ajouter pour les verrouiller. |
| **Constat nouveau (N3)** | `Farm.verificationStatus` est de type `VerificationLevel` (`PHONE_VERIFIED`, `PROFILE_VERIFIED`, `ORGANIZATION_VERIFIED`). **La valeur `VERIFIED` n'existe pas.** Les 11 comparaisons à `'VERIFIED'` sont donc **toujours fausses** : une exploitation approuvée reste affichée en orange ou « avertissement », et le compteur d'exploitations vérifiées reste à 0. |
| **Constat nouveau (N4 et RK1)** | **Aucune route de l'API ne crée d'enregistrement `Document`** (table `documents`). Or le dépôt d'une demande attend des `documentIds` de cette table. Aujourd'hui, une demande ne peut donc être déposée que **sans pièce jointe**, et RK1 n'a aucune pièce à afficher. Il faut une décision complémentaire (DM-4b, §1). |
| **Constat nouveau (K-7)** | Les deux routes de décision aboutissent au même service `review()`, mais avec **deux permissions différentes** : `verifications.review` pour la route `PATCH`, `admin.users` pour la route `moderate` utilisée par les clients. Ces deux permissions désignent aujourd'hui les mêmes rôles, mais elles peuvent diverger. Les fonctions `decide()` (Web et Mobile) qui appellent `PATCH` ne sont utilisées nulle part. |
| **Précision R9** | Le socket des appels n'est ouvert que si le module d'appels est actif (`config.enabled`). En production, avec `CALLS_ENABLED=false`, l'anomalie ne se manifeste donc pas. Elle apparaît dès que les appels sont activés alors que le temps réel est coupé. |
| **Précision R8** | L'anomalie touche **deux** exports Web (exploitations, journal d'audit) et le **même** export côté Mobile. La cause commune se trouve dans `toRequestError` (Web et Mobile). |
| Mesure F-09 | Pire cas mesuré : **4,5 ms** par message, sur 102 gabarits à 3 paramètres au plus. Le risque est faible : la correction porte sur la robustesse et la performance, pas sur une urgence de sécurité. |
| Lot C | 8 anomalies, 7 lots unitaires indépendants. Ordre proposé au §4. **Aucune migration Prisma ni écriture Supabase nécessaire.** |

---

## 1. Arbitrages métier : synthèse et conséquences exactes

> Aucune règle métier n'est modifiée avant votre confirmation explicite. Pour chaque arbitrage, la colonne « Effet si confirmé » décrit ce qui serait fait, et dans quel lot.

| # | Arbitrage proposé | État constaté dans le code | Effet si confirmé |
|---|---|---|---|
| **DM-1 / N3** | Distinguer `Verification.status = APPROVED` des niveaux `Farm.verificationStatus`. Pas de substitution globale de `VERIFIED`. | `Verification.status` vaut `PENDING`, `APPROVED` ou `REJECTED`. `Farm.verificationStatus` est un `VerificationLevel?` (`schema.prisma:439`) ; à l'approbation d'une demande FARM, il reçoit `verification.level` (`verification.service.js:224-233`). Le backend produit déjà `'UNVERIFIED'` quand il est nul (`admin.service.js:465`, `public.service.js:153`). Les 11 tests `=== 'VERIFIED'` côté clients ne peuvent jamais être vrais. | **Lot N3** (pas le Lot C). Règle d'affichage : une exploitation est « vérifiée » si et seulement si `verificationStatus` n'est pas nul **et** différent de `'UNVERIFIED'`. Le niveau est affiché par un libellé i18n (FR/EN) au lieu du code brut. La règle vit dans un module partagé Web/Mobile, sur le modèle de `decision-verification.ts`. 11 occurrences dans 9 fichiers (§3.3). Aucun changement backend, aucune migration. |
| **DM-2 / RK2** | Approbation effective sur `FARM` seulement en V1. | **Conforme au code** : seule la branche `subjectType === 'FARM'` répercute l'approbation (`verification.service.js:224`). Pour `PROFILE`, `ORGANIZATION` et `COOPERATIVE`, seul le statut de la demande change. | Aucune modification du comportement. Deux ajouts : (1) un test backend qui verrouille l'absence de propagation ; (2) l'écran « Ma vérification » (Web et Mobile) présente ces approbations comme le statut de la **demande**, sans badge porté sur le profil ou l'organisation. |
| **DM-3 / RK3** | `verifications.review` pour ADMIN et SUPER_ADMIN seulement ; pas pour MODERATOR. | **Conforme au code** : `'verifications.review': ADMIN_ROLES` (`permissions.js:158`), `ADMIN_ROLES = ['ADMIN','SUPER_ADMIN']` (l. 24). MODERATOR garde `reports.review`. | Aucune modification de rôle. Un test verrouille que MODERATOR reçoit 403 sur la file et sur la décision. La correction K-7 (§2.5) fait porter la décision par `verifications.review`, pour que DM-3 ne dépende plus de `admin.users`. |
| **DM-4 / N4** | Développer le dépôt de demande (Web et Mobile) avant CA7. | La route `POST /verifications` existe, avec la permission `verifications.create` (rôles PRODUCER), l'idempotence et les contrôles de sujet et de doublon `PENDING`. Le client `verificationApi.request` existe (Web `endpoints.ts:502`) **mais n'est appelé nulle part**. Aucun écran de dépôt. | **Lot N4** après le Lot C. Voir DM-4b. |
| **DM-4b (nouvelle)** | Pièces jointes au dépôt | **Aucune route ne crée de ligne `Document`** : le téléversement existant (`/media/upload-url` puis `/media/:id/confirm`) crée des `Media`, pas des `Document`. Une demande avec `documentIds` non vide échoue donc toujours (« Un ou plusieurs documents sont introuvables »). | **Décision demandée.** (a) N4 sans pièce jointe en V1, RK1 reporté ; ou (b) N4 avec pièces jointes : il faut d'abord une route backend qui enregistre un `Document` privé à partir d'un fichier téléversé. La table existe déjà : pas de migration, mais une vérification RLS et Storage est nécessaire. **Recommandation : (b)**, car une vérification d'exploitation sans justificatif n'a qu'une faible valeur probante. |
| **DM-5 / R9-R10** | Temps réel désactivé en production ; interrogation périodique. | `REALTIME_ENABLED=false` et `VITE_REALTIME_ENABLED=false` (`render.yaml`), `EXPO_PUBLIC_REALTIME_ENABLED=false` (`eas.json`). La liste des conversations est interrogée périodiquement (Web 4 à 5 s, Mobile 6 s). La conversation **ouverte** sur Mobile ne l'est pas. | Corrections R9 et R10 du Lot C (§2.2, §2.3). |
| **DM-6** | Push reporté après V1. | `PUSH_ENABLED=false` par défaut (`env.js:136`). La route `/me/push-devices` reste **montée sans condition** (`routes/index.js:67`). | F-10 est quand même corrigé dans le Lot C : la route reste exposée, et la faille deviendrait active dès l'activation du push. R3 et R4 (push sur appareil) sortent du périmètre de la recette V1. |
| **DM-7 / R5** | Carte simple V1 ; NDVI et diagnostic multi-source hors périmètre. | `MapPage.tsx` affiche des positions approchées depuis `GET /public/map`. | R5 est fermée comme « hors périmètre V1 ». Aucun travail. |
| **DM-8 / F-02** | Mot de passe d'au moins 10 caractères. | Minimum de 8 à **9 endroits** : backend `auth.schema.js:9` et `:82`, `admin.schema.js:110`, `users.schema.js:65` ; Web `Register.tsx:140,150`, `Reset.tsx:63-64`, `AccountSettingsPanel.tsx:159` ; Mobile `register.tsx:55`, `PersonalSettings.tsx:238`. La politique de mot de passe de **Supabase Auth** n'a pas été lue (configuration distante, interdite). | Lot dédié, après confirmation. Une constante partagée par composant ; les comptes existants **ne sont pas** forcés au renouvellement (la règle s'applique à la prochaine saisie). À aligner avec la politique Supabase Auth au moment de la préproduction, faute de quoi la plus faible des deux s'applique. |
| **DM-9** | Inscription par téléphone seul et SMS reportés à V2. | Constats F3/S0 du cadrage CA7. | Aucun travail en V1. Les écrans et le guide de recette ne doivent pas présenter ce parcours comme disponible. |
| **DM-10** | SMTP Supabase configuré avant la production. | Les e-mails Supabase Auth ne passent pas par `EMAIL_PROVIDER` (F2 CA7). | Prérequis de mise en production. Action de configuration distante, sous autorisation distincte. Rien dans le Lot C. |

Remarque : `apps/web/src/pages/auth/Register.tsx.bak` existe sur le disque **mais n'est pas suivi** par Git (ignoré par la règle `*.bak` de `apps/.gitignore:53`). Il ne fait partie d'aucun lot ; à supprimer seulement sur votre décision.

---

## 2. Lot C — détail technique des huit anomalies

### 2.1 R8 — Message serveur et `requestId` perdus sur les exports en mode texte

| Rubrique | Contenu |
|---|---|
| **Cause exacte** | Les exports CSV sont demandés en `responseType: 'text'`, avec `transformResponse` identité (pour garder le CSV brut). En cas d'erreur (403, 429, 500…), le corps JSON `{success:false, message, requestId}` arrive donc **sous forme de chaîne**. `toRequestError` fait `body = response.data ?? {}` puis lit `body.message` sur une chaîne, ce qui donne `undefined`. Résultat : le message affiché est le texte générique d'axios (« Request failed with status code 403 »), et `requestId`, `errors` et `details` sont perdus. `ErrorState showRequestId` n'a alors rien à afficher. |
| **Fichiers** | Web : `apps/web/src/services/http.ts:83-95` (`toRequestError`) ; appels concernés : `endpoints.ts:668` (`exportFarmsCsv`, utilisé par `pages/admin/Reports.tsx:21`) et `endpoints.ts:617-621` (`auditExport`). Mobile : `apps/Mobile/src/services/api/http.ts:82-96`, appels `endpoints.ts:602` et `:651`. `dashboardExport` (JSON) n'est pas concerné. |
| **Comportement attendu** | Une erreur d'export affiche le message du serveur, dans la langue de l'utilisateur, et le `requestId`, exactement comme une erreur JSON ordinaire. Un CSV réussi reste inchangé. |
| **Solution** | Dans `toRequestError` (Web et Mobile) : si `response.data` est une chaîne, tenter `JSON.parse`. Si le résultat est un objet, l'utiliser comme `body` ; sinon garder `{}`. Correction **centralisée** : aucun appel d'export n'est modifié. |
| **Risques / dépendances** | Faibles. Un corps texte non JSON (page HTML d'un proxy) retombe sur le comportement actuel. Aucun changement backend. |
| **Tests de non-régression** | Web (vitest, sur le modèle de `tests/http-replay.test.ts`) : (1) une erreur 403 avec un corps JSON **chaîne** donne `RequestError.message` = message serveur et `requestId` présent ; (2) un corps texte non JSON garde le message générique ; (3) un 200 CSV renvoie la chaîne brute ; (4) une erreur JSON classique est inchangée. Mobile (`node --test`) : les mêmes cas sur `toRequestError` du Mobile. |
| **Critères d'acceptation** | Les 4 tests passent sur Web et sur Mobile. `Reports.tsx` affiche le message serveur et le `requestId` lors d'un export refusé (à vérifier en recette A12). |

### 2.2 R9 — Socket d'appels Web ouvert alors que le temps réel est désactivé

| Rubrique | Contenu |
|---|---|
| **Cause exacte** | `connecterTempsReel()` (`apps/web/src/features/calls/realtime.ts:23-48`) ouvre un socket Socket.IO sans consulter `REALTIME_ENABLED`, alors que le service temps réel général le fait (`services/realtime.ts:65`). Quand le module d'appels est actif (`useCalls.demarrer`, `useCalls.ts:136`, après `config.enabled`) et que Socket.IO n'est pas monté côté serveur, le client tente de se reconnecter indéfiniment (jusqu'à 15 s d'intervalle) et chaque tentative échoue en 404. |
| **Exposition actuelle** | Nulle en production tant que `CALLS_ENABLED=false`. Elle apparaît dès que les appels sont activés sans le temps réel, ce qui est la combinaison prévue par DM-5. |
| **Fichiers** | `apps/web/src/features/calls/realtime.ts` ; lecture de `REALTIME_ENABLED` depuis `apps/web/src/lib/config.ts:35`. |
| **Comportement attendu** | Avec `REALTIME_ENABLED=false`, aucune connexion socket. Les appels fonctionnent par l'interrogation périodique **déjà présente** (`useCalls.ts:144-163`, `INTERVALLE_SONDAGE_MS`). |
| **Solution** | En tête de `connecterTempsReel` : `if (!REALTIME_ENABLED) return () => undefined;`. Optionnellement, borner `reconnectionAttempts` pour le cas où le temps réel est activé mais indisponible, en reprenant le mécanisme `indisponible` de `services/realtime.ts`. |
| **Risques / dépendances** | Faibles. Les variables `VITE_REALTIME_ENABLED` et `REALTIME_ENABLED` doivent rester alignées, comme le prévoit déjà le commentaire de `render.yaml`. |
| **Tests** | vitest avec `socket.io-client` simulé : (1) drapeau à `false` : `io` n'est jamais appelé et la fonction de déconnexion retournée est sans effet ; (2) drapeau à `true` : `io` est appelé une fois avec le chemin `/realtime` ; (3) `calls-machine.test.ts` reste vert. |
| **Critères d'acceptation** | Avec `VITE_REALTIME_ENABLED=false`, aucune requête `/realtime` dans l'onglet réseau pendant une session avec les appels actifs (à vérifier en A12). L'appel entrant est détecté par interrogation. |

### 2.3 R10 — Conversation Mobile ouverte non actualisée sans temps réel

| Rubrique | Contenu |
|---|---|
| **Cause exacte** | `useConversation` (`apps/Mobile/src/features/messaging/conversation/useConversation.ts`) ne tire la page serveur (`rafraichir` → `tirerPageServeur`) qu'à l'ouverture de l'écran et au retour au premier plan (`AppState`, l. 92-95). Ensuite, il compte sur les événements `realtime.on('message:new', …)` (l. 125 et suivantes). Le temps réel étant coupé en production, **un message reçu n'apparaît pas tant que l'écran reste ouvert**. Seule la présence est interrogée (toutes les 30 s, l. 116). |
| **Fichiers** | `useConversation.ts` (seul fichier à modifier) ; lecture de `realtime.connected` (`services/realtime.ts:59`). |
| **Comportement attendu** | Écran de conversation ouvert, application au premier plan, temps réel absent ou déconnecté : un nouveau message apparaît en **5 s au plus**. Aucune interrogation en arrière-plan ni quand le temps réel est connecté. |
| **Solution** | Ajouter un effet qui appelle `tirerPageServeur(conversationId)` toutes les 5 s, à trois conditions : `!realtime.connected`, `AppState.currentState === 'active'` et pas de requête déjà en cours. Les messages tirés sont écrits dans SQLite (`applyServerDelta`) ; l'abonnement `localDb.subscribe` relit et affiche déjà. **Pas** de `syncNow()` ni de rechargement des appels à chaque tour : on garde le `rafraichir` complet tel quel. La décision « faut-il interroger ? » est isolée dans une fonction pure, pour pouvoir la tester. Cadence alignée sur le Web (`Messages.tsx` : 4 à 5 s). |
| **Risques / dépendances** | Charge : 12 requêtes par minute et par conversation ouverte au premier plan, limitées à 50 messages. Pas de doublon : `applyServerDelta` déduplique par identifiant serveur (comportement existant). Les accusés de lecture suivent le chemin actuel (`aAcquitter`). |
| **Tests** | `node --test` (extension de `tests/messaging-conversation.test.mts`) : table de vérité de la fonction pure (connecté / déconnecté × actif / arrière-plan × requête en cours). Les 402 tests Mobile restent verts ; `tsc` à 0. |
| **Critères d'acceptation** | Tests verts. En recette A13 : deux comptes, l'un sur Mobile avec la conversation ouverte, l'autre qui écrit depuis le Web ; le message apparaît en 5 s au plus sans quitter l'écran. |

### 2.4 F-10 — Réattribution d'un jeton push actif

| Rubrique | Contenu |
|---|---|
| **Cause exacte** | `enregistrer()` (`backend/src/modules/push/push.service.js:42-62`) fait un `upsert` sur la clé unique `(provider, token)` (`schema.prisma:3398`). Si le jeton existe déjà pour un **autre** utilisateur et qu'il est actif, la branche `update` le transfère (`userId: req.user.id`). Il suffit de connaître le jeton FCM d'un tiers pour détourner ses notifications. Le commentaire d'en-tête (l. 4-6) présente ce transfert comme voulu (« téléphone cédé, changement de compte »). |
| **Fichiers** | `push.service.js`. Tests : `backend/tests/push.test.mjs` (dans `test:v1`) et `backend/tests/e2e/push.e2e.test.mjs` (**hors** `test:v1` : à exécuter explicitement ou à y ajouter). |
| **Comportement attendu** | Un jeton actif d'un autre utilisateur n'est transféré que si la demande vient de la **même installation** (`installationId` identique) : c'est le cas légitime du changement de compte sur le même téléphone. Sinon, réponse **409**, sans modification. Un jeton révoqué peut être repris. |
| **Solution** | Dans la transaction, avant l'`upsert` : lire la ligne `(provider, token)`. Si elle est active (`revokedAt` nul), qu'elle appartient à un autre utilisateur et que son `installationId` diffère, alors `ApiError.conflict` et audit `push.device.register.rejected` (suffixe du jeton seulement). Le commentaire d'en-tête est mis à jour. **Pas de migration** : `installationId` existe déjà. |
| **Risques / dépendances** | Faux refus possible : un téléphone réinitialisé garde-t-il le même jeton FCM sous un nouvel `installationId` ? Normalement non, FCM émet un nouveau jeton après réinstallation. Si c'était le cas, l'appareil n'aurait pas de push jusqu'au renouvellement du jeton. Ce cas est sans effet en V1 (DM-6, push désactivé). |
| **Tests** | (1) A enregistre T ; B enregistre T avec une autre installation : 409, T reste à A. (2) B avec la même installation : transfert à B. (3) T révoqué, puis B : transfert. (4) Rotation et plafond de 10 appareils inchangés. (5) Le jeton n'apparaît jamais en clair dans la réponse ni dans l'audit. |
| **Critères d'acceptation** | 5 tests verts ; `test:v1` vert ; `push.e2e.test.mjs` exécuté et vert. |

### 2.5 K-7 — Deux routes de décision de vérification

| Rubrique | Contenu |
|---|---|
| **Cause exacte** | Deux points d'entrée écrivent la même décision par le même service `review()` (`verification.service.js:183`) : (1) `PATCH /admin/verifications/:id` (`verification.routes.js:38-44`), avec la permission `verifications.review` et le corps `{status, reason}` ; (2) `POST /admin/operations/verification/:id/moderate` (`admin.operations.routes.js:43-52`), avec la permission **`admin.users`** et le corps `{decision, reason}`. Seule la route (2) est utilisée par les clients (`decision-verification.ts` Web et Mobile). Les fonctions `verificationApi.decide()` (Web `endpoints.ts:514`, Mobile `endpoints.ts:509`), qui appellent (1), ne sont appelées nulle part. Avoir deux permissions pour une même décision expose à une divergence silencieuse si `admin.users` ou `verifications.review` change. |
| **Fichiers** | Backend : `verification.routes.js`, `admin.operations.routes.js` ou `admin.operations.service.js`, `src/docs/openapi.json` (entrée `PATCH`, l. 7090), `tests/e2e/fixtures/surface-anonyme.json`. Web et Mobile : `endpoints.ts` (suppression de `decide`). |
| **Comportement attendu** | **Un seul** chemin d'écriture, la route (2), et une seule permission de décision, `verifications.review`, quel que soit le chemin. |
| **Solution** | (a) Retirer la route `PATCH /admin/verifications/:id` et les deux `decide()` inutilisés. (b) Dans `moderate`, pour `entity === 'verification'`, exiger **en plus** `verifications.review` ; les autres entités restent sous `admin.users`. (c) Régénérer `openapi.json` et mettre à jour la fixture de surface anonyme (une route de moins). La route `GET /admin/verifications`, qui sert la file, **est conservée**. |
| **Risques / dépendances** | Un client externe qui appellerait `PATCH` recevrait 404 ; aucun n'est connu dans le dépôt. Dépend de DM-3 (confirmé, sans changement de rôle). Les tests R1/VER-03 « T8 — contrat `operations` » doivent rester verts. |
| **Tests** | Backend : (1) `PATCH /admin/verifications/:id` renvoie 404 ; (2) `moderate` sur une vérification par ADMIN : 200, demande approuvée, exploitation mise à jour (FARM) ; (3) par MODERATOR : 403 ; (4) par l'organisation demandeuse : 403 (VER-02, existant) ; (5) `moderate` sur une autre entité : comportement inchangé. Surface anonyme verte. Web et Mobile : tests de contrat `decision-verification` verts. |
| **Critères d'acceptation** | Une seule route d'écriture de décision dans `openapi.json` ; tests verts ; aucune référence à `decide(` dans les clients. |

### 2.6 F-04 — Notifications multiples traitées une par une

| Rubrique | Contenu |
|---|---|
| **Cause exacte** | `notifyMany` (`backend/src/shared/events.js:117-124`) appelle `notify` **en série** pour chaque destinataire. Chaque `notify` fait 1 lecture de profil (langue, l. 11), puis, **par canal**, 1 lecture de préférence (l. 54), 1 insertion (l. 62) et éventuellement un envoi. L'annonce administrateur (`admin.notifications.service.js:42`) peut cibler jusqu'à **5 000** profils, soit environ 15 000 requêtes séquentielles **dans la requête HTTP** : risque de délai dépassé côté Render et de connexions monopolisées. Six appelants : jobs, annonce admin, appels (×2), contact, messagerie. |
| **Fichiers** | `backend/src/shared/events.js`. Aucun appelant à modifier si la signature est conservée. |
| **Comportement attendu** | Même résultat fonctionnel (préférences respectées, une notification par destinataire et par canal, déduplication `dedupeKey`, langue du destinataire), avec un nombre de requêtes constant ou par lots. |
| **Solution** | Dans `notifyMany` seulement : (1) une lecture `profile.findMany` des langues ; (2) une lecture `notificationPreference.findMany` pour `userId IN … AND type AND channel IN …` ; (3) traduction une fois par langue distincte (FR/EN) et non par destinataire ; (4) insertion par lots de 500 avec `createManyAndReturn` et `skipDuplicates` (Prisma 5.22, PostgreSQL). La déduplication `P2002` est conservée. (5) Événements temps réel, e-mail, push et SMS déclenchés pour les seules lignes créées, avec une concurrence bornée. `notify` reste inchangée pour un destinataire unique. |
| **Risques / dépendances** | Moyens : c'est le cœur des notifications. `skipDuplicates` ne renvoie pas les lignes ignorées, ce qui donne le même comportement que le `P2002` ignoré aujourd'hui. Mesurer avant et après. Interaction avec F-09 : moins de traductions. |
| **Tests** | (1) 3 destinataires, l'un ayant désactivé `IN_APP` : 2 notifications ; (2) un second appel avec la même `dedupeKey` : 0 nouvelle notification et aucun push ; (3) langue FR/EN respectée par destinataire ; (4) nombre de requêtes Prisma constant (compteur sur le client simulé) pour 1, 10 et 100 destinataires ; (5) les e2e messagerie et appels restent verts. |
| **Critères d'acceptation** | Tests verts. Annonce à 1 000 destinataires sur PostgreSQL embarqué en moins de 5 s (mesure consignée). |

### 2.7 F-09 — Gabarits regex i18n

| Rubrique | Contenu |
|---|---|
| **Cause exacte** | Chacun des 102 gabarits du catalogue EN (sur 780 messages, 3 paramètres au plus) est compilé en `^…([\s\S]*?)…$` (`backend/src/shared/i18n/index.js:83-102`). `translateMessage` (l. 109-127) essaie **tous** les gabarits, dans l'ordre, sur chaque message non trouvé à l'identique, en anglais seulement. Avec plusieurs groupes paresseux, le coût de retour arrière est polynomial dans la longueur du message. |
| **Mesure (lecture seule, Node local)** | 1 000 messages de 120 caractères sans correspondance : **13,4 ms** au total. Entrée de 10 000 caractères : 0,5 ms. **Pire cas construit** (séparateurs du gabarit répétés jusqu'à 400 caractères par paramètre) : **4,5 ms**. Il n'y a donc pas de risque de déni de service démontré ; le coût est multiplié par F-04 lors d'une diffusion. |
| **Fichiers** | `backend/src/shared/i18n/index.js` ; test `backend/tests/i18n.test.mjs`. |
| **Comportement attendu** | Traductions strictement identiques ; coût borné et indépendant du nombre de gabarits. |
| **Solution** | (1) Ne pas essayer les gabarits sur un message de plus de 500 caractères (aucun gabarit n'en approche ; message rendu tel quel). (2) Pré-filtrer par **préfixe littéral** : garder le texte avant le premier `{param}` et ne tester que les gabarits dont le préfixe est un préfixe du message, via un index par premier mot. (3) Pas de changement des regex elles-mêmes, pour ne modifier aucun résultat. |
| **Risques / dépendances** | Faibles. Un gabarit qui commence par un paramètre (préfixe vide) reste toujours testé. |
| **Tests** | (1) **Équivalence exhaustive** : pour les 780 entrées, avec des valeurs de paramètres d'exemple, l'ancienne et la nouvelle traduction sont identiques (oracle calculé dans le test) ; (2) un message de plus de 500 caractères est rendu inchangé ; (3) le pire cas construit tient sous un budget de 1 ms ; (4) `i18n.test.mjs` existant vert. |
| **Critères d'acceptation** | Équivalence 780/780 ; tests verts. |

### 2.8 R13 — `apps/Mobile/.metro-cache` suivi par Git

| Rubrique | Contenu |
|---|---|
| **Cause exacte** | 9 916 fichiers de cache Metro (256 sous-répertoires) ont été ajoutés par le commit racine `e10e28c` (« backup: état complet avant isolation stricte V1 »). Aucune règle n'ignore ce dossier : `git check-ignore` renvoie le code 1, et `apps/Mobile/.gitignore` ne contient que `.metro-health-check*`. `metro.config.js` ne définit aucun `cacheStores` : ce dossier n'est produit par aucune configuration actuelle. Le contenu est un artefact de compilation, sans valeur de source. |
| **Fichiers** | `apps/Mobile/.gitignore` (une ligne) ; l'index Git (retrait du suivi). |
| **Comportement attendu** | Le dossier n'est plus suivi, n'est jamais ajouté à nouveau et n'est pas envoyé dans un build EAS. |
| **Solution** | (1) Ajouter `.metro-cache/` à `apps/Mobile/.gitignore`. (2) `git rm -r --cached apps/Mobile/.metro-cache` : retrait de l'index **sans** suppression des fichiers sur le disque. (3) Dans un **commit dédié** (≈ 9 916 suppressions), séparé des correctifs de code pour garder un historique lisible. (4) Vérifier qu'un `.easignore` éventuel ou le `.gitignore` exclut le dossier du build EAS. |
| **Risques / dépendances** | Opération Git d'indexation : elle demande votre **autorisation explicite** (index et commit). Aucun impact à l'exécution : Metro reconstruit son cache. Le retrait du backup en attente (AUT-R6) est un commit distinct ; il ne faut pas les mélanger. |
| **Tests** | `git ls-files apps/Mobile/.metro-cache \| wc -l` donne 0 ; `git check-ignore apps/Mobile/.metro-cache/x` donne le code 0 ; `tsc` Mobile à 0 ; tests Mobile 402/402 ; bundle Android (`expo export --platform android`) toujours réussi. |
| **Critères d'acceptation** | 0 fichier suivi, règle d'exclusion active, contrôles Mobile verts, aucun fichier source touché. |

---

## 3. Préparation des lots suivants (sans implémentation)

### 3.1 N4 — Dépôt d'une demande de vérification (Web et Mobile)

| Élément | Contenu |
|---|---|
| Contrat backend existant | `POST /verifications` : permission `verifications.create` (FARMER, COOPERATIVE_ADMIN, COOPERATIVE_MEMBER…). Corps : `subjectType` (`PROFILE` par défaut, `FARM`, `ORGANIZATION`, `COOPERATIVE`), `subjectId?`, `level` (`PHONE_VERIFIED`, `PROFILE_VERIFIED`, `ORGANIZATION_VERIFIED`), `documentIds[]` (10 au plus). Contrôles serveur : sujet autorisé pour l'organisation active ; exploitation existante ; documents de l'organisation ; **409** si une demande `PENDING` existe déjà pour le même sujet et le même niveau. `GET /verifications/me` renvoie les demandes et les critères. |
| Clients existants | `verificationApi.request()` (Web) et son équivalent Mobile : déjà présents, **non utilisés**. Écrans de **lecture** déjà en place : Web `pages/farmer/Verification.tsx`, `pages/organization/Verification.tsx`, `pages/app/Verification.tsx` ; Mobile `app/farmer/verification.tsx`, `app/organization/verification.tsx`, `app/verification.tsx`. |
| À développer | Sur ces mêmes écrans : formulaire de dépôt (choix du sujet, dont la liste des exploitations, et du niveau), envoi idempotent, gestion du 409 (« demande déjà en cours »), rafraîchissement de `mine`. Textes en i18n FR/EN. Parité Web/Mobile (tests de navigation existants). |
| Dépendances | **DM-4b** (pièces jointes) ; DM-1 (libellés de niveau partagés avec N3) ; K-7 (chemin de décision unique), à faire avant pour que le parcours complet « dépôt → décision » soit testé sur la route définitive. |
| Recette | VER-01 démontrée par l'interface, et non par l'API : dépôt Web et Mobile, puis décision admin, puis badge de l'exploitation (après N3). |

### 3.2 RK1 — Consultation sécurisée des pièces jointes par l'administrateur

| Élément | Contenu |
|---|---|
| État constaté | La file admin inclut déjà `documents.document { id, name, category, mimeType, storageKey }` (`verification.service.js:165-168`). Elle expose le **chemin de stockage interne** sans aucune URL lisible. Aucune route ne crée de `Document` (§0). |
| Solution envisagée | Route `GET /admin/verifications/:id/documents/:documentId/url` : permission `verifications.review` ; contrôle que le document est bien rattaché à **cette** demande ; URL signée courte (300 s, comme les médias existants) ; audit `verification.document.view`. Retrait de `storageKey` de la réponse de la file. Affichage Web et Mobile admin : bouton « Voir » qui ouvre l'URL. |
| Dépendances | **DM-4b (b)** : sans création de `Document`, RK1 n'a pas d'objet. Bucket privé Supabase Storage, sans écriture distante dans le lot (lecture signée côté backend avec la clé de service existante). DM-3 : seuls ADMIN et SUPER_ADMIN. |

### 3.3 N3, RK2, RK3 — corrections liées aux décisions

| Lot | Contenu | Fichiers |
|---|---|---|
| **N3** (DM-1) | Module partagé `statut-verification-exploitation.ts` (Web et Mobile) : `estVerifiee(statut)` et `libelleNiveau(statut, t)`. Remplacement des 11 occurrences. Ajout des clés i18n. | Web : `pages/admin/Dashboard.tsx:144`, `pages/admin/Farms.tsx:26`, `pages/app/FarmDetail.tsx:53`, `pages/farmer/Farms/Detail.tsx:55`, `pages/farmer/index.tsx:152,160`. Mobile : `app/farmer/(tabs)/index.tsx:73,92`, `app/farmer/farms/[id].tsx:71`, `app/public-site/farmers.tsx:38`, `app/public-site/producteurs/index.tsx:38`. |
| **RK2** (DM-2) | Comportement conservé ; test backend qui verrouille l'absence de propagation hors FARM ; libellé « demande approuvée » sur les écrans de vérification. | `verification.service.js` (test seulement), écrans de vérification |
| **RK3** (DM-3) | Comportement conservé ; tests 403 pour MODERATOR (file et décision), en lien avec K-7. | tests backend |

---

## 4. Ordre d'implémentation proposé (Lot C)

Chaque lot fait l'objet d'un commit séparé, après autorisation, au format RCA → Impact → Implémentation → Preuves.

| Ordre | Lot | Composants | Raison de l'ordre |
|---|---|---|---|
| C-1 | **R8** | Web + Mobile | Isolé, sans risque, centralisé |
| C-2 | **R9** | Web | Isolé ; prérequis de l'activation éventuelle des appels |
| C-3 | **R10** | Mobile | Bloque la recette de la messagerie (A13) |
| C-4 | **K-7** | Backend + OpenAPI + fixture + clients | Fixe le chemin de décision avant N4 et la recette VER |
| C-5 | **F-10** | Backend | Sécurité ; indépendant |
| C-6 | **F-09** puis **F-04** | Backend | F-09 d'abord (plus simple, réduit le coût de F-04) ; F-04 en dernier, car c'est le plus sensible |
| C-7 | **R13** | Dépôt | Opération d'index Git pure, commit dédié ; peut venir avant ou après les autres, mais jamais mélangée avec du code |

**Contrôles exigés après chaque lot :** `node --check` sur les fichiers backend modifiés ; `npm run check` ; `npm run test:v1` ; Web `tsc --noEmit`, vitest et `vite build` ; Mobile `tsc --noEmit` (avec `apps/Mobile/node_modules/.bin/tsc`) et `node --test`. En plus, pour F-10 : `push.e2e.test.mjs` ; pour K-7 : la fixture de surface anonyme.

**Critère de fin du Lot C :** 8 anomalies fermées avec leurs tests ; tous les contrôles verts ; aucune régression sur R1, N1 et N2. **La fin du Lot C ne vaut pas recette** : R8, R9 et R10 restent à confirmer en A12 et A13.

**Suite :** décisions DM-4b → Lot N4 (+ RK1 si DM-4b (b)) → Lot N3 (+ RK2/RK3) → lot mot de passe (DM-8) → guide de recette → préproduction (CA7, sous autorisation) → recette A12/A13.

---

## 5. Décisions et autorisations demandées

| # | Objet |
|---|---|
| 1 | Confirmation des arbitrages DM-1 à DM-10 (§1) |
| 2 | **DM-4b** : dépôt avec pièces jointes (b, recommandé) ou sans pièce jointe en V1 (a) |
| 3 | K-7 : retrait de la route `PATCH /admin/verifications/:id` (solution a + b + c) |
| 4 | **Autorisation d'implémentation du Lot C** (C-1 à C-7), avec un commit par lot |
| 5 | R13 : autorisation particulière pour `git rm --cached` et le commit dédié |
| — | Toujours en attente et séparées : AUT-R6, AUT-R7, push des 3 commits locaux, CA7 |

---

## 6. État Git et confirmation

| Élément | Avant le cadrage | Après |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | identique |
| HEAD | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | identique |
| `origin/main` (référence locale) | `5dcd636aff630a58a576fe1f10ba81d77bc02979` | identique |
| Indexés | 0 | 0 |
| Suivis supprimés (backup, AUT-R6 en attente) | 279 | 279 |
| Autres modifiés | 0 | 0 |
| Non suivis | 15 | 16 (+ le présent rapport) |
| `gerenere.md` (SHA-256) | `ead0fb5c…` | inchangé |

- **Aucun code modifié.** Aucune configuration, migration, écriture Supabase, ni modification Render ou EAS. Aucun commit ni push. Aucun compte ni donnée distante. CA7 non exécutée. ACADEMIA et Marketplace non touchés. Le backup Mobile reste en quarantaine et dans les archives, sans réintégration.
- Commandes exécutées : lecture de fichiers, `grep`, commandes Git en lecture (`status`, `ls-files`, `log`, `check-ignore`, `cat-file`), et deux scripts Node en lecture seule mesurant `translateMessage` (aucune écriture).
- **La Phase 2 reste ouverte et non validée.** Elle ne sera déclarée terminée qu'après les corrections, les vérifications réelles A12/A13 et la recette globale autorisée.
