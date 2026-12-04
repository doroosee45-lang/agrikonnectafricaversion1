# RAPPORT — CONTRÔLE FINAL DES PRÉREQUIS CA7 (LECTURE SEULE) — PHASE 2 V1

- **Date :** 2026-12-03
- **Nature :** contrôle **en lecture seule**. Ce rapport est le seul fichier créé. Pendant ce contrôle, il n'y a eu :
  - aucune modification de code, aucun commit ;
  - aucun push, aucun déploiement, aucun build EAS ;
  - aucune modification de configuration ;
  - aucun compte, rôle, demande ou décision créé ;
  - aucune migration, aucune écriture Supabase ;
  - **aucune opération distante**, pas même en lecture : ni `git fetch`, ni `git ls-remote`, ni `eas env:list`, ni console Render ou Supabase.
- **Références :**
  - `docs/CADRAGE_CA7_RECETTE_PREPROD_PHASE2.md` (protocole) ;
  - décisions du donneur d'ordre : **D-CA7-1 = (a)**, **D-CA7-2 = M-A**, SMS en `console` privilégié.

**Légende des statuts :** **SATISFAIT** · **NON SATISFAIT** · **À CONFIRMER** (hors du dépôt : hébergeur, EAS, Supabase) · **AUTORISATION REQUISE**.

---

## 0. Synthèse

Le code est prêt localement (PR-1 satisfait en local, PR-4 satisfait côté dépôt). Le contrôle révèle toutefois **trois constats nouveaux, dont deux bloquants**, qui n'étaient pas visibles au cadrage.

| Id | Constat | Gravité |
|---|---|---|
| **F1** | **Aucun environnement de préproduction distinct n'est défini dans le dépôt.** `render.yaml` ne décrit que la « version officielle » (branche `main`). Son en-tête précise que le déploiement est manuel « *tant que l'API pointe vers la base de production* ». Les services sont configurés en `NODE_ENV=production` et `SENTRY_ENVIRONMENT=production`. Exécuter CA7 sur cette pile **écrirait des données de test en production**, et M-A (`EMAIL_PROVIDER=console`) **couperait les e-mails de tous les utilisateurs réels** pendant la fenêtre. | **BLOQUANT** |
| **F2** | **M-A ne couvre pas tous les e-mails.** L'inscription déclenche l'envoi du lien de confirmation par **Supabase Auth** (`supabase.auth.resend`, `auth.service.js:283-291`). Cet envoi passe par le SMTP de Supabase, **hors `EMAIL_PROVIDER`**. Or l'e-mail est **obligatoire** à l'inscription (`auth.schema.js:79`). Chaque compte de test provoque donc un e-mail réel que M-A n'intercepte pas. | **BLOQUANT pour PR-6** |
| **F3** | **Un compte « créé par téléphone seul » (PRD-T) ne peut pas être créé par l'inscription standard.** `registerSchema` exige `email` **et** `phone` (`auth.schema.js:79-80`). L'adresse technique `@phone.agrikonnect.local` ne naît que dans le cycle de **récupération de compte orphelin** (`auth.service.js:1034`, double approbation SUPER_ADMIN, `admin/recuperation.service.js`). Dans `register`, `email ?? emailTechnique(phone)` (`auth.service.js:172`) est inaccessible. Le scénario S6, tel que cadré, n'est pas réalisable sans données réelles ou sans détourner le cycle de récupération. | Majeur ; décision requise |

**Constat d'allègement (S0).** L'inscription **n'envoie aucun SMS** (`register` n'appelle ni `sendSms` ni `sendOtpSms`). L'OTP téléphone est une action authentifiée **distincte** (`POST /auth/send-otp`, `auth.routes.js:63`), que la procédure CA7 n'utilise pas. Le passage de `SMS_PROVIDER` en `console` n'est donc **pas nécessaire** si la procédure s'interdit `send-otp` (§6.3).

**Verdict.** CA7 **ne peut pas** être lancé en l'état. Il faut au préalable :

- la **[DÉCISION D-CA7-3]** sur l'environnement (F1) ;
- la **[DÉCISION D-CA7-4]** sur S6 (F3) ;
- l'extension de PR-6 aux e-mails Supabase Auth (F2) ;
- les autorisations listées au §9.

---

## 1. PR-1 — Code

### Résultat : **SATISFAIT (local)** · **AUTORISATION REQUISE** (publication)

**Preuves observées :**

```
1dbbb3e8bbbeef164d7c9dca124554047f128e33  parent 3b823241e6f614c08324a90db282c5d8da4a4c5f  2026-12-03 18:17:14 +0100  lots A et B
3b823241e6f614c08324a90db282c5d8da4a4c5f  parent a057385632b99e6e1e100f783e07bfd4f4d54c95  2026-12-03 18:02:25 +0100  N1
a057385632b99e6e1e100f783e07bfd4f4d54c95  parent 5dcd636aff630a58a576fe1f10ba81d77bc02979  2026-12-03 17:54:43 +0100  levée R1 / VER-03
```

