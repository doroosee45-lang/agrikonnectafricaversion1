# COMPLÉMENT FINAL — DÉCISIONS ET CONTRÔLES AVANT CA7 (PHASE 2 V1)

| Élément | Valeur |
|---|---|
| Nature | Document **en lecture seule**, produit sous **gel strict** |
| Date | 2026-12-03 |
| Documents de base | `docs/CADRAGE_ENVIRONNEMENT_PREPROD_ISOLE_CA7.md`, `docs/COMPLEMENT_CADRAGE_CA7_DERNIERS_CONTROLES.md` |
| Statut Phase 2 V1 | **OUVERTE, NON VALIDÉE.** CA7 **interdite.** |

> **Gel respecté.** Les changements décrits ci-dessous (profil `ca7`, script ADM-1 paramétré) sont **préparés pour validation, pas appliqués** : aucun fichier de code ou de configuration n'a été modifié. Aucune commande distante n'a été lancée (`eas`, Render, Supabase, `git fetch/pull/push`). Aucun fichier secret n'a été ouvert. Aucun fichier n'a été restauré, déplacé ou supprimé.

Les six rubriques demandées sont séparées : **A** faits vérifiés, **B** déclarations de l'agent, **C** points non vérifiés, **D** décisions recommandées, **E** autorisations encore nécessaires, **F** risques résiduels. Les compléments techniques (§3 de la demande) sont placés en **G**, et l'anomalie du dossier déplacé en **H**.

---

## A. Faits vérifiés (commande et sortie relevées pendant cette passe ou la précédente)

| # | Fait | Preuve |
|---|---|---|
| A-1 | Le backend crée les clients Supabase à partir de `SUPABASE_URL` + `SUPABASE_ANON_KEY` (client public) et `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (client admin, facultatif) | `backend/src/config/supabase.js:19, 26-27` ; `env.js:34-36` (URL validée, clés : simple chaîne non vide, **aucun contrôle de projet**) |
| A-2 | Le datasource Prisma lit `DATABASE_URL` et `DIRECT_URL` | `backend/prisma/schema.prisma:14-18` |
| A-3 | `backend/.env` existe (non ouvert) et `env.js` importe `dotenv/config` | `ls -a backend` ; `env.js:7` |
| A-4 | Sur le Mobile, tous les modules natifs push et appels sont chargés **dynamiquement**, derrière les drapeaux de build | `src/services/pushNotifications.ts:92-108` (`pushNatifDemande()` → `PUSH_DEMANDE`) ; `src/features/calls/native.ts:25, 52-53, 66-82` (`essayer` → `appelsNatifsPossibles()` → `EXPO_PUBLIC_NATIVE_CALLS`) ; `src/services/pushBackground.ts:31`. Aucun `import` statique de `@react-native-firebase`, `@livekit`, `react-native-webrtc`, `react-native-callkeep` ou `expo-notifications` dans `src/` ni `index.js` (grep : 0 résultat). |
| A-5 | Si `EXPO_PUBLIC_PUSH` et `EXPO_PUBLIC_NATIVE_CALLS` ne valent pas `'true'`, `app.config.ts` renvoie la config d'`app.json`, **sans** les plugins `expo-dev-client`, `@react-native-firebase/app`, `@react-native-firebase/messaging`, `expo-notifications`, `@livekit/react-native-expo-plugin`, `@config-plugins/react-native-webrtc` et `@config-plugins/react-native-callkeep`, et **sans** `googleServicesFile` | `app.config.ts:90-94` |
| A-6 | Plugins de base d'`app.json` : `expo-router`, `expo-status-bar`, `expo-secure-store`, `expo-image`, `expo-font`, `expo-splash-screen`, `expo-audio`, `expo-image-picker`, `expo-location`, `expo-sharing`, `expo-build-properties`, `@sentry/react-native`. Permissions de base : `CAMERA`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`. | lecture d'`app.json` par `node -e` |
| A-7 | **Aucune exclusion d'autolinking** : `package.json` → `expo.autolinking` ne contient que `android.buildFromSource: ["expo-sqlite"]`. Il n'y a pas de `react-native.config.js`. Les dépendances `@react-native-firebase/app`, `@react-native-firebase/messaging`, `@livekit/react-native`, `@livekit/react-native-webrtc`, `react-native-callkeep` et `expo-notifications` figurent dans `dependencies`. | `apps/Mobile/package.json` |
| A-8 | Sentry Mobile est **désactivé** si `EXPO_PUBLIC_SENTRY_DSN` est vide après `trim()` | `src/lib/sentry.ts:75, 81` |
| A-9 | `verifierUrlApiDistribuee` ne contrôle que les profils de `PROFILS_DISTRIBUES = ['preview', 'production']` | `app.config.ts:36, 44-60` |
| A-10 | `init-super-admin.mjs` réinitialise le mot de passe d'un compte existant (`updateUserById` avec `password`) et utilise des `upsert` Prisma | `init-super-admin.mjs:63-80, 85, 152` |
| A-11 | Le dossier `Mobile_src_backup_20261031_1901/` est à la racine. `apps/Mobile_src_backup_20261031_1901` **n'existe plus**. Il y a 279 fichiers à la racine et 279 fichiers suivis supprimés ; **0** fichier absent ou différent du blob de `HEAD`. | §H |

