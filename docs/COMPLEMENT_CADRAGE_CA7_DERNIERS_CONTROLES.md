# COMPLÉMENT DE CADRAGE — DERNIERS CONTRÔLES AVANT CA7 (PHASE 2 V1)

| Élément | Valeur |
|---|---|
| Nature | Passe **documentaire, en lecture seule** |
| Date | 2026-12-03 |
| Document de base | `docs/CADRAGE_ENVIRONNEMENT_PREPROD_ISOLE_CA7.md` (retenu comme base de travail) |
| Orientations | D-ENV-1 à D-ENV-11 recommandées. **Ce ne sont pas des autorisations d'exécution.** |
| Statut Phase 2 V1 | **OUVERTE, NON VALIDÉE**. CA7 reste **interdite**. |

> Ce document ne crée, ne configure, ne construit, ne migre et ne déploie rien. Aucune commande distante (`eas`, Render, Supabase, `git fetch`) n'a été lancée et aucun fichier `.env` n'a été ouvert. Les fichiers `google-services.json` et `GoogleService-Info.plist` n'ont pas été lus non plus. L'adresse codée en dur (point 3) est **masquée** et identifiée par une empreinte.

---

## Synthèse des résultats

| Point | Résultat principal | Conséquence |
|---|---|---|
| 1. Migrations et isolation PostgreSQL | Un fichier `backend/.env` **existe** sur le poste. `dotenv/config` et Prisma le chargent dès que la commande part de `backend/`. Une procédure en **espace de travail isolé**, sans aucun fichier `.env`, avec un environnement shell vidé et un pré-contrôle du *ref*, empêche techniquement de viser la prod sans toucher au code. | Procédure P-1 à P-7 (§1) |
| 2. EAS et Android | Le profil `preview` **impose** `EXPO_PUBLIC_PUSH=true` et `EXPO_PUBLIC_NATIVE_CALLS=true` depuis `eas.json`. Firebase, LiveKit, WebRTC et CallKeep sont donc **toujours** embarqués, et `GOOGLE_SERVICES_JSON` est **obligatoire** : sans lui, le build échoue. Rien ne prouve que l'environnement EAS `preview` soit réservé à la préprod ; les indices vont plutôt vers un usage **partagé**. | Le build CA7 « sans services non nécessaires » est **impossible sans modifier `eas.json`** (autorisation de code) |
| 3. Amorçage ADM-1 | L'adresse codée en dur est une **boîte Gmail personnelle**, présente dans 2 fichiers suivis. Le guide la décrit comme « compte administrateur personnel », déjà initialisé sur « l'environnement Supabase configuré ». Si le compte existe déjà, le script **réinitialise son mot de passe**. | Utilisable seulement sur **autorisation explicite**, avec les contrôles P-1 à P-7. Option alternative avec code. |
| 4. Clôture | Procédure F0 à F7 : gel, archivage avec empreintes, retrait d'ADMIN, inventaire fermé, révocations, suppression des **seules** ressources préprod sous double contrôle, procès-verbal | §4 |

---

## 1. Migrations et isolation PostgreSQL

### 1.1 Constats

| Constat | Preuve |
|---|---|
| Un fichier `backend/.env` existe sur le poste et Git l'ignore | `ls -a backend` → `.env`, `.env.example` ; `git check-ignore -v backend/.env` → `backend/.gitignore:2:.env`. Contenu **non ouvert**. |
| Il n'y a pas de `backend/prisma/.env` ni de `.env` à la racine du dépôt | `ls -a` (aucune sortie) |
| Le datasource Prisma lit deux variables | `schema.prisma:14-18` : `url = env("DATABASE_URL")`, `directUrl = env("DIRECT_URL")` |
| Le backend charge `.env` au démarrage et dans les scripts | `backend/src/config/env.js:7` : `import 'dotenv/config'` (lit `.env` dans le **répertoire courant**) |
| Scripts qui écrivent en base | `prisma:migrate` (`migrate dev`), `prisma:deploy` (`migrate deploy`), `db:push`, `seed`, ainsi que `scripts/init-super-admin.mjs`, `scripts/purger-comptes.mjs`, `scripts/seed-demo.mjs`, `scripts/seed-v1-pilote-rdc.mjs` |
| Format des connexions, d'après `.env.example:132-145` | `DATABASE_URL` : pooler en mode transaction, port **6543**, `pgbouncer=true`. `DIRECT_URL` : port **5432**, réservé aux migrations. `SUPABASE_URL` : `https://<project-ref>.supabase.co` |
| Indice sur la cible actuelle de `backend/.env` | `medoc/GUIDE_RECETTE_V1.md` indique que `init-super-admin.mjs`, lancé depuis `backend/` (`Set-Location backend`), « a été exécuté sur l'environnement Supabase configuré ». **Présomption :** `backend/.env` vise un projet réel, probablement la prod. **Non vérifié**, car il faudrait ouvrir un fichier de secrets. |