| Commit | Contenu (`git show --stat`) |
|---|---|
| `a057385` | 8 fichiers, +1160/−49 : écrans Web et Mobile de décision, module partagé `decision-verification.ts` (Web et Mobile), types `Verification.documents` (Web et Mobile), 2 fichiers de tests |
| `3b82324` | 2 fichiers, +91/−2 : `Dashboard.tsx` (lecture `data`) et test N1 |
| `1dbbb3e` | 6 fichiers, +160/−18 : `Dashboard.tsx`, `farmer/Verification.tsx`, `endpoints.ts`, `types.ts` et 2 fichiers de tests |

**Chaîne et périmètre :**

- La chaîne est linéaire : `git rev-list --count origin/main..HEAD` = **3** et `HEAD..origin/main` = **0**.
- `origin/main` est un ancêtre de `HEAD` : la publication serait une **avance rapide**, sans fusion.
- `git diff --name-only 5dcd636 HEAD | grep -vE '^apps/(web|Mobile)/'` ne renvoie **rien**. Aucun fichier backend, Supabase, migration, EAS, ACADEMIA ou Marketplace n'est concerné.

**État de `origin/main` :**

- La référence locale `origin/main` = `5dcd636aff630a58a576fe1f10ba81d77bc02979`. Son reflog indique « `update by push` » : cette référence n'a pas bougé depuis le dernier push.
- **À CONFIRMER :** l'état **du serveur distant**. Aucune lecture distante n'a été faite. Une vérification `git ls-remote origin refs/heads/main` doit précéder le push. Si la valeur diffère de `5dcd636`, il faut s'arrêter : un rebase serait nécessaire, et il n'est pas autorisé.

**Opérations nécessaires pour rendre le code disponible :**

1. `git ls-remote origin refs/heads/main` : contrôle, lecture distante.
2. `git push origin main` : avance rapide de 3 commits. **Effet induit** : déclenche le workflow GitHub `Backend migrations and RLS` (`.github/workflows/backend-migrations.yml`, `on: push: branches: [main]`), qui exécute `npm ci` puis `npm run check:migrations` dans `backend/`. Ce workflow ne déploie rien.
3. **Déploiement manuel** du service Render `agrikonnectweb` (`render.yaml`, `autoDeploy: false`) pour le Web (PR-3).
4. **Build EAS `preview`** pour Android (PR-2).
5. **Aucun redéploiement de l'API** n'est requis par le code : il n'y a aucun changement backend. Un redémarrage reste nécessaire pour M-A (§6).

Les opérations 1 à 4 exigent des **autorisations distinctes** (§9), à faire **après** la décision D-CA7-3 (F1).

## 2. PR-2 — Android (EAS `preview`)

### Résultat : **À CONFIRMER** · **AUTORISATION REQUISE** (build)

**Profil observé** (`apps/Mobile/eas.json:20-31`) :

- `distribution: internal`, `environment: preview`, `android.buildType: apk` ;
- variables en clair dans le profil : `EXPO_PUBLIC_PUSH=true`, `EXPO_PUBLIC_NATIVE_CALLS=true`, `SENTRY_DISABLE_AUTO_UPLOAD=true`, `EXPO_PUBLIC_REALTIME_ENABLED=false` ;
- `cli.appVersionSource: remote` : le numéro de version est géré par EAS ;
- projet : `owner: omedevs-team`, `projectId: d5509c7c-8489-4b60-95b1-33daf6625587` (`app.json:98-101`).

**Variables nécessaires au build, absentes du dépôt et à définir dans l'environnement EAS `preview` :**

| Variable | Rôle | Garde dans le code |
|---|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | URL de l'API ciblée | **Le build échoue si elle n'est pas en `https://`** (`app.config.ts:44-60`, `verifierUrlApiDistribuee`, profils `preview` et `production`). Sans elle, l'application retomberait sur `http://localhost:4000/api/v1` (`src/lib/config.ts:12-15`). |
| `GOOGLE_SERVICES_JSON` (variable de type fichier) | Fichier Firebase Android, exigé par `EXPO_PUBLIC_PUSH=true` | `app.config.ts:137`. Le `google-services.json` local est ignoré par Git (`apps/Mobile/.gitignore:44`) : **il n'est pas transmis à EAS**. |
| `EXPO_PUBLIC_SENTRY_DSN` | Facultative | — |

**Comment prouver que `EXPO_PUBLIC_API_BASE_URL` pointe vers la bonne API :**

1. **Avant le build** (lecture distante, autorisée séparément) : `eas env:list --environment preview` exécuté par le titulaire du compte. La capture ne doit montrer **que** le nom de la variable et la valeur de l'URL, qui n'est pas un secret. Aucune variable secrète ne doit être affichée en clair.
2. **Pendant le build :** le journal EAS ne doit contenir aucune erreur « `Build EAS « preview » refusé` ». Noter l'identifiant du build et le commit (`1dbbb3e`) indiqués par EAS.
3. **Après installation :** l'application **n'affiche pas** l'URL d'API (aucun usage de `API_BASE_URL` dans `src/app` ni `src/components`). La preuve se fait donc **côté serveur** : connexion d'un compte de test depuis l'appareil, puis la ligne correspondante dans les journaux d'accès de l'API ciblée (horodatage, `POST /api/v1/auth/login`, statut 200), **sans** consigner de jeton.