---

## B. Déclarations de l'agent (engagements, non prouvables par une sortie de commande)

| # | Déclaration |
|---|---|
| B-1 | Pendant cette passe, je n'ai exécuté **que** des lectures : `git status`, `git ls-files`, `git rev-parse`, `git hash-object`, `git check-ignore`, `grep`, `sed`, `ls`, `find`, `node -e` lisant `app.json`, `sha256sum`. La **seule** écriture est la création du présent fichier. |
| B-2 | Je n'ai ouvert aucun `.env`, `google-services.json` ou `GoogleService-Info.plist`, et je n'ai affiché aucune clé, chaîne de connexion, mot de passe ou code MFA. |
| B-3 | Je ne suis **pas** à l'origine du déplacement du dossier `Mobile_src_backup_20261031_1901/`. Aucune de mes commandes, dans cette passe ni dans la précédente, n'est un `mv`, `Move-Item`, `git mv` ou équivalent. **Je ne peux pas prouver qui l'a fait.** |
| B-4 | Les procédures, extraits de code et commandes de ce document sont des **propositions** : aucune n'a été exécutée ni testée. |

---

## C. Points non vérifiés

| # | Point | Comment le lever |
|---|---|---|
| C-1 | Cible réelle de `backend/.env` (présumée être un projet réel, voire la prod) | Personne habilitée, sans afficher le fichier ; sans objet avec P-1/P-2 |
| C-2 | Priorité entre `env` d'`eas.json` et variables de l'environnement EAS, et effet d'une **chaîne vide** (`""`) dans `eas.json` sur une variable définie dans l'environnement EAS | Documentation Expo + relevé D-C9 + contrôle du bundle après build (C-2 du cadrage de base) |
| C-3 | Environnement EAS chargé par un profil `ca7` qui ne déclare pas `environment` | Documentation Expo ; déclarer explicitement (voir G-5) |
| C-4 | Effet de l'autolinking (A-7) : **bibliothèques natives et permissions déclarées dans leurs propres manifestes** présentes dans l'APK `ca7` | Après le build : `aapt dump permissions <apk>` et liste des bibliothèques natives (`unzip -l <apk> \| grep '\.so$'`) |
| C-5 | Le build Android **réussit-il** sans le plugin Gradle `google-services` alors que `@react-native-firebase/app` est autolinké ? | Premier build `ca7` (A-7) ; en cas d'échec, voir D-C1 bis |
| C-6 | Faisabilité du marqueur `COMMENT ON SCHEMA public` avec les droits du rôle `postgres` de Supabase (D-C8) | Au moment d'A-3 |
| C-7 | Joignabilité de la connexion directe depuis le poste d'exécution : IPv6, ou pooler en mode session (D-C7) | Au moment d'A-3 |
| C-8 | Format des clés Supabase du projet préprod : JWT historiques (`eyJ…`) ou nouvelles clés (`sb_publishable_…` / `sb_secret_…`), et compatibilité de ces dernières avec `@supabase/supabase-js` du backend | À la création du projet (A-2) |
| C-9 | Auteur et moment du déplacement du dossier (H) | Question à l'équipe ; non déterminable par Git |
| C-10 | État du dépôt distant | Aucun `fetch` ; `origin/main` local ne le prouve pas |