**Contradiction K-3.** `check-migrations.mjs:12-15` affirme que `prisma migrate deploy` « relit `backend/.env`, dont `DATABASE_URL` l'emporte sur la variable d'environnement passée ». Le comportement documenté de `dotenv` est l'inverse : une variable déjà définie n'est pas écrasée. Ce point n'a pas été tranché par exécution. **La procédure ci-dessous le rend sans objet**, puisqu'aucun fichier `.env` n'est atteignable.

### 1.2 Identifier le projet Supabase dans une chaîne de connexion

| Type de connexion | Forme de l'hôte | Forme de l'utilisateur | Où se lit le *ref* |
|---|---|---|---|
| Directe | `db.<ref>.supabase.co`, port 5432 | `postgres` | **hôte** |
| Pooler (Supavisor), mode transaction | `aws-<n>-<région>.pooler.supabase.com`, port 6543 | `postgres.<ref>` | **utilisateur** (l'hôte est mutualisé entre projets) |
| Pooler, mode session | même hôte, port 5432 | `postgres.<ref>` | **utilisateur** |
| API Supabase | `https://<ref>.supabase.co` | — | **hôte** |

Pour les URL de pooler, il est **insuffisant** de contrôler l'hôte : il est le même pour tous les projets d'une région. Le contrôle doit porter sur l'hôte **ou** l'utilisateur, selon le type de connexion.

**À confirmer (D-C7).** La connexion directe peut ne pas être joignable depuis un réseau sans IPv6. Dans ce cas, `DIRECT_URL` utilise le **pooler en mode session** (port 5432, utilisateur `postgres.<ref>`), et le contrôle se fait sur l'utilisateur.

### 1.3 Procédure qui empêche techniquement de viser la prod (à exécuter sous A-3 seulement)

| Étape | Action | Pourquoi c'est une barrière technique |
|---|---|---|
| **P-1** Espace de travail isolé | Extraire le backend du SHA figé **hors du dépôt** : `git archive <SHA> backend \| tar -x -C <REP_CA7>`, puis `npm ci` dans `<REP_CA7>/backend` | `.env` n'est pas suivi par Git, donc **absent** de l'extraction. `dotenv` et Prisma ne trouvent aucun fichier à charger. |
| **P-2** Vérifier l'absence de `.env` | `test ! -e .env && test ! -e prisma/.env` dans `<REP_CA7>/backend`. Arrêt sinon. | Garantit P-1 |
| **P-3** Shell vidé | Lancer chaque commande dans `env -i PATH="$PATH" HOME="$HOME" NODE_ENV=development …` en passant **uniquement** les variables préprod nécessaires (`DATABASE_URL`, `DIRECT_URL`, et pour l'amorçage `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). La personne habilitée les saisit sans écho, et les retire ensuite. | Aucune variable héritée de la session (profil shell, ancien `export`) |
| **P-4** Pré-contrôle du *ref* | Un contrôle local (une ligne `node -e`, rien d'ajouté au dépôt) analyse chaque URL avec `new URL()`. Il en extrait le *ref* (hôte `db.<ref>.` / `<ref>.supabase.co`, ou utilisateur `postgres.<ref>`) et **n'affiche que** ce *ref*. Il s'arrête si (a) un *ref* diffère de `REF_PREPROD`, (b) un *ref* vaut `REF_PROD`, ou (c) les trois *refs* (`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`) ne sont pas identiques. | Ce contrôle bloque aussi une erreur de saisie. Les deux *refs* ne sont pas des secrets : ils sont consignés d'avance par la personne habilitée (D-C6). |
| **P-5** Sonde en lecture seule | Avant migration, sur `DIRECT_URL` : `SELECT to_regclass('public.profiles') IS NULL AS vierge, to_regclass('public._prisma_migrations') IS NULL AS sans_historique;` → les deux doivent valoir `true` | La prod a ces tables : une base de prod **échoue** à ce contrôle même si P-4 avait été contourné |
| **P-6** Double contrôle | Une seconde personne relit les sorties de P-2, P-4 et P-5 et les consigne, horodatées, avant la commande d'écriture | Règle CA7 |
| **P-7** Écriture | `npx prisma migrate deploy`, puis `npm run seed`, dans `<REP_CA7>/backend` sous `env -i`. Ensuite, contrôles §9 étape 6 du cadrage. **Pour tout script postérieur** (amorçage ADM-1, inventaire), refaire P-2 à P-6 en remplaçant P-5 par : `SELECT count(*) FROM public.profiles` ≤ effectif attendu du protocole (0 avant amorçage). La prod échoue par volume. | — |

**Repère optionnel (D-C8).** Sous A-3, poser un commentaire sur la base préprod (`COMMENT ON SCHEMA public IS 'AGRIKONNECT-PREPROD-CA7'`) et le relire à chaque P-5. La faisabilité avec les droits du rôle `postgres` Supabase est **à confirmer**. Le commentaire n'entre pas dans le schéma Prisma.

**Barrière « par construction » (recommandée, D-C6) :** la personne qui exécute P-7 **ne détient pas** les identifiants PostgreSQL de production. Elle travaille sur un poste où `backend/.env` est absent, ou depuis `<REP_CA7>` uniquement.

**Hors périmètre :** restreindre réseau ou IP sur le projet de **prod**. Ce serait une modification de configuration de prod, qui demanderait une décision séparée.

---

## 2. EAS et Android

### 2.1 Le profil `preview` impose les services natifs

`apps/Mobile/eas.json`, profil `preview` :

```json
"environment": "preview",
"android": { "buildType": "apk" },
"env": { "EXPO_PUBLIC_PUSH": "true", "EXPO_PUBLIC_NATIVE_CALLS": "true",
         "SENTRY_DISABLE_AUTO_UPLOAD": "true", "EXPO_PUBLIC_REALTIME_ENABLED": "false" }
```

`apps/Mobile/app.config.ts:90-165` :

- `push = appels || EXPO_PUBLIC_PUSH === 'true'`. Si `push` vaut faux, la config retourne celle d'`app.json` sans plugin natif.
- Si `push` est vrai, la config ajoute :
  - `expo-dev-client`, `@react-native-firebase/app`, `@react-native-firebase/messaging`, `expo-notifications` ;
  - les permissions `POST_NOTIFICATIONS`, `WAKE_LOCK`, `VIBRATE`, `USE_FULL_SCREEN_INTENT` ;
  - `android.googleServicesFile = fichierFirebase(['GOOGLE_SERVICES_JSON'], 'google-services.json')`.
- Si `appels` est vrai, elle ajoute en plus :
  - LiveKit, WebRTC, CallKeep ;
  - les permissions `RECORD_AUDIO`, `READ_PHONE_STATE`, `CALL_PHONE`, `MANAGE_OWN_CALLS`, `FOREGROUND_SERVICE_*`, etc.

### 2.2 Effet de `GOOGLE_SERVICES_JSON`

| Constat | Preuve |
|---|---|
| Sans variable, le chemin retombe sur `./google-services.json` **s'il existe** | `app.config.ts:28-33` |
| Le fichier local existe mais Git l'ignore | `apps/Mobile/.gitignore:44`. Il n'y a pas de `.easignore`, donc EAS se fie au `.gitignore` : le fichier local **n'est pas envoyé** au build distant (comportement EAS à confirmer). |
| **Sans chemin, le build échoue** | `node_modules/@react-native-firebase/app/plugin/build/android/copyGoogleServices.js:18-19` (v27.2.0) : `throw new Error('Path to google-services.json is not defined…')` |
| Le guide existant crée **une seule** variable fichier pour les **trois** environnements | `docs/GUIDE_RECETTE_V1.md` : `env:create … --environment development --environment preview --environment production --visibility secret`. Le même fichier Firebase sert donc probablement en `preview` et en `production`. |

**Contradiction K-1 avec le cadrage de base.** Le §4.3 et D-ENV-8 (a) proposaient `GOOGLE_SERVICES_JSON` « absent ». **C'est impossible** avec le profil `preview` actuel : le build échoue. L'option (a) de D-ENV-8 est retirée.

### 2.3 Effets de `EXPO_PUBLIC_PUSH=true` à l'exécution (API préprod avec `PUSH_ENABLED=false`)

| Effet | Source | Conséquence pour CA7 |
|---|---|---|
| L'application demande la permission de notification et obtient un **jeton FCM** du projet Firebase décrit par le fichier | `src/services/pushNotifications.ts:15-42` | Avec le fichier de prod, l'appareil s'enregistre auprès du **projet Firebase de prod**. Aucune donnée métier n'y part, mais c'est un **identifiant croisé entre environnements**. |
| Le jeton est envoyé à `POST /notifications/register-token` | `notifications.routes.js:81`, `push.service.js:113-117` | Une ligne « appareil » est **écrite dans la base préprod**, que `PUSH_ENABLED` vaille vrai ou faux. Elle est à inventorier en clôture (§4). |
| Aucun push n'est envoyé | `integrations/push.js:44-49, 379` : fournisseur inactif si `PUSH_ENABLED !== 'true'` | Rien ne part. S6 reste prouvé par **IN_APP** (D-CA7-4 i). |
| `EXPO_PUBLIC_NATIVE_CALLS=true` | `app.config.ts:91` | Permissions micro et téléphone demandées ; `CALLS_ENABLED=false` côté API. Ces services ne servent **pas** à CA7. |

### 2.4 L'environnement EAS `preview` est-il réservé à la préprod ?

**Non établi, et les indices disent plutôt non :**

1. `docs/GUIDE_RECETTE_V1.md` utilise `preview` pour la recette V1 des sonneries et des appels (§4 : « build `preview` ou `development` »), avec la même variable Firebase que `production`.
2. La valeur actuelle de `EXPO_PUBLIC_API_BASE_URL` dans `preview` est **inconnue** : `eas env:list` n'a pas été lancé, car c'est une commande distante. Rien n'exclut qu'elle vise l'API de prod.
3. Le projet EAS (`app.json` : `projectId d5509c7c-…`, `owner omedevs-team`) est **unique** pour tous les profils. Le package `com.agrikonnect.africa` est identique en `preview` et en `production` (C-3).

**Contradiction K-2 avec le cadrage de base.** D-ENV-6 (a) supposait un `preview` réservable. Le réserver demanderait de **modifier une variable distante partagée** (`EXPO_PUBLIC_API_BASE_URL` de `preview`), puis de la restaurer après CA7, avec un effet sur toute autre personne qui construit en `preview` pendant la fenêtre.

**Contradiction K-4, documentation.**

- `docs/GUIDE_RECETTE_V1.md` affirme que le profil `production` ne définit ni `EXPO_PUBLIC_PUSH` ni `EXPO_PUBLIC_NATIVE_CALLS`. Or `eas.json` les définit aujourd'hui : le guide est périmé.
- Le guide cite l'application Firebase Android `africa.agrikonnect`, alors que le package est `com.agrikonnect.africa` (`app.json:22`). Il faut vérifier que le `package_name` du fichier Firebase correspond, sans quoi le plugin Gradle `google-services` échoue.

### 2.5 Conditions exactes d'un build Android CA7 sans services non nécessaires

CA7 n'utilise ni push, ni appels, ni temps réel.

| Option | Contenu | Services embarqués | `GOOGLE_SERVICES_JSON` | Isolation de l'URL d'API | Autorisation |
|---|---|---|---|---|---|
| **E-1 (recommandée)** — profil dédié `ca7` dans `eas.json` | `distribution: internal`, `android.buildType: apk`, `EXPO_PUBLIC_PUSH=false`, `EXPO_PUBLIC_NATIVE_CALLS=false`, `EXPO_PUBLIC_REALTIME_ENABLED=false`, `EXPO_PUBLIC_API_BASE_URL=https://<api-preprod>/api/v1` (non secret, versionnée), `EXPO_PUBLIC_SENTRY_DSN` vide, `SENTRY_DISABLE_AUTO_UPLOAD=true`. Plus `ca7` ajouté à `PROFILS_DISTRIBUES` (`app.config.ts:36`) pour garder le contrôle https. | **Aucun** (config `app.json` de base) | **Non requis** : aucun fichier Firebase de prod | Figée dans le dépôt, contrôlable par revue et par C-2. **Aucune variable EAS partagée modifiée.** | **Code** (`eas.json`, `app.config.ts`) + A-7 |
| E-2 — `preview` tel quel, URL basculée | Modifier `EXPO_PUBLIC_API_BASE_URL` dans l'environnement EAS `preview` vers la préprod, construire, puis restaurer | Firebase, LiveKit, WebRTC, CallKeep | **Requis** ; ce serait le fichier de prod, sauf un projet Firebase de test enregistré pour `com.agrikonnect.africa` | Variable distante **partagée**, modifiée puis restaurée ; risque pour les autres builds `preview` | Modification de configuration distante + A-7 |
| E-3 — `preview` + projet Firebase de test | Comme E-2, avec une variable `GOOGLE_SERVICES_JSON` remplacée par celle d'un projet Firebase de test | Comme E-2 | Fichier de test | Comme E-2 ; **deux** variables partagées modifiées | Création d'un projet Firebase + configuration distante + A-7 |

**Priorité des variables.** Lorsqu'une même variable est définie dans `eas.json` (`env`) et dans l'environnement EAS, c'est la règle de priorité d'EAS qui s'applique ; elle est **à confirmer** dans la documentation Expo. Sous E-2 et E-3, on ne peut **pas** désactiver push et appels par une variable EAS si `eas.json` l'emporte. Seule E-1 désactive ces services avec certitude.

**Conditions communes à toutes les options :**

1. Commit figé et publié (A-1).
2. API préprod en service (A-5).
3. Contrôle C-2 : la valeur effective de l'URL est vérifiée avant le build, puis le bundle de l'APK est fouillé : 0 occurrence de `agrikonnect-api.onrender.com`.
4. C-3 : aucun APK de prod sur l'appareil de test.
5. Numéro de build consigné.
6. APK téléchargé, conservé hors dépôt et supprimé en clôture (§4, F5).

---

## 3. Amorçage ADM-1 — `backend/scripts/init-super-admin.mjs`

### 3.1 Identification contrôlée de l'adresse

| Élément | Valeur |
|---|---|
| Emplacement | `backend/scripts/init-super-admin.mjs:10` (`const email = '<ADRESSE-ADM1>'`) |
| Forme masquée | `o•••o@gmail.com` |
| Empreinte | SHA-256 de l'adresse exacte, 16 premiers caractères hexadécimaux : `4bd1981f109e0638` |
| Domaine | `gmail.com` : **boîte personnelle**, pas un domaine d'équipe |
| Occurrences suivies par Git | 2 : `backend/scripts/init-super-admin.mjs:10` et `medoc/GUIDE_RECETTE_V1.md:6`. Ce guide la présente sous le titre « **Compte administrateur personnel** » et indique qu'elle a déjà été initialisée sur « l'environnement Supabase configuré ». |
| Métadonnées écrites par le script | Prénom et nom d'une **personne physique**, non reproduits ici |
| Introduit par | `2c0fa38` (2026-12-01, « feat: finish V1 web and mobile parity ») |

Pour vérifier l'identité de l'adresse **sans la recopier**, la personne habilitée compare l'empreinte SHA-256 de l'adresse qu'elle propose à `4bd1981f109e0638…`.

### 3.2 Comportement du script (lu, non exécuté)

| Comportement | Lignes | Risque |
|---|---|---|
| Exige `SUPER_ADMIN_PASSWORD` (≥ 8 caractères) et `SUPABASE_SERVICE_ROLE_KEY` | 11-26 | — |
| Cherche l'utilisateur dans Auth (jusqu'à 50 × 200 comptes) | 28-38 | — |
| **Compte absent** : `admin.createUser` avec `email_confirm: true`, `app_metadata.role = SUPER_ADMIN` | 40-62 | Aucun e-mail E-A n'est envoyé : la boîte n'est **pas sollicitée** à la création |
| **Compte présent** : `admin.updateUserById` → **réinitialise le mot de passe**, force `email_confirm`, réécrit les métadonnées | 63-80 | Lancé par erreur contre la **prod**, il **changerait le mot de passe du SUPER_ADMIN de production** |
| Transaction Prisma : `profile.upsert`, organisation `org-super-admin-<id>` (« Administration suprême AgriKonnect »), `membership.upsert` `roles: ['SUPER_ADMIN']` | 85-170 | Écritures PostgreSQL |
| Contrôle des droits, puis `signInWithPassword` | 175-215 | Une connexion réelle |
| Lit `env.js`, donc `dotenv/config` | import l. 5 | Piège §1 : neutralisé seulement par P-1 à P-7 |

### 3.3 L'adresse peut-elle être autorisée comme boîte de test ?

**Elle ne remplit pas d'office le critère D-CA7-5 (α)**, qui exige une boîte **d'équipe contrôlée et explicitement autorisée**. C'est une boîte personnelle. **Seule une autorisation explicite et nominative** du responsable peut l'ajouter à la liste α. Ce document ne la donne pas.

| Pour | Contre |
|---|---|
| Le script ne lui envoie **aucun** e-mail (`email_confirm: true`) ; seule une récupération de mot de passe la solliciterait | **Même identité en prod et en préprod** : risque de confusion d'onglets et de gestionnaire de mots de passe (C-10) |
| Le script marche sans modification de code | Si l'on se trompe de cible, le **mot de passe de prod est réinitialisé** (§3.2). Ce risque est conditionné aux contrôles P-1 à P-7. |
| — | Le facteur MFA de préprod doit être une **entrée distincte**, nommée « PRÉPROD », dans l'application d'authentification |

### 3.4 Options d'amorçage (mise à jour de D-ENV-5)

| Option | Description | Conditions | Autorisation |
|---|---|---|---|
| **(a)** Script tel quel | Exécution dans `<REP_CA7>` sous P-1 à P-7. P-4 doit couvrir **`SUPABASE_URL` en plus** des deux URL PostgreSQL, car le script écrit à la fois par l'API Auth et par Prisma. | Autorisation **nominative** de l'adresse en α ; mot de passe préprod **différent** du mot de passe de prod ; MFA préprod distinct | A-6 + autorisation α |
| **(b)** Script paramétré | L'adresse vient d'une variable d'environnement, et le script refuse de tourner si un *ref* vaut `REF_PROD` (P-4 intégré au code). L'adresse ADM-1 est une boîte d'équipe α. | Revue de code | **Code** + A-6 |
| (c) Création manuelle | Utilisateur Auth créé dans la console préprod, puis profil, organisation et adhésion en SQL | Risque élevé d'erreur de structure | A-6, déconseillée |

Recommandation : **(b)** si une autorisation de code est envisageable ; sinon **(a)**, sous les conditions strictes ci-dessus.

---

## 4. Procédure de nettoyage et de clôture (proposée, NON exécutée — A-9 et A-10)

| Phase | Action | Preuve ou contrôle | Qui |
|---|---|---|---|
| **F0 — Gel** | Fin des scénarios. Heure de fin consignée. Plus aucune action métier. | Journal d'exécution horodaté | Responsable CA7 |
| **F1 — Archivage des preuves** | Collecter dans un dossier d'archives **hors dépôt** (emplacement : D-C4) : captures **caviardées** ; extraits des journaux Render préprod sur la fenêtre de recette (jetons, liens et adresses caviardés) ; `GET /admin/audit?from=<début>&to=<fin>` (JSON) ; `GET /admin/verifications` (statuts D1–D6) ; `GET /admin/users` ; numéro de build APK et SHA du commit déployé | **Manifeste** listant chaque fichier avec son SHA-256 ; manifeste signé ou validé par 2 personnes | Exécutant + vérificateur |
| **F2 — Retrait du rôle ADMIN d'ADM-2** | `DELETE /admin/users/<id ADM-2>/roles/ADMIN` par ADM-1 (SUPER_ADMIN + session MFA, motif renseigné) | (1) `GET /admin/users/<id>` : ADMIN absent ; (2) ADM-2 appelle `GET /admin/verifications` → **403** attendu ; (3) entrée correspondante dans `GET /admin/audit` | ADM-1 + vérificateur |
| **F3 — Inventaire fermé** | Comparer l'état préprod à l'inventaire attendu, via l'API et des requêtes SQL **en lecture seule** sous P-2 à P-6 | Voir tableau §4.1. **Tout écart arrête la clôture** et fait l'objet d'une analyse. | Exécutant + vérificateur |
| **F4 — Suppressions logiques (facultatif)** | `DELETE /admin/users/:id` pour ADM-2, PRD-E et PRD-T **uniquement si** F6 n'a pas lieu dans la même fenêtre (D-ENV-11 b) | Statut `DELETED` | ADM-1 |
| **F5 — Révocations** | Retirer l'accès des membres CA7 aux services Render et au projet Supabase préprod ; supprimer l'entrée MFA « PRÉPROD » ; désinstaller l'APK des appareils et supprimer les copies téléchargées ; sous E-2/E-3, **restaurer** les variables EAS `preview` à leur valeur d'avant CA7 (relevée avant modification) | Liste de contrôle cochée par 2 personnes | Personne habilitée |
| **F6 — Suppression contrôlée des seules ressources préprod** | Ordre : (1) site Render préprod ; (2) API Render préprod ; (3) projet Supabase préprod ; (4) projet Sentry préprod, s'il existe ; (5) projet Firebase de test, s'il existe (E-3). Avant **chaque** suppression : le nom contient `-preprod`, le *ref* affiché vaut `REF_PREPROD` et **diffère** de `REF_PROD`, l'URL de la console contient ce *ref* ; une seconde personne confirme à voix haute ou par écrit. | Après coup : `https://<api-preprod>/api/v1/health` ne répond plus, le projet n'apparaît plus dans la liste Supabase, `https://agrikonnect-api.onrender.com/api/v1/health` **répond toujours** (prod intacte) | Personne habilitée + vérificateur |
| **F7 — Procès-verbal de clôture** | Inventaire F3, manifeste F1, confirmations F2, F5 et F6, écarts | Document joint au rapport CA7 | Responsable CA7 |

**Interdit en clôture :**

- `scripts/purger-comptes.mjs` : il supprime **tous** les comptes sauf un ;
- toute action dans la console de **prod** ;
- toute suppression avant F1 ;
- `PATCH /admin/verifications/:id` (voir K-7).

### 4.1 Inventaire attendu (F3)

| Objet | Attendu | Source du contrôle |
|---|---|---|
| Comptes Auth / profils | **4** : ADM-1, ADM-2, PRD-E, PRD-T | `GET /admin/users` ; `SELECT count(*) FROM public.profiles` |
| Rôles | ADM-1 : SUPER_ADMIN ; ADM-2 : **aucun ADMIN** après F2 | `GET /admin/users/:id` |
| Organisations | Organisation-tenant d'ADM-1 + une organisation INDIVIDUAL par compte créé par `/auth/register` (ADM-2, PRD-E, PRD-T) | `SELECT count(*) FROM public.organizations` |
| Demandes de vérification | **6** (D1–D6), aux statuts attendus par S1–S8 | `GET /admin/verifications` |
| Objets Storage | Pièces neutres de D1–D6 uniquement | Console Storage préprod, ou listage en lecture |
| Appareils push | 0 si E-1 ; sinon une ligne par appareil de test (§2.3) | Lecture SQL de la table des appareils |
| Notifications | IN_APP liées aux décisions D1–D6 | `GET /notifications` par compte, ou SQL |
| Données ACADEMIA / Marketplace | **0** | SQL en lecture |

`scripts/inventaire-comptes.mjs` est en lecture seule (en-tête : « Inventaire LECTURE SEULE des comptes (aucune écriture) »), mais il passe par `env.js`. Il n'est donc utilisable **que** sous P-1 à P-6.

---

## 5. Contradictions relevées

| Id | Contradiction | Résolution proposée |
|---|---|---|
| **K-1** | Le cadrage de base (§4.3, D-ENV-8 a) propose `GOOGLE_SERVICES_JSON` absent, alors que le build `preview` échoue sans lui (`copyGoogleServices.js:18-19`) | Option retirée ; E-1 rend le fichier inutile |
| **K-2** | Le cadrage de base (D-ENV-6 a) suppose un `preview` réservable, alors que les indices montrent un usage partagé (recette V1) et une URL inconnue | E-1 (profil dédié), ou relevé et réservation explicites de `preview` (E-2) |
| **K-3** | Le commentaire de `check-migrations.mjs` (priorité au `.env`) contredit le comportement documenté de `dotenv` | Non tranché ; rendu sans objet par P-1/P-2 |
| **K-4** | `docs/GUIDE_RECETTE_V1.md` est périmé sur le profil `production` et cite l'application Firebase `africa.agrikonnect`, alors que le package est `com.agrikonnect.africa` | À corriger hors CA7 (documentation) ; vérifier le `package_name` du fichier Firebase si E-2 ou E-3 |
| **K-5** | Le cadrage de base (§10.2) présente le script comme une simple création. En réalité, sur un compte existant, il **réinitialise le mot de passe**. | Intégré au §3.2 et aux conditions de l'option (a) |
| **K-6** | Le cadrage de base (§4.3) suppose qu'un DSN Sentry vide suffit pour le Mobile. C'est vrai pour Sentry, mais `EXPO_PUBLIC_SENTRY_DSN` doit alors être **vide dans l'environnement réellement utilisé** : sous E-2, c'est celui de `preview`, partagé. | E-1 fixe le DSN vide dans le profil |
| **K-7** | Une seconde route de décision existe : `PATCH /admin/verifications/:id` (`verification.routes.js:38-44`, permission `verifications.review`), à côté de `POST /admin/operations/verification/:id/moderate`, utilisée par les clients | Pendant CA7, seule la route appelée par les clients Web et Mobile est exercée ; tout appel direct à `PATCH` est interdit. À signaler comme point d'architecture hors CA7. |
| **K-8** | Le cadrage de base parle d'un « rôle ADMIN temporaire » sans préciser le contrôle de retrait | F2 : triple preuve (GET, 403, audit) |

---

## 6. Décisions restant à prendre

| Id | Décision | Options | Recommandation |
|---|---|---|---|
| **D-C1** | Mode de build Android CA7 | E-1 (profil `ca7`, autorisation de code) / E-2 / E-3 | **E-1** |
| **D-C2** | Fichier Firebase, si E-2 ou E-3 | Fichier de prod (identifiant croisé accepté) / projet Firebase de test | Sans objet si E-1 |
| **D-C3** | ADM-1 | (a) adresse codée en dur, **autorisée nominativement** en α / (b) script paramétré + boîte d'équipe / (c) manuel | (b) ; à défaut (a) avec ses conditions |
| **D-C4** | Lieu d'archivage des preuves et durée de conservation | Stockage d'équipe hors dépôt / autre | Hors dépôt, accès restreint aux membres CA7 |
| **D-C5** | Moment de F6 | Juste après F7 / après acceptation formelle du rapport CA7 | Après acceptation du rapport (D-ENV-11 a) |
| **D-C6** | Qui consigne `REF_PROD` et `REF_PREPROD`, et qui exécute P-7 | Personne habilitée **sans** identifiants de prod sur le poste d'exécution | Séparation des rôles |
| **D-C7** | `DIRECT_URL` : connexion directe ou pooler en mode session | Selon la joignabilité IPv6 | À confirmer au moment d'A-3 |
| **D-C8** | Repère `COMMENT ON SCHEMA` en préprod | Oui (si les droits le permettent) / non | Oui, à confirmer |
| **D-C9** | Relevé en lecture de l'environnement EAS `preview` (`eas env:list`) par la personne habilitée | Avant D-C1 / jamais (si E-1) | Recommandé dans tous les cas, pour documenter l'usage actuel |

**Autorisations à ajouter à la liste A-1 à A-10 du cadrage de base :**

- **A-C1 :** modification de code `eas.json` et `app.config.ts` (E-1), si D-C1 = E-1.
- **A-C2 :** modification de code `init-super-admin.mjs` (option b), si D-C3 = b.
- **A-C3 :** autorisation nominative α de l'adresse ADM-1, si D-C3 = a.

---

## 7. Tableau final

| Exigence | Statut |
|---|---|
| 1. Procédure empêchant techniquement une migration ou un script vers la prod | SATISFAIT (documentaire, P-1 à P-7) ; exécution : AUTORISATION REQUISE (A-3) |
| 1. Contrôle du projet cible, connexions directes et poolées | SATISFAIT (§1.2, P-4, P-5) ; IPv6 / pooler : À CONFIRMER (D-C7) |
| 1. Cible actuelle de `backend/.env` | À CONFIRMER (présomption : projet réel ; non ouvert) |
| 2. `preview` réservé à la préprod | **NON SATISFAIT** (non établi ; indices d'usage partagé) |
| 2. Effets de `EXPO_PUBLIC_PUSH=true` et de `GOOGLE_SERVICES_JSON` | SATISFAIT (§2.2, §2.3) |
| 2. Build Android CA7 sans services non nécessaires | **NON SATISFAIT** avec la configuration actuelle ; AUTORISATION REQUISE (A-C1, E-1) |
| 2. Priorité `eas.json` / variables EAS | À CONFIRMER |
| 3. Examen du script et identification contrôlée de l'adresse | SATISFAIT (§3.1, §3.2) |
| 3. Adresse admissible comme boîte de test α | **NON SATISFAIT d'office** ; AUTORISATION REQUISE (A-C3) ou option (b) (A-C2) |
| 4. Procédure de clôture (archivage, retrait ADMIN, inventaire, suppression contrôlée) | SATISFAIT (documentaire, F0 à F7) ; exécution : AUTORISATION REQUISE (A-9, A-10) |
| Environnement isolé démontré | **NON SATISFAIT** |
| CA7 exécutée et acceptée | **NON SATISFAIT** : Phase 2 V1 ouverte, CA7 interdite |

---

## 8. État Git

| Élément | Avant | Après |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | `main...origin/main [ahead 3]` |
| HEAD | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` |
| `origin/main` (référence locale, ne prouve pas l'état distant) | `5dcd636aff630a58a576fe1f10ba81d77bc02979` | `5dcd636aff630a58a576fe1f10ba81d77bc02979` |
| Modifiés / indexés | 0 / 0 | **279 supprimés (` D`)** / 0 |
| Non suivis | 8 : 7 documents `docs/` + `gerenere.md` | 10 : les mêmes + `docs/COMPLEMENT_CADRAGE_CA7_DERNIERS_CONTROLES.md` + **`Mobile_src_backup_20261031_1901/`** |

`gerenere.md` n'a pas été modifié ; son empreinte de référence est `ead0fb5c…`.

### 8.1 Anomalie constatée : déplacement d'un dossier, sans lien avec ce cadrage

Le relevé « après » montre :

- 279 fichiers suivis marqués supprimés sous `apps/Mobile_src_backup_20261031_1901/` (suivis depuis `e10e28c`, « backup: état complet avant isolation stricte V1 ») ;
- un dossier non suivi `Mobile_src_backup_20261031_1901/` à la **racine** du dépôt.

| Contrôle (lecture seule) | Résultat |
|---|---|
| `apps/Mobile_src_backup_20261031_1901` existe-t-il encore ? | Non (`No such file or directory`) |
| Fichiers dans le dossier à la racine | 279 |
| Fichiers suivis supprimés | 279 |
| Contenu identique (`git hash-object` comparé au blob de `HEAD`, fichier par fichier) | **0** fichier absent ou différent |

**Conclusion :** il s'agit d'un **déplacement intégral** du dossier, de `apps/` vers la racine, fait pendant la session **par une action extérieure à ce cadrage**. Les commandes de cette passe sont toutes des lectures (`ls`, `grep`, `sed`, `git status`, `git grep`, `git log`, `sha256sum`), plus la seule écriture du présent document. Aucune donnée n'est perdue : le contenu est intact et `HEAD` le conserve.

**Rien n'a été corrigé ni restauré** (interdiction de toucher l'arbre de travail). **Décision D-C10 :** remettre le dossier à sa place, ou valider ce déplacement par un commit dédié, sur autorisation. Tant qu'elle n'est pas prise, l'arbre de travail n'est pas propre. Cela doit être réglé avant toute extraction `git archive` (P-1), qui s'appuie sur un SHA et n'est donc pas affectée, et avant toute publication (A-1).