**Producteur du build.** Le profil est valide et les contrôles locaux sont verts (`npx tsc --noEmit` = 0 ; `npx expo-doctor` = 20/20 au rapport R1 ; 402/402 tests Mobile). Le build est donc productible **sous réserve** que les deux variables ci-dessus soient définies : **À CONFIRMER**. **Aucun build n'a été lancé.**

## 3. PR-3 — Web

### Résultat : **À CONFIRMER** · **AUTORISATION REQUISE** (déploiement)

**Paramètres observés** (`render.yaml`, service `agrikonnectweb`) :

- `runtime: static`, `branch: main`, `autoDeploy: false`, `rootDir: apps/web` ;
- `buildCommand: npm ci && npm run build`, `staticPublishPath: dist` ;
- `VITE_API_BASE_URL=https://agrikonnect-api.onrender.com/api/v1` ;
- `VITE_REALTIME_URL=https://agrikonnect-api.onrender.com` ;
- `VITE_REALTIME_ENABLED=false`, `VITE_SENTRY_DSN` (non synchronisée).
- La CSP `connect-src` autorise `https://agrikonnect-api.onrender.com`.

**Points d'attention :**

- **Aucune garde de build côté Web.** `src/lib/config.ts:14-15` retombe silencieusement sur `http://localhost:4000/api/v1` si `VITE_API_BASE_URL` est absente.
- La valeur prévue dans `render.yaml` désigne l'**API « officielle »** : voir F1.
- Le `.env` local (`apps/web/.env`, ignoré par Git) pointe sur une adresse de réseau local en `http`. Il **n'intervient pas** dans un build Render.

**Comment prouver la bonne API :**

1. **Avant :** capture de la variable `VITE_API_BASE_URL` dans la console Render du service (valeur non secrète).
2. **Après le build :** vérifier que le paquet publié contient l'hôte attendu. Ouvrir le site, puis dans les outils de développement, onglet Réseau, vérifier que les appels `/api/v1/*` partent vers l'hôte attendu (capture **sans** en-tête `Authorization`).
3. Noter le commit déployé, affiché par Render dans l'événement de déploiement (`1dbbb3e`).

## 4. PR-4 — Backend et migrations

### Résultat : **SATISFAIT** (dépôt) · **À CONFIRMER** (base hébergée)

**Preuves observées :**

- `git diff --name-only 5dcd636 HEAD -- backend/prisma supabase` : **vide**. R1, N1, N2, N2b et le typage `adminQueue` **n'exigent aucune migration** et **aucun changement backend**.
- Le dépôt compte 30 migrations. Les 3 dernières (`20261203000000_contact_messages`, `20261203100000_preprod_hardening`, `20261203110000_rate_limit_store`) viennent de `c7a2050`, **déjà publié** avant `5dcd636`.
- `render.yaml` : « *aucune migration, aucun seed, aucun SQL n'est lancé par le build ou le démarrage. Le schéma Supabase est géré à part.* »
- **Dépendance d'exécution.** En production, le limiteur utilise par défaut le stockage `postgres` (`config/env.js`, `rateLimitStore`). La migration `20261203110000_rate_limit_store` doit donc être appliquée sur la base ciblée. Le commit `9a45616` a ajouté un repli mémoire en cas d'échec.

**Preuves à obtenir (À CONFIRMER, lecture seule, par une personne autorisée sur la base ciblée) :**

1. La requête **en lecture** `SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY finished_at DESC LIMIT 5;` doit montrer les 3 dernières migrations, `finished_at` renseigné et `rolled_back_at` nul.
2. Alternative : `npx prisma migrate status` exécuté avec la `DIRECT_URL` de la base ciblée, par son titulaire. **La chaîne de connexion ne doit jamais être affichée ni consignée.**
3. Contrôle de santé : `GET /api/v1/health` de l'API ciblée (`healthCheckPath`), avec la réponse horodatée.

**Aucune migration n'a été lancée et aucune ne doit l'être pour CA7.**

## 5. PR-5 — Comptes et données de test

### Résultat : **NON SATISFAIT** (rien n'est créé, par construction) · **AUTORISATION REQUISE** · deux décisions requises (D-CA7-3, D-CA7-4)

### 5.1 Rôles et permissions — [CONFIRMÉ]

| Besoin | Permission | Rôles (`shared/permissions.js`) |
|---|---|---|
| Créer une demande | `verifications.create` | `PRODUCER` = `FARMER`, `COOPERATIVE_ADMIN`, `COOPERATIVE_MEMBER`, … (l. 14-17, 150) |
| Lire la file | `verifications.review` | `ADMIN`, `SUPER_ADMIN` (l. 24, 158) |
| Décider | `admin.users` | `ADMIN`, `SUPER_ADMIN` (l. 161) |
| Attribuer ou révoquer un rôle | `requireSuperAdmin` | `SUPER_ADMIN` **et** session MFA (`admin/admin.routes.js:91-110`) |

### 5.2 Création des comptes (procédure prête, NON exécutée)

**Inscription : `POST /api/v1/auth/register`** (`auth.routes.js:19`, `registerSchema` `auth.schema.js:74-95`).