---

## D. Décisions recommandées (non appliquées)

| Id | Décision proposée par le responsable | Position de l'agent | Réserve |
|---|---|---|---|
| D-C1 | Profil Android `ca7` dédié (E-1), sans push, appels natifs ni temps réel | **Favorable** | Il désactive la **configuration** et le **chargement** de Firebase, LiveKit, WebRTC et CallKeep, mais **pas leur présence binaire** (A-7, C-4). Voir G-5 et D-C1 bis. |
| **D-C1 bis** *(nouvelle)* | Exclure aussi ces bibliothèques de l'autolinking pour le seul build `ca7` | À trancher | Il n'existe pas de mécanisme par profil dans le dépôt. Une exclusion globale dans `package.json` casserait les builds `preview`/`production`. **Recommandation : accepter la présence binaire** (code non chargé, non configuré) et la **constater** par C-4, plutôt que d'ajouter un mécanisme d'exclusion. |
| D-C2 | Sans objet si E-1 | Accord | `GOOGLE_SERVICES_JSON` n'est pas lu, car `googleServicesFile` est absent (A-5) |
| D-C3 | Option (b) : script ADM-1 paramétré, avec contrôles bloquants | **Favorable** | Conception en G-6 |
| D-C4 | Archivage hors dépôt, espace d'équipe à accès restreint | Accord | Manifeste SHA-256 (F1 du complément précédent) |
| D-C5 | Suppression de la préprod après acceptation formelle du rapport CA7 | Accord | Coût ou mise en pause du projet entre-temps : à confirmer (§11 du cadrage de base) |
| D-C6 | Séparation des responsabilités ; l'exécutant des migrations n'a aucun identifiant de prod | Accord | L'exécutant ne détient que la **chaîne** `REF_PROD` (non secrète), utilisée comme liste noire (G-4) |
| D-C7 | Connexion directe ou pooler en mode session ; **jamais** le pooler transactionnel pour les migrations | Accord | Contrôle bloquant ajouté à P-4 : `DIRECT_URL` refusée si port `6543` ou paramètre `pgbouncer=true` (G-2) |
| D-C8 | Marqueur SQL préprod si techniquement possible | Accord | C-6 |
| D-C9 | Relevé EAS `preview` en lecture seule, sans changement de variable | Accord | Opération **distante** de lecture : elle demande une autorisation (E-2) |
| D-C10 | Aucune intervention sur le dossier déplacé avant décision explicite | Accord, respectée | §H |

---

## E. Autorisations encore nécessaires (dans l'ordre)

| # | Autorisation | Objet |
|---|---|---|
| E-1 | **D-C10** | Sort du dossier déplacé (H-5) : nécessaire pour un arbre de travail propre avant tout commit |
| E-2 | Lecture distante EAS | D-C9 : `eas env:list --environment preview` par la personne habilitée (noms et valeurs non secrètes uniquement) |
| E-3 | **A-C1, code** | `apps/Mobile/eas.json` (profil `ca7`) + `apps/Mobile/app.config.ts` (`PROFILS_DISTRIBUES`), avec tests |
| E-4 | **A-C2, code** | `backend/scripts/init-super-admin.mjs` paramétré (G-6), avec tests |
| E-5 | Commit local de E-3/E-4 | Puis **A-1** (publication) |
| E-6 à E-13 | A-2 à A-10 du cadrage de base | Projet Supabase, migrations, configuration Auth/Storage, services Render, amorçage ADM-1, build `ca7`, exécution CA7, nettoyage, fin de vie |
| E-14 | Fiche des références | Établissement et double signature de `REF_PROD` / `REF_PREPROD` (G-4), **avant** A-3 |

---

## F. Risques résiduels

