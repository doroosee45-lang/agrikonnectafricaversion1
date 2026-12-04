# CADRAGE CA7 — PROTOCOLE DE RECETTE OPÉRATIONNELLE PRÉPRODUCTION — PHASE 2 V1

- **Date :** 2026-12-03
- **Nature :** cadrage en **lecture seule**. Ce document **n'autorise pas** l'exécution de la recette.
  - Aucune donnée de préproduction n'a été créée ou modifiée.
  - Aucune décision réelle n'a été prise.
  - Aucun fichier de code n'a été touché, et aucun commit n'a été créé.
- **Commits sous recette** (locaux, non poussés) :

| Commit | Contenu |
|---|---|
| `a057385632b99e6e1e100f783e07bfd4f4d54c95` | levée R1 / VER-03 (décision Web et Mobile) |
| `3b823241e6f614c08324a90db282c5d8da4a4c5f` | N1, carte « file de vérification » du tableau de bord Web |
| `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | lots A et B (N2, N2b, typage `adminQueue`) |

- **Références :**
  - `docs/RAPPORT_LEVEE_R1_VER03_PHASE2.md` §11 : scénarios CA7 initiaux ;
  - `docs/RAPPORT_CORRECTION_N1_DASHBOARD_ADMIN_V1.md` ;
  - `docs/CADRAGE_N2_VERIFICATIONQUEUE_PHASE2.md`.

**Légende :**

- **[CONFIRMÉ]** : établi par lecture du code, avec `fichier:ligne`.
- **[À CONFIRMER]** : dépend de l'environnement de préproduction, non observable depuis le dépôt.
- **[DÉCISION]** : arbitrage du donneur d'ordre.

---

## 1. Prérequis bloquants avant toute exécution

| # | Prérequis | État | Pourquoi |
|---|---|---|---|
| PR-1 | **Le code sous recette doit être présent en préproduction.** | **Non satisfait.** Les 3 commits sont locaux (`main` `[ahead 3]`, `origin/main` = `5dcd636`). | Sans push, déploiement Web et build Android contenant `1dbbb3e`, la recette testerait l'ancien code, dont l'écran Mobile de décision supprimé par `5dcd636`. **Le push, le déploiement Web et le build EAS exigent chacun une autorisation distincte.** |
| PR-2 | Build Android installable, profil EAS `preview` (APK, `distribution: internal`). | À produire. | `apps/Mobile/eas.json:20-31`. L'URL d'API vient de l'environnement EAS `preview` (`EXPO_PUBLIC_API_BASE_URL`), qui n'est pas dans le dépôt : **[À CONFIRMER]** elle doit pointer sur la préproduction. |
| PR-3 | Web de préproduction construit depuis `1dbbb3e`, avec `VITE_API_BASE_URL` pointant sur l'API de préproduction. | **[À CONFIRMER]** | Les variables `VITE_*` sont figées au build. |
| PR-4 | API de préproduction à jour des migrations, **sans aucune migration nouvelle** (aucune n'est requise par R1, N1, A ou B). | **[À CONFIRMER]** | Aucun changement backend depuis `5dcd636`. |
| PR-5 | Autorisation explicite de **créer des données de test** en préproduction : comptes, demandes, décisions. | **Non accordée.** | Voir §3 et §4. Les décisions sont **irréversibles** (§7, risque K1). |
| **PR-6** | **Sécurisation des e-mails (BLOQUANT).** Aucune décision de recette ne doit pouvoir déclencher un e-mail vers une adresse réelle non expressément autorisée. Le mécanisme est détaillé en §1.1. | **Non satisfait.** Aucun contrôle des destinataires n'existe dans le code (§1.1) ; la configuration e-mail de la préproduction est **[À CONFIRMER]**. | Chaque décision appelle `sendEmail` vers l'e-mail du propriétaire de l'organisation demandeuse (`verification.service.js:255-263`), quel que soit le client utilisé. |

**Conclusion.** CA7 **ne peut pas** démarrer avant **PR-1, PR-2, PR-3, PR-5 et PR-6**. Ces prérequis relèvent d'autorisations ou de configurations qui ne sont pas encore accordées.

### 1.1 PR-6 — Mécanisme de sécurisation des e-mails

**Faits établis dans le code — [CONFIRMÉ] :**

1. **Seul envoi déclenché par CA7.** Sur le parcours CA7, le seul envoi d'e-mail est `sendEmail({ to: profile.email, ... })` dans `verification.service.js:263`. Le destinataire est l'e-mail du profil `organization.createdBy` de l'organisation demandeuse (l. 255-258), et non l'instructeur ni nécessairement l'auteur de la demande.
   - La notification ajoutée par la route `operations` est **IN_APP uniquement** (`admin.operations.service.js:101-112`) : elle n'envoie pas d'e-mail.
   - L'inscription (`auth.service.js`) **n'appelle pas** `sendEmail`.
   - Le formulaire de contact (`contact.service.js:56`, copie vers `CONTACT_NOTIFY_EMAIL`) n'est **pas** utilisé par CA7.
2. **Aucune garde sur les destinataires.**
   - Le fournisseur est choisi par `EMAIL_PROVIDER` (`console | resend | sendgrid | webhook`, `console` par défaut ; `config/env.js:292` ; `integrations/email.js:175`).
   - `EMAIL_VERIFIED_DOMAINS` ne contrôle que le domaine **expéditeur** (`EMAIL_FROM`, `config/messagingConfig.js:227-237`), **jamais** les destinataires.
   - Avec `resend` ou `sendgrid`, tout destinataire est donc réellement adressé.
3. **Pas de route de contrôle.** `emailSettings()` (`integrations/email.js:228`), qui expose le fournisseur sans secret, **n'est exposé par aucune route**. La configuration effective de la préproduction ne peut pas être prouvée par l'API : seulement par l'hébergeur ou par les journaux du serveur.
4. **Comptes créés par téléphone.** Ils ont une adresse technique `<numéro>@phone.agrikonnect.local` (`auth.service.js:57`). Ce domaine n'est pas routable, et l'échec d'envoi est intercepté et journalisé (`email.js:176-180`).

**Mécanismes possibles, par ordre de préférence.** Aucun ne modifie le code. Chacun est une **opération de configuration de la préproduction**, soumise à **autorisation distincte**.

| Option | Mécanisme | Effet | Conditions |
|---|---|---|---|
| **M-A (recommandée)** | **Interception.** `EMAIL_PROVIDER=console` sur l'API de préproduction pendant la fenêtre de recette. | Aucun e-mail ne sort. Le message (destinataire, objet, corps) est seulement écrit dans le journal serveur (`[EMAIL:console] → <destinataire> | <objet>`, `email.js:39`). | Changement de variable et redémarrage de l'API : autorisation distincte. Restauration de la valeur initiale en fin de fenêtre, avec preuve. |
| **M-B** | **Redirection vers une boîte de capture.** `EMAIL_PROVIDER=webhook` avec `EMAIL_WEBHOOK_URL` pointant vers une passerelle de capture **contrôlée par l'équipe**, qui enregistre sans délivrer. | Aucun e-mail délivré ; les messages sont consultables dans la passerelle, ce qui fait une preuve plus lisible que M-A. | Passerelle à fournir et à sécuriser. L'URL ne doit pas être locale à la machine (`messagingConfig.js` signale `injoignable hors de cette machine`). Autorisation distincte et restauration. |
| **M-C (repli, la plus faible)** | **Contrôle des destinataires.** Le fournisseur réel est conservé, et **seules des adresses expressément autorisées** sont utilisées comme propriétaires des organisations de test. | Des e-mails réels partent, mais uniquement vers des boîtes de test autorisées. | Liste écrite des adresses autorisées, approuvée par le donneur d'ordre. Contrôle **avant chaque décision** que le propriétaire (`createdBy`) de l'organisation de la demande figure dans cette liste. **Aucune barrière technique** : une erreur de donnée envoie un e-mail réel. À n'utiliser que si M-A et M-B sont refusées. |

**Contrôles de PR-6, à prouver avant S1 :**

1. **[DÉCISION D-CA7-2]** Choix de M-A, M-B ou M-C, et autorisation correspondante.
2. **Preuve de configuration.** Capture de la valeur **non secrète** de `EMAIL_PROVIDER` (et de `EMAIL_WEBHOOK_URL` si M-B) dans la console de l'hébergeur, plus la ligne de démarrage du serveur. Ne jamais capturer `EMAIL_API_KEY`.
3. **Inventaire des destinataires potentiels.** Pour chaque demande D1 à D6, relever l'organisation demandeuse et l'e-mail de son propriétaire. Toutes ces adresses doivent être des adresses de test autorisées ou des adresses techniques `@phone.agrikonnect.local`.
4. **Premier contrôle en exécution.** Après la première décision (S1), vérifier dans le journal (M-A) ou dans la passerelle (M-B) que le message a été **intercepté**, et non délivré, **avant** de poursuivre. En cas d'écart, la recette s'arrête.
5. **Fin de fenêtre.** Restaurer la configuration initiale, avec preuve (M-A, M-B).

**Hors PR-6 mais analogue (K9).** L'inscription par téléphone envoie un **SMS OTP réel** via `SMS_PROVIDER` (`auth.service.js:663`, `config/env.js:170`). Le compte PRD-T doit utiliser un **numéro de test contrôlé**, ou bien `SMS_PROVIDER=console` pendant la création des comptes, sous la même règle d'autorisation.

## 2. Constats issus du code qui conditionnent le protocole

### N4 (nouveau) — Aucun écran ne permet de déposer une demande — **[CONFIRMÉ]**

- `verificationApi.request` (`POST /verifications`) est défini côté client (`apps/web/src/services/endpoints.ts:502`, `apps/Mobile/src/services/api/endpoints.ts:495`), mais **aucun écran Web ou Mobile ne l'appelle** : `git grep "verificationApi.request"` ne renvoie que ces deux définitions.
- La seule création d'une demande se trouve dans `verification.service.js:77`. Il n'existe ni seed, ni création automatique.
- Pourtant `medoc/REQUIREMENTS.md:107` déclare **VER-01 « Demande de vérification déposée par le producteur » — V1 — ✅** (couverture backend uniquement).
- **Conséquence pour CA7 :** les demandes PENDING nécessaires à la recette ne peuvent être créées que **par appel direct à l'API** (§4), avec le compte du producteur.
- **[DÉCISION D-CA7-1] — NON PRISE.** Les deux options restent ouvertes ; aucune n'est présumée retenue dans ce protocole.
  - **(a)** Créer les demandes de recette par appel direct à `POST /verifications`, avec le jeton du compte producteur.
  - **(b)** Traiter N4 (écran de dépôt Web et Mobile) avant d'exécuter CA7, sous autorisation d'implémentation distincte.
- **Encadrement si l'option (a) est retenue :**
  - la création par API est autorisée **uniquement pour les données de recette D1 à D6** (§4), sur les comptes de test du §3, et pour aucun autre usage ;
  - **N4 reste une réserve fonctionnelle V1 ouverte**. La réussite de CA7 avec des données créées par API **ne démontre pas** VER-01 : l'absence d'écran de dépôt signifie que VER-01 (« demande déposée par le producteur ») **n'est pas entièrement opérationnelle sur Web et Mobile**. La mention ✅ de `medoc/REQUIREMENTS.md:107` ne couvre que le backend ;
  - CA7 valide la **décision** (VER-02 / VER-03 : file, décision, notification, compteurs), **pas** le dépôt.
- **Si l'option (b) est retenue :** CA7 est reporté jusqu'à la livraison et la validation de l'écran de dépôt. Le §4 serait alors réécrit pour créer D1 à D6 par l'interface.

### Notification de décision — **[CONFIRMÉ]**

- **Canal.** Elle est émise par la route `operations` (`admin.operations.service.js:101-112`) sur le seul canal **`IN_APP`** : **aucun push, aucune sonnerie, aucun SMS** n'est attendu.
- **Destinataire.** C'est `organization.createdBy` de l'organisation demandeuse (`admin.operations.service.js`, résolveur `proprietaire`), et non nécessairement l'auteur de la demande.
- **Contenu :**
  - `type = moderation.verification` ;
  - `title = « Décision de modération : <subjectType> <subjectId> »` ;
  - `body = « Décision « approve » | « reject » — motif : <motif> »`.

  Le corps reprend le code technique en anglais, `approve` ou `reject` : c'est l'observation **O1**, sans correction.
- **Préférence.** Une préférence désactivée pour `moderation.verification` / `IN_APP` **supprime** la notification (`shared/events.js:53-58`), alors que la réponse annonce `notified: true`. La recette doit donc vérifier l'absence de préférence désactivée.
- **Temps réel désactivé.** Le build `preview` a `EXPO_PUBLIC_REALTIME_ENABLED=false` (`eas.json:30`). La notification **n'apparaît pas en direct** : il faut ouvrir ou recharger l'écran de notifications.

### E-mail pour un compte créé par téléphone — **[CONFIRMÉ]**

- L'adresse est technique : `<numéro>@phone.agrikonnect.local` (`auth.service.js:57`).
- L'échec d'envoi est intercepté et journalisé (`integrations/email.js:176-180`) : **la décision n'est pas compromise**.
- **Seule la notification IN_APP atteint réellement ce compte.**

### Le 403 « instruction par un tiers » — **[CONFIRMÉ]**

- **Règle.** Le 403 est levé si `verification.organizationId === req.tenant.organizationId` (`verification.service.js:190-194`).
- **Résolution du tenant.** `resolveTenant` est monté sur tout `/admin` (`admin.routes.js:19`). L'organisation active vient de l'en-tête `X-Organization-Id`, envoyé par les clients (`apps/web/src/services/http.ts:67`, `apps/Mobile/src/services/api/http.ts:66`). À défaut, c'est l'organisation `INDIVIDUAL`, ou la première du compte (`middleware/tenant.js:35-48`).
- **Condition du scénario.** L'instructeur ADMIN doit **appartenir à l'organisation demandeuse** et l'avoir comme organisation active.

### Compteurs — **[CONFIRMÉ]**

- `pendingVerifications` = `prisma.verification.count({ where: { status: 'PENDING' } })` (`admin.service.js:127`), calculé à chaque appel, sans cache applicatif.
- **Web :** KPI « Vérifications / alertes » et carte « File de vérification en cours » (N1).
- **Mobile :** tableau de bord exécutif, clés `['admin','executive-dashboard', …]` (`apps/Mobile/src/app/admin/dashboard.tsx:43-55`).
- **Invalidation.** Après une décision, ces clés sont invalidées (`CLES_A_INVALIDER`, R1) **dans le seul `QueryClient` de l'application qui a décidé**.
- **Configuration du cache — [CONFIRMÉ] :**
  - **Web.** Un `QueryClient` par contexte JavaScript, donc **par onglet** (`apps/web/src/services/query.ts:26-39`) : `staleTime` 60 s, `refetchOnWindowFocus: true` (`IS_WEB = true`, `lib/config.ts:49`), `refetchOnReconnect: true`.
  - **Mobile.** Un `QueryClient` par application (`apps/Mobile/src/services/query.ts:26-40`) : `staleTime` 60 s, `refetchOnWindowFocus: false` sur Android, `refetchOnReconnect: true`.
  - **Aucune synchronisation entre contextes.** Il n'existe ni persistance (`persistQueryClient`), ni diffusion entre onglets (`BroadcastChannel`, `broadcastQueryClient`), ni `focusManager` lié à `AppState` : `git grep` ne trouve rien dans `apps/*/src`.
  - **Rien ne se met à jour en direct.** Les tableaux de bord et la file n'ont aucun `refetchInterval`. Le temps réel est désactivé sur le build `preview`. Les écrans admin Mobile n'ont pas de tirer-pour-rafraîchir (`RefreshControl` absent).
- **Conséquence.** Une invalidation **ne se propage pas** à un autre onglet ni à un autre appareil. Le comportement attendu par contexte est détaillé en S7.

### Hors ligne sur Mobile — **[CONFIRMÉ]**

- L'écran de décision appelle directement l'API, sans `ecrireOuMettreEnFile` (test T9).
- La file hors ligne `ak.ecritures-hors-ligne.v1` (`services/ecrituresHorsLigne.ts:36`) est visible par le **`BandeauSynchro`**, monté dans `AppHeader`, donc présent sur l'écran Vérifications. Ce bandeau est masqué si l'appareil est en ligne et la file vide (`BandeauSynchro.tsx:32`), et il liste les envois en attente au toucher.

### Effets de bord d'une approbation — **[CONFIRMÉ]**

- Pour `subjectType = 'FARM'`, l'approbation écrit `farm.verificationStatus = level` (`verification.service.js:222-230`). L'effet est **public** : libellé « Vérifié par AGRIKONNECT », `public.service.js:153-157`.
- Pour `PROFILE`, aucune répercussion n'est écrite.
- **Recommandation :** utiliser **`subjectType: 'PROFILE'`** pour les données de recette.

## 3. Comptes et rôles nécessaires

Tous sont des **comptes de test dédiés** en préproduction. Leur création relève de PR-5 : **aucun n'a été créé**.

| Id | Rôle | Création | Usage |
|---|---|---|---|
| **ADM-1** | `ADMIN` (ou `SUPER_ADMIN`), **sans** appartenance aux organisations des producteurs de test | Existant en préproduction, ou attribution par un SUPER_ADMIN via `/admin/users/:id/roles` (`admin.routes.js:99`) | Instructeur principal : Web et Android |
| **ADM-2** | `ADMIN` **et** `FARMER` dans sa propre organisation `INDIVIDUAL` | Compte producteur de test auquel un SUPER_ADMIN attribue temporairement `ADMIN` | Scénario 403 (S4). **Rôle à révoquer en fin de recette.** |
| **PRD-E** | `FARMER`, inscrit **par e-mail** (adresse de test contrôlée) | `POST /auth/register` | Demandes pour S1, S2, S3, S7 |
| **PRD-T** | `FARMER`, inscrit **par téléphone seul** (numéro de test contrôlé) | `POST /auth/register`, sans e-mail | Notification IN_APP (S6) |
| **MOD-1** (facultatif) | `MODERATOR` | Existant ou attribué | Contrôle négatif. `verifications.review` et `admin.users` sont réservés à `ADMIN` et `SUPER_ADMIN` : la lecture de la file est **refusée** (403 sur `GET /admin/verifications`), et **aucune action de décision** n'est proposée (`peutDecider` exige `admin.users`). |

**Rappels :**

- `verifications.create` = rôles producteurs (`shared/permissions.js:14-17, 150`) ;
- `verifications.review` et `admin.users` = `ADMIN`, `SUPER_ADMIN` (`permissions.js:24, 158, 161`).

## 4. Données de test (à créer seulement après autorisation PR-5)

**Contrainte backend.** Il ne peut exister qu'**une seule demande PENDING** par couple (`subjectType`, `subjectId`, `level`) ; sinon le serveur renvoie 409 (`verification.service.js:71-74`). Avec `subjectType: 'PROFILE'`, chaque compte producteur offre donc **3 demandes** possibles, une par niveau.

| Id | Compte (jeton du producteur) | Corps `POST /verifications` | Scénario |
|---|---|---|---|
| D1 | PRD-E | `{ "subjectType": "PROFILE", "level": "PROFILE_VERIFIED" }` | S1 approbation Web |
| D2 | PRD-E | `{ "subjectType": "PROFILE", "level": "ORGANIZATION_VERIFIED" }` | S2 rejet Web |
| D3 | PRD-E | `{ "subjectType": "PROFILE", "level": "PHONE_VERIFIED" }` | S3 rejeu 409 |
| D4 | ADM-2 | `{ "subjectType": "PROFILE", "level": "PROFILE_VERIFIED" }` | S4 403 |
| D5 | PRD-T | `{ "subjectType": "PROFILE", "level": "PROFILE_VERIFIED" }` | S5 hors ligne, puis S6 notification (décision Android) |
| D6 | PRD-T | `{ "subjectType": "PROFILE", "level": "ORGANIZATION_VERIFIED" }` | S8 décision sur Android (rejet) |

**Modalités :**

- Les appels se font via l'outil HTTP choisi par l'équipe (curl ou client REST), avec le jeton du producteur. `documentIds` est facultatif (`verification.schema.js:9`), et aucune pièce n'est nécessaire (RK1 : les pièces ne sont de toute façon pas consultables).
- **Les jetons ne doivent figurer dans aucune preuve conservée.**
- Pour chaque demande, consigner : `id`, `organizationId`, `createdAt` et le compte créateur.

## 5. Scénarios

Conventions :

- **W** = navigateur Web (préciser le navigateur et sa version).
- **A** = appareil Android réel (préciser le modèle, la version d'Android et la version de l'APK).
- L'écran admin s'ouvre à `/admin/verifications` sur le Web, et sur Admin → Vérifications sur Mobile.

### S1 — Approbation d'une demande PENDING depuis le Web

| Rubrique | Contenu |
|---|---|
| Préconditions | PR-1 à PR-5 ; D1 PENDING. ADM-1 connecté sur W. Valeur du KPI « Vérifications / alertes » notée (N₀). |
| Comptes | ADM-1 (W) ; PRD-E (lecture du résultat). |
| Étapes | 1. Ouvrir la file, filtre « En attente » : D1 est visible, le total est affiché. 2. Saisir le motif `ok` : « Approuver » reste inactif (< 3 caractères). 3. Saisir le motif `Profil conforme`, cliquer « Approuver » : la confirmation s'affiche. 4. Cliquer « Confirmer » **deux fois rapidement**. 5. Passer au filtre « Approuvées ». |
| Attendu | Une **seule** requête `POST /admin/operations/verification/<D1>/moderate` avec le corps `{decision:"approve", reason:"Profil conforme"}`, HTTP 200. Message « Décision enregistrée. Une notification a été adressée au demandeur. ». D1 disparaît de « En attente » et apparaît dans « Approuvées » avec une puce de succès. Le KPI passe à N₀−1 selon les attendus de S7 : automatiquement en C1 et C2 ; après rechargement en C3 et C4. |
| Preuves | Capture avant et après ; onglet Réseau montrant **une seule** requête et sa réponse (`notified`, `before.status=PENDING`, `after.status=APPROVED`), **en masquant l'en-tête `Authorization`** ; entrée d'audit `verification.approve` (`/admin/audit`) avec l'acteur ADM-1 ; horodatage. |
| Risques | K1 (irréversible). K2 : cette décision déclenche l'envoi d'un e-mail au propriétaire de l'organisation de PRD-E. **S1 sert de premier contrôle PR-6** : message intercepté (M-A, M-B) ou adressé à une adresse autorisée (M-C), sinon arrêt de la recette. |

### S2 — Rejet d'une demande PENDING avec motif

| Rubrique | Contenu |
|---|---|
| Préconditions | D2 PENDING ; ADM-1 sur W. |
| Étapes | 1. Saisir le motif `abcd` : « Refuser » reste inactif (5 caractères minimum), « Approuver » est actif ; aucune requête n'est émise. 2. Saisir un motif de 201 caractères : la saisie est bornée à 200. 3. Saisir le motif `Pièce justificative manquante`, cliquer « Refuser », puis « Confirmer ». 4. Passer au filtre « Refusées ». |
| Attendu | Corps `{decision:"reject", reason:"Pièce justificative manquante"}`, HTTP 200. D2 apparaît dans « Refusées » avec une puce d'erreur et le motif enregistré visible. Aucun bouton « Suspendre » n'existe. Côté PRD-E (Web, écran producteur Vérification), la puce REJECTED est rouge (N2b). |
| Preuves | Captures des états inactifs (étapes 1 et 2) ; onglet Réseau (aucune requête aux étapes 1 et 2, une seule à l'étape 3) ; audit `verification.reject` ; capture de l'écran producteur. |
| Risques | K1. |

### S3 — Rejeu d'une décision déjà traitée (409)

| Rubrique | Contenu |
|---|---|
| Préconditions | D3 PENDING. ADM-1 connecté **simultanément** sur W (onglet 1) et sur A, ou sur deux onglets W. Les deux écrans affichent D3. |
| Étapes | 1. Sur l'écran 1, approuver D3 (motif `Conforme`) : HTTP 200. 2. Sur l'écran 2, **sans recharger**, saisir un motif, cliquer « Refuser », puis « Confirmer ». |
| Attendu | L'écran 2 reçoit HTTP **409** et affiche « Cette demande a déjà été traitée : la file a été actualisée. ». La file de l'écran 2 est relue et D3 disparaît de « En attente ». En base, D3 reste `APPROVED` : la seconde décision n'écrase pas la première (`verification.service.js:211-219`). **Une seule** entrée d'audit pour D3. |
| Preuves | Captures des deux écrans ; réponse 409 (onglet Réseau, ou journal API corrélé par `X-Request-Id`) ; audit montrant une entrée unique. |
| Risques | Faible. |

### S4 — Décision sur une demande de sa propre organisation (403)

| Rubrique | Contenu |
|---|---|
| Préconditions | D4 créée par ADM-2 dans son organisation `INDIVIDUAL`. ADM-2 connecté sur W, **avec cette organisation active**. |
| Étapes | 1. Ouvrir la file : D4 est visible, avec ses actions. 2. Saisir un motif, cliquer « Approuver », puis « Confirmer ». 3. Rejouer la même étape sur A si possible. |
| Attendu | HTTP **403**, avec le message serveur affiché tel quel : « Une demande de vérification est instruite par un tiers : l'organisation demandeuse ne peut pas statuer sur son propre dossier ». La file **n'est pas** relue. D4 reste PENDING. Aucun audit de décision. Ensuite, ADM-1 (tiers) peut trancher D4 normalement : clôture de la donnée. |
| Preuves | Capture du message ; réponse 403 ; état de D4 avant et après ; organisation active de la session (en-tête `X-Organization-Id` visible dans l'onglet Réseau, valeur **non sensible**). |
| Risques | **K3 :** élévation temporaire de privilège sur un compte de test. Elle doit être tracée et **révoquée en fin de recette**, avec preuve de la révocation. |

### S5 — Mobile : absence de mise en file hors ligne

| Rubrique | Contenu |
|---|---|
| Préconditions | D5 PENDING. ADM-1 connecté sur A, écran Vérifications ouvert, file chargée. Aucun `BandeauSynchro` visible au départ (file d'écritures vide). |
| Étapes | 1. Activer le **mode avion**. 2. Saisir un motif sur D5, puis « Approuver » et « Confirmer ». 3. Observer le message et le bandeau. 4. Toucher le bandeau s'il apparaît. 5. Désactiver le mode avion et attendre 2 minutes, l'application restant au premier plan. 6. Recharger la file. |
| Attendu | Étape 2 : message « Connexion impossible : la décision n'a pas été envoyée. ». Le bandeau peut signaler « hors ligne », mais sa liste d'« Envois en attente » **ne contient aucune décision de vérification** (« Rien en attente »). Étapes 5 et 6 : **aucune décision n'est rejouée**, D5 est toujours PENDING, aucun audit. La mention « Décision possible en ligne uniquement » est visible sur l'écran. |
| Preuves | Captures ou enregistrement vidéo des étapes 2 à 6 ; état de D5 vérifié côté serveur après reconnexion ; absence d'entrée d'audit pour D5. |
| Risques | Faible. D5 reste disponible pour S6. |

### S6 — Notification IN_APP pour un compte créé par téléphone

| Rubrique | Contenu |
|---|---|
| Préconditions | D5 PENDING (après S5). PRD-T créé par téléphone, propriétaire (`createdBy`) de son organisation. **Aucune préférence `moderation.verification` / `IN_APP` désactivée** (vérifier `GET /notifications/preferences`). |
| Étapes | 1. ADM-1 approuve D5 sur **A**, motif `Profil vérifié`. 2. Noter le message de succès. 3. PRD-T se connecte sur un **second appareil** ou sur le Web, ouvre Notifications et **recharge l'écran** (temps réel désactivé). |
| Attendu | Étape 2 : « Décision enregistrée. Une notification a été adressée au demandeur. » (`notified: true`). Étape 3 : une notification `moderation.verification` est visible, avec le titre « Décision de modération : PROFILE <id> » et un corps contenant le motif. **Aucun push ni aucune sonnerie n'est attendu** (canal IN_APP seul). L'e-mail vers `<numéro>@phone.agrikonnect.local` n'est pas délivré et cet échec est journalisé, sans effet sur la décision. |
| Preuves | Capture de la notification côté PRD-T (identifiant et horodatage) ; réponse de la décision (`notified`) ; ligne de journal API de l'e-mail technique si accessible. |
| Risques | `notified: true` atteste qu'un destinataire a été **identifié**, **pas** la remise : seule la capture côté PRD-T prouve la réception. Observation O1 : le corps affiche `approve` en anglais. |

### S7 — Actualisation des compteurs du tableau de bord

| Rubrique | Contenu |
|---|---|
| Préconditions | Exécuté **pendant** S1, S2, S6 et S8. Avant chaque décision, noter la valeur de référence N du KPI `pendingVerifications`, la valeur Mobile et les pistes de la carte « File de vérification en cours ». Le code n'est **pas** modifié pour ce scénario : on observe le comportement réel. |
| Étapes et attendus | Une décision est prise depuis l'écran Vérifications d'un client donné, puis on observe les quatre contextes ci-dessous (C1 à C4). |
| Preuves | Captures horodatées de N avant et après pour **chaque** contexte, en notant le contexte (C1 à C4) et l'action réalisée (aucune, navigation, rechargement). Pour C3 et C4, noter le temps écoulé depuis le dernier chargement (seuil de 60 s). |
| Risques | Une activité réelle en préproduction peut modifier N : fenêtre réservée (K7). Un C3 ou un C4 « à jour » sans rechargement, lorsque le délai dépasse 60 s, n'invalide pas le test mais ne compte pas comme une preuve d'actualisation automatique. |

**Attendus de S7 par contexte**

| Contexte | Définition | Actualisation attendue | Action du testeur | Critère de conformité |
|---|---|---|---|---|
| **C1 — Même contexte applicatif, écran visible** | La requête du compteur est montée et observée dans le même `QueryClient` au moment de la décision. Cas typique sur le Web : la file elle-même, dont le total `meta.total` et la liste se mettent à jour. | **Automatique**, immédiate. `invalidateQueries` relance les requêtes **actives**. | Aucune. | Valeur N−1 (ou liste sans la demande) sans aucune action. |
| **C2 — Navigation entre écrans, même `QueryClient`** | Web : même onglet, passage de `/admin/verifications` à `/admin` par la navigation interne (sans F5). Mobile : sur le même appareil, retour au tableau de bord exécutif. | **Automatique au montage.** Les requêtes inactives invalidées sont marquées périmées et relancées dès que l'écran est (re)monté. Si l'écran Mobile du tableau de bord est resté monté dans la pile, il est actif et relancé immédiatement. | Naviguer, **sans** recharger. | KPI à N−1, et la demande absente de la carte Web (N1) comme de la liste Mobile. |
| **C3 — Autre onglet Web** | Second onglet du même navigateur, même session : un autre contexte JavaScript, donc un **autre `QueryClient`**. | **Aucune propagation de l'invalidation.** Au retour sur l'onglet, `refetchOnWindowFocus` relance la requête **seulement si** sa donnée a plus de 60 s (`staleTime`). Sinon, l'ancienne valeur N reste affichée. | **Recharger l'onglet (F5)** pour l'assertion. Observer d'abord l'état sans rechargement et le consigner, sans en faire un critère. | Après F5 : N−1. Sans F5 : N ou N−1 selon le délai ; c'est un comportement **attendu**, pas un défaut. |
| **C4 — Autre appareil** | Autre navigateur ou poste, ou appareil Android distinct du décideur. | **Aucune actualisation automatique** : pas de temps réel, pas de `refetchInterval`. Sur Android, ni focus applicatif (`refetchOnWindowFocus: false`) ni tirer-pour-rafraîchir. Une navigation vers l'écran relance la requête seulement si la donnée a plus de 60 s. | Web : **F5**. Android : quitter l'écran et y revenir **après plus de 60 s**, ou fermer puis relancer l'application. | Après l'action : N−1, cohérent avec C1. |

**Contrôle de cohérence (tous contextes).** Après actualisation, le KPI est égal au nombre de demandes du filtre « En attente » de la file. La carte Web (N1) affiche les demandes PENDING en ambre, et elle n'est jamais vide si N > 0.

### S8 — Vérification sur appareil Android réel et sur navigateur Web

| Rubrique | Contenu |
|---|---|
| Préconditions | D6 PENDING ; APK `preview` installé (version et commit notés) ; navigateurs : Chrome récent, plus un second navigateur (Firefox ou Edge). |
| Étapes (A) | 1. Rejeter D6 sur A avec un motif ≥ 5 caractères ; tester le double appui sur « Confirmer ». 2. Filtre « Refusées » : la puce REJECTED est en erreur, le motif est visible. 3. Filtre « Approuvées » : D1 et D5 apparaissent avec une puce **APPROVED** (succès), jamais « VERIFIED ». 4. Avec MOD-1 (si disponible) : accès à la file **refusé** (état d'erreur affiché, 403 côté API) ; **aucune** action de décision n'est proposée. |
| Étapes (W) | Rejouer la lecture des trois filtres et le contrôle des états inactifs (S2, étape 1) sur le second navigateur. |
| Attendu | Résultats identiques au Web : mêmes textes, mêmes règles de motif, une seule requête par décision, puces conformes. |
| Preuves | Enregistrement vidéo sur A ; identité de l'appareil (modèle, version d'Android) ; version de l'APK ; captures des deux navigateurs. |
| Risques | K1 ; K4 (APK hors de la préproduction). |

## 6. Preuves : règles de conservation

- Pour chaque scénario, constituer un dossier `CA7/S<n>/` (hors dépôt) contenant : captures, vidéo, réponses HTTP, identifiants de demande, horodatage UTC, compte utilisé, client utilisé (navigateur ou appareil) et commit testé.
- **Ne jamais conserver** : jetons, mots de passe, codes OTP, cookies, en-têtes `Authorization`. Les fichiers HAR doivent être expurgés avant archivage.
- Exporter le journal d'audit (`/admin/audit`) filtré sur `verification.approve` et `verification.reject` pour la fenêtre de recette.
- Remplir une grille de résultat par scénario : **Conforme**, **Non conforme** (avec écart décrit) ou **Non exécuté** (avec raison).

## 7. Risques

| Id | Risque | Mesure |
|---|---|---|
| K1 | **Irréversibilité.** Une demande APPROVED ou REJECTED ne peut pas être rouverte (décision conditionnelle sur PENDING). | Données dédiées D1 à D6. Sujet `PROFILE` uniquement : aucune répercussion publique. Pas de décision sur une demande réelle. |
| K2 | E-mail réel envoyé par chaque décision au propriétaire de l'organisation demandeuse, **sans contrôle des destinataires dans le code**. | **PR-6, bloquant** (§1.1) : interception M-A recommandée, redirection M-B, ou M-C en repli. Contrôle à la première décision (S1). |
| K9 | SMS OTP réel lors de l'inscription par téléphone (PRD-T). | Numéro de test contrôlé, ou `SMS_PROVIDER=console` pendant la création des comptes, sur autorisation (§1.1). |
| K3 | Attribution temporaire du rôle ADMIN à ADM-2. | Autorisation explicite, traçabilité par l'audit des rôles, révocation prouvée en fin de recette. |
| K4 | Tester un code autre que `1dbbb3e`. | PR-1 à PR-3 ; noter le commit affiché ou embarqué dans chaque preuve. |
| K5 | Aucune propagation entre contextes : temps réel désactivé, un `QueryClient` par onglet ou par application, sans diffusion. Notifications et compteurs ne se mettent pas à jour en direct dans un **autre onglet** (C3) ni sur un **autre appareil** (C4). | Comportement attendu en V1 : rechargement explicite (S7, C3 et C4). Ce n'est **pas** un défaut CA7, et le code n'est pas modifié pour cela. |
| K6 | Préférence de notification désactivée : `notified: true` sans notification créée. | Contrôle préalable dans S6. |
| K7 | Activité parallèle en préproduction qui fausse les compteurs. | Fenêtre de recette réservée. |
| K8 | N4 : avec l'option (a), les données sont créées par API et non par l'interface producteur. Risque de conclure à tort que VER-01 est opérationnelle. | [DÉCISION D-CA7-1], non prise. Avec (a) : usage limité à D1-D6, et N4 maintenue en réserve fonctionnelle V1. Le rapport d'exécution CA7 devra l'écrire explicitement. |

## 8. Ordre d'exécution recommandé et critère de passage

**Ordre :**

1. Prérequis PR-1 à PR-6. Pour PR-6 : preuve de configuration et inventaire des destinataires (§1.1, contrôles 2 et 3).
2. Création des comptes et des données D1 à D6, selon l'option D-CA7-1 retenue. Avec (a) : appel API, pour ces seules données.
3. S8, contrôles de lecture.
4. S1, **avec arrêt et contrôle PR-6** : e-mail intercepté ou adressé à une adresse autorisée. En cas d'écart, la recette s'arrête. Puis S2, avec S7.
5. S3.
6. S5, puis S6.
7. S4.
8. S8, décision Android.
9. Clôture :
   - révocation du rôle ADMIN de ADM-2 ;
   - **restauration de la configuration e-mail et SMS** (M-A, M-B, K9), avec preuve ;
   - inventaire des données créées ;
   - export de l'audit.

**Critère de passage CA7 :**

- les 8 scénarios sont **Conformes** ;
- toutes les preuves de §6 sont présentes ;
- PR-6 a été respecté : **aucun e-mail délivré vers une adresse non autorisée** ;
- l'élévation de privilège de ADM-2 est révoquée ;
- la configuration de préproduction est restaurée.

Même si tous ces critères sont remplis, N4 reste ouvert (§2, D-CA7-1).

Un seul « Non conforme » maintient R1 ouvert.

## 9. Autorisations à accorder avant exécution

1. Push des commits `a057385`, `3b82324` et `1dbbb3e` (PR-1).
2. Déploiement du Web de préproduction (PR-3).
3. Build EAS `preview` (PR-2).
4. Création des comptes, des demandes et des décisions de test en préproduction (PR-5), y compris l'attribution temporaire du rôle ADMIN (K3).
5. **[DÉCISION D-CA7-1]** sur N4 (§2).
6. **[DÉCISION D-CA7-2]** sur le mécanisme e-mail PR-6, et autorisation de la modification de configuration correspondante : `EMAIL_PROVIDER`, éventuellement `EMAIL_WEBHOOK_URL`, et `SMS_PROVIDER` pour K9. Inclure la restauration en fin de fenêtre.

## 10. État des réserves

- **R1** : non clôturé ; dépend de CA7.
- **N1, N2, N2b, `VerificationQueue`** : corrigés localement.
- **N3** : en attente de décision métier ; non touché.
- **N4** (nouveau) : constaté, non corrigé. C'est une **réserve fonctionnelle V1** : VER-01 n'est pas entièrement opérationnelle sur Web et Mobile, faute d'écran de dépôt. Sa levée n'est pas acquise par CA7, quelle que soit l'option D-CA7-1.
- **PR-6** : bloquant, non satisfait. Il attend la [DÉCISION D-CA7-2] et la configuration de préproduction correspondante.
- **O1** (corps de notification en anglais) : observé, non corrigé.
- **RK1 à RK3 et R2 à R13** : ouvertes.
- **La Phase 2 V1 n'est pas validée.**