- **Corps** : `accountType: "FARMER"`, `firstName`, `lastName` (2 à 60 caractères), `email` (**obligatoire**), `phone` (**obligatoire**, format `+` suivi de 8 à 15 chiffres), `password` (8 à 128 caractères) et `confirmPassword` identique, `acceptedTerms: true`, `province` et `city` (2 à 80 caractères), `locale`, `countryCode`.
- **Effets :**
  - utilisateur Supabase Auth créé avec `email_confirm: false` ;
  - profil créé ;
  - organisation `INDIVIDUAL` dont `createdBy` est le compte lui-même (`creerEspaceDuCompte`, l. 67-83) ;
  - adhésion `roles: ["FARMER"]` ;
  - audit `auth.register` ;
  - **envoi du lien de confirmation par Supabase Auth (F2)**.
- **Connexion :** `POST /api/v1/auth/login` `{ identifier, password }` (`auth.schema.js:104-109`). Si l'option Supabase « Confirm email » est active, la connexion est refusée en 403 « Adresse e-mail non vérifiée » (`auth.service.js:361-366`) **tant que le lien n'a pas été ouvert** : **À CONFIRMER** dans la console Supabase, Auth → Providers → Email.

| Id | Création | Particularités |
|---|---|---|
| **ADM-1** | **Compte ADMIN existant** et dédié à la recette, **sans adhésion** aux organisations de test | **À CONFIRMER** : son identité, et l'absence d'adhésion aux organisations de test (sinon il produirait un faux 403). |
| **ADM-2** | Inscription `FARMER`, puis attribution temporaire du rôle `ADMIN` (§5.4) | Sert uniquement à S4. |
| **PRD-E** | Inscription `FARMER` | Propriétaire de D1 à D3. |
| **PRD-T** | **Voir F3 et D-CA7-4.** Un compte « téléphone seul » est impossible par l'inscription standard. | Propriétaire de D5 et D6. |

**[DÉCISION D-CA7-4] — S6.**

- **(i) Recommandée.** Créer PRD-T comme PRD-E (e-mail de test autorisé **et** téléphone de test), et redéfinir S6 en « réception de la notification IN_APP par le propriétaire de l'organisation ». Le canal IN_APP ne dépend pas de l'e-mail (`admin.operations.service.js:101-112`). Le cas « adresse technique » reste couvert **par analyse et par les tests automatisés**, et il est déclaré **non reproductible** par le parcours standard.
- **(ii)** Utiliser un compte « téléphone seul » existant. Cela suppose des **données réelles** : **exclu** par la règle « aucune donnée réelle ».
- **(iii)** Fabriquer un tel compte par le cycle de récupération orphelin. C'est un détournement d'un processus de gouvernance (double approbation SUPER_ADMIN) : **non recommandé**.

Avec l'option (i), la formulation de S6 dans `docs/CADRAGE_CA7_RECETTE_PREPROD_PHASE2.md` devra être corrigée. **Ce document n'est pas modifié ici.**

### 5.3 Demandes D1 à D6 — D-CA7-1 = (a)

- **Requête :** `POST /api/v1/verifications`, avec le jeton du producteur, en mémoire uniquement et jamais consigné.

| Id | Compte | Corps |
|---|---|---|
| D1 | PRD-E | `{ "subjectType": "PROFILE", "level": "PROFILE_VERIFIED" }` |
| D2 | PRD-E | `{ "subjectType": "PROFILE", "level": "ORGANIZATION_VERIFIED" }` |
| D3 | PRD-E | `{ "subjectType": "PROFILE", "level": "PHONE_VERIFIED" }` |
| D4 | ADM-2 | `{ "subjectType": "PROFILE", "level": "PROFILE_VERIFIED" }`, créée **avant** l'attribution du rôle ADMIN |
| D5 | PRD-T | `{ "subjectType": "PROFILE", "level": "PROFILE_VERIFIED" }` |
| D6 | PRD-T | `{ "subjectType": "PROFILE", "level": "ORGANIZATION_VERIFIED" }` |

- **Contraintes [CONFIRMÉ] :**
  - `documentIds` est facultatif (`verification.schema.js:9`) ;
  - le serveur renvoie **409** s'il existe déjà une demande PENDING pour le même couple sujet et niveau (`verification.service.js:71-74`) ;
  - `subjectType: PROFILE` n'a **aucun effet public** (seul `FARM` écrit `farm.verificationStatus`, l. 222-230).
- **Inventaire à tenir, une ligne par demande :** `id`, `organizationId`, compte créateur, `createdAt`, scénario.
- **Rappel D-CA7-1 :** cet usage de l'API est limité à D1-D6. **N4 reste une réserve fonctionnelle V1.**

### 5.4 Rôle temporaire ADMIN d'ADM-2 (procédure prête, NON exécutée)