| # | Risque | Niveau | Atténuation |
|---|---|---|---|
| F-1 | Bibliothèques natives push/appels présentes dans l'APK `ca7` (autolinking), avec d'éventuelles permissions de manifeste issues de ces bibliothèques | Faible à moyen | Code jamais chargé (A-4) ; constat C-4 consigné dans le rapport CA7 |
| F-2 | Le build `ca7` échoue faute de plugin Gradle `google-services` (C-5) | À confirmer | Lecture du journal de build ; décision D-C1 bis si nécessaire |
| F-3 | Une variable de l'environnement EAS `preview` l'emporte sur le profil `ca7` (C-2) | Moyen | Contrôle du bundle après build : hôte de l'API de prod absent, hôte Sentry absent |
| F-4 | P-5 ne prouve pas l'identité de la base (G-3) | Moyen | P-4 + G-1 + marqueur D-C8 + confirmation console |
| F-5 | Une erreur humaine sur `REF_PROD` / `REF_PREPROD` rend P-4 inopérant | Moyen | Double relevé indépendant (G-4) |
| F-6 | Arbre de travail non propre (H) | Moyen | D-C10 avant tout commit |
| F-7 | Les nouvelles clés Supabase (`sb_…`) ne portent pas le *ref* | Faible | Contrôle fonctionnel G-1 (b) |
| F-8 | Réserves ouvertes inchangées : R1 (dépend de CA7), N3 (décision métier, exclu), N4 (réserve V1), RK1–RK3, R2–R13 | — | Hors présent document |

---

## G. Compléments techniques demandés

### G-1. Vérifier que les clés Supabase appartiennent au projet des trois URL, sans les afficher

**Principes communs (toutes méthodes) :**

- Les clés sont passées **par variable d'environnement**, jamais en argument de ligne de commande : la liste des processus et l'historique du shell les exposeraient.
- Historique du shell désactivé pendant la saisie ; pas de `set -x` ; pas de redirection vers un fichier ; saisie sans écho.
- Le contrôle n'affiche **que** : le type de clé (`jwt` / `sb_publishable` / `sb_secret` / `inconnu`), le *ref* extrait et le rôle, ou un code HTTP. Jamais la clé ni une partie de la clé.
- Le contrôle compare toujours à **`REF_PREPROD` saisi de manière indépendante** (fiche G-4), jamais au *ref* lu dans une autre variable du même environnement. Trois valeurs cohérentes entre elles, mais toutes fausses, seraient sinon acceptées.

**(a) Clés JWT historiques (`eyJ…`) : contrôle hors ligne.** La charge utile (2ᵉ segment, base64url) contient `ref` et `role`. Logique proposée (non exécutée) :

```
pour CLE in SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY :
  si CLE commence par "eyJ" et contient 2 points :
     charge = JSON(base64url_decode(segment[1]))
     afficher { variable: nom, type: "jwt", ref: charge.ref, role: charge.role }
     BLOQUER si charge.ref ≠ REF_PREPROD ou charge.ref = REF_PROD
     BLOQUER si (anon et role ≠ "anon") ou (service et role ≠ "service_role")
  sinon : type = "sb_…" ou "inconnu" → méthode (b) obligatoire
```

La signature n'est pas vérifiée hors ligne. Une clé forgée passerait (a), d'où la méthode (b) en complément au moment d'A-5.

**(b) Toutes clés : contrôle fonctionnel en ligne** (opération distante, à exécuter seulement sous autorisation). Les requêtes visent **l'URL construite à partir de `REF_PREPROD`**, pas `SUPABASE_URL` :

| Clé | Requête (lecture) | Attendu | Affiché |
|---|---|---|---|
| anon / publishable | `GET https://<REF_PREPROD>.supabase.co/auth/v1/settings`, en-tête `apikey` | `200` | code HTTP seul |
| service_role / secret | `GET https://<REF_PREPROD>.supabase.co/auth/v1/admin/users?page=1&per_page=1`, en-têtes `apikey` + `Authorization: Bearer` | `200` (une clé d'un autre projet donne `401`) | code HTTP seul, **corps jeté** |

**(c) Confirmation croisée :** la valeur de `SUPABASE_URL` vaut exactement `https://<REF_PREPROD>.supabase.co` (contrôle P-4, G-2).

### G-2. P-4 : vérification bloquante des références

**Confirmation :** dans sa version précédente, P-4 vérifiait les trois URL (`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`). Il est **étendu** ci-dessous. Il reste **documentaire, non implémenté et non testé** (B-4).

| Règle | Bloque si |
|---|---|
| R-0 Fiche | `REF_PREPROD` ou `REF_PROD` vide, ou `REF_PREPROD = REF_PROD` |
| R-1 Extraction | Une URL ne correspond à **aucun** format connu (§1.2 du complément précédent) : **refus par défaut** |
| R-2 `SUPABASE_URL` | Hôte ≠ `<REF_PREPROD>.supabase.co` |
| R-3 `DATABASE_URL` | *Ref* (hôte `db.<ref>.supabase.co` ou utilisateur `postgres.<ref>`) ≠ `REF_PREPROD` |
| R-4 `DIRECT_URL` | Même règle que R-3, **et** (D-C7) port `6543` ou paramètre `pgbouncer=true` |
| R-5 Clés | Résultat de G-1 (a) non conforme, ou type ≠ `jwt` sans contrôle (b) effectué |
| R-6 Liste noire | **Une seule** des valeurs extraites vaut `REF_PROD` |
| R-7 Unicité | Les *refs* extraits (3 URL + clés JWT) ne sont pas **tous identiques** |
| R-8 Fichiers | `.env` ou `prisma/.env` présent dans le répertoire de travail (P-2) |

Chaque règle produit une ligne `OK`/`BLOQUÉ` sans valeur secrète. Une seule ligne `BLOQUÉ` arrête la procédure : aucun mode « forcer ».

### G-3. Limites de P-5

P-5 (« `public.profiles` et `_prisma_migrations` absentes ») est un contrôle **négatif** :

- Il prouve seulement que la base **n'est pas une base déjà migrée** : ni la prod, ni une préprod déjà utilisée.
- Il **ne prouve pas** que c'est **la bonne** préprod. Une base vide quelconque le satisfait aussi : un autre projet Supabase neuf de l'organisation, un projet d'une autre équipe, une base locale, une base de test, ou un mauvais projet préprod créé par erreur.
- Après la première migration, il ne s'applique plus. Le contrôle de volume (`count(profiles)` ≤ effectif attendu) reste faible : une autre préprod peu peuplée le satisfait.

**L'identité positive** repose donc sur la combinaison de :

1. P-4 (*refs* = `REF_PREPROD`) ;
2. G-1 (clés du même projet) ;
3. la **confirmation console** du *ref* par une seconde personne ;
4. après la première migration, le **marqueur D-C8**, relu à chaque session.

P-5 n'est qu'une barrière supplémentaire contre la prod.

### G-4. Double contrôle des références `REF_PROD` et `REF_PREPROD`

| Étape | Qui | Action |
|---|---|---|
| 1 | Personne **P** (habilitée prod, lecture seule) | Relève `REF_PROD` dans l'URL de la console Supabase du projet de prod (`…/project/<ref>`). Il ne s'agit **pas** d'un fichier `.env` ni d'une variable Render. |
| 2 | Personne **Q** (habilitée préprod) | Relève `REF_PREPROD` dans l'URL de la console du projet préprod, **après** A-2 |
| 3 | P et Q, **chacun de son côté** | Recopient leur *ref* sur la **fiche des références** (espace d'archives D-C4), avec date, nom et source |
| 4 | Vérificateur **V** (ni P ni Q de préférence) | Vérifie : deux valeurs non vides, **différentes**, au format attendu (20 caractères minuscules alphanumériques, à confirmer) ; vérifie que la console du projet préprod affiche bien le nom prévu (D-ENV-1) |
| 5 | V | Calcule l'empreinte SHA-256 de la fiche et la consigne. Toute modification ultérieure de la fiche invalide le double contrôle. |
| 6 | Exécutant | Saisit `REF_PREPROD` / `REF_PROD` **depuis la fiche** au début de chaque session. P-4 R-0 bloque les incohérences. |
| 7 | Toute session | Si la console affiche un *ref* différent de la fiche : **arrêt** et nouvelle fiche |

Les *refs* ne sont pas des secrets. Leur exactitude est en revanche **critique** : une erreur rend P-4 inopérant (F-5).

### G-5. Comportement attendu du profil EAS `ca7` (proposition, non appliquée)

**Changement proposé dans `apps/Mobile/eas.json`** (ajout d'un profil ; les autres restent inchangés) :

```json
"ca7": {
  "distribution": "internal",
  "environment": "preview",
  "android": { "buildType": "apk" },
  "env": {
    "EXPO_PUBLIC_API_BASE_URL": "https://<api-preprod>/api/v1",
    "EXPO_PUBLIC_PUSH": "false",
    "EXPO_PUBLIC_NATIVE_CALLS": "false",
    "EXPO_PUBLIC_REALTIME_ENABLED": "false",
    "EXPO_PUBLIC_SENTRY_DSN": "",
    "SENTRY_DISABLE_AUTO_UPLOAD": "true"
  }
}
```

`environment` est déclaré explicitement (C-3). Le choix de `preview` est à valider : EAS ne propose de base que `development` / `preview` / `production`. Si une variable de cet environnement l'emportait (C-2), le contrôle du bundle après build la détecterait.

**Changement proposé dans `apps/Mobile/app.config.ts:36`** :

```diff
-export const PROFILS_DISTRIBUES = ['preview', 'production'] as const;
+export const PROFILS_DISTRIBUES = ['preview', 'production', 'ca7'] as const;
```

Le contrôle https/URL s'applique ainsi au profil `ca7`. Il faut un test associé dans `apps/Mobile/tests/` : un profil `ca7` sans URL https est refusé.

**Comportement attendu :**

| Élément | Attendu avec `ca7` | Fondement |
|---|---|---|
| Plugins de config Firebase (`app`, `messaging`), `expo-notifications`, LiveKit, WebRTC, CallKeep, `expo-dev-client` | **Absents** | A-5 |
| `googleServicesFile` / `GOOGLE_SERVICES_JSON` | **Non utilisés** ; aucun fichier Firebase requis | A-5 |
| Permissions ajoutées par `app.config.ts` (notifications, micro, téléphone, services de premier plan) | **Absentes** ; restent celles d'`app.json` (`CAMERA`, localisation) | A-5, A-6 |
| Chargement JavaScript des modules natifs push/appels | **Jamais** (gardé par les drapeaux) ; `index.js` importe les gestionnaires d'arrière-plan, mais ceux-ci ne font rien sans drapeau | A-4 |
| Jeton FCM / `POST /notifications/register-token` | **Aucun** | A-4 |
| Temps réel | Désactivé (`EXPO_PUBLIC_REALTIME_ENABLED=false`) | `eas.json` |
| Sentry | Désactivé (DSN vide) | A-8, sous réserve de C-2 |
| URL d'API | Préprod, figée dans le dépôt ; contrôle https actif | A-9 + changement proposé |
| **Code natif** Firebase / LiveKit / WebRTC / CallKeep / expo-notifications | **Probablement présent** dans l'APK (autolinking), **non initialisé** | A-7, C-4, C-5, F-1 |

**Contrôles après build (à exécuter sous A-7) :**

1. Le bundle JS ne contient **pas** `agrikonnect-api.onrender.com` et contient `<api-preprod>`.
2. Il ne contient aucun hôte d'ingestion Sentry.
3. `aapt dump permissions` : liste consignée et comparée à A-6.
4. Absence de `google-services` dans les ressources générées (`values/values.xml` sans `google_app_id`).

### G-6. Script ADM-1 adapté : garantie qu'il ne peut pas réinitialiser le SUPER_ADMIN de prod (proposition, non appliquée)

**Garantie structurelle (indépendante de la cible).** Le script adapté **ne contient aucune instruction capable de modifier un compte existant** :

- suppression de la branche `updateUserById` (l. 63-80 actuelles) ;
- remplacement des `upsert` Prisma (`profile`, `organization`, `membership`) par des `create` ;
- **si l'adresse existe déjà dans Auth : arrêt immédiat**, sans écriture.

Même dirigé par erreur vers la prod, il **ne peut donc ni réinitialiser le mot de passe, ni réécrire les métadonnées, ni réactiver l'adhésion** du SUPER_ADMIN existant. Cette propriété se vérifie **statiquement** par un test de lecture du source : 0 occurrence de `updateUserById`, `.update(`, `.upsert(`, `updateMany`.

**Barrières de cible (ordre d'exécution, avant tout client) :**

| # | Barrière | Bloque si |
|---|---|---|
| S-0 | Le module de garde est chargé **avant** `env.js`, Prisma et Supabase. Ces trois modules sont importés **dynamiquement** (`await import(...)`) seulement si toutes les gardes passent ; `dotenv` ne s'exécute pas avant les contrôles. | — |
| S-1 | Fichiers | `.env` ou `prisma/.env` présent dans le répertoire courant |
| S-2 | Paramètres | `ADM1_EMAIL`, `SUPER_ADMIN_PASSWORD`, `REF_PREPROD` ou `REF_PROD` absent ; adresse absente de la liste α (`ADM1_EMAILS_AUTORISES`, comparée par empreinte SHA-256 pour ne pas l'imprimer) |
| S-3 | Références | Règles R-0 à R-8 de G-2 (mêmes fonctions, testées) |
| S-4 | Base | `SELECT count(*) FROM public.profiles` > 0. ADM-1 est le **premier** compte de la préprod ; la prod échoue toujours ici. |
| S-5 | Auth | L'adresse existe déjà dans Auth : arrêt (garantie structurelle) |
| S-6 | Confirmation | Saisie interactive du `REF_PREPROD` complet par l'exécutant (refusée si différente) ; aucun mode non interactif |

**Sorties autorisées :** lignes `OK`/`BLOQUÉ` par barrière, identifiant du compte créé, identifiant de l'organisation. **Jamais** l'adresse en clair, le mot de passe ou les clés.

**Tests demandés avec A-C2 :**

- chaque barrière S-1 à S-5 bloque, avec un environnement factice ;
- test statique d'absence d'instruction de mise à jour ;
- test que l'import de `env.js` n'a pas lieu avant les gardes (lecture du source).

**Limite déclarée.** Si toutes les barrières étaient contournées en même temps (fiche des *refs* fausse, base de prod sans profil, saisie confirmée), le script **créerait** un compte SUPER_ADMIN supplémentaire dans le mauvais projet. Il ne pourrait toujours **pas** modifier le compte existant. S-4 rend ce scénario impossible contre la prod actuelle, qui contient des profils.

### G-7. Séparation stricte des comptes, mots de passe et MFA prod / préprod

| Règle | Contenu |
|---|---|
| SEP-1 Adresses | ADM-1, ADM-2, PRD-E et PRD-T préprod utilisent des adresses de la liste α **distinctes de tout compte de prod**. L'adresse personnelle codée en dur n'est pas réutilisée (D-C3 = b). |
| SEP-2 Mots de passe | Générés à neuf pour la préprod et **jamais** identiques à un mot de passe de prod. Stockés dans un coffre d'équipe, dans une collection « PRÉPROD CA7 » distincte. Jamais dans le dépôt, les tickets ou les journaux. |
| SEP-3 MFA | Nouvel enrôlement TOTP, nommé « AgriKonnect PRÉPROD CA7 » dans l'application d'authentification. Aucun secret TOTP de prod réutilisé. Codes de secours préprod stockés à part. Suppression de l'entrée en clôture (F5). |
| SEP-4 Navigateur | Profil de navigateur **dédié** à la préprod, sans session de prod ni gestionnaire de mots de passe partagé |
| SEP-5 Appareils | Aucun APK de prod sur l'appareil de test (même package) |
| SEP-6 Consoles | Les membres CA7 n'ont pas besoin d'accès prod, sauf P pour la seule lecture de `REF_PROD` (G-4) |
| SEP-7 Secrets serveur | `MFA_ENCRYPTION_KEY`, `SETTINGS_SECRET_KEY`, clés Supabase et DSN : générés ou obtenus pour la préprod uniquement ; empreintes comparées à la prod par la personne habilitée, sans affichage (§5.5 du cadrage de base) |

---

## H. Anomalie : dossier déplacé (état documentaire uniquement)

### H-1. Emplacement actuel

- Présent : `Mobile_src_backup_20261031_1901/` à la **racine** du dépôt. Non suivi (`??`), non ignoré (`git check-ignore` : aucune règle).
- Absent : `apps/Mobile_src_backup_20261031_1901/` (`ls` → `No such file or directory`).
- Suivi par Git depuis `e10e28c` (« backup: état complet avant isolation stricte V1 »).

### H-2. Nombre de fichiers

- `find Mobile_src_backup_20261031_1901 -type f | wc -l` → **279**
- `git ls-files -d | wc -l` → **279** (tous sous `apps/Mobile_src_backup_20261031_1901/`)

### H-3. Correspondance avec les blobs de HEAD

Pour chaque chemin `apps/Mobile_src_backup_20261031_1901/<x>` supprimé, j'ai comparé `git hash-object Mobile_src_backup_20261031_1901/<x>` à `git rev-parse HEAD:apps/Mobile_src_backup_20261031_1901/<x>`. Résultat : **0** fichier absent ou différent, contrôle refait pendant cette passe. Le contenu est **intact** ; seul l'emplacement a changé.

### H-4. Conséquences sur `git status`

- 279 lignes ` D apps/Mobile_src_backup_20261031_1901/…` (supprimés, non indexés) et 1 ligne `?? Mobile_src_backup_20261031_1901/`.
- Un `git commit -a` ou `git add -A` **enregistrerait** le déplacement, ce qui est interdit sans décision D-C10.
- `git archive <SHA>` (P-1) n'est **pas** affecté, car il lit l'arbre du commit.
- Les tests et builds de `apps/Mobile` ne référencent pas ce dossier (sauvegarde) : pas d'effet attendu, **non vérifié par exécution**.

### H-5. Commandes de remise en place (NON exécutées)

**Option 1, recommandée : replacer le dossier existant** (conserve les fichiers présents sur le disque) :

```powershell
# Pré-contrôles (lecture)
Test-Path "apps/Mobile_src_backup_20261031_1901"      # attendu : False
(Get-ChildItem -Recurse -File "Mobile_src_backup_20261031_1901").Count   # attendu : 279
# Remise en place
Move-Item -LiteralPath "Mobile_src_backup_20261031_1901" -Destination "apps/Mobile_src_backup_20261031_1901"
# Post-contrôles (lecture)
git status --porcelain=v1 -- apps/Mobile_src_backup_20261031_1901 Mobile_src_backup_20261031_1901   # attendu : vide
git ls-files -d | Measure-Object -Line                                                            # attendu : 0
```

Équivalent en Git Bash : `mv Mobile_src_backup_20261031_1901 apps/Mobile_src_backup_20261031_1901`.

**Option 2 : restaurer depuis HEAD**, puis traiter la copie de la racine à part :

```bash
git restore --source=HEAD --worktree -- apps/Mobile_src_backup_20261031_1901
# La copie à la racine reste non suivie : sa suppression demanderait une décision distincte.
```

**Option 3 : valider le déplacement** par un commit dédié (`git add -A -- apps/Mobile_src_backup_20261031_1901 Mobile_src_backup_20261031_1901` puis `git commit`). Elle est **interdite pendant le gel** et soumise à D-C10.

---

## I. Confirmation

- **Aucune modification de code ou de configuration** : `git diff --cached` est vide. Les seules lignes ` D` sont celles du déplacement préexistant (H), constaté **avant** cette passe.
- **Aucune opération distante** : pas de `push`, `fetch`, `pull`, `eas`, Render, Supabase ni requête HTTP.
- **Aucune action métier** : pas de compte, rôle, demande, décision ou migration.
- **Aucune restauration, suppression ni déplacement** de fichier.
- **Seule écriture** : le présent fichier.

## J. État Git

| Élément | Avant | Après |
|---|---|---|
| Branche | `main...origin/main [ahead 3]` | `main...origin/main [ahead 3]` |
| HEAD | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` | `1dbbb3e8bbbeef164d7c9dca124554047f128e33` |
| `origin/main` (référence locale) | `5dcd636aff630a58a576fe1f10ba81d77bc02979` | `5dcd636aff630a58a576fe1f10ba81d77bc02979` |
| Indexés | 0 | 0 |
| Suivis supprimés (dossier déplacé, H) | 279 | 279 |
| Autres modifiés | 0 | 0 |
| Non suivis | 10 : 8 documents `docs/` + `gerenere.md` + `Mobile_src_backup_20261031_1901/` | 11 : les mêmes + `docs/COMPLEMENT_FINAL_DECISIONS_CA7.md` |
| `gerenere.md` (SHA-256) | `ead0fb5c…` | `ead0fb5c…` |