- **Attribution**, par un SUPER_ADMIN en session MFA : `POST /api/v1/admin/users/<id ADM-2>/roles` avec le corps `{ "role": "ADMIN", "organizationId": "<org INDIVIDUAL d'ADM-2>", "mfaCode": "<code>", "reason": "CA7 — S4, rôle temporaire" }` (`admin.schema.js:105-112`). Le service est transactionnel et audité (`admin.service.js:766-800`). Le code MFA n'est **jamais** consigné.
- **Révocation, dès la fin de S4** (et au plus tard à la clôture) : `DELETE /api/v1/admin/users/<id ADM-2>/roles/ADMIN` (`admin.routes.js:105-110`, SUPER_ADMIN avec MFA). Le rôle est retiré de **toutes** les adhésions qui le portent (`admin.service.js:840-841`).
- **Preuves :**
  - les deux entrées d'audit (attribution puis révocation) ;
  - `GET /admin/users/<id>` montrant l'absence d'ADMIN ;
  - un essai d'ADM-2 sur `/admin/verifications` qui renvoie 403.

### 5.5 Contrôles contre l'usage de comptes ou de données réels

1. **Convention de nommage :** `firstName = "CA7"`, `lastName = "Test-ADM2"` (ou `-PRDE`, `-PRDT`). Les adresses de test sont autorisées par écrit (F2), ainsi que les numéros de test.
2. **Inventaire fermé :** une décision n'est prise **que** sur une demande dont l'`id` **et** l'`organizationId` figurent à l'inventaire du §5.3. Les cartes Web et Mobile affichent l'organisation (`TEXTES.organisation`), ce qui permet un contrôle visuel **avant** chaque confirmation.
3. **Deux personnes :** l'exécutant lit l'identifiant à voix haute, et un second intervenant le coche dans l'inventaire avant le clic sur « Confirmer ».
4. **Aucune action** sur une demande hors inventaire, même visible dans la file. La file peut contenir des demandes réelles, surtout en cas de F1.
5. Le filtre « En attente » reste actif. On ne filtre jamais sur un statut pour « faire le ménage ».

### 5.6 Nettoyage

- **Les demandes ne se suppriment pas.** Il n'existe aucune route de suppression (`verification.routes.js`), et les décisions sont **irréversibles**. Les demandes D1 à D6 restent en base avec leur audit, et l'inventaire les documente.
- **Comptes de test :** suppression **logique** par un SUPER_ADMIN avec MFA, via `DELETE /api/v1/admin/users/<id>` avec le corps `{ reason }` (`admin.routes.js:111-117`). Le statut passe à `DELETED` et `deletedAt` est renseigné (`admin.service.js:914`). Cette suppression intervient **après** l'archivage des preuves, et elle exige une autorisation distincte.
- **Utilisateur Supabase Auth :** non traité par cette route. **À CONFIRMER**, et toute opération côté Supabase relève d'une autorisation distincte.
- **Préférences et notifications de test :** elles restent rattachées aux comptes supprimés logiquement. Rien n'est à faire.

## 6. PR-6 — E-mails et SMS

### Résultat : **NON SATISFAIT** · **À CONFIRMER** · **AUTORISATION REQUISE** — périmètre étendu par F2

### 6.1 Sources d'envoi sur le parcours CA7 — [CONFIRMÉ]

| Source | Déclencheur | Canal | Couvert par M-A ? |
|---|---|---|---|
| `verification.service.js:263` `sendEmail` | Chaque décision : destinataire = e-mail du propriétaire de l'organisation | `EMAIL_PROVIDER` | **Oui** |
| `auth.service.js:283-291` `supabase.auth.resend({ type: 'signup' })` | Chaque inscription (e-mail obligatoire) | **SMTP de Supabase Auth** | **Non (F2)** |
| `auth.service.js:775` `supabase.auth.resend` | `POST /auth/resend-verification` | SMTP de Supabase Auth | **Non**. Ne pas utiliser pendant CA7. |
| `admin.operations.service.js:101-112` `notify` | Chaque décision | `IN_APP` uniquement | Sans objet (pas d'e-mail) |
| `contact.service.js:56` | Formulaire de contact | `EMAIL_PROVIDER` | Hors parcours CA7 |
| SMS OTP (`auth.service.js:663`) | **Seulement** `POST /auth/send-otp` | `SMS_PROVIDER` | Hors procédure (S0) |

### 6.2 M-A — variables et procédure (NON exécutée)

- **Variable :** `EMAIL_PROVIDER=console` sur le service Render `agrikonnect-api`. Elle est déclarée `sync: false` dans `render.yaml` : sa valeur se règle dans la console Render.
- **Valeurs admises :** `console | resend | sendgrid | webhook` (`config/env.js:292`). `console` est **accepté en production** : `verifierConfigMessagerie` ne bloque rien dans ce cas (`config/messagingConfig.js:181-183`). Le démarrage n'est donc pas compromis.
- **Effet :** chaque message est écrit dans le journal du serveur, sous la forme `[EMAIL:console] → <destinataire> | <objet>` suivie du corps (`integrations/email.js:39`). Rien n'est délivré.
- **Prise d'effet :** la variable n'est lue qu'au démarrage (`config/env.js`). Sur Render, une modification de variable redémarre ou redéploie le service : coupure courte, **À CONFIRMER**.

**Procédure :**

1. **Relevé de l'état initial.** Capture de la valeur **non secrète** de `EMAIL_PROVIDER` (et de `EMAIL_WEBHOOK_URL` si elle est utilisée). **`EMAIL_API_KEY` ne doit jamais être affichée** : capturer uniquement la ligne de la variable, sans révéler la valeur masquée.
2. Passage à `console`, puis redémarrage.
3. **Vérification de la configuration effective :** journal de démarrage, sans erreur de messagerie, et service sain (`GET /api/v1/health`).
4. **Vérification de l'interception :** pendant S1, la première décision doit produire dans le journal une ligne `[EMAIL:console] → …` pour l'adresse de PRD-E, et **aucune** ligne `[EMAIL:resend]` ou `[EMAIL:sendgrid]`. La boîte de test de PRD-E ne doit rien recevoir de l'application. En cas d'écart, **la recette s'arrête**.
5. **Restauration en fin de fenêtre :** retour à la valeur initiale et redémarrage. Preuves : capture de la variable, journal de démarrage et santé de l'API.

### 6.3 SMS — variables et procédure

- La procédure CA7 **n'envoie aucun SMS**, puisqu'elle n'utilise ni `send-otp` ni `verify-phone` (S0). **Recommandation : ne pas modifier `SMS_PROVIDER`**. Cela fait un changement de configuration de moins en production (F1).
- **Interdiction opérationnelle :** pendant toute la fenêtre CA7, aucun appel à `POST /auth/send-otp` ni à `POST /auth/verify-phone`.
- **Si le donneur d'ordre maintient la mise en `console` :**
  - variable `SMS_PROVIDER=console` (`config/env.js:170` ; valeurs `console | twilio | africastalking | webhook`) ;
  - effet : `[SMS:console] → <numéro> — <message>` dans le journal (`integrations/sms.js:25-26`). **Le message contient l'OTP** : le journal devient alors une donnée sensible ;
  - même procédure que pour M-A : relevé, changement, redémarrage, contrôle, restauration avec preuve.

### 6.4 F2 — e-mails Supabase Auth (non couverts par M-A)

Deux options sont possibles, sous **[DÉCISION D-CA7-5]**.

- **(α) Recommandée.** Les adresses e-mail des comptes ADM-2, PRD-E et PRD-T sont des **boîtes de test contrôlées par l'équipe et expressément autorisées par écrit**. Les liens de confirmation Supabase y arrivent, ce qui est conforme à la règle « aucune adresse réelle *non expressément autorisée* ». Ils permettent aussi de confirmer les comptes si « Confirm email » est actif.
- **(β)** Configurer le SMTP de Supabase Auth du projet ciblé vers une boîte de capture. C'est une **opération Supabase**, et elle modifierait aussi les e-mails des utilisateurs réels en cas de F1 : **à proscrire sur un projet de production**.

### 6.5 Protection des journaux (données personnelles)

- Les journaux de la fenêtre contiennent des adresses e-mail, des objets, des corps de message et des motifs de décision (et des OTP si les SMS passent en `console`).
- **Accès :** l'accès aux journaux Render est restreint aux personnes autorisées, nommément listées.
- **Extraction :** seules les lignes utiles à la preuve sont extraites, avec horodatage. Les adresses e-mail sont masquées **sauf** pour les adresses de test.
- **Stockage :** les extraits sont rangés dans le dossier de preuves CA7, hors dépôt, à accès restreint.
- **Interdits :** aucun envoi des journaux par messagerie ou outil de discussion, aucune copie dans un ticket public.
- **Durée de conservation :** à fixer par le donneur d'ordre.

## 7. Contrôles supplémentaires — procédures vérifiables

| Contrôle | Procédure | Preuve attendue |
|---|---|---|
| **Préférences avant S6** | Avec le jeton du propriétaire de l'organisation de D5 : `GET /api/v1/notifications/preferences` (`notifications.routes.js:77`). Par défaut, une préférence est active (`notifications.service.js:67`). Une entrée `type = moderation.verification`, `channel = IN_APP`, `enabled = false` **bloque** S6 : la notification serait supprimée alors que la réponse annonce `notified: true` (`shared/events.js:53-58`). | Réponse sans entrée désactivée pour ce type et ce canal (capture du corps JSON, sans en-têtes). |
| **Destinataire réel de la notification** | Le destinataire = `organization.createdBy` de l'organisation de la demande (`admin.operations.service.js`, `proprietaire`). Pour un compte inscrit, `createdBy` = le compte lui-même (`creerEspaceDuCompte`). Vérifier : `organizationId` de D5 (inventaire) = organisation `INDIVIDUAL` de PRD-T (`GET /api/v1/me`, adhésions ; client Web `endpoints.ts:243`). | Concordance des deux identifiants ; notification visible **dans la session de PRD-T** (titre `Décision de modération : PROFILE <id>`). |
| **Décisions irréversibles** | Liste de contrôle avant chaque « Confirmer » : identifiant présent à l'inventaire, organisation de test, décision prévue (approuver ou refuser) conforme au scénario, motif conforme. Double contrôle à deux personnes (§5.5). | Inventaire coché et signé par scénario. |
| **Absence d'envoi hors ligne (Mobile)** | S5 : mode avion, puis tentative, puis message « Connexion impossible… ». Le `BandeauSynchro` (« Envois en attente ») ne liste **aucune** décision. Reconnexion, attente de 2 minutes : D5 est toujours PENDING côté serveur et n'a **aucune** entrée d'audit. | Vidéo, état de D5 et audit vide pour D5 sur la fenêtre. |
| **Unicité des décisions et de l'audit** | `GET /api/v1/admin/audit?action=verification.approve&resource=verifications` (puis `verification.reject`), filtres `action` et `resource` (`admin.security.schema.js:25-30`), bornés à la fenêtre (`from`, `to`). Compter les entrées par identifiant de demande : **exactement 1** par demande décidée, et **0** pour D4 avant la décision d'ADM-1 et pour D5 après S5. Pour S1, l'onglet Réseau doit montrer **une seule** requête `moderate`. | Export d'audit et décompte par identifiant. |
| **Compteurs C1 à C4** | Selon le §S7 du cadrage : C1 et C2 automatiques ; C3 (autre onglet) **après F5** ; C4 (autre appareil) après F5 sur le Web, ou retour sur l'écran après plus de 60 s, ou relance de l'application sur Android. Noter le délai depuis le dernier chargement. | Captures horodatées par contexte, avec l'action réalisée. |
| **Protection des preuves** | Captures et vidéos : masquer les barres d'adresse contenant des jetons éventuels et les notifications système d'autres applications. Réponses HTTP : copier **le corps seul**. HAR interdits, ou expurgés (suppression d'`Authorization`, `Cookie`, `Set-Cookie`, `access_token`, `refresh_token`). | Revue des preuves par une seconde personne avant archivage. |
| **Secrets jamais conservés** | Jetons, cookies, mots de passe, codes MFA, OTP, en-têtes `Authorization`, chaînes de connexion, clés (`EMAIL_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, …) : **jamais** copiés, ni capturés, ni dictés. Mots de passe des comptes de test : coffre de l'équipe, et rotation ou suppression logique en fin de recette. | Déclaration de conformité signée à la clôture. |

## 8. Risques résiduels

| Id | Risque | Niveau | Mesure |
|---|---|---|---|
| F1 | Recette sur la pile de production : données de test en production, et e-mails des utilisateurs réels coupés pendant M-A | **Élevé** | D-CA7-3 : environnement distinct (recommandé), ou acceptation explicite en production avec une fenêtre courte, hors heures d'activité, et une communication préalable |
| F2 | E-mails Supabase Auth non interceptés | Moyen | D-CA7-5 (α) : boîtes de test autorisées |
| F3 | S6 non reproductible à l'identique | Moyen | D-CA7-4 (i) |
| K1 | Décisions irréversibles | Moyen | Inventaire fermé, double contrôle, `PROFILE` seulement |
| K3 | Privilège ADMIN temporaire | Moyen | SUPER_ADMIN avec MFA, révocation immédiate après S4, preuve |
| K4 | Code testé différent de `1dbbb3e` | Moyen | Commit visible dans Render et EAS, consigné |
| K6 | Préférence désactivée | Faible | Contrôle du §7 |
| K7 | Activité réelle qui fausse les compteurs | Moyen (élevé si F1) | Fenêtre réservée, et décompte relatif à N |
| K10 | Redémarrages de l'API (M-A puis restauration) | Faible à moyen | Fenêtre annoncée, santé vérifiée après chaque redémarrage |
| K11 | Journaux contenant des données personnelles | Moyen | §6.5 |
| K12 | `origin/main` modifié entre-temps | Faible | `git ls-remote` avant le push ; arrêt si la valeur diffère de `5dcd636` |
| K13 | Variables EAS absentes (`EXPO_PUBLIC_API_BASE_URL`, `GOOGLE_SERVICES_JSON`) | Faible | Le build échoue franchement (garde `app.config.ts`), sans APK erroné |

## 9. Autorisations distinctes encore nécessaires

**Décisions préalables (sans opération) :**

| # | Objet | Nature |
|---|---|---|
| D-CA7-3 | Environnement de recette : préproduction distincte, ou production assumée (F1) | Décision |
| D-CA7-4 | Redéfinition de S6, option (i) (F3) | Décision |
| D-CA7-5 | E-mails Supabase Auth, option (α), avec la liste écrite des boîtes autorisées (F2) | Décision |

**Lectures distantes :**

| # | Objet | Nature |
|---|---|---|
| A-1 | `git ls-remote origin refs/heads/main` | Lecture distante |
| A-2 | `eas env:list --environment preview`, consultation des variables Render, requête `_prisma_migrations` en lecture, consultation de l'option Supabase « Confirm email » | Lectures distantes (preuves PR-2, PR-3, PR-4, PR-5) |

**Publication et configuration :**

| # | Objet | Nature |
|---|---|---|
| A-3 | `git push origin main` (avance rapide, 3 commits ; déclenche le workflow CI) | Opération distante |
| A-4 | Déploiement manuel Render `agrikonnectweb` | Déploiement |
| A-5 | Définition éventuelle des variables EAS `preview`, puis build EAS `preview` | Configuration EAS et build |
| A-6 | `EMAIL_PROVIDER=console` avec redémarrage, **puis restauration** | Configuration distante |
| A-7 | (Facultatif, non recommandé) `SMS_PROVIDER=console`, puis restauration | Configuration distante |

**Exécution et clôture :**

| # | Objet | Nature |
|---|---|---|
| A-8 | Création des comptes ADM-2, PRD-E et PRD-T (désignation d'ADM-1) | Données |
| A-9 | Création de D1 à D6 par API (D-CA7-1 = a) | Données |
| A-10 | Attribution, puis révocation, du rôle ADMIN d'ADM-2 | Rôles |
| A-11 | Exécution des scénarios S1 à S8 (décisions réelles sur D1 à D6) | Recette |
| A-12 | Nettoyage : suppression logique des comptes de test, puis opérations Supabase Auth éventuelles | Données |

## 10. Tableau final

| Prérequis ou contrôle | Statut | Motif principal |
|---|---|---|
| **PR-1** Code (3 commits, ordre, parents, contenu, périmètre) | **SATISFAIT** (local) | Chaîne `5dcd636 → a057385 → 3b82324 → 1dbbb3e` ; uniquement `apps/web` et `apps/Mobile` |
| PR-1 Publication (`origin/main` distant, push) | **AUTORISATION REQUISE** | A-1, A-3 |
| **PR-2** Android, profil `preview` | **À CONFIRMER** | Variables EAS `EXPO_PUBLIC_API_BASE_URL` et `GOOGLE_SERVICES_JSON` non vérifiables depuis le dépôt |
| PR-2 Build | **AUTORISATION REQUISE** | A-5 |
| **PR-3** Web, paramètres | **À CONFIRMER** | La cible de `VITE_API_BASE_URL` est l'API « officielle » (F1) ; aucune garde de build Web |
| PR-3 Déploiement | **AUTORISATION REQUISE** | A-4 |
| **PR-4** Aucune migration requise | **SATISFAIT** | Aucun fichier `prisma` ni `supabase` modifié depuis `5dcd636` |
| PR-4 État des migrations de la base ciblée | **À CONFIRMER** | Requête `_prisma_migrations` (A-2) |
| **PR-5** Procédures de comptes, données, rôle temporaire et nettoyage | **SATISFAIT** (procédures prêtes) | §5 |
| PR-5 Comptes et données | **NON SATISFAIT** | Rien n'est créé, par construction ; A-8 à A-10 |
| PR-5 Compte « téléphone seul » (PRD-T) | **NON SATISFAIT** | F3 ; D-CA7-4 |
| **PR-6** M-A (e-mails applicatifs) | **AUTORISATION REQUISE** | A-6 ; procédure §6.2 prête |
| PR-6 E-mails Supabase Auth | **NON SATISFAIT** | F2 ; D-CA7-5 |
| PR-6 SMS | **SATISFAIT** (sans changement) | Aucun SMS dans la procédure (S0) ; `send-otp` interdit pendant la fenêtre |
| PR-6 Protection des journaux | **À CONFIRMER** | Liste nominative des accès Render (§6.5) |
| **Environnement de préproduction distinct** | **NON SATISFAIT** | **F1** ; D-CA7-3 |
| Contrôles supplémentaires (§7) | **SATISFAIT** (procédures prêtes) | Exécution soumise à A-11 |

**Conclusion.** CA7 **ne doit pas** être lancé. L'ordre recommandé est le suivant :

1. décisions D-CA7-3, D-CA7-4 et D-CA7-5 ;
2. lectures A-1 et A-2 ;
3. publication A-3 à A-5 ;
4. configuration A-6 ;
5. données A-8 à A-10 ;
6. recette A-11 ;
7. nettoyage A-12, avec restauration de A-6.

## 11. État des réserves

- **R1 :** ouvert ; dépend de CA7.
- **N1, N2, N2b, `VerificationQueue` :** corrigés localement.
- **N3 :** en attente de décision métier.
- **N4 :** réserve fonctionnelle V1 (D-CA7-1 = a). CA7 ne validera pas le dépôt par interface.
- **F1, F2, F3 :** nouveaux constats de ce contrôle.
- **RK1 à RK3 et R2 à R13 :** ouvertes.
- **La Phase 2 V1 n'est pas validée.**

## 12. État Git

| Élément | Avant le contrôle | Après le contrôle |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | `main...origin/main [ahead 3]` |
| `HEAD` | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` |
| `origin/main` (référence locale) | `5dcd636aff630a58a576fe1f10ba81d77bc02979` | `5dcd636aff630a58a576fe1f10ba81d77bc02979` |
| Fichiers suivis modifiés | 0 | 0 |
| Fichiers indexés | 0 | 0 |
| Fichiers non suivis | 6 : `docs/CADRAGE_CA7_RECETTE_PREPROD_PHASE2.md`, `docs/CADRAGE_N2_VERIFICATIONQUEUE_PHASE2.md`, `docs/CADRAGE_VER03_LEVEE_BLOQUANT_PHASE2.md`, `docs/RAPPORT_CORRECTION_N1_DASHBOARD_ADMIN_V1.md`, `docs/RAPPORT_LEVEE_R1_VER03_PHASE2.md`, `gerenere.md` | 7 : les 6 mêmes, inchangés, plus ce rapport |
